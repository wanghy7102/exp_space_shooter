import { expect, test } from "@playwright/test";
import { startCampaign } from "./navigation";

test("uses the keyboard to pause, resume, return to title and start again", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await startCampaign(page);
  const status = page.getByTestId("run-status");
  const motion = page.locator("#motion-toggle");
  await page.keyboard.down("ArrowRight");
  await page.keyboard.down("Space");
  await page.keyboard.press("p");
  await expect(status).toHaveText("paused");
  await expect(page.getByTestId("overlay-controls")).toBeHidden();
  await expect(page.getByTestId("run-detail")).toHaveText(
    "PRESS P OR CLICK TO RESUME",
  );
  await expect(motion).toHaveText("Full motion");
  await expect(page.getByRole("button")).toHaveCount(0);
  await page.keyboard.up("Space");
  await page.keyboard.up("ArrowRight");
  const remaining = await page.getByTestId("enemies-remaining").textContent();
  const lives = await page.getByTestId("lives").textContent();
  await page.waitForTimeout(1300);
  await expect(page.getByTestId("enemies-remaining")).toHaveText(
    remaining ?? "",
  );
  await expect(page.getByTestId("lives")).toHaveText(lives ?? "");

  await page.keyboard.press("Space");
  await expect(status).toHaveText("paused");
  await page.keyboard.press("p");
  await expect(status).toHaveText("playing");
  await expect(page.locator("#playfield")).toBeFocused();
  await page.keyboard.up("ArrowRight");

  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(status).toHaveText("paused");
  await page.keyboard.press("t");
  await expect(status).toHaveText("title");
  await startCampaign(page);
  await page.keyboard.press("p");
  await page.keyboard.press("r");
  await expect(motion).toHaveText("Reduce motion");
  await page.reload();
  await startCampaign(page);
  await page.keyboard.press("p");
  await expect(motion).toHaveText("Reduce motion");
  await page.keyboard.press("p");
  await expect(page.getByTestId("wave-number")).toHaveText("1 / 84");
});

test("ignores legacy checkpoint saves on launch and opens straight to title", async ({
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
  });
  await page.goto("./");
  await expect(page.getByTestId("run-status")).toHaveText("title");
  await expect(page.getByTestId("restart-prompt")).toHaveText(
    "PRESS ENTER OR CLICK TO START",
  );
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await expect(page.getByTestId("wave-number")).toHaveText("1 / 84");
});

test("standalone fullscreen keeps Enter and P available", async ({ page }) => {
  await page.goto("./");
  const status = page.getByTestId("run-status");
  await expect(status).toHaveText("title");
  await page.evaluate(() => document.documentElement.requestFullscreen());
  await page.keyboard.press("Enter");
  await expect(status).toHaveText("playing");
  await page.mouse.move(400, 300);
  await page.mouse.down();
  await page.keyboard.press("p");
  await expect(status).toHaveText("paused");
  await page.mouse.up();
  await expect(status).toHaveText("paused");
  await page.keyboard.press("p");
  await expect(status).toHaveText("playing");
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await page.evaluate(() => document.exitFullscreen());
  await page.keyboard.press("Escape");
  await expect(status).toHaveText("playing");
});
