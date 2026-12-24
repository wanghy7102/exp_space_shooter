import type { Page } from "@playwright/test";
/** Inspect a rendered region for a distinctive solid color. */
export async function marker(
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
