import { expect, it } from "vitest";
import { EventLoop } from "../../src/events/EventLoop";
import type { Events } from "../../src/events/types";
import { GameSession } from "../../src/game/GameSession";
import { scheduleTicks } from "../../src/game/TickScheduler";

/** Compare simulated ticks independently of frame frequency. */
function countMoves(frames: number[]) {
  const loop = new EventLoop<Events>();
  const session = new GameSession(loop);
  scheduleTicks(loop);
  let moves = 0;
  loop.on("move", () => moves++);
  for (const duration of frames) session.frame(duration);
  return moves;
}
it("advances six times in 100 ms across frame partitions", () => {
  expect(countMoves([100])).toBe(6);
  expect(countMoves(Array(6).fill(100 / 6))).toBe(6);
  expect(countMoves([15, 35, 50])).toBe(6);
});
it("bounds catch-up after suspension", () =>
  expect(countMoves([5000])).toBe(6));

it("ignores non-finite and negative frame deltas without poisoning tick credit", () =>
  expect(countMoves([Number.NaN, -50, 100])).toBe(6));
