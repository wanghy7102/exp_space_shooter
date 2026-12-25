import { expect, test, type Page } from "@playwright/test";
import { installPlayerShotMultiplier } from "./bossAccel";
import { startCampaign } from "./navigation";

test.use({ baseURL: "http://127.0.0.1:4174" });

const storageKey = "space-shooter:checkpoint:v1";

/** Count distinct vertical cyan bands above the player ship (for shot verification). */
async function countCyanBandsAbove(page: Page, maxY: number) {
  return page
    .locator("canvas")
    .evaluate((canvas: HTMLCanvasElement, cutoffY: number) => {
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
        for (let x = 0; x < width; x++) {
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
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const { width, height } = canvas;
    const data = ctx.getImageData(0, 0, width, height).data;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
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

/**
 * Drive the player ship with real keyboard input using fixture-only render snapshots:
 * dodge nearby enemy shots first, otherwise align under the boss while holding fire.
 * Always stops before pressing Space if the run status leaves `"playing"`.
 */
async function fightBossWithKeyboard(
  page: Page,
  status: ReturnType<Page["getByTestId"]>,
  expected: string,
  maxSteps = 220,
) {
  // Keep the dodge interval independent of tracing and browser load.
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 100)),
  );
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
        // Dodge away from the threat; only reverse at the actual playfield wall to avoid edge jitter.
        if (radar.playerX >= 452) desired = "ArrowLeft";
        else if (radar.playerX <= 28) desired = "ArrowRight";
        else
          desired = radar.threatX >= radar.playerX ? "ArrowLeft" : "ArrowRight";
      } else if (radar.playerX !== null && radar.bossX !== null) {
        // Lead the sweeping hull to account for upward projectile travel.
        const lead = Math.sign(radar.bossX - lastBossX) * 65;
        const diff =
          Math.max(165, Math.min(315, radar.bossX + lead)) - radar.playerX;
        if (diff > 20) desired = "ArrowRight";
        else if (diff < -20) desired = "ArrowLeft";
      } else if (radar.playerX !== null && radar.targetX !== null) {
        // After the boss falls, move to the opposite wall from the last escort.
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

/** Approach one of the two outside modules with real keyboard events. */
async function flyToModule(page: Page, key: "ArrowLeft" | "ArrowRight") {
  await expect(page.getByTestId("run-status")).toHaveText("choosing");
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 500)),
  );
  await page.keyboard.down(key);
  await page.clock.runFor(600);
  await page.keyboard.up(key);
  await page.keyboard.down("ArrowUp");
  await page.clock.runFor(900);
  await page.keyboard.up("ArrowUp");
  await page.clock.resume();
}
test("M2a: fights Boss 1 with HP bar & warning, enters Wave 6 upgraded, and sustains upgraded fire", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.clock.install();
  await page.goto("./?wave=5&autostart=1");
  await installPlayerShotMultiplier(page, 24);
  const status = page.getByTestId("run-status");
  const bossHud = page.getByTestId("boss-hud");
  const bossName = page.getByTestId("boss-name");
  const bossWarning = page.getByTestId("boss-warning");

  await expect(page.getByTestId("wave-number")).toHaveText("5 / 30");
  await expect(bossHud).toBeVisible({ timeout: 8_000 });
  await expect(bossName).toContainText("Iron Sentinel");
  await expect.poll(() => readBossHullPixels(page)).toBeGreaterThan(60);
  await expect(bossWarning).toBeVisible({ timeout: 8_000 });
  // Sample the health fill and the pulsing amber telegraph on the actual canvas.
  await expect
    .poll(
      () =>
        page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
          const ctx = canvas.getContext("2d");
          if (!ctx) return false;
          const fill = ctx.getImageData(150, 19, 1, 1).data;
          const rim = ctx.getImageData(150, 17, 1, 1).data;
          return (
            (fill[0] ?? 0) > 180 &&
            (fill[1] ?? 255) < 110 &&
            (rim[0] ?? 0) > 220 &&
            (rim[1] ?? 0) > 180
          );
        }),
      { timeout: 8000, intervals: [32] },
    )
    .toBe(true);

  await fightBossWithKeyboard(page, status, "destroying", 240);
  await expect(status).toHaveText("choosing");
  await expect(page.getByTestId("upgrades-count")).toHaveText("0");
  expect(
    await page.evaluate((key) => localStorage.getItem(key), storageKey),
  ).toBeNull();
  // Advance to Wave 6 and verify upgrade persists + held Space fires repeatedly.
  await expect(page.getByTestId("soundtrack")).toHaveJSProperty("paused", true);
  expect(
    await page
      .getByTestId("soundtrack")
      .evaluate((a: HTMLAudioElement) => a.playbackRate),
  ).toBeGreaterThan(1.09);
  await flyToModule(page, "ArrowLeft");
  await expect(page.getByTestId("soundtrack")).toHaveJSProperty(
    "playbackRate",
    0.97,
  );
  await expect(page.getByTestId("soundtrack")).toHaveJSProperty(
    "paused",
    false,
  );
  await expect(page.getByTestId("wave-number")).toHaveText("6 / 30");
  await expect(page.getByTestId("upgrades-count")).toHaveText("1");
  await expect(status).toHaveText("playing");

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

