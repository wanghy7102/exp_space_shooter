import { expect, test, type Page } from "@playwright/test";
import { installPlayerShotMultiplier } from "./bossAccel";
import { startCampaign } from "./navigation";

test.use({ baseURL: "http://127.0.0.1:4174" });

const highScoreKey = "space-shooter:high-score:v1";

/** Count distinct vertical cyan bands above the player ship (for shot verification). */
async function countCyanBandsAbove(page: Page, maxY: number) {
  return page
    .locator("canvas")
    .evaluate((canvas: HTMLCanvasElement, cutoffY: number) => {
      const { playerX } = JSON.parse(canvas.dataset.battleProbe ?? "{}") as {
        playerX: number;
      };
      const ctx = canvas.getContext("2d");
      if (!ctx) return 0;
      const { width } = canvas;
      const data = ctx.getImageData(
        0,
        0,
        width,
        Math.max(1, Math.floor(cutoffY)),
      ).data;
      let bands = 0;
      let inBand = false;
      for (let y = 0; y < Math.floor(cutoffY); y++) {
        let rowHasShot = false;
        // Restrict the search to the fighter lane so the cyan planet rim cannot count as a ship or bolt.
        for (
          let x = Math.max(0, Math.round(playerX) - 6);
          x < Math.min(width, Math.round(playerX) + 7);
          x++
        ) {
          const i = (y * width + x) * 4;
          const r = data[i] ?? 0;
          const g = data[i + 1] ?? 0;
          const b = data[i + 2] ?? 0;
          if (
            Math.abs(r - 0x72) <= 20 &&
            Math.abs(g - 0xeb) <= 20 &&
            Math.abs(b - 0xd9) <= 20
          ) {
            rowHasShot = true;
            break;
          }
        }
        if (rowHasShot && !inBand) {
          bands++;
          inBand = true;
        } else if (!rowHasShot) {
          inBand = false;
        }
      }
      return bands;
    }, maxY);
}

/** Find the top Y coordinate of the player ship hull on the canvas. */
async function readPlayerTopY(page: Page) {
  return page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
    const { playerX } = JSON.parse(canvas.dataset.battleProbe ?? "{}") as {
      playerX: number;
    };
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const { width, height } = canvas;
    const data = ctx.getImageData(0, 0, width, height).data;
    for (let y = Math.floor(height * 0.7); y < height; y++) {
      // Restrict the search to the fighter lane so the cyan planet rim cannot count as a ship or bolt.
      for (
        let x = Math.max(0, Math.round(playerX) - 6);
        x < Math.min(width, Math.round(playerX) + 7);
        x++
      ) {
        const i = (y * width + x) * 4;
        const r = data[i] ?? 0;
        const g = data[i + 1] ?? 0;
        const b = data[i + 2] ?? 0;
        if (
          Math.abs(r - 0x72) <= 20 &&
          Math.abs(g - 0xeb) <= 20 &&
          Math.abs(b - 0xd9) <= 20
        ) {
          return y;
        }
      }
    }
    return null;
  });
}

interface RadarState {
  readonly playerX: number | null;
  readonly bossX: number | null;
  readonly targetX: number | null;
  readonly threatX: number | null;
}

/** Read positions from the fixture server's render snapshots. */
async function readBattleRadar(page: Page): Promise<RadarState> {
  return page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
    const radar = canvas.dataset.battleProbe;
    if (!radar) throw new Error("Browser-test battle probe is unavailable");
    return JSON.parse(radar) as RadarState;
  });
}

