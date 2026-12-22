import { expect, test, type Page } from "@playwright/test";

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
  readonly threatX: number | null;
}

/** Read player, boss, and closest incoming shot X coordinates directly from the rendered canvas. */
async function readBattleRadar(page: Page): Promise<RadarState> {
  return page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return { playerX: null, bossX: null, threatX: null };
    const { width, height } = canvas;
    const data = ctx.getImageData(0, 0, width, height).data;

    let playerSum = 0;
    let playerCount = 0;
    let bossSum = 0;
    let bossCount = 0;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const r = data[i] ?? 0;
        const g = data[i + 1] ?? 0;
        const b = data[i + 2] ?? 0;
        if (
          y >= 460 &&
          Math.abs(r - 0x72) <= 20 &&
          Math.abs(g - 0xeb) <= 20 &&
          Math.abs(b - 0xd9) <= 20
        ) {
          playerSum += x;
          playerCount += 1;
        } else if (
          y <= 220 &&
          Math.abs(r - 0xd9) <= 20 &&
          Math.abs(g - 0x3b) <= 20 &&
          Math.abs(b - 0x60) <= 20
        ) {
          bossSum += x;
          bossCount += 1;
        }
      }
    }

    const playerX = playerCount > 0 ? playerSum / playerCount : null;
    const bossX = bossCount > 0 ? bossSum / bossCount : null;
    let threatX: number | null = null;
    let bestThreatY = -1;

    if (playerX !== null) {
      for (let y = 260; y < 595; y++) {
        for (let x = 0; x < width; x++) {
          if (Math.abs(x - playerX) > 66) continue;
          const i = (y * width + x) * 4;
          const r = data[i] ?? 0;
          const g = data[i + 1] ?? 0;
          const b = data[i + 2] ?? 0;
          if (
            Math.abs(r - 0xff) <= 18 &&
            Math.abs(g - 0x5c) <= 18 &&
            Math.abs(b - 0x7a) <= 18 &&
            y >= bestThreatY
          ) {
            bestThreatY = y;
            threatX = x;
          }
        }
      }
    }

    return { playerX, bossX, threatX };
  });
}

/**
 * Drive the player ship with real keyboard input using rendered canvas pixels:
 * dodge nearby enemy shots first, otherwise align under the boss and fire manually.
 * Always stops before pressing Space if the run status leaves `"playing"`.
 */
async function fightBossWithKeyboard(
  page: Page,
  status: ReturnType<Page["getByTestId"]>,
  expected: string,
  maxSteps = 220,
) {
  let heldKey: "ArrowLeft" | "ArrowRight" | null = null;
  const setMove = async (next: "ArrowLeft" | "ArrowRight" | null) => {
    if (heldKey === next) return;
    if (heldKey) await page.keyboard.up(heldKey);
    heldKey = next;
    if (heldKey) await page.keyboard.down(heldKey);
  };

  try {
    for (let step = 0; step < maxSteps; step++) {
      const current = await status.textContent();
      if (current === expected || current !== "playing") return;

      const radar = await readBattleRadar(page);
      let desired: "ArrowLeft" | "ArrowRight" | null = null;
      let shouldFire = false;

      if (radar.playerX !== null && radar.threatX !== null) {
        if (radar.playerX > 410) desired = "ArrowLeft";
        else if (radar.playerX < 70) desired = "ArrowRight";
        else
          desired = radar.threatX >= radar.playerX ? "ArrowLeft" : "ArrowRight";
        shouldFire =
          radar.bossX !== null && Math.abs(radar.bossX - radar.playerX) <= 52;
      } else if (radar.playerX !== null && radar.bossX !== null) {
        const diff = radar.bossX - radar.playerX;
        if (diff > 20) desired = "ArrowRight";
        else if (diff < -20) desired = "ArrowLeft";
        shouldFire = Math.abs(diff) <= 50;
      } else {
        shouldFire = step % 2 === 0;
      }

      await setMove(desired);
      if (shouldFire && (await status.textContent()) === "playing") {
        await page.keyboard.press("Space");
      }
      await page.waitForTimeout(45);
    }
  } finally {
    await setMove(null);
  }
}

