import { expect, test } from "@playwright/test";
import { installPlayerShotMultiplier } from "./bossAccel";

test.use({
  baseURL: "http://127.0.0.1:4174",
  viewport: { width: 390, height: 844 },
  reducedMotion: "reduce",
});

test("silences the track during boss destruction, awards an extra life, and advances automatically", async ({
  page,
}, testInfo) => {
  await page.clock.install();
  await page.goto("./?wave=20&autostart=1&weaponLevel=4");
  await installPlayerShotMultiplier(page, 24);
  const status = page.getByTestId("run-status");
  await expect(status).toHaveText("playing");
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 200)),
  );
  await page.clock.runFor(6200);
  await page.keyboard.down("Space");
  await expect
    .poll(
      async () => {
        await page.clock.runFor(250);
        return page.getByTestId("boss-warning").isVisible();
      },
      { intervals: [10], timeout: 10_000 },
    )
    .toBe(true);
  await page
    .locator("canvas")
    .screenshot({ path: testInfo.outputPath("arrival.png") });
  await expect
    .poll(
      async () => {
        await page.clock.runFor(150);
        return status.textContent();
      },
      { intervals: [5], timeout: 15000 },
    )
    .toBe("destroying");
  await page.keyboard.up("Space");
  await page.clock.runFor(900);
  await page
    .locator("canvas")
    .screenshot({ path: testInfo.outputPath("bursts.png") });
  await expect(page.getByTestId("soundtrack")).toHaveJSProperty("paused", true);
  await page.clock.runFor(3500);
  await expect(status).toHaveText("playing");
  await expect(page.getByTestId("wave-number")).toHaveText("21 / 84");
  await expect(page.getByTestId("lives")).toHaveText("4");
  await expect(page.getByTestId("life-award")).toBeVisible();
  await page.clock.resume();
});
