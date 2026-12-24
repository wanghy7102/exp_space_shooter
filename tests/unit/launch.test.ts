import { expect, it } from "vitest";
import { EventLoop } from "../../src/events/EventLoop";
import type { Events } from "../../src/events/types";
import { scheduleTicks, launchTicks } from "../../src/game/TickScheduler";
import { Player } from "../../src/entities/Player";

/** Count actual combat phases and shots during the opening sequence. */
function opening() {
  const loop = new EventLoop<Events>();
  scheduleTicks(loop, true, true);
  new Player().connect(loop);
  const counts = { moves: 0, shots: 0 };
  loop.on("move", () => counts.moves++);
  loop.on("projectile:spawn", () => counts.shots++);
  const advance = (ticks: number) => {
    for (let i = 0; i < ticks; i++) loop.emit({ type: "advance" });
  };
  return { loop, counts, advance };
}
it("holds combat until launch completes and freezes during pause", () => {
  const { loop, counts, advance } = opening();
  advance(launchTicks - 1);
  loop.emit({ type: "run:pauseChanged", paused: true });
  advance(launchTicks);
  loop.emit({ type: "run:pauseChanged", paused: false });
  loop.emit({ type: "input:move", x: 0, y: 0 });
  advance(1);
  expect(counts.moves).toBe(0);
  advance(1);
  expect(counts.moves).toBe(1);
});
it("keeps a tap used to skip and fires exactly once", () => {
  const { loop, counts, advance } = opening();
  loop.emit({ type: "input:fire" });
  loop.emit({ type: "input:releaseFire" });
  advance(15);
  expect(counts).toEqual({ moves: 15, shots: 1 });
});
