import { expect, type Page } from "@playwright/test";

/** Start a new campaign with the button-free keyboard prompt. */
export async function startCampaign(page: Page): Promise<void> {
  await expect(page.getByTestId("restart-prompt")).toHaveText(
    "PRESS ENTER OR CLICK TO START",
  );
  await expect(page.getByRole("button")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
}
