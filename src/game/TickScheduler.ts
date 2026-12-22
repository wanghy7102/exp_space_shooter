import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events } from "../events/types";

/**
 * Expand each fixed tick into ordered combat phases and stop scheduling
 * immediately once the run ends.
 */
export function scheduleTicks(loop: EventLoop<Events>): Unsubscribe {
  let active = true;

  return combineUnsubscribes([
    loop.on("run:ended", () => {
      active = false;
      // Drop remaining phases in this tick (for example, evaluateOutcome after a fatal hit).
      loop.clearPhases();
    }),
    loop.on("advance", () => {
      if (!active) return;
      loop.emitPhases(
        { type: "spawn" },
        { type: "move" },
        { type: "collectColliders" },
        { type: "resolveCollisions" },
        { type: "evaluateOutcome" },
      );
    }),
  ]);
}
