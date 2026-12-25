import { expect, test } from "@playwright/test";
import { installPlayerShotMultiplier } from "./bossAccel";
import { marker } from "./marker";

test.use({
  baseURL: "http://127.0.0.1:4174",
  viewport: { width: 390, height: 844 },
  reducedMotion: "reduce",
});
test("shows three distinct choices, silences the track and preserves a prior save on interruption", async ({
  page,
}, testInfo) => {
  const key = "space-shooter:checkpoint:v1";
  const previous = {
    version: 1,
    completedBossWave: 5,
    nextWave: 6,
    upgrades: ["plasma-core-1"],
    campaignCompleted: false,
  };
  await page.clock.install();
  await page.goto("./?wave=10&autostart=1&weaponLevel=4&upgrades=1");
  await installPlayerShotMultiplier(page, 24);
  const status = page.getByTestId("run-status");
  await expect(status).toHaveText("playing");
  await page.evaluate(
    ({ key, previous }) => localStorage.setItem(key, JSON.stringify(previous)),
    { key, previous },
  );
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 200)),
  );
  await page.keyboard.down("Space");
  await expect
    .poll(
      async () => {
        await page.clock.runFor(100);
        return page.getByTestId("boss-warning").isVisible();
      },
      { intervals: [10] },
    )
    .toBe(true);
  await expect(page.getByTestId("boss-warning")).toBeVisible();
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
  await page.clock.runFor(750);
  await page
    .locator("canvas")
    .screenshot({ path: testInfo.outputPath("bursts.png") });
  await expect(page.getByTestId("soundtrack")).toHaveJSProperty("paused", true);
  await page.clock.runFor(1500);
  await expect(status).toHaveText("choosing");
  await page
    .locator("canvas")
    .screenshot({ path: testInfo.outputPath("choices.png") });
  for (const [x, color] of [
    [96, 0xffad56],
    [240, 0x5ae6fc],
    [384, 0xb99aff],
  ] as const)
    expect(await marker(page, color, [x - 22, 318, 44, 44])).toBeGreaterThan(
      60,
    );
  expect(await marker(page, 0xecf8ff, [40, 220, 400, 40])).toBeGreaterThan(20);
  await page.clock.resume();
  await page.goto("./");
  await expect(status).toHaveText("checkpoint-prompt");
  await page.getByTestId("continue-button").click();
  await expect(page.getByTestId("wave-number")).toHaveText("6 / 30");
  expect(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? "{}"),
      key,
    ),
  ).toEqual(previous);
});
