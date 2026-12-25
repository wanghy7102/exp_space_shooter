import { describe, expect, it } from "vitest";
import { EventLoop } from "../../src/events/EventLoop";
import type { Events } from "../../src/events/types";
import { KeyboardAdapter } from "../../src/input/KeyboardAdapter";

interface FakeKeyEvent {
  readonly code: string;
  readonly repeat?: boolean;
  readonly target?: object;
  preventDefault(): void;
}

/** Minimal EventTarget stub so KeyboardAdapter runs headlessly without jsdom. */
function createFakeWindow() {
  const target = new EventTarget();
  const dispatchKey = (
    type: "keydown" | "keyup",
    code: string,
    repeat = false,
    eventTarget?: object,
  ) => {
    let prevented = false;
    const event = Object.assign(new Event(type), {
      code,
      repeat,
      preventDefault: () => {
        prevented = true;
      },
    }) as Event & FakeKeyEvent;
    if (eventTarget !== undefined) {
      Object.defineProperty(event, "target", { value: eventTarget });
    }
    target.dispatchEvent(event);
    return prevented;
  };
  return {
    window: target as unknown as Window,
    keyDown: (code: string, repeat = false, eventTarget?: object) =>
      dispatchKey("keydown", code, repeat, eventTarget),
    keyUp: (code: string) => dispatchKey("keyup", code),
    blur: () => target.dispatchEvent(new Event("blur")),
  };
}

describe("KeyboardAdapter", () => {
  it("cancels opposing directions, keeps mixed keys active on partial release, and clears on blur", () => {
    const loop = new EventLoop<Events>();
    const fake = createFakeWindow();
    const moves: { x: number; y: number }[] = [];
    loop.on("input:move", ({ x, y }) => moves.push({ x, y }));

    const stop = new KeyboardAdapter().connect(
      loop,
      () => undefined,
      fake.window,
    );
    fake.keyDown("KeyA");
    fake.keyDown("ArrowLeft");
    fake.keyDown("KeyD");
    fake.keyUp("KeyD");
    fake.keyUp("KeyA");
    fake.blur();
    stop();

    fake.keyDown("KeyW");
    expect(moves).toEqual([
      { x: -1, y: 0 },
      { x: 0, y: 0 },
      { x: -1, y: 0 },
      { x: 0, y: 0 },
    ]);
  });

  it("fires exactly once per Space press and ignores repeats", () => {
    const loop = new EventLoop<Events>();
    const fake = createFakeWindow();
    let fires = 0;
    loop.on("input:fire", () => {
      fires += 1;
    });

    const stop = new KeyboardAdapter().connect(
      loop,
      () => undefined,
      fake.window,
    );
    expect(fake.keyDown("Space")).toBe(true);
    fake.keyDown("Space", true);
    fake.keyDown("Space", false);
    fake.keyUp("Space");
    fake.keyDown("Space");
    stop();

    expect(fires).toBe(2);
  });

  it("requires a fresh Enter keydown to restart after run:ended and ignores R, Space, repeats, and held Enter", () => {
    const loop = new EventLoop<Events>();
    const fake = createFakeWindow();
    let restarts = 0;
    const moves: { x: number; y: number }[] = [];
    loop.on("input:move", ({ x, y }) => moves.push({ x, y }));

    const stop = new KeyboardAdapter().connect(
      loop,
      () => {
        restarts += 1;
      },
      fake.window,
    );

    fake.keyDown("ArrowRight");
    fake.keyDown("Enter"); // Held across transition!
    loop.emit({ type: "run:ended", outcome: "game-over" });

    // Ignored inputs on result screen.
    fake.keyDown("Enter", true);
    fake.keyDown("KeyR");
    fake.keyDown("Space");
    fake.keyDown("ArrowLeft");
    expect(restarts).toBe(0);

    // Releasing and pressing Enter freshly restarts exactly once.
    fake.keyUp("Enter");
    fake.keyDown("Enter");
    fake.keyDown("Enter", true);
    fake.keyDown("Enter");
    stop();

    expect(moves).toEqual([
      { x: 1, y: 0 },
      { x: 0, y: 0 },
    ]);
    expect(restarts).toBe(1);
  });

  it("supports initiallyEnded startup, lets Space activate focused buttons, and resumes on wave:start", () => {
    const loop = new EventLoop<Events>();
    const fake = createFakeWindow();
    let restarts = 0;
    let fires = 0;
    loop.on("input:fire", () => {
      fires += 1;
    });

    const stop = new KeyboardAdapter().connect(
      loop,
      () => {
        restarts += 1;
      },
      fake.window,
      true,
    );

    expect(fake.keyDown("Space", false, { tagName: "BUTTON" })).toBe(false);
    expect(fires).toBe(0);
    expect(restarts).toBe(0);

    fake.keyDown("Space");
    expect(fires).toBe(0);

    loop.emit({ type: "wave:start", waveNumber: 2 });
    fake.keyDown("Space");
    expect(fires).toBe(1);
    stop();
  });
});
