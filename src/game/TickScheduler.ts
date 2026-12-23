import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events } from "../events/types";

/**
 * Expand each fixed tick into ordered combat phases, pause immediately when a
 * wave or run ends, and resume when the next wave starts.
 */
export function scheduleTicks(
  loop: EventLoop<Events>,
  initiallyActive = true,
): Unsubscribe {
  let active = initiallyActive;

  return combineUnsubscribes([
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
      loop.emitPhases(
        { type: "spawn" },
        { type: "move" },
        { type: "collectColliders" },
        { type: "resolveCollisions" },
        { type: "evaluateOutcome" },
        { type: "finalizeOutcome" },
      );
    }),
  ]);
}
