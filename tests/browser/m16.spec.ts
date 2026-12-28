import { expect, test } from "@playwright/test";

test.use({ baseURL: "http://127.0.0.1:4174" });

const highScoreKey = "space-shooter:high-score:v1";

test("M16: shows zero focusable controls on Game Over, ignores held/other keys, and persists local best across reload", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./?wave=1&lives=1&score=3200&autostart=1");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await page.keyboard.down("ArrowUp");
  await page.keyboard.down("Enter"); // Held across transition must NOT auto-restart.
  await expect(page.getByTestId("run-status")).toHaveText("game-over", {
    timeout: 15_000,
  });
  await page.keyboard.up("ArrowUp");

  // Confirm identical button-free layout with zero visible focusable actions.
  const visibleButtons = await page
    .locator('[data-testid="run-overlay"] button:visible')
    .count();
  expect(visibleButtons).toBe(0);
  await expect(page.locator(".leaderboard li strong")).toHaveText(["3200"]);
  await expect(page.getByTestId("final-score")).toHaveText("Score: 3200");
  await expect(page.getByTestId("high-score")).toHaveText("New Best: 3200");
  await expect(page.getByTestId("restart-prompt")).toHaveText(
    "PRESS ENTER OR CLICK TO RESTART",
  );
  await expect(page.locator("#playfield")).toBeFocused();

  // Secondary clicks, Space, R, or repeated Enter cannot restart.
  await page.getByTestId("run-overlay").click({ button: "right" });
  await page.keyboard.press("Space");
  await page.keyboard.press("KeyR");
  await expect(page.getByTestId("run-status")).toHaveText("game-over");

  // Releasing Enter and pressing freshly starts a new run from Wave 1.
  await page.keyboard.up("Enter");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await expect(page.getByTestId("wave-number")).toHaveText("1 / 84");
  await expect(page.getByTestId("lives")).toHaveText("3");
  await expect(page.getByTestId("score")).toHaveText("0");

  // Confirm local high score persists across reload and lower score preserves it.
  await page.reload();
  const persisted = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "0"),
    highScoreKey,
  );
  expect(persisted).toBe(3200);

  await page.goto("./?wave=1&lives=1&score=500&autostart=1");
  await page.keyboard.down("ArrowUp");
  await expect(page.getByTestId("run-status")).toHaveText("game-over", {
    timeout: 15_000,
  });
  await page.keyboard.up("ArrowUp");
  await expect(page.getByTestId("final-score")).toHaveText("Score: 500");
  await expect(page.getByTestId("high-score")).toHaveText("Best: 3200");
  expect(errors).toEqual([]);
});

test("M16: retains high score in memory during blocked storage", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => {
      throw new Error("blocked");
    };
    Storage.prototype.setItem = () => {
      throw new Error("blocked");
    };
  });
  await page.goto("./?wave=1&lives=1&score=1900&autostart=1");
  await page.keyboard.down("ArrowUp");
  await expect(page.getByTestId("run-status")).toHaveText("game-over", {
    timeout: 15_000,
  });
  await page.keyboard.up("ArrowUp");
  await expect(page.getByTestId("high-score")).toHaveText("New Best: 1900");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await expect(page.getByTestId("score")).toHaveText("0");
});
