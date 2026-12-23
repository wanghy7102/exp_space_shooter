import { expect, test } from "@playwright/test";
import { startCampaign } from "./navigation";

test("uses the keyboard to pause, resume, return to title and start again", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await expect(
    page.getByRole("button", { name: "Reduce motion" }),
  ).toHaveAttribute("aria-pressed", "true");
  await startCampaign(page);
  const status = page.getByTestId("run-status");
  const resume = page.getByRole("button", { name: "Resume", exact: true });

  await page.keyboard.down("ArrowRight");
  await page.keyboard.down("Space");
  await page.keyboard.press("Escape");
  await expect(status).toHaveText("paused");
  await expect(resume).toBeFocused();
  await page.keyboard.down("Space"); // Chromium dispatches a repeat for this held key.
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
  const motion = page.getByRole("button", { name: "Reduce motion" });
  await motion.click();
  await expect(motion).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(motion).toHaveAttribute("aria-pressed", "false");
  await startCampaign(page);
  await expect(page.getByTestId("wave-number")).toHaveText("1 / 30");
});

test("keeps the checkpoint when starting a new campaign is canceled", async ({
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
  const status = page.getByTestId("run-status");
  await expect(status).toHaveText("checkpoint-prompt");
  await expect(
    page.getByRole("button", { name: "Continue Wave 6" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "New Campaign" }),
  ).toBeFocused();
  const dismissed = page.waitForEvent("dialog").then(async (dialog) => {
    expect(dialog.message()).toContain("replace your saved checkpoint");
    await dialog.dismiss();
  });
  await page.keyboard.press("Enter");
  await dismissed;
  await expect(status).toHaveText("checkpoint-prompt");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  await expect(status).toHaveText("playing");
  await expect(page.getByTestId("wave-number")).toHaveText("6 / 30");
  await expect(page.getByTestId("upgrades-count")).toHaveText("1");
});
