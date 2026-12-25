import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { AxisInput, Events } from "../events/types";

const upCodes = new Set(["KeyW", "ArrowUp"]);
const downCodes = new Set(["KeyS", "ArrowDown"]);
const leftCodes = new Set(["KeyA", "ArrowLeft"]);
const rightCodes = new Set(["KeyD", "ArrowRight"]);
const preventedCodes = new Set([
  "Space",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
]);

/** Return true if a keyboard event code maps to any movement direction. */
function isMovementCode(code: string): boolean {
  return (
    upCodes.has(code) ||
    downCodes.has(code) ||
    leftCodes.has(code) ||
    rightCodes.has(code)
  );
}

/** Return true if any code in `group` is currently held down. */
function isAnyHeld(
  heldCodes: ReadonlySet<string>,
  group: ReadonlySet<string>,
): boolean {
  for (const code of group) {
    if (heldCodes.has(code)) return true;
  }
  return false;
}

/** Convert held movement keys into a clamped axis tuple in `[-1, 0, 1]`. */
function computeAxes(heldCodes: ReadonlySet<string>): {
  readonly x: AxisInput;
  readonly y: AxisInput;
} {
  const x = (Number(isAnyHeld(heldCodes, rightCodes)) -
    Number(isAnyHeld(heldCodes, leftCodes))) as AxisInput;
  const y = (Number(isAnyHeld(heldCodes, downCodes)) -
    Number(isAnyHeld(heldCodes, upCodes))) as AxisInput;
  return { x, y };
}

interface KeyboardState {
  readonly heldCodes: Set<string>;
  fireHeld: boolean;
  enterHeld: boolean;
  awaitingEnter: boolean;
  paused: boolean;
  lastX: AxisInput;
  lastY: AxisInput;
}

/** Return true when the event target is a native button element (browser-safe). */
function isButtonTarget(target: EventTarget | null): boolean {
  if (
    typeof HTMLButtonElement !== "undefined" &&
    target instanceof HTMLButtonElement
  ) {
    return true;
  }
  return (
    target !== null &&
    typeof target === "object" &&
    "tagName" in target &&
    (target as { readonly tagName?: unknown }).tagName === "BUTTON"
  );
}

/** Emit a movement command only when the combined directional axis changes. */
function syncAxes(loop: EventLoop<Events>, state: KeyboardState): void {
  const next = computeAxes(state.heldCodes);
  if (next.x === state.lastX && next.y === state.lastY) return;
  state.lastX = next.x;
  state.lastY = next.y;
  loop.emit({ type: "input:move", x: next.x, y: next.y });
}

/** Ignore repeats and prevent held gameplay keys from activating focused buttons. */
function suppressRepeatedKey(event: KeyboardEvent): boolean {
  if (!event.repeat) return false;
  if (preventedCodes.has(event.code) || event.code === "Enter") {
    event.preventDefault();
  }
  return true;
}

/** Handle a fresh Enter press on title, Game Over or Victory and ignore all other input. */
function handleStartKey(
  event: KeyboardEvent,
  state: KeyboardState,
  isEnter: boolean,
  wasEnterHeld: boolean,
  onRestart: () => void,
): void {
  if (isEnter && !wasEnterHeld) {
    event.preventDefault();
    state.awaitingEnter = false;
    onRestart();
  }
}

/** Handle a non-repeating keydown during active play or on the result screen. */
function processKeyDown(
  event: KeyboardEvent,
  loop: EventLoop<Events>,
  state: KeyboardState,
  onRestart: () => void,
): void {
  const isEnter = event.code === "Enter";
  if (suppressRepeatedKey(event)) return;
  const wasEnterHeld = state.enterHeld;
  if (isEnter) state.enterHeld = true;
  if (state.paused) return;

  if (state.awaitingEnter) {
    handleStartKey(event, state, isEnter, wasEnterHeld, onRestart);
    return;
  }
  handleActiveKey(event, loop, state);
}

