import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { expect, test, type Page, type Response } from "@playwright/test";
import { startCampaign } from "./navigation";

const mountPrefix = "/games/space-shooter/";
const highScoreKey = "space-shooter:high-score:v1";
const shipAssetNames = [
  "player",
  "straight",
  "zigzag",
  "shooter",
  "sector-2-straight",
  "sector-2-zigzag",
  "sector-2-shooter",
  "sector-3-straight",
  "sector-3-zigzag",
  "sector-3-shooter",
  "sector-4-straight",
  "sector-4-zigzag",
  "sector-4-shooter",
  "sector-5-straight",
  "sector-5-zigzag",
  "sector-5-shooter",
  "sector-6-straight",
  "sector-6-zigzag",
  "sector-6-shooter",
  "boss-1",
  "boss-2",
  "boss-3",
  "boss-4",
  "boss-5",
  "boss-6",
] as const;

const backdropAssetNames = [
  "sector-2",
  "sector-3",
  "sector-4",
  "sector-5",
  "sector-6",
] as const;

const mimeTypes: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".wav": "audio/wav",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
};

interface StaticServerHandle {
  readonly server: http.Server;
  readonly origin: string;
}

/** Resolve a request path strictly inside `rootDir` for the given mount prefix. */
function resolveSafeFilePath(
  rootDir: string,
  mount: string,
  rawUrl: string,
): string | null {
  let pathname: string;
  let relativePath: string;
  try {
    pathname = new URL(rawUrl, "http://127.0.0.1").pathname;
    if (!pathname.startsWith(mount)) return null;
    relativePath = decodeURIComponent(pathname.slice(mount.length));
  } catch {
    return null;
  }
  const candidate = relativePath === "" ? "index.html" : relativePath;
  if (candidate.includes("\0")) return null;
  const resolvedRoot = path.resolve(rootDir);
  const fullPath = path.resolve(resolvedRoot, candidate);
  if (
    fullPath !== resolvedRoot &&
    !fullPath.startsWith(resolvedRoot + path.sep)
  ) {
    return null;
  }
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    return null;
  }
  return fullPath;
}

/** Parse a single HTTP byte-range header per RFC 9110 §14.1.2. */
function parseByteRange(
  rangeHeader: string,
  size: number,
): { readonly start: number; readonly end: number } | "invalid" | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) return null;
  const rawStart = match[1];
  const rawEnd = match[2];
  if (!rawStart && !rawEnd) return "invalid";
  if (!rawStart && rawEnd) {
    const suffixLength = Number.parseInt(rawEnd, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return "invalid";
    return {
      start: Math.max(0, size - suffixLength),
      end: size - 1,
    };
  }
  const start = Number.parseInt(rawStart ?? "0", 10);
  const end = rawEnd
    ? Math.min(Number.parseInt(rawEnd, 10), size - 1)
    : size - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end)) return "invalid";
  if (start < 0 || start >= size || start > end) return "invalid";
  return { start, end };
}

/** Serve extracted archive files strictly under `mount`, returning 404 outside it. */
async function startStaticServer(
  rootDir: string,
  mount: string,
): Promise<StaticServerHandle> {
  const server = http.createServer((req, res) => {
    const filePath = resolveSafeFilePath(rootDir, mount, req.url ?? "/");
    if (!filePath) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = mimeTypes[ext] ?? "application/octet-stream";
    const stat = fs.statSync(filePath);
    const rangeHeader = req.headers.range;

    if (rangeHeader) {
      const parsed = parseByteRange(rangeHeader, stat.size);
      if (parsed === "invalid") {
        res.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
        res.end();
        return;
      }
      if (parsed) {
        res.writeHead(206, {
          "Content-Type": contentType,
          "Content-Range": `bytes ${parsed.start}-${parsed.end}/${stat.size}`,
          "Content-Length": parsed.end - parsed.start + 1,
          "Accept-Ranges": "bytes",
        });
        if (req.method === "HEAD") {
          res.end();
          return;
        }
        fs.createReadStream(filePath, parsed).pipe(res);
        return;
      }
    }

    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": stat.size,
      "Accept-Ranges": "bytes",
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address() as AddressInfo;
  return { server, origin: `http://127.0.0.1:${address.port}` };
}

/** Close a running static HTTP server cleanly, closing keep-alive sockets first. */
async function closeServer(server: http.Server | undefined): Promise<void> {
  if (!server) return;
  server.closeAllConnections?.();
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

/** Collect page errors, console errors, failed requests, and >= 400 HTTP responses. */
function attachErrorTrackers(page: Page) {
  const errors: string[] = [];
  const failedResponses: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
  });
  page.on("requestfailed", (req) => {
    failedResponses.push(
      `requestfailed: ${req.url()} (${req.failure()?.errorText ?? "unknown"})`,
    );
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      failedResponses.push(`${response.status()} ${response.url()}`);
    }
  });
  return { errors, failedResponses };
}

