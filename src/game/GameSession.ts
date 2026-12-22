import { simulationConfig } from "../config";
import type { EventLoop } from "../events/EventLoop";
import type { Events } from "../events/types";

/**
 * Drive fixed 60 Hz simulation ticks from variable frame deltas, then trigger
 * snapshot emission (`render`) and atomic drawing (`present`).
 */
export class GameSession {
  private tickCredit = 0;

  /** Bind the frame clock to the session's event router. */
  constructor(private readonly loop: EventLoop<Events>) {}

  /** Accumulate thousandths of ticks to avoid repeatedly subtracting fractional milliseconds. */
  frame(deltaMs: number): void {
    // Ignore non-finite or non-positive frame deltas so tickCredit cannot become poisoned.
    if (Number.isFinite(deltaMs) && deltaMs > 0) {
      const clampedMs = Math.min(deltaMs, simulationConfig.maxCatchUpMs);
      this.tickCredit += clampedMs * simulationConfig.ticksPerSecond;
      while (this.tickCredit >= simulationConfig.millisecondsPerSecond) {
        this.tickCredit -= simulationConfig.millisecondsPerSecond;
        this.loop.emit({ type: "advance" });
      }
    }
    this.loop.emitPhases({ type: "render" }, { type: "present" });
  }
}
