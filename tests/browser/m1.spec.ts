import { expect, test, type Page } from "@playwright/test";
import { startCampaign } from "./navigation";

/** Read the pixel centroid of the cyan player ship (hull color 0x72ebd9) from the canvas. */
async function readPlayerBounds(page: Page) {
  return page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const { width, height } = canvas;
    const data = ctx.getImageData(0, 0, width, height).data;
    let minX = width;
    let maxX = -1;
    let minY = height;
    let maxY = -1;
    let count = 0;

    // Scan bottom-up? No, scan full canvas for hull color 0x72ebd9 (114, 235, 217).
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
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          count++;
        }
      }
    }

    if (count === 0) return null;
    return {
      minX,
      maxX,
      minY,
      maxY,
      centerX: (minX + maxX) / 2,
      centerY: (minY + maxY) / 2,
      count,
    };
  });
}

/** Count distinct vertical bands of cyan pixels representing player shots above the ship. */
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

/** Hold a key briefly to move in Chromium and release cleanly. */
async function holdKey(page: Page, key: string, durationMs: number) {
  await page.keyboard.down(key);
  await page.waitForTimeout(durationMs);
  await page.keyboard.up(key);
}

test("steers with WASD and arrows and clamps at all four edges", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("./");
  await startCampaign(page);
  const canvas = page.locator("canvas");
  const status = page.getByTestId("run-status");
  await expect(canvas).toBeVisible();
  await expect.poll(() => readPlayerBounds(page)).not.toBeNull();

  // Move with WASD in all four directions.
  const start = await readPlayerBounds(page);
  await holdKey(page, "KeyA", 200);
  const afterLeft = await readPlayerBounds(page);
  expect(afterLeft!.centerX).toBeLessThan(start!.centerX - 15);

  await holdKey(page, "KeyW", 200);
  const afterUp = await readPlayerBounds(page);
  expect(afterUp!.centerY).toBeLessThan(afterLeft!.centerY - 15);

  await holdKey(page, "KeyD", 200);
  const afterRight = await readPlayerBounds(page);
  expect(afterRight!.centerX).toBeGreaterThan(afterUp!.centerX + 15);

  await holdKey(page, "KeyS", 200);
  const afterDown = await readPlayerBounds(page);
  expect(afterDown!.centerY).toBeGreaterThan(afterRight!.centerY + 15);

  // Clamp against all four edges using Arrow keys.
  await holdKey(page, "ArrowLeft", 1100);
  const leftEdge = await readPlayerBounds(page);
  expect(leftEdge!.minX).toBeLessThanOrEqual(4);

  await holdKey(page, "ArrowRight", 2100);
  const rightEdge = await readPlayerBounds(page);
  expect(rightEdge!.maxX).toBeGreaterThanOrEqual(475);

  await holdKey(page, "ArrowUp", 2600);
  const topEdge = await readPlayerBounds(page);
  expect(topEdge!.minY).toBeLessThanOrEqual(4);

  await holdKey(page, "ArrowDown", 2600);
  const bottomEdge = await readPlayerBounds(page);
  expect(bottomEdge!.maxY).toBeGreaterThanOrEqual(635);

  await expect(status).toHaveText("playing");
  expect(errors).toEqual([]);
});

test("fires repeatedly while held and clears held keys on blur", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.clock.install();
  await page.goto("./");
  await startCampaign(page);
  const canvas = page.locator("canvas");
  const status = page.getByTestId("run-status");
  await expect(canvas).toBeVisible();
  await expect.poll(() => readPlayerBounds(page)).not.toBeNull();

  // Freeze real time so screenshot latency cannot add firing ticks.
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 500)),
  );
  // Skip launch with a complete tap between ticks, then measure the combat hull.
  await page.keyboard.press("ArrowDown");
  await page.clock.runFor(40);
  const fireStart = await readPlayerBounds(page);

  // Two shots should separate before the third is due.
  await page.keyboard.down("Space");
  await page.clock.runFor(270);
  const bandsWhileHeld = await countCyanBandsAbove(page, fireStart!.minY - 6);
  expect(bandsWhileHeld).toBe(2);
  await page.keyboard.up("Space");

  // Releasing and pressing Space again fires a third distinct shot.
  await page.clock.runFor(100);
  await page.keyboard.down("Space");
  await page.clock.runFor(120);
  const bandsAfterSecondPress = await countCyanBandsAbove(
    page,
    fireStart!.minY - 6,
  );
  await page.keyboard.up("Space");
  expect(bandsAfterSecondPress).toBe(3);

  await page.clock.resume();
  // Blur clears held movement keys so the ship stops moving.
  await page.keyboard.down("ArrowLeft");
  await page.waitForTimeout(120);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  const afterBlur = await readPlayerBounds(page);
  await page.waitForTimeout(250);
  const settled = await readPlayerBounds(page);
  await page.keyboard.up("ArrowLeft");
  await expect(status).toHaveText("paused");
  await page.keyboard.press("p");
  expect(Math.abs(settled!.centerX - afterBlur!.centerX)).toBeLessThanOrEqual(
    6,
  );

  await expect(status).toHaveText("playing");
  expect(errors).toEqual([]);
});

/** Shoot down the two fixed gunner lanes, then let surviving enemies leave. */
async function dodgeAndClearWave(
  page: Page,
  waveNumber: ReturnType<Page["getByTestId"]>,
) {
  await expect.poll(() => readPlayerBounds(page)).not.toBeNull();
  // The first gunner spawns at x=240. Start shooting before it enters.
  await page.clock.runFor(1750);
  for (let tap = 0; tap < 7; tap++) {
    if ((await waveNumber.textContent()) !== "1 / 84") return;
    await page.keyboard.press("Space");
    await page.clock.runFor(220);
  }

  // Move into the second gunner's x=120 lane before its first aimed shot.
  await page.keyboard.down("ArrowLeft");
  await page.clock.runFor(500);
  await page.keyboard.up("ArrowLeft");
  for (let tap = 0; tap < 10; tap++) {
    if ((await waveNumber.textContent()) !== "1 / 84") return;
    await page.keyboard.press("Space");
    await page.clock.runFor(200);
  }
}

