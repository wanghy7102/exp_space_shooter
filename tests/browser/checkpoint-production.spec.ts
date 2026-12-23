import { expect, test } from "@playwright/test";

test("production ignores campaign fixtures and honors the saved checkpoint", async ({
  page,
}) => {
  const fixtureUrl = "./?wave=30&lives=1&score=1250&upgrades=5&autostart=1";
  await page.goto(fixtureUrl);
  await expect(page.getByTestId("run-status")).toHaveText("title");
  await expect(page.getByTestId("wave-number")).toHaveText("1 / 30");
  await expect(page.getByTestId("lives")).toHaveText("3");
  await expect(page.getByTestId("score")).toHaveText("0");
  await expect(page.getByTestId("upgrades-count")).toHaveText("0");

  const storageKey = "space-shooter:checkpoint:v1";
  const checkpoint = JSON.stringify({
    version: 1,
    completedBossWave: 5,
    nextWave: 6,
    upgrades: ["plasma-core-1"],
    campaignCompleted: false,
  });
  await page.evaluate(({ key, record }) => localStorage.setItem(key, record), {
    key: storageKey,
    record: checkpoint,
  });
  await page.reload();
  await expect(page.getByTestId("run-status")).toHaveText("checkpoint-prompt");
  await page.getByTestId("continue-button").click();
  await expect(page.getByTestId("wave-number")).toHaveText("6 / 30");
  await expect(page.getByTestId("upgrades-count")).toHaveText("1");
  expect(
    await page.evaluate((key) => localStorage.getItem(key), storageKey),
  ).toBe(checkpoint);
});
