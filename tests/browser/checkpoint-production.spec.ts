import { expect, test } from "@playwright/test";

test("production ignores campaign fixtures and legacy checkpoints and opens title", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "space-shooter:checkpoint:v1",
      JSON.stringify({
        version: 1,
        completedBossWave: 5,
        nextWave: 6,
        upgrades: ["plasma-core-1"],
        campaignCompleted: false,
      }),
    );
    localStorage.setItem("space-shooter:high-score:v1", JSON.stringify(4200));
  });
  await page.goto("./?wave=84&lives=1&score=1250&autostart=1");
  await expect(page.getByTestId("run-status")).toHaveText("title");
  await expect(page.getByTestId("wave-number")).toHaveText("1 / 84");
  await expect(page.getByTestId("lives")).toHaveText("3");
  await expect(page.getByTestId("score")).toHaveText("0");
  expect(
    await page.evaluate(() =>
      localStorage.getItem("space-shooter:high-score:v1"),
    ),
  ).toBe("4200");
});
