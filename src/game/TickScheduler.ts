import type { EventLoop } from "../events/EventLoop";
import type { Events } from "../events/types";
/** Extend this ordered list as the approved simulation grows. */
export function scheduleTicks(loop: EventLoop<Events>) {
  return loop.on("advance", () => loop.emitPhases({ type: "move" }));
}