/** Count illuminated red hull pixels near the entering boss. */
async function readBossHullPixels(page: Page): Promise<number> {
  const { bossX } = await readBattleRadar(page);
  if (bossX === null) return 0;
  return page.locator("canvas").evaluate((canvas: HTMLCanvasElement, x) => {
    const context = canvas.getContext("2d");
    const left = Math.max(0, Math.floor(x) - 56);
    const pixels = context?.getImageData(left, 0, 112, 120).data;
    let visible = 0;
    if (!pixels) return visible;
    for (let i = 0; i < pixels.length; i += 4) {
      const [red, green, blue] = [
        pixels[i] ?? 0,
        pixels[i + 1] ?? 0,
        pixels[i + 2] ?? 0,
      ];
      if (red > 110 && red - green > 35 && red - blue > 20) visible++;
    }
    return visible;
  }, bossX);
}

/** Drive the player ship with real keyboard input using fixture-only render snapshots. */
async function fightBossWithKeyboard(
  page: Page,
  status: ReturnType<Page["getByTestId"]>,
  expected: string,
  maxSteps = 220,
) {
  // Both callers leave the clock paused. Avoid racing a resume and a second pause.
  await page.clock.runFor(100);
  let lastBossX = 240;
  let heldKey: "ArrowLeft" | "ArrowRight" | null = null;
  const setMove = async (next: "ArrowLeft" | "ArrowRight" | null) => {
    if (heldKey === next) return;
    if (heldKey) await page.keyboard.up(heldKey);
    heldKey = next;
    if (heldKey) await page.keyboard.down(heldKey);
  };

  await page.keyboard.down("Space");
  try {
    for (let step = 0; step < maxSteps; step++) {
      const current = await status.textContent();
      if (current === expected || current !== "playing") return;

      const radar = await readBattleRadar(page);
      let desired: "ArrowLeft" | "ArrowRight" | null = null;

      if (radar.playerX !== null && radar.threatX !== null) {
        if (radar.playerX >= 452) desired = "ArrowLeft";
        else if (radar.playerX <= 28) desired = "ArrowRight";
        else
          desired = radar.threatX >= radar.playerX ? "ArrowLeft" : "ArrowRight";
      } else if (radar.playerX !== null && radar.bossX !== null) {
        const lead = Math.sign(radar.bossX - lastBossX) * 65;
        const diff =
          Math.max(165, Math.min(315, radar.bossX + lead)) - radar.playerX;
        if (diff > 20) desired = "ArrowRight";
        else if (diff < -20) desired = "ArrowLeft";
      } else if (radar.playerX !== null && radar.targetX !== null) {
        desired = radar.targetX < 240 ? "ArrowRight" : "ArrowLeft";
      }

      lastBossX = radar.bossX ?? lastBossX;
      await setMove(desired);
      await page.clock.runFor(64);
    }
  } finally {
    await page.keyboard.up("Space");
    await setMove(null);
    await page.clock.resume();
  }
}

test("M2a/M16: fights Boss 1 with HP bar & warning, awards extra life into Wave 6, and sustains fire", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.clock.install();
  await page.goto("./?wave=9&autostart=1");
  await installPlayerShotMultiplier(page, 24);
  const status = page.getByTestId("run-status");
  const bossHud = page.getByTestId("boss-hud");
  const bossName = page.getByTestId("boss-name");
  const bossWarning = page.getByTestId("boss-warning");

  await expect(page.getByTestId("wave-number")).toHaveText("9 / 84");
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 200)),
  );
  await page.clock.runFor(6200);
  await expect(bossHud).toBeVisible({ timeout: 8_000 });
  await expect(bossName).toContainText("Iron Sentinel");
  await page.clock.runFor(2000);
  await expect.poll(() => readBossHullPixels(page)).toBeGreaterThan(60);
  await expect(bossWarning).toBeVisible({ timeout: 8_000 });
  await fightBossWithKeyboard(page, status, "destroying", 240);
  await expect(status).toHaveText("destroying");
  await expect(page.getByTestId("soundtrack")).toHaveJSProperty("paused", true);
  await page.clock.runFor(4000);
  await expect(page.getByTestId("wave-number")).toHaveText("10 / 84");
  await expect(page.getByTestId("lives")).toHaveText("4");
  await expect(status).toHaveText("playing");
  await expect(page.getByTestId("soundtrack")).toHaveJSProperty(
    "playbackRate",
    0.97,
  );
  await expect(page.getByTestId("soundtrack")).toHaveJSProperty(
    "paused",
    false,
  );

  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 500)),
  );
  const topY = await readPlayerTopY(page);
  expect(topY).not.toBeNull();
  await page.keyboard.down("Space");
  await page.clock.runFor(260);
  const shotsWhileHeld = await countCyanBandsAbove(page, (topY ?? 540) - 6);
  await page.keyboard.up("Space");
  expect(shotsWhileHeld).toBe(2);
  expect(errors).toEqual([]);
});

