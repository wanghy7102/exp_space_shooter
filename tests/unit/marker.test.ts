import { expect, it } from "vitest";
import { viewport } from "../../src/config";
import { Marker } from "../../src/entities/Marker";
import { EventLoop } from "../../src/events/EventLoop";
import type { Events } from "../../src/events/types";

it("wraps from the final pixel to the left edge", () => {
  const loop = new EventLoop<Events>();
  new Marker().connect(loop);
  const positions: number[] = [];
  loop.on("marker", ({ x }) => positions.push(x));
  for (let i = 0; i < viewport.width - 1; i++) loop.emit({ type: "move" });
  loop.emitPhases({ type: "render" });
  loop.emit({ type: "move" });
  loop.emitPhases({ type: "render" });
  expect(positions).toEqual([viewport.width - 1, 0]);
});
