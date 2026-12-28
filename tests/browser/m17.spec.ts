import { expect, test } from "@playwright/test";

test.use({ baseURL: "http://127.0.0.1:4174" });

test("M17: stages empty sky -> shadow -> approach -> boss telegraph and freezes on pause", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.clock.install();
  await page.goto("./?wave=9&autostart=1");
  await expect(page.getByTestId("wave-number")).toHaveText("9 / 84");
  await expect(page.getByTestId("run-status")).toHaveText("playing");

  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 200)),
  );
  // 0–4 s (empty sky + rumble): no boss HUD yet.
  await page.clock.runFor(3500);
  await expect(page.getByTestId("boss-hud")).toBeHidden();

  // Pause during rumble/shadow and verify boss stays unspawned.
  await page.keyboard.press("p");
  await page.clock.runFor(4000);
  await expect(page.getByTestId("run-status")).toHaveText("paused");
  await expect(page.getByTestId("boss-hud")).toBeHidden();
  await page.keyboard.press("p");

  // Finish shadow -> approach -> combat telegraph (telegraph window is ~8000–8750 ms).
  await page.clock.runFor(3200);
  await expect(page.getByTestId("boss-hud")).toBeVisible();
  await expect(page.getByTestId("boss-name")).toContainText("Iron Sentinel");
  // Include the initial 200 ms before pauseAt when targeting mid-warning.
  await page.clock.runFor(1450);
  await expect(page.getByTestId("boss-warning")).toBeVisible();
  await page.clock.resume();
  expect(errors).toEqual([]);
});
