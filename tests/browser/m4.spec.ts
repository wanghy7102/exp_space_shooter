import { expect, test } from "@playwright/test";
import { startCampaign } from "./navigation";

test("uses the keyboard to pause, resume, return to title and start again", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await startCampaign(page);
  const status = page.getByTestId("run-status");
  const resume = page.getByRole("button", { name: "Resume", exact: true });

  await page.keyboard.down("ArrowRight");
  await page.keyboard.down("Space");
  await page.keyboard.press("Escape");
  await expect(status).toHaveText("paused");
  await expect(
    page.getByRole("button", { name: "Reduce motion" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(resume).toBeFocused();
  await page.keyboard.down("Space");
  await page.keyboard.up("Space");
  await expect(status).toHaveText("paused");
  const remaining = await page.getByTestId("enemies-remaining").textContent();
  const lives = await page.getByTestId("lives").textContent();
  await page.waitForTimeout(1300);
  await expect(page.getByTestId("enemies-remaining")).toHaveText(
    remaining ?? "",
  );
  await expect(page.getByTestId("lives")).toHaveText(lives ?? "");

  await page.keyboard.down("Space");
  await expect(status).toHaveText("paused");
  await page.keyboard.up("Space");
  await expect(status).toHaveText("playing");
  await expect(page.locator("#playfield")).toBeFocused();
  await page.keyboard.up("ArrowRight");

  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(status).toHaveText("paused");
  await expect(resume).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Return to Title" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(status).toHaveText("title");
  await startCampaign(page);
  await page.keyboard.press("Escape");
  const motion = page.getByRole("button", { name: "Reduce motion" });
  await motion.click();
  await expect(motion).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await startCampaign(page);
  await page.keyboard.press("Escape");
  await expect(motion).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Escape");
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
    "PRESS ENTER TO START",
  );
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await expect(page.getByTestId("wave-number")).toHaveText("1 / 84");
});
