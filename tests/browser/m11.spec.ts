import { expect, test } from "@playwright/test";
import { installPlayerShotMultiplier } from "./bossAccel";
import { marker } from "./marker";

test.use({ baseURL: "http://127.0.0.1:4174" });

test("loads Sectors 2–6 cleanly with distinct backdrops and accelerates music on later bosses", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  const seenBackgrounds = new Set<string>();
  for (const wave of [10, 21, 34, 49, 66]) {
    await page.goto(`./?wave=${wave}&autostart=1`);
    await expect(page.getByTestId("wave-number")).toHaveText(`${wave} / 84`);
    await expect(page.getByTestId("run-status")).toHaveText("playing");
    const bg = await page.evaluate(() => document.body.style.backgroundImage);
    expect(bg).toContain("sector-");
    seenBackgrounds.add(bg);
  }
  expect(seenBackgrounds.size).toBe(5);

  // Verify Sector 3 boss (Wave 33) shifts the soundtrack above cruise speed.
  await page.clock.install();
  await page.goto("./?wave=33&autostart=1&weaponLevel=2");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 200)),
  );
  await page.keyboard.down("ArrowUp");
  await page.keyboard.up("ArrowUp");
  await expect
    .poll(
      async () => {
        await page.clock.runFor(500);
        return page.getByTestId("boss-hud").isVisible();
      },
      { intervals: [10], timeout: 15_000 },
    )
    .toBe(true);
  await page.clock.runFor(2500);
  const trackRate = await page
    .getByTestId("soundtrack")
    .evaluate((audio: HTMLAudioElement) => audio.playbackRate);
  expect(trackRate).toBeGreaterThan(1.09);
  expect(errors).toEqual([]);
});

test("switches backdrop from Sector 2 to Sector 3 automatically after boss defeat", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("./?wave=20&autostart=1&weaponLevel=4");
  await installPlayerShotMultiplier(page, 24);
  await expect(page.getByTestId("wave-number")).toHaveText("20 / 84");
  const initialBg = await page.evaluate(
    () => document.body.style.backgroundImage,
  );
  expect(initialBg).toContain("sector-2");

  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 200)),
  );
  await page.clock.runFor(7900);
  await page.keyboard.down("Space");
  await expect
    .poll(
      async () => {
        await page.clock.runFor(150);
        return page.getByTestId("run-status").textContent();
      },
      { intervals: [10], timeout: 15_000 },
    )
    .toBe("destroying");
  await page.keyboard.up("Space");
  await expect
    .poll(
      async () => {
        await page.clock.runFor(250);
        return page.getByTestId("wave-number").textContent();
      },
      { intervals: [10], timeout: 15_000 },
    )
    .toBe("21 / 84");
  const nextBg = await page.evaluate(() => document.body.style.backgroundImage);
  expect(nextBg).toContain("sector-3");
  await expect(page.getByTestId("life-award")).toBeVisible();
});

test("warns and activates the Sector 4 armored fuel-barge", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("./?wave=34&autostart=1&weaponLevel=3");
  await expect(page.getByTestId("wave-number")).toHaveText("34 / 84");
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 150)),
  );
  await expect
    .poll(
      async () => {
        await page.clock.runFor(50);
        return marker(page, 0xffb347);
      },
      { intervals: [10], timeout: 8_000 },
    )
    .toBeGreaterThan(12);
  // Wait for warning to finish and armored fuel-barge core to appear.
  await page.clock.runFor(1200);
  expect(await marker(page, 0xff5c33)).toBeGreaterThan(10);
});
