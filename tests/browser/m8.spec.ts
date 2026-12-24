import { expect, test, type Page } from "@playwright/test";

test.use({ baseURL: "http://127.0.0.1:4174" });

/** Inspect the relay's distinctive amber outline or orange reactor in the rendered lane. */
async function marker(
  page: Page,
  color: number,
  area: [number, number, number, number] = [173, 112, 44, 200],
) {
  return page.locator("canvas").evaluate(
    (canvas: HTMLCanvasElement, { rgb, area }) => {
      const pixels = canvas.getContext("2d")?.getImageData(...area).data;
      if (!pixels) return 0;
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (
          pixels[i] === rgb >> 16 &&
          pixels[i + 1] === ((rgb >> 8) & 255) &&
          pixels[i + 2] === (rgb & 255)
        )
          count++;
      }
      return count;
    },
    { rgb: color, area },
  );
}

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test(
    "warns, freezes, and lets a single shot destroy the satellite and nearby formation with " +
      reducedMotion,
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion });
      await page.clock.install();
      await page.goto("./?wave=2&autostart=1");
      await expect(page.getByTestId("wave-number")).toHaveText("2 / 30");
      await page.clock.pauseAt(
        new Date(await page.evaluate(() => Date.now() + 100)),
      );
      await page.keyboard.down("ArrowLeft");
      await page.clock.runFor(185);
      await page.keyboard.up("ArrowLeft");
      await expect
        .poll(
          async () => {
            await page.clock.runFor(48);
            return marker(page, 0xffbb36);
          },
          { intervals: [10] },
        )
        .toBeGreaterThan(12);
      expect(await marker(page, 0xff5019)).toBe(0);
      await page.keyboard.press("Escape");
      await page.clock.runFor(1500);
      await expect(page.getByTestId("run-status")).toHaveText("paused");
      expect(await marker(page, 0xff5019)).toBe(0);
      await page.keyboard.press("Escape");
      await expect
        .poll(
          async () => {
            await page.clock.runFor(48);
            return marker(page, 0xff5019);
          },
          { intervals: [10] },
        )
        .toBeGreaterThan(10);
      await page.keyboard.press("Space");
      await page.clock.runFor(700);
      await expect(page.getByTestId("enemies-remaining")).toHaveText("4");
      await expect(page.getByTestId("score")).toHaveText("600");
      await expect(page.getByTestId("lives")).toHaveText("3");
      expect(await marker(page, 0xff5019)).toBe(0);
      // Left warning precedes the diagonal file even with reduced motion.
      await page.clock.runFor(800);
      expect(await marker(page, 0xffbb36, [0, 45, 26, 26])).toBeGreaterThan(12);
      await page.clock.runFor(1400);
      expect(await marker(page, 0xffbb36, [0, 45, 26, 26])).toBe(0);
    },
  );
}
