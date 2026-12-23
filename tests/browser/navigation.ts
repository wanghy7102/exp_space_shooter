import { expect, type Page } from "@playwright/test";

/** Start a new campaign using the title's default keyboard focus. */
export async function startCampaign(page: Page): Promise<void> {
  const start = page.getByRole("button", { name: "New Campaign", exact: true });
  await expect(start).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
}
