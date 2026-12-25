import type { Page } from "@playwright/test";
import type { EventLoop } from "../../src/events/EventLoop";
import type { Events } from "../../src/events/types";

type GameEvent = Events[keyof Events];

/**
 * Amplify only real player-fired shots in browser fixtures so M2/M9 endurance
 * boss tests still exercise real keyboard steering, projectile collisions,
 * phase shields, and telegraphs without 75s+ of virtual clock IPC loops.
 * Unaccelerated M14 boss endurance is verified in `tests/unit/m14.test.ts`.
 */
export async function installPlayerShotMultiplier(
  page: Page,
  multiplier: number,
): Promise<void> {
  await page.evaluate(async (factor) => {
    const moduleUrl = "/src/events/EventLoop.ts";
    const { EventLoop } = (await import(moduleUrl)) as {
      EventLoop: { prototype: EventLoop<Events> };
    };
    const emit = EventLoop.prototype.emit;
    EventLoop.prototype.emit = function (
      this: EventLoop<Events>,
      event: GameEvent,
    ) {
      if (event.type === "projectile:spawn" && event.owner === "player") {
        emit.call(this, {
          ...event,
          damage: Math.max(1, event.damage ?? 1) * factor,
          spreadRay: false,
        });
        return;
      }
      emit.call(this, event);
    };
  }, multiplier);
}