/** Check whether a response URL matches a hashed Vite asset under `prefix`. */
function isPrefixedAsset(
  response: Response,
  prefix: string,
  pattern: RegExp,
): boolean {
  const pathname = new URL(response.url()).pathname;
  return (
    response.ok() &&
    pathname.startsWith(`${prefix}assets/`) &&
    pattern.test(pathname.slice(`${prefix}assets/`.length))
  );
}

/** Assert extracted index.html references only relative quoted asset paths. */
function assertRelativeIndexAssets(extractedDir: string): void {
  const html = fs.readFileSync(path.join(extractedDir, "index.html"), "utf8");
  const attrPattern = /\b(?:src|href)=["']([^"']+)["']/g;
  const refs: string[] = [];
  for (const match of html.matchAll(attrPattern)) {
    const value = match[1];
    if (value) refs.push(value);
  }
  expect(refs.length).toBeGreaterThan(0);
  for (const ref of refs) {
    if (/^(?:https?:|data:|#)/.test(ref)) continue;
    expect(ref.startsWith("/"), `Unexpected absolute asset path: ${ref}`).toBe(
      false,
    );
  }
}

/** Verify observable steering, manual Space fire, and P pause/resume. */
async function playAndTogglePause(page: Page): Promise<void> {
  const canvas = page.locator("canvas");
  const status = page.getByTestId("run-status");
  await expect(canvas).toBeVisible();

  const beforeMove = await canvas.screenshot();
  await page.keyboard.down("ArrowLeft");
  await page.waitForTimeout(260);
  await page.keyboard.up("ArrowLeft");
  const afterMove = await canvas.screenshot();
  expect(Buffer.compare(beforeMove, afterMove)).not.toBe(0);

  await page.keyboard.press("Space");
  await page.waitForTimeout(140);
  const afterShot = await canvas.screenshot();
  expect(Buffer.compare(afterMove, afterShot)).not.toBe(0);

  await page.keyboard.press("p");
  await expect(status).toHaveText("paused");
  await page.keyboard.press("p");
  await expect(status).toHaveText("playing");
}

test.describe("M5 extracted release ZIP distribution checks", () => {
  let tmpDir = "";
  let rootServer: StaticServerHandle | undefined;
  let prefixedServer: StaticServerHandle | undefined;

  test.beforeAll(async () => {
    const distDir = path.resolve("dist");
    expect(fs.existsSync(path.join(distDir, "index.html"))).toBe(true);

    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "space-shooter-m5-"));
    const zipPath = path.join(tmpDir, "space-shooter-release.zip");
    const extractedDir = path.join(tmpDir, "extracted");
    fs.mkdirSync(extractedDir, { recursive: true });

    // Package dist/ identically to npm run package:zip and .github/workflows/release.yml.
    execFileSync("zip", ["-r", zipPath, ".", "-x", "*.DS_Store"], {
      cwd: distDir,
    });

    const entries = execFileSync("unzip", ["-Z1", zipPath], {
      encoding: "utf8",
    })
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    expect(entries).toContain("index.html");
    expect(entries.some((entry) => entry.startsWith("dist/"))).toBe(false);
    expect(entries.some((entry) => entry.startsWith("assets/"))).toBe(true);

    execFileSync("unzip", ["-q", zipPath, "-d", extractedDir]);
    assertRelativeIndexAssets(extractedDir);

    rootServer = await startStaticServer(extractedDir, "/");
    prefixedServer = await startStaticServer(extractedDir, mountPrefix);
  });

  test.afterAll(async () => {
    try {
      await Promise.allSettled([
        closeServer(rootServer?.server),
        closeServer(prefixedServer?.server),
      ]);
    } finally {
      if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("restores input in a cross-origin fullscreen embed of the extracted ZIP", async ({
    page,
  }, info) => {
    if (!rootServer || !prefixedServer) throw Error("Missing ZIP servers");
    const host = rootServer.origin + "/host.html";
    fs.writeFileSync(
      path.join(tmpDir, "extracted", "host.html"),
      `
      <style>iframe{width:360px;height:480px;border:0}section:fullscreen iframe{width:100%;height:100%}</style>
      <button onclick="document.querySelector('section').requestFullscreen()">Fullscreen</button>
      <section><iframe allowfullscreen src="${prefixedServer.origin}${mountPrefix}"></iframe></section>`,
    );
    await page.goto(host);
    const frame = page.frameLocator("iframe");
    const status = frame.getByTestId("run-status");
    const field = frame.locator("#playfield");
    const full = page.getByRole("button", { name: "Fullscreen" });
    await expect(status).toHaveText("title");
    await full.click();
    await expect
      .poll(() => page.evaluate(() => document.fullscreenElement?.tagName))
      .toBe("SECTION");
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.tagName))
      .toBe("IFRAME");
    await page.screenshot({ path: info.outputPath("fullscreen-title.png") });
    await page.keyboard.press("Enter");
    await expect(status).toHaveText("playing");
    await page.keyboard.down("p");
    await page.keyboard.down("p");
    await page.keyboard.up("p");
    await expect(status).toHaveText("paused");
    await page.keyboard.press("p");
    await expect(status).toHaveText("playing");
    await page.evaluate(() => document.exitFullscreen());
    await expect
      .poll(() => page.evaluate(() => document.fullscreenElement === null))
      .toBe(true);
    await full.focus();
    await expect(status).toHaveText("paused");
    await full.click();
    await expect
      .poll(() => page.evaluate(() => document.fullscreenElement?.tagName))
      .toBe("SECTION");
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.tagName))
      .toBe("IFRAME");
    await expect(status).toHaveText("paused");
    await page.keyboard.press("p");
    await expect(status).toHaveText("playing");
    await expect(field).toBeFocused();
    await page.evaluate(() => document.exitFullscreen());
    await full.focus();
    await expect(status).toHaveText("paused");
    await frame.getByTestId("run-detail").click();
    await expect(status).toHaveText("playing");
    await page.keyboard.press("p");
    await expect(status).toHaveText("paused");
    await page.keyboard.press("t");
    await expect(status).toHaveText("title");
    await full.focus();
    await frame.getByTestId("run-overlay").click();
    await expect(status).toHaveText("playing");
    await page.keyboard.press("p");
    await expect(status).toHaveText("paused");
  });
  test("serves extracted ZIP under /games/space-shooter/ with all assets, audio, and local high-score reload", async ({
    page,
  }) => {
    if (!prefixedServer) throw new Error("Prefixed test server not started");
    const { errors, failedResponses } = attachErrorTrackers(page);

    const scriptLoaded = page.waitForResponse((response) =>
      isPrefixedAsset(response, mountPrefix, /^index-[^/]*\.js$/),
    );
    const backdropLoaded = page.waitForResponse((response) =>
      isPrefixedAsset(response, mountPrefix, /^deep-space[^/]*\.jpg$/),
    );
    const sectorBackdropsLoaded = backdropAssetNames.map((name) =>
      page.waitForResponse((response) =>
        isPrefixedAsset(
          response,
          mountPrefix,
          new RegExp(`^${name}-[^/]*\\.jpg$`),
        ),
      ),
    );
    const shipsLoaded = shipAssetNames.map((name) =>
      page.waitForResponse((response) =>
        isPrefixedAsset(
          response,
          mountPrefix,
          new RegExp(`^${name}-[^/]*\\.png$`),
        ),
      ),
    );
    const audioLoaded = page.waitForResponse((response) =>
      isPrefixedAsset(response, mountPrefix, /^deep-space[^/]*\.wav$/),
    );

    // Also verify all fixture query parameters stay disabled in the packaged build.
    await page.goto(
      `${prefixedServer.origin}${mountPrefix}?wave=84&lives=1&score=1250&autostart=1`,
    );
    await Promise.all([
      scriptLoaded,
      backdropLoaded,
      ...sectorBackdropsLoaded,
      ...shipsLoaded,
    ]);
    await expect(page.getByTestId("run-status")).toHaveText("title");
    await expect(page.getByTestId("wave-number")).toHaveText("1 / 84");
    await expect(page.getByTestId("lives")).toHaveText("3");
    await expect(page.getByTestId("score")).toHaveText("0");

    await startCampaign(page);
    await playAndTogglePause(page);
    await audioLoaded;
    const soundtrack = page.getByTestId("soundtrack");
    await expect
      .poll(() =>
        soundtrack.evaluate((track: HTMLAudioElement) => track.currentTime),
      )
      .toBeGreaterThan(0.1);

    // Verify legacy checkpoint saves are ignored and high score persists across reload.
    await page.evaluate((key) => {
      localStorage.setItem(
        "space-shooter:checkpoint:v1",
        JSON.stringify({
          version: 1,
          completedBossWave: 5,
          nextWave: 6,
          upgrades: ["plasma-core-1"],
          campaignCompleted: false,
        }),
      );
      localStorage.setItem(key, JSON.stringify(7500));
    }, highScoreKey);

    await page.reload();
    await expect(page.getByTestId("run-status")).toHaveText("title");
    await expect(page.getByTestId("wave-number")).toHaveText("1 / 84");
    expect(
      await page.evaluate((key) => localStorage.getItem(key), highScoreKey),
    ).toBe("7500");

    expect(failedResponses).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("serves extracted ZIP at root / on desktop and mobile portrait viewports", async ({
    page,
  }) => {
    if (!rootServer) throw new Error("Root test server not started");
    const { errors, failedResponses } = attachErrorTrackers(page);
    const rootAudioLoaded = page.waitForResponse((response) =>
      isPrefixedAsset(response, "/", /^deep-space[^/]*\.wav$/),
    );

    await page.setViewportSize({ width: 1000, height: 800 });
    await page.goto(`${rootServer.origin}/`);
    await expect(page.getByTestId("run-status")).toHaveText("title");
    await startCampaign(page);
    await playAndTogglePause(page);
    await rootAudioLoaded;

    // Resize to mobile portrait and verify clean fit without horizontal overflow.
    await page.setViewportSize({ width: 390, height: 844 });
    const canvas = page.locator("canvas");
    await expect(canvas).toBeVisible();
    await expect
      .poll(async () => (await canvas.boundingBox())?.width ?? Infinity)
      .toBeLessThanOrEqual(390);
    const mobileBox = await canvas.boundingBox();
    expect(mobileBox?.x ?? -1).toBeGreaterThanOrEqual(0);
    expect((mobileBox?.x ?? 390) + (mobileBox?.width ?? 1)).toBeLessThanOrEqual(
      390,
    );
    expect((mobileBox?.width ?? 0) / (mobileBox?.height ?? 1)).toBeCloseTo(
      0.75,
      2,
    );
    const scrollWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(scrollWidth).toBeLessThanOrEqual(390);
    await expect(page.getByTestId("wave-number")).toBeHidden();
    await expect(page.getByTestId("lives")).toBeVisible();

    expect(failedResponses).toEqual([]);
    expect(errors).toEqual([]);
  });
});
