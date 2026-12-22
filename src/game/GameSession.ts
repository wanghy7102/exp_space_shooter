import type { EventLoop } from "../events/EventLoop";
import type { Events } from "../events/types";
const ticksPerSecond = 60;
const millisecondsPerSecond = 1000;
const maxCatchUpMs = 100;

export class GameSession {
  private tickCredit = 0;
  /** Bind the frame clock to the session's event router. */
  constructor(private readonly loop: EventLoop<Events>) {}
  /** Accumulate thousandths of ticks to avoid repeatedly subtracting fractional milliseconds. */
  frame(deltaMs: number) {
    this.tickCredit += Math.min(deltaMs, maxCatchUpMs) * ticksPerSecond;
    while (this.tickCredit >= millisecondsPerSecond) {
      this.tickCredit -= millisecondsPerSecond;
      this.loop.emit({ type: "advance" });
    }
    this.loop.emitPhases({ type: "render" });
  }
}
