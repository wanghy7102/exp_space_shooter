import { describe, expect, it } from "vitest";
import { EventLoop } from "../../src/events/EventLoop";

type TestEventMap = {
  "phase:1": { type: "phase:1" };
  "phase:2": { type: "phase:2" };
  "reaction:a": { type: "reaction:a" };
  "reaction:b": { type: "reaction:b" };
  ping: { type: "ping" };
  pong: { type: "pong" };
};

describe("EventLoop", () => {
  it("drains reactions FIFO before popping the next queued phase", () => {
    const loop = new EventLoop<TestEventMap>();
    const order: string[] = [];
    loop.on("phase:1", () => {
      order.push("phase:1");
      loop.emit({ type: "reaction:a" });
    });
    loop.on("reaction:a", () => {
      order.push("reaction:a");
      loop.emit({ type: "reaction:b" });
    });
    loop.on("reaction:b", () => {
      order.push("reaction:b");
    });
    loop.on("phase:2", () => {
      order.push("phase:2");
    });

    loop.emitPhases({ type: "phase:1" }, { type: "phase:2" });
    expect(order).toEqual(["phase:1", "reaction:a", "reaction:b", "phase:2"]);
  });

  it("drops remaining queued phases when clearPhases is called while still draining reactions", () => {
    const loop = new EventLoop<TestEventMap>();
    const order: string[] = [];
    loop.on("phase:1", () => {
      order.push("phase:1");
      loop.clearPhases();
      loop.emit({ type: "reaction:a" });
    });
    loop.on("reaction:a", () => {
      order.push("reaction:a");
    });
    loop.on("phase:2", () => {
      order.push("phase:2");
    });

    loop.emitPhases({ type: "phase:1" }, { type: "phase:2" });
    expect(order).toEqual(["phase:1", "reaction:a"]);
  });

  it("skips a handler that was unsubscribed mid-dispatch", () => {
    const loop = new EventLoop<TestEventMap>();
    const called: string[] = [];
    let stopSecond: () => void = () => undefined;
    loop.on("ping", () => {
      called.push("first");
      stopSecond();
    });
    stopSecond = loop.on("ping", () => {
      called.push("second");
    });

    loop.emit({ type: "ping" });
    expect(called).toEqual(["first"]);
  });

  it("discards queued reactions and phases when a handler throws", () => {
    const loop = new EventLoop<TestEventMap>();
    const error = new Error("handler failed");
    const subsequentEvents: string[] = [];
    loop.on("phase:1", () => {
      loop.emit({ type: "reaction:a" });
      throw error;
    });
    loop.on("ping", () => loop.emit({ type: "pong" }));
    loop.observe(({ type }) => subsequentEvents.push(type));

    expect(() =>
      loop.emitPhases({ type: "phase:1" }, { type: "phase:2" }),
    ).toThrow(error);
    expect(subsequentEvents).toEqual([]);

    loop.emit({ type: "ping" });
    expect(subsequentEvents).toEqual(["ping", "pong"]);
  });

  it("trips the cycle guard on runaway event feedback loops", () => {
    const loop = new EventLoop<TestEventMap>();
    loop.on("ping", () => loop.emit({ type: "pong" }));
    loop.on("pong", () => loop.emit({ type: "ping" }));
    expect(() => loop.emit({ type: "ping" })).toThrow(/cycle guard/i);
  });
});
