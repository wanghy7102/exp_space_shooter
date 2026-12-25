import { expect, test } from "@playwright/test";

test.use({
  baseURL: "http://127.0.0.1:4174",
  viewport: { width: 390, height: 844 },
  reducedMotion: "reduce",
});

test("M15: verifies late-sector portrait readability, pause freeze, and reduced motion", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.install();

  await page.goto("./?wave=26&weaponLevel=3&autostart=1");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await expect(page.getByTestId("wave-number")).toHaveText("26 / 30");

  const fitsPortrait = await page.locator("canvas").evaluate((canvas) => {
    const rect = canvas.getBoundingClientRect();
    return rect.left >= -1 && rect.right <= window.innerWidth + 1;
  });
  expect(fitsPortrait).toBe(true);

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
  await expect(
    page.getByRole("button", { name: "Reduce motion" }),
  ).toHaveAttribute("aria-pressed", "true");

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

  // Reloading always opens the title screen.
  await page.goto("./");
  await expect(page.getByTestId("run-status")).toHaveText("title");
  expect(errors).toEqual([]);
});