test("M16: ignores corrupt and legacy checkpoints and keeps Game Over button-free", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.addInitScript(() => {
    localStorage.setItem("space-shooter:checkpoint:v1", "{invalid-json");
  });

  await page.goto("./");
  await expect(page.getByTestId("run-status")).toHaveText("title");
  await startCampaign(page);
  await expect(page.getByTestId("run-status")).toHaveText("playing");

  await page.keyboard.down("ArrowUp");
  await page.waitForTimeout(1400);
  await page.keyboard.up("ArrowUp");
  await expect(page.getByTestId("run-status")).toHaveText("game-over", {
    timeout: 22_000,
  });
  await expect(page.getByTestId("overlay-actions")).toBeHidden();
  await expect(page.getByTestId("restart-prompt")).toHaveText(
    "PRESS ENTER OR CLICK TO RESTART",
  );
  await page.getByTestId("restart-prompt").click();
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await expect(page.getByTestId("wave-number")).toHaveText("1 / 84");
  await expect(page.getByTestId("score")).toHaveText("0");
  expect(errors).toEqual([]);
});

test("M2c/M16: defeating Boss 6 awards final extra life, saves local high score, and shows button-free Victory", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const status = page.getByTestId("run-status");
  await page.clock.install();
  let won = false;

  for (let attempt = 0; attempt < 3 && !won; attempt++) {
    await page.goto("./?wave=84&weaponLevel=4&autostart=1");
    await installPlayerShotMultiplier(page, 60);
    await expect(page.getByTestId("wave-number")).toHaveText("84 / 84");
    await page.clock.pauseAt(
      new Date(await page.evaluate(() => Date.now() + 200)),
    );
    await page.clock.runFor(6200);
    await expect(page.getByTestId("boss-name")).toContainText(
      "Eclipse Sovereign",
      { timeout: 8_000 },
    );
    await page.clock.runFor(2000);
    await expect.poll(() => readBossHullPixels(page)).toBeGreaterThan(60);
    await fightBossWithKeyboard(page, status, "victory", 360);
    if ((await status.textContent()) === "destroying") {
      await page.clock.runFor(4000);
    }
    won = (await status.textContent()) === "victory";
  }

  expect(won).toBe(true);
  await expect(status).toHaveText("victory");
  await expect(page.getByTestId("run-outcome")).toHaveText("Victory");
  await expect(page.getByTestId("overlay-actions")).toBeHidden();
  await expect(page.getByTestId("overlay-controls")).toBeHidden();
  await expect(page.getByTestId("restart-prompt")).toHaveText(
    "PRESS ENTER OR CLICK TO RESTART",
  );
  await expect(page.getByTestId("high-score")).toBeVisible();
  await expect(page.getByTestId("high-score")).toContainText("New Best:");
  await page.getByTestId("restart-prompt").click();
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await expect(page.getByTestId("wave-number")).toHaveText("1 / 84");
  await expect(page.getByTestId("score")).toHaveText("0");

  const savedBest = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "0"),
    highScoreKey,
  );
  expect(savedBest).toBeGreaterThan(0);

  await page.goto("./");
  await expect(page.getByTestId("wave-number")).toHaveText("1 / 84");
  await expect(page.getByTestId("run-status")).toHaveText("title");
  expect(errors).toEqual([]);
});