test("M2b: saves Wave 10 checkpoint, continues into Wave 11 with 3 lives, both upgrades, and 0 points after loss and reload", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const status = page.getByTestId("run-status");

  await page.clock.install(); // Step 1: Defeat Boss 10 (Twin Striker) cleanly and verify checkpoint persistence with both upgrades.
  await page.goto(
    "./?wave=10&weaponLevel=4&lives=3&score=1250&upgrades=1&autostart=1",
  );
  await installPlayerShotMultiplier(page, 24);
  await expect(page.getByTestId("wave-number")).toHaveText("10 / 30");
  await expect(page.getByTestId("lives")).toHaveText("3");
  await expect(page.getByTestId("score")).toHaveText("1250");
  await expect(page.getByTestId("upgrades-count")).toHaveText("1");
  await expect(page.getByTestId("boss-name")).toContainText("Twin Striker", {
    timeout: 8_000,
  });
  await fightBossWithKeyboard(page, status, "destroying", 260);
  await flyToModule(page, "ArrowRight");
  await expect(page.getByTestId("upgrades-count")).toHaveText("2");

  const rawSave = await page.evaluate(
    (key) => localStorage.getItem(key),
    storageKey,
  );
  expect(JSON.parse(rawSave ?? "{}")).toEqual({
    version: 1,
    completedBossWave: 10,
    weaponLevel: 4,
    nextWave: 11,
    upgrades: ["plasma-core-1", "thruster-boost-1"],
    campaignCompleted: false,
  });

  // Step 2: Enter Wave 11 with 1 life and nonzero score (keeping the real Wave 10 checkpoint) and lose the last life.
  await page.goto("./?wave=11&lives=1&score=1250&upgrades=2&autostart=1");
  await expect(page.getByTestId("wave-number")).toHaveText("11 / 30");
  await expect(page.getByTestId("lives")).toHaveText("1");
  await expect(page.getByTestId("score")).toHaveText("1250");
  await page.keyboard.down("ArrowUp");
  await expect(status).toHaveText("game-over", { timeout: 15_000 });
  await page.keyboard.up("ArrowUp");

  // Step 3: Continue from Game Over into Wave 11 with 3 lives, both upgrades, and 0 points.
  await expect(page.getByTestId("continue-button")).toBeVisible();
  await page.getByTestId("continue-button").click();
  await expect(status).toHaveText("playing");
  await expect(page.getByTestId("wave-number")).toHaveText("11 / 30");
  await expect(page.getByTestId("lives")).toHaveText("3");
  await expect(page.getByTestId("upgrades-count")).toHaveText("2");
  await expect(page.getByTestId("score")).toHaveText("0");

  // Step 4: Verify checkpoint prompt and identical restored state after full page reload.
  await page.goto("./");
  await expect(status).toHaveText("checkpoint-prompt");
  await expect(page.getByTestId("continue-button")).toBeVisible();
  await page.getByTestId("continue-button").click();

  await expect(status).toHaveText("playing");
  await expect(page.getByTestId("wave-number")).toHaveText("11 / 30");
  await expect(page.getByTestId("lives")).toHaveText("3");
  await expect(page.getByTestId("upgrades-count")).toHaveText("2");
  await expect(page.getByTestId("score")).toHaveText("0");
  expect(errors).toEqual([]);
});

