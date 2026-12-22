import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events, RunOutcome, RunStatus } from "../events/types";

/**
 * Own the terminal outcome of a run so only the first outcome (`game-over` or
 * `wave-clear`) takes effect. Because `player:defeated` drains during
 * `resolveCollisions` before `evaluateOutcome`, fatal hits beat simultaneous clears.
 */
export class RunState {
  private status: RunStatus = "playing";

  /** Subscribe to defeat, wave clear, and render events. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("player:defeated", () => this.finish(loop, "game-over")),
      loop.on("wave:cleared", () => this.finish(loop, "wave-clear")),
      loop.on("render", () =>
        loop.emit({ type: "render:run", status: this.status }),
      ),
    ]);
  }

  /** Lock in the first run outcome and broadcast `run:ended`. */
  private finish(loop: EventLoop<Events>, outcome: RunOutcome): void {
    if (this.status !== "playing") return;
    this.status = outcome;
    loop.emit({ type: "run:ended", outcome });
  }
}
