import { viewport } from "../config";
import { combineUnsubscribes, type EventLoop } from "../events/EventLoop";
import type { Events } from "../events/types";
const pixelsPerTick = 1;
export class Marker {
  private x = 0;
  /** Wrap at the right edge and expose a position only when rendering. */
  connect(loop: EventLoop<Events>) {
    return combineUnsubscribes([
      loop.on("move", () => {
        this.x = (this.x + pixelsPerTick) % viewport.width;
      }),
      loop.on("render", () => loop.emit({ type: "marker", x: this.x })),
    ]);
  }
}
