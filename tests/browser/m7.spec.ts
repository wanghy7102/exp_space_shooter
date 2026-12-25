import { expect, test } from "@playwright/test";
import type { EventLoop } from "../../src/events/EventLoop";
import type { Events } from "../../src/events/types";

test.use({ baseURL: "http://127.0.0.1:4174" });

test("collects weapon and both specials, then loses weapons on damage", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("./?wave=21&weaponLevel=3&autostart=1");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await page.evaluate(async () => {
    const moduleUrl = "/src/events/EventLoop.ts";
    const { EventLoop } = (await import(moduleUrl)) as {
      EventLoop: { prototype: EventLoop<Events> };
    };
    const emit = EventLoop.prototype.emit;
    EventLoop.prototype.emit = function (
      this: EventLoop<Events>,
      event: Events[keyof Events],
    ) {
      emit.call(this, event);
      if (event.type !== "player:position") return;
      const root = document.documentElement;
      if (root.dataset.command === "drops") {
        delete root.dataset.command;
        for (const kind of ["weapon", "missile", "blast"] as const)
          emit.call(this, {
            type: "pickup:spawn",
            kind,
            x: event.x,
            y: event.y - 34,
          });
      }
      if (root.dataset.command === "hit") {
        delete root.dataset.command;
        emit.call(this, { type: "player:hit", source: "enemy-projectile" });
      }
    };
  });
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 300)),
  );
  const fire = async () => {
    await page.keyboard.press("Space");
    // Let the outer plasma rays separate from the wing missiles before sampling.
    await page.clock.runFor(160);
  };
  const colors = () =>
    page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error("Missing canvas");
      const data = ctx.getImageData(120, 395, 240, 112).data;
      const count = (red: number, green: number, blue: number) => {
        let bands = 0,
          previous = false;
        for (let x = 0; x < 240; x++) {
          let match = false;
          for (let y = 0; y < 112; y++) {
            const i = 4 * (y * 240 + x);
            if (
              data[i] === red &&
              data[i + 1] === green &&
              data[i + 2] === blue
            ) {
              match = true;
              break;
            }
          }
          if (match && !previous) bands++;
          previous = match;
        }
        return bands;
      };
      return {
        plasma: count(68, 202, 255),
        missiles: count(255, 152, 69),
        blast: count(255, 238, 255),
        basic: count(114, 235, 217),
      };
    });
  await fire();
  expect((await colors()).plasma).toBe(3);
  await page.evaluate(() => {
    document.documentElement.dataset.command = "drops";
  });
  await page.clock.runFor(450);
  await fire();
  expect(await colors()).toMatchObject({ plasma: 5, missiles: 2, blast: 1 });
  await page.evaluate(() => {
    document.documentElement.dataset.command = "hit";
  });
  await page.clock.runFor(450);
  await expect(page.getByTestId("lives")).toHaveText("2");
  await fire();
  expect(await colors()).toEqual({
    plasma: 0,
    missiles: 0,
    blast: 0,
    basic: 1,
  });
});
