import { expect, test } from "@playwright/test";
import { marker } from "./marker";
import { startCampaign } from "./navigation";

test.use({ baseURL: "http://127.0.0.1:4174" });
for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test(
    "launch, skip and fading guidance with " + reducedMotion,
    async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion });
      await page.clock.install();
      await page.goto("./");
      await startCampaign(page);
      await page.clock.pauseAt(
        new Date(await page.evaluate(() => Date.now() + 200)),
      );
      const track = page.getByTestId("soundtrack");
      const canvas = page.locator("canvas");
      await page.clock.runFor(800);
      await canvas.screenshot({ path: info.outputPath("launch.png") });
      expect(await marker(page, 0xecf8ff, [85, 156, 310, 70])).toBeGreaterThan(
        30,
      );
      const lights = await marker(page, 0xffb957, [0, 0, 480, 640]);
      if (reducedMotion === "reduce") expect(lights).toBe(0);
      else expect(lights).toBeGreaterThan(50);
      await expect(track).toHaveJSProperty("playbackRate", 0.92);
      await page.keyboard.press("Escape");
      await page.clock.runFor(2300);
      await expect(page.getByTestId("run-status")).toHaveText("paused");
      expect(await marker(page, 0xffb957, [0, 0, 480, 640])).toBe(lights);
      await page.keyboard.press("Escape");
      await page.clock.runFor(32);
      await page.keyboard.down("ArrowRight");
      await page.clock.runFor(180);
      await page.keyboard.up("ArrowRight");
      expect(await marker(page, 0xecf8ff, [85, 156, 310, 70])).toBe(0);
      expect(await marker(page, 0x72ebd9, [270, 520, 80, 80])).toBeGreaterThan(
        0,
      );
      expect(await marker(page, 0xecf8ff, [10, 430, 460, 45])).toBeGreaterThan(
        50,
      );
      await canvas.screenshot({ path: info.outputPath("hint.png") });
      await page.clock.runFor(3000);
      expect(await marker(page, 0xecf8ff, [10, 430, 460, 45])).toBe(0);
      await expect(track).toHaveJSProperty("paused", false);
      expect(
        await track.evaluate((a: HTMLAudioElement) => a.playbackRate),
      ).toBeGreaterThanOrEqual(1);
    },
  );
}

test("a cannon drop on the final kill keeps its prompt across a seamless boundary", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("./?wave=1&autostart=1");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 100)),
  );
  await page.evaluate(async () => {
    const url = "/src/events/EventLoop.ts";
    const { EventLoop } = (await import(
      url
    )) as typeof import("../../src/events/EventLoop");
    const prototype =
      EventLoop.prototype as import("../../src/events/EventLoop").EventLoop<
        import("../../src/events/types").Events
      >;
    const emit = prototype.emit;
    prototype.emit = function (event) {
      emit.call(this, event);
      if (event.type !== "advance") return;
      prototype.emit = emit;
      emit.call(this, { type: "pickup:spawn", kind: "weapon", x: 180, y: 120 });
      emit.call(this, { type: "wave:start", waveNumber: 2, seamless: true });
    };
  });
  await page.clock.runFor(50);
  await expect(page.getByTestId("wave-number")).toHaveText("2 / 84");
  expect(await marker(page, 0xecf8ff, [10, 430, 460, 45])).toBeGreaterThan(50);
});
