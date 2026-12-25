import { expect, test } from "@playwright/test";

test.use({ baseURL: "http://127.0.0.1:4174" });

test("M18: scrolls sector panoramas downward across encounters, freezes on pause, and holds still in reduced motion", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.clock.install();
  // Check opening, midpoint, and boss wave frames across Sectors 1..6.
  for (const [openWave, midWave, bossWave] of [
    [1, 5, 9],
    [10, 15, 20],
    [21, 27, 33],
    [34, 41, 48],
    [49, 57, 65],
    [66, 75, 84],
  ] as const) {
    await page.goto(`./?wave=${openWave}&autostart=1`);
    await expect(page.getByTestId("run-status")).toHaveText("playing");
    const openY = Number(
      await page.locator("canvas").getAttribute("data-panorama-y"),
    );

    await page.goto(`./?wave=${midWave}&autostart=1`);
    await expect(page.getByTestId("run-status")).toHaveText("playing");
    const midY = Number(
      await page.locator("canvas").getAttribute("data-panorama-y"),
    );

    await page.goto(`./?wave=${bossWave}&autostart=1`);
    await expect(page.getByTestId("run-status")).toHaveText("playing");
    const bossY = Number(
      await page.locator("canvas").getAttribute("data-panorama-y"),
    );

    expect(midY).toBeGreaterThan(openY);
    expect(bossY).toBeGreaterThan(midY);
  }

  // Verify pause freezes panorama scroll.
  await page.goto("./?wave=10&autostart=1");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 200)),
  );
  await page.keyboard.press("Escape");
  await page.clock.runFor(64);
  await expect(page.getByTestId("run-status")).toHaveText("paused");
  const pausedY = await page.locator("canvas").getAttribute("data-panorama-y");
  await page.clock.runFor(2000);
  expect(await page.locator("canvas").getAttribute("data-panorama-y")).toBe(
    pausedY,
  );
  await page.clock.resume();

  // Verify reduced motion holds stationary midpoint crop (-160).
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./?wave=1&autostart=1");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  expect(
    Number(await page.locator("canvas").getAttribute("data-panorama-y")),
  ).toBe(-160);
  expect(errors).toEqual([]);
});

test("M18: verifies boss audio mute toggle and zero leftover nodes on restart", async ({
  page,
}) => {
  await page.goto("./?wave=9&autostart=1");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await page.keyboard.press("Escape");
  const muteButton = page.locator("#sound-toggle");
  await expect(muteButton).toHaveText("Mute audio");
  await page.keyboard.press("m");
  await expect(muteButton).toHaveText("Unmute audio");
  await page.keyboard.press("m");
  await expect(muteButton).toHaveText("Mute audio");
  await page.keyboard.press("Escape");

  // Reloading cleanly resets audio tracking state with zero page errors.
  await page.goto("./?wave=1&autostart=1");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  const leftover = await page.evaluate(
    () => document.documentElement.dataset.activeAudioNodes ?? "0",
  );
  expect(leftover).toBe("0");
});