test("clears wave 1 seamlessly into wave 2 and restarts cleanly twice", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.clock.install();
  await page.goto("./");
  await startCampaign(page);
  const status = page.getByTestId("run-status");
  const waveNumber = page.getByTestId("wave-number");
  const lives = page.getByTestId("lives");
  const remaining = page.getByTestId("enemies-remaining");
  const overlay = page.getByTestId("run-overlay");
  const waveBanner = page.getByTestId("wave-banner");

  for (let attempt = 1; attempt <= 2; attempt++) {
    await expect(status).toHaveText("playing");
    await expect(waveNumber).toHaveText("1 / 84");
    await expect(lives).toHaveText("3");
    await expect(remaining).toHaveText("6");
    await expect(overlay).toBeHidden();

    // Sweep smoothly with manual Space taps until Wave 1 transitions seamlessly to Wave 2.
    // Control the duration of steering so slow browser round trips cannot overshoot the gunner.
    await page.clock.pauseAt(
      new Date(await page.evaluate(() => Date.now() + 500)),
    );
    // Anchor the gunner script to combat time, regardless of launch progress.
    await page.keyboard.press("ArrowDown");
    await page.clock.runFor(500);
    await dodgeAndClearWave(page, waveNumber);
    await page.clock.resume();

    await expect(waveNumber).toHaveText("2 / 84", { timeout: 6_000 });
    await expect(status).toHaveText("playing");
    await expect(overlay).toBeHidden();
    await expect(waveBanner).toHaveCount(0);
    await expect(waveNumber).toBeHidden();

    // Pause, return to title, and start a fresh Wave 1 run while holding a movement key.
    await page.keyboard.down("ArrowLeft");
    await page.keyboard.press("p");
    await expect(status).toHaveText("paused");
    await page.keyboard.press("t");
    await expect(status).toHaveText("title");
    await startCampaign(page);
    await expect(status).toHaveText("playing");
    await expect(waveNumber).toHaveText("1 / 84");
    await expect(lives).toHaveText("3");
    await expect(remaining).toHaveText("6");
    await expect.poll(() => readPlayerBounds(page)).not.toBeNull();
    // Finish launch before measuring the hull and keep pixels stable between reads.
    await page.clock.pauseAt(
      new Date(await page.evaluate(() => Date.now() + 500)),
    );
    await page.keyboard.press("ArrowDown");
    await page.clock.runFor(40);
    const afterRetry = await readPlayerBounds(page);
    if (!afterRetry) throw new Error("Missing player after restart");
    expect(afterRetry.minY).toBeGreaterThan(520);
    expect(await countCyanBandsAbove(page, afterRetry.minY - 6)).toBe(0);
    await page.clock.runFor(200);
    const hull = await readPlayerBounds(page);
    if (!hull) throw new Error("Missing player after held movement");
    await page.keyboard.up("ArrowLeft");
    expect(Math.abs(hull.centerX - afterRetry.centerX)).toBeLessThanOrEqual(6);

    // Keep the whole tap between ticks, then advance exactly 160 ms.
    await page.keyboard.press("Space");
    await page.clock.runFor(160);
    expect(await countCyanBandsAbove(page, hull.minY - 6)).toBe(1);
    await page.clock.resume();
  }
  expect(errors).toEqual([]);
});

test("reaches game over on three hits and retries cleanly twice", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("./");
  await startCampaign(page);
  const status = page.getByTestId("run-status");
  const lives = page.getByTestId("lives");
  const remaining = page.getByTestId("enemies-remaining");
  const shield = page.getByTestId("shield-status");
  const overlay = page.getByTestId("run-overlay");

  for (let attempt = 1; attempt <= 2; attempt++) {
    await expect(status).toHaveText("playing");
    await expect(lives).toHaveText("3");
    await expect(remaining).toHaveText("6");
    await expect(shield).toHaveText("VULNERABLE");

    // Park directly under the center shooter lane (x=240) to absorb enemy fire / contact.
    await holdKey(page, "ArrowUp", 1400);
    await expect(shield).toHaveText("SHIELD", { timeout: 10_000 });
    await expect(status).toHaveText("game-over", { timeout: 18_000 });
    await expect(lives).toHaveText("0");
    await expect(overlay).toBeVisible();
    await expect(page.getByTestId("run-outcome")).toHaveText("Game Over");

    // Verify button-free Game Over screen and fresh Enter restart.
    await expect(page.getByTestId("final-score")).toBeVisible();
    await expect(page.getByTestId("high-score")).toBeVisible();
    await expect(page.getByTestId("restart-prompt")).toHaveText(
      "PRESS ENTER OR CLICK TO RESTART",
    );
    await expect(page.getByTestId("overlay-actions")).toBeHidden();
    await expect(page.getByTestId("overlay-controls")).toBeHidden();
    await expect(page.locator("#playfield")).toBeFocused();
    await page.keyboard.press("Space");
    await expect(status).toHaveText("game-over");
    await page.keyboard.press("KeyR");
    await expect(status).toHaveText("game-over");
    await page.keyboard.press("Enter");
    await expect(status).toHaveText("playing");
    await expect(lives).toHaveText("3");
    await expect(remaining).toHaveText("6");
    await expect(shield).toHaveText("VULNERABLE");
    await expect(overlay).toBeHidden();
  }
  expect(errors).toEqual([]);
});
