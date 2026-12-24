import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events } from "../events/types";
import { simulationConfig } from "../config";

export const launchTicks = 2 * simulationConfig.ticksPerSecond;

/**
 * Expand each fixed tick into ordered combat phases, pause immediately when a
 * wave or run ends, and resume when the next wave starts.
 */
export function scheduleTicks(
  loop: EventLoop<Events>,
  initiallyActive = true,
  launch = false,
): Unsubscribe {
  let active = initiallyActive;
  let elapsed = launch ? 0 : launchTicks;
  // The first flight command also controls the ship on the next combat tick.
  const skip = () => {
    if (active) elapsed = launchTicks;
  };

  return combineUnsubscribes([
    loop.on("input:fire", skip),
    loop.on("input:move", ({ x, y }) => {
      if (x || y) skip();
    }),
    loop.on("render", () =>
      loop.emit({ type: "render:launch", progress: elapsed / launchTicks }),
    ),
    loop.on("run:pauseChanged", ({ paused }) => {
      active = !paused;
      if (paused) loop.clearPhases();
    }),
    loop.on("run:ended", () => {
      active = false;
      // Drop remaining phases in this tick (for example, evaluateOutcome after a fatal hit).
      loop.clearPhases();
    }),
    loop.on("wave:start", () => {
      active = true;
    }),
    loop.on("advance", () => {
      if (!active) return;
      if (elapsed < launchTicks) {
        elapsed++;
        return;
      }
      combatTick(loop);
    }),
  ]);
}
/** Queue each combat phase only after launch has released control. */
function combatTick(loop: EventLoop<Events>) {
  loop.emitPhases(
    { type: "spawn" },
    { type: "move" },
    { type: "collectColliders" },
    { type: "resolveCollisions" },
    { type: "evaluateOutcome" },
    { type: "finalizeOutcome" },
  );
}