test("M2b: hides Continue before wave 5 and recovers cleanly from corrupted localStorage", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.addInitScript((key) => {
    localStorage.setItem(key, "{invalid-json");
  }, storageKey);

  await page.goto("./");
  await startCampaign(page);
  await expect(page.getByTestId("storage-notice")).toBeVisible();
  await expect(page.getByTestId("storage-notice")).toContainText(/corrupted/i);
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await expect(page.getByTestId("continue-button")).toBeHidden();

  // Park in center lane to lose all 3 lives on Wave 1 and verify no unearned Continue appears.
  await page.keyboard.down("ArrowUp");
  await page.waitForTimeout(1400);
  await page.keyboard.up("ArrowUp");
  await expect(page.getByTestId("run-status")).toHaveText("game-over", {
    timeout: 22_000,
  });
  await expect(page.getByTestId("continue-button")).toBeHidden();
  await expect(page.getByTestId("retry-button")).toBeFocused();
  expect(errors).toEqual([]);
});

test("M2c: defeating Boss 6 on Wave 30 grants final reward, saves completion, and shows Victory without Wave 31", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const status = page.getByTestId("run-status");
  await page.clock.install();
  let won = false;

  for (let attempt = 0; attempt < 3 && !won; attempt++) {
    await page.goto("./?wave=30&weaponLevel=4&upgrades=5&autostart=1");
    await installPlayerShotMultiplier(page, 30);
    await expect(page.getByTestId("wave-number")).toHaveText("30 / 30");
    await expect(page.getByTestId("boss-name")).toContainText(
      "Eclipse Sovereign",
      { timeout: 8_000 },
    );
    await expect.poll(() => readBossHullPixels(page)).toBeGreaterThan(60);
    await fightBossWithKeyboard(page, status, "victory", 320);
    if ((await status.textContent()) === "destroying")
      await expect(status).toHaveText("victory");
    won = (await status.textContent()) === "victory";
  }

  expect(won).toBe(true);
  await expect(status).toHaveText("victory");
  await expect(page.getByTestId("run-outcome")).toHaveText("Victory");
  await expect(page.getByTestId("next-wave-button")).toBeHidden();
  await expect(page.getByTestId("continue-button")).toBeHidden();
  await expect(page.getByTestId("upgrades-count")).toHaveText("6");

  const rawSave = await page.evaluate(
    (key) => localStorage.getItem(key),
    storageKey,
  );
  expect(JSON.parse(rawSave ?? "{}")).toEqual({
    version: 1,
    completedBossWave: 30,
    weaponLevel: 4,
    nextWave: null,
    upgrades: [
      "plasma-core-1",
      "thruster-boost-1",
      "plasma-core-2",
      "aegis-capacitor",
      "plasma-core-3",
      "vanguard-emblem",
    ],
    campaignCompleted: true,
  });

  // Reloading after completion must NOT start Wave 31 or show a broken Continue prompt.
  await page.goto("./");
  await expect(page.getByTestId("wave-number")).toHaveText("1 / 30");
  await expect(page.getByTestId("run-status")).toHaveText("title");
  await expect(page.getByTestId("continue-button")).toBeHidden();
  expect(errors).toEqual([]);
});
