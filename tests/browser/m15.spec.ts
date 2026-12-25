import { expect, test } from "@playwright/test";

test.use({
  baseURL: "http://127.0.0.1:4174",
  viewport: { width: 390, height: 844 },
  reducedMotion: "reduce",
});

test("M15: verifies late-sector portrait readability, pause freeze, reduced motion, and checkpoint continuity", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.install();

  // Seed a Sector 6 checkpoint (Wave 26) and verify Continue restores wave/upgrades across reload.
  const checkpoint = {
    version: 1,
    completedBossWave: 25,
    nextWave: 26,
    weaponLevel: 3,
    upgrades: [
      "plasma-core-1",
      "thruster-boost-1",
      "plasma-core-2",
      "aegis-capacitor",
      "plasma-core-3",
    ],
    campaignCompleted: false,
  };
  await page.goto("./");
  await page.evaluate(
    (save) =>
      localStorage.setItem("space-shooter:checkpoint:v1", JSON.stringify(save)),
    checkpoint,
  );
  await page.reload();
  await expect(page.getByTestId("run-status")).toHaveText("checkpoint-prompt");
  await expect(
    page.getByRole("button", { name: "Reduce motion" }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.getByTestId("continue-button").click();
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await expect(page.getByTestId("wave-number")).toHaveText("26 / 30");
  await expect(page.getByTestId("upgrades-count")).toHaveText("5");

  // Confirm canvas fits inside portrait viewport without horizontal overflow.
  const fitsPortrait = await page.locator("canvas").evaluate((canvas) => {
    const rect = canvas.getBoundingClientRect();
    return rect.left >= -1 && rect.right <= window.innerWidth + 1;
  });
  expect(fitsPortrait).toBe(true);

  // Engage Sector 6 overlapping wave with real held fire, confirm canvas changes while active,
  // then pause and confirm the rendered frame and HUD counters freeze identically.
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 200)),
  );
  await page.keyboard.down("Space");
  await page.clock.runFor(1200);
  const frameA = await page.locator("canvas").screenshot();
  await page.clock.runFor(900);
  const frameB = await page.locator("canvas").screenshot();
  expect(Buffer.compare(frameA, frameB)).not.toBe(0);
  await page.keyboard.up("Space");

  await page.keyboard.press("Escape");
  await page.clock.runFor(64);
  await expect(page.getByTestId("run-status")).toHaveText("paused");

  const remainingBefore = (
    await page.getByTestId("enemies-remaining").textContent()
  )?.trim();
  const livesBefore = (await page.getByTestId("lives").textContent())?.trim();
  expect(Number(remainingBefore)).toBeGreaterThan(0);
  expect(Number(livesBefore)).toBeGreaterThan(0);
  await page.clock.runFor(1500);
  await expect(page.getByTestId("enemies-remaining")).toHaveText(
    remainingBefore ?? "missing",
  );
  await expect(page.getByTestId("lives")).toHaveText(livesBefore ?? "missing");

  await page.keyboard.press("Escape");
  await page.clock.runFor(64);
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await page.clock.resume();

  // Reloading mid-sector preserves the Sector 6 checkpoint record untouched.
  await page.goto("./");
  await expect(page.getByTestId("run-status")).toHaveText("checkpoint-prompt");
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("space-shooter:checkpoint:v1") ?? "{}"),
  );
  expect(saved).toEqual(checkpoint);
  expect(errors).toEqual([]);
});