/** Route Space and movement keys while active play is running. */
function handleActiveKey(
  event: KeyboardEvent,
  loop: EventLoop<Events>,
  state: KeyboardState,
): void {
  // Space activates focused controls, including the in-game audio toggle.
  if (event.code === "Space" && isButtonTarget(event.target)) return;
  if (preventedCodes.has(event.code)) event.preventDefault();

  if (event.code === "Space") {
    if (!state.fireHeld) {
      state.fireHeld = true;
      loop.emit({ type: "input:fire" });
    }
    return;
  }
  if (isMovementCode(event.code)) {
    state.heldCodes.add(event.code);
    syncAxes(loop, state);
  }
}

/** Attach window keyboard and blur listeners using the supplied keyboard state. */
function attachWindowListeners(
  target: Window,
  loop: EventLoop<Events>,
  state: KeyboardState,
  onRestart: () => void,
): Unsubscribe {
  const releaseFire = () => {
    if (!state.fireHeld) return;
    state.fireHeld = false;
    loop.emit({ type: "input:releaseFire" });
  };
  const clearHeldInputs = (): void => {
    state.heldCodes.clear();
    releaseFire();
    syncAxes(loop, state);
  };
  const onBlur = (): void => {
    state.enterHeld = false;
    clearHeldInputs();
  };
  const onKeyDown = (event: KeyboardEvent): void =>
    processKeyDown(event, loop, state, onRestart);
  const onKeyUp = (event: KeyboardEvent): void => {
    if (event.code === "Enter") state.enterHeld = false;
    else if (event.code === "Space") releaseFire();
    else if (state.heldCodes.delete(event.code)) syncAxes(loop, state);
  };
  target.addEventListener("keydown", onKeyDown);
  target.addEventListener("keyup", onKeyUp);
  target.addEventListener("blur", onBlur);
  return combineUnsubscribes([
    bindInputState(loop, state, clearHeldInputs),
    () => target.removeEventListener("keydown", onKeyDown),
    () => target.removeEventListener("keyup", onKeyUp),
    () => target.removeEventListener("blur", onBlur),
  ]);
}

/** Reset stale commands on pause, aftermath, end screens, and non-seamless starts. */
function bindInputState(
  loop: EventLoop<Events>,
  state: KeyboardState,
  clearHeldInputs: () => void,
): Unsubscribe {
  return combineUnsubscribes([
    loop.on("run:pauseChanged", ({ paused }) => {
      state.paused = paused;
      clearHeldInputs();
    }),
    loop.on("run:ended", () => {
      // Preserve enterHeld so an Enter key held across the transition cannot auto-restart.
      state.awaitingEnter = true;
      clearHeldInputs();
    }),
    loop.on("boss:aftermath", () => {
      state.heldCodes.clear();
      if (state.fireHeld) {
        state.fireHeld = false;
        loop.emit({ type: "input:releaseFire" });
      }
      syncAxes(loop, state);
    }),
    loop.on("wave:start", ({ seamless }) => {
      if (seamless) return;
      state.awaitingEnter = false;
      clearHeldInputs();
    }),
  ]);
}

/**
 * Translate keyboard input into `input:move` and non-repeating `input:fire`
 * events, clear held keys on focus loss or transitions, and require a fresh
 * Enter keydown to start from title or restart from Game Over or Victory.
 */
export class KeyboardAdapter {
  /** Attach window keyboard and blur listeners and return a full cleanup handle. */
  connect(
    loop: EventLoop<Events>,
    onRestart: () => void,
    target: Window = window,
    awaitingEnter = false,
  ): Unsubscribe {
    const state: KeyboardState = {
      heldCodes: new Set<string>(),
      fireHeld: false,
      enterHeld: false,
      awaitingEnter,
      paused: false,
      lastX: 0,
      lastY: 0,
    };
    return attachWindowListeners(target, loop, state, onRestart);
  }
}
