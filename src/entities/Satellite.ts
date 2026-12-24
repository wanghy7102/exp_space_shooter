import { satelliteConfig, viewport } from "../config";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events, SatelliteSnapshot } from "../events/types";

/** One unstable satellite per scheduled encounter. The warning has no collision box. */
export class Satellite {
  private current?: SatelliteSnapshot;
  /** Track warning, descent and removal independently of wave objectives. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("wave:start", () => {
        this.current = undefined;
      }),
      loop.on("satellite:incoming", ({ x }) => {
        this.current = {
          x,
          y: satelliteConfig.entryY,
          // The spawn phase precedes the first decrement on this same tick.
          warningTicks: satelliteConfig.warningTicks + 1,
        };
      }),
      loop.on("move", () => this.advance()),
      loop.on("collectColliders", () => {
        if (!this.current || this.current.warningTicks > 0) return;
        const { x, y } = this.current;
        const { halfWidth, halfHeight } = satelliteConfig;
        loop.emit({
          type: "collider:satellite",
          box: { x, y, halfWidth, halfHeight },
        });
      }),
      loop.on("satellite:destroyed", () => {
        this.current = undefined;
      }),
      loop.on("render", () =>
        loop.emit({ type: "render:satellite", satellite: this.current }),
      ),
    ]);
  }
  /** Count the incoming tick as the first full warning frame. */
  private advance(): void {
    if (!this.current) return;
    const { x, y, warningTicks } = this.current;
    if (warningTicks > 0) {
      this.current = { x, y, warningTicks: warningTicks - 1 };
      return;
    }
    const nextY = y + satelliteConfig.speedPxPerTick;
    this.current =
      nextY > viewport.height + satelliteConfig.halfHeight
        ? undefined
        : { x, y: nextY, warningTicks: 0 };
  }
}
