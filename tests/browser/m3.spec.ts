import { expect, test } from "@playwright/test";
import { startCampaign } from "./navigation";

test("loads original backdrop and gates combat audio behind input and mute", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const create = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      const root = document.documentElement;
      root.dataset.oscillators = String(
        Number(root.dataset.oscillators ?? "0") + 1,
      );
      return create.call(this);
    };
  });
  const backdrop = page.waitForResponse(
    (response) => /deep-space[^/]*\.jpg$/.test(response.url()) && response.ok(),
  );
  const shipArtwork = [
    "player",
    "straight",
    "zigzag",
    "shooter",
    "boss-1",
    "boss-2",
    "boss-3",
    "boss-4",
    "boss-5",
    "boss-6",
  ].map((name) =>
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname
          .split("/")
          .at(-1)
          ?.startsWith(name + "-") === true &&
        response.url().endsWith(".png") &&
        response.ok(),
    ),
  );
  await page.goto("./");
  await Promise.all([backdrop, ...shipArtwork]);
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.locator("canvas")).not.toHaveAttribute("data-battle-probe");

  const root = page.locator("html");
  const soundtrack = page.getByTestId("soundtrack");
  await expect(root).not.toHaveAttribute("data-oscillators");
  await expect(soundtrack).toHaveCount(0);
  await startCampaign(page);
  await page.keyboard.press("Space");
  await expect(root).toHaveAttribute("data-oscillators", "1");
  await expect
    .poll(() =>
      soundtrack.evaluate((track: HTMLAudioElement) => track.currentTime),
    )
    .toBeGreaterThan(0.1);
  await expect(soundtrack).toHaveJSProperty("loop", true);

  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(soundtrack).toHaveJSProperty("paused", true);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(soundtrack).toHaveJSProperty("paused", true);
  await page.keyboard.press("Escape");
  await expect(soundtrack).toHaveJSProperty("paused", false);

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Mute audio", exact: true }).focus();
  await page.keyboard.press("Space");
  await expect(
    page.getByRole("button", { name: "Unmute audio" }),
  ).toBeFocused();
  await expect(soundtrack).toHaveJSProperty("paused", true);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Space");
  await expect(root).toHaveAttribute("data-oscillators", "1");

  await page.reload();
  await startCampaign(page);
  await page.keyboard.press("Escape");
  const unmute = page.getByRole("button", { name: "Unmute audio" });
  await expect(unmute).toBeVisible();
  await unmute.click();
  await page.keyboard.press("Escape");
  await expect
    .poll(() =>
      soundtrack.evaluate((track: HTMLAudioElement) => track.currentTime),
    )
    .toBeGreaterThan(0.1);
  await page.keyboard.press("Space");
  await expect(root).toHaveAttribute("data-oscillators", "1");
  expect(errors).toEqual([]);
});

test("damage plays a distinct cue and retry closes the old audio context", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      const root = document.documentElement;
      if (this.type === "sawtooth") root.dataset.damageCue = "started";
      return start.call(this, when);
    };
    const close = AudioContext.prototype.close;
    AudioContext.prototype.close = function () {
      document.documentElement.dataset.audioContext = "closed";
      return close.call(this);
    };
  });
  await page.goto("./");
  await startCampaign(page);
  await expect(page.locator("canvas")).toBeVisible();
  await page.keyboard.down("ArrowUp");
  await page.waitForTimeout(1400);
  await page.keyboard.up("ArrowUp");

  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-damage-cue", "started", {
    timeout: 15000,
  });
  await expect(page.getByTestId("run-status")).toHaveText("game-over", {
    timeout: 15000,
  });
  const soundtrack = page.getByTestId("soundtrack");
  await expect(soundtrack).toHaveJSProperty("paused", true);
  const previous = await soundtrack.elementHandle();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await expect(root).toHaveAttribute("data-audio-context", "closed");
  expect(await previous?.evaluate((track) => track.isConnected)).toBe(false);
  await expect(soundtrack).toHaveCount(1);
  await expect
    .poll(() =>
      soundtrack.evaluate((track: HTMLAudioElement) => track.currentTime),
    )
    .toBeGreaterThan(0.1);
});

test("scales the playfield to desktop height and fits a narrow window", async ({
  page,
}) => {
  const canvas = page.locator("canvas");
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.goto("./");
  await expect(canvas).toBeVisible();
  await expect
    .poll(async () => (await canvas.boundingBox())?.height)
    .toBeGreaterThan(740);
  const desktop = await canvas.boundingBox();
  expect(desktop?.width ?? 0).toBeGreaterThan(550);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(async () => (await canvas.boundingBox())?.width)
    .toBeLessThanOrEqual(390);
  const narrow = await canvas.boundingBox();
  expect(narrow?.x ?? -1).toBeGreaterThanOrEqual(0);
  expect((narrow?.x ?? 390) + (narrow?.width ?? 1)).toBeLessThanOrEqual(390);
  expect((narrow?.width ?? 0) / (narrow?.height ?? 1)).toBeCloseTo(0.75, 2);

  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByTestId("boss-hud").evaluate((hud) => {
    hud.removeAttribute("hidden");
  });
  await expect
    .poll(async () => {
      const box = await canvas.boundingBox();
      return box ? box.y + box.height : Infinity;
    })
    .toBeLessThanOrEqual(390);
  const landscape = await canvas.boundingBox();
  expect(landscape?.height ?? 0).toBeGreaterThan(350);
});