test("M2a: fights Boss 1 with HP bar & warning, enters Wave 6 upgraded, and keeps held Space single-shot", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./?wave=5&autostart=1");
  const status = page.getByTestId("run-status");
  const bossHud = page.getByTestId("boss-hud");
  const bossName = page.getByTestId("boss-name");
  const bossWarning = page.getByTestId("boss-warning");

  await expect(page.getByTestId("wave-number")).toHaveText("5 / 30");
  await expect(bossHud).toBeVisible({ timeout: 8_000 });
  await expect(bossName).toContainText("Iron Sentinel");
  await expect(bossWarning).toBeVisible({ timeout: 8_000 });

  await fightBossWithKeyboard(page, status, "wave-clear", 240);
  await expect(status).toHaveText("wave-clear", { timeout: 10_000 });
  await expect(page.getByTestId("upgrades-count")).toHaveText("1");
  await expect(page.getByTestId("bonus-breakdown")).toBeVisible();

  // Advance to Wave 6 and verify upgrade persists + held Space fires strictly 1 shot.
  await page.getByTestId("next-wave-button").click();
  await expect(page.getByTestId("wave-number")).toHaveText("6 / 30");
  await expect(page.getByTestId("upgrades-count")).toHaveText("1");
  await expect(status).toHaveText("playing");

  const topY = await readPlayerTopY(page);
  expect(topY).not.toBeNull();
  await page.keyboard.down("Space");
  await page.waitForTimeout(260);
  const shotsWhileHeld = await countCyanBandsAbove(page, (topY ?? 540) - 6);
  await page.keyboard.up("Space");
  expect(shotsWhileHeld).toBe(1);
  expect(errors).toEqual([]);
});

test("M2b: saves Wave 10 checkpoint, continues into Wave 11 with 3 lives, both upgrades, and 0 points after loss and reload", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const status = page.getByTestId("run-status");
  let cleared = false;

  for (let attempt = 0; attempt < 3 && !cleared; attempt++) {
    await page.goto("./?wave=10&lives=1&score=1250&upgrades=1&autostart=1");
    await expect(page.getByTestId("wave-number")).toHaveText("10 / 30");
    await expect(page.getByTestId("lives")).toHaveText("1");
    await expect(page.getByTestId("score")).toHaveText("1250");
    await expect(page.getByTestId("upgrades-count")).toHaveText("1");
    await expect(page.getByTestId("boss-name")).toContainText("Twin Striker", {
      timeout: 8_000,
    });
    await fightBossWithKeyboard(page, status, "wave-clear", 260);
    cleared = (await status.textContent()) === "wave-clear";
  }
  expect(cleared).toBe(true);
  await expect(page.getByTestId("upgrades-count")).toHaveText("2");

  const rawSave = await page.evaluate(
    (key) => localStorage.getItem(key),
    storageKey,
  );
  expect(JSON.parse(rawSave ?? "{}")).toEqual({
    version: 1,
    completedBossWave: 10,
    nextWave: 11,
    upgrades: ["plasma-core-1", "thruster-boost-1"],
    campaignCompleted: false,
  });

  // Advance into Wave 11 with 1 life left and take a hit to reach Game Over.
  await page.getByTestId("next-wave-button").click();
  await expect(page.getByTestId("wave-number")).toHaveText("11 / 30");
  await page.keyboard.down("ArrowUp");
  await expect(status).toHaveText("game-over", { timeout: 15_000 });
  await page.keyboard.up("ArrowUp");

  // Continue from Game Over into Wave 11 with 3 lives, both upgrades, and 0 points.
  await expect(page.getByTestId("continue-button")).toBeVisible();
  await page.getByTestId("continue-button").click();
  await expect(status).toHaveText("playing");
  await expect(page.getByTestId("wave-number")).toHaveText("11 / 30");
  await expect(page.getByTestId("lives")).toHaveText("3");
  await expect(page.getByTestId("upgrades-count")).toHaveText("2");
  await expect(page.getByTestId("score")).toHaveText("0");

  // Verify checkpoint prompt and identical restored state after full page reload.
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
  let won = false;

  for (let attempt = 0; attempt < 3 && !won; attempt++) {
    await page.goto("./?wave=30&upgrades=5&autostart=1");
    await expect(page.getByTestId("wave-number")).toHaveText("30 / 30");
    await expect(page.getByTestId("boss-name")).toContainText(
      "Eclipse Sovereign",
      { timeout: 8_000 },
    );
    await fightBossWithKeyboard(page, status, "victory", 320);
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
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await expect(page.getByTestId("continue-button")).toBeHidden();
  expect(errors).toEqual([]);
});
