import { expect, test } from "@playwright/test";
import { marker } from "./marker";

test.use({
  baseURL: "http://127.0.0.1:4174",
  viewport: { width: 390, height: 844 },
});

test("renders overlapping Sector 5–6 formations cleanly in portrait without side advance arrows", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.clock.install();
  await page.goto("./?wave=66&autostart=1&weaponLevel=3");
  await expect(page.getByTestId("wave-number")).toHaveText("66 / 84");
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 200)),
  );
  // Advance past tick 210 so all four overlapping Wave 26 groups (including lower-left) spawn.
  await page.clock.runFor(4200);
  expect(await marker(page, 0xffbb36, [0, 45, 26, 26])).toBe(0);
  expect(await marker(page, 0xffbb36, [454, 45, 26, 26])).toBe(0);
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  expect(errors).toEqual([]);
});
