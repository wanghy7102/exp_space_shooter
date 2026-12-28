import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events, RunStatus } from "../events/types";

/** Request focus inside our own document, without scrolling an embedding page. */
function focusField(): void {
  if (!document.hidden)
    document.getElementById("playfield")?.focus({ preventScroll: true });
}

/** A host fullscreen button can take focus and resize its child without notifying it of fullscreen. */
function connectFocus(): Unsubscribe {
  const embedded = window.parent !== window;
  let area = window.innerWidth * window.innerHeight;
  const onResize = () => {
    const nextArea = window.innerWidth * window.innerHeight;
    if (embedded && nextArea > area && !document.hasFocus()) focusField();
    area = nextArea;
  };
  window.addEventListener("resize", onResize);
  window.addEventListener("focus", focusField);
  document.addEventListener("fullscreenchange", focusField);
  focusField();
  return () => {
    window.removeEventListener("resize", onResize);
    window.removeEventListener("focus", focusField);
    document.removeEventListener("fullscreenchange", focusField);
  };
}

/** Only activate a prompt if the press began on that same screen. */
function connectClicks(
  loop: EventLoop<Events>,
  onStart: () => void,
): Unsubscribe {
  const stage = document.querySelector<HTMLElement>(".stage");
  let status: RunStatus | undefined;
  let pressed: RunStatus | undefined;
  const down = (event: PointerEvent) => {
    pressed = event.button === 0 && event.isPrimary ? status : undefined;
  };
  const click = (event: MouseEvent) => {
    const action = pressed;
    pressed = undefined;
    focusField();
    if (event.button !== 0 || !action || action !== status) return;
    if (action === "paused") loop.emit({ type: "run:togglePause" });
    if (action === "title" || action === "game-over" || action === "victory")
      onStart();
  };
  stage?.addEventListener("pointerdown", down);
  stage?.addEventListener("click", click);
  return combineUnsubscribes([
    loop.on("render:run", (event) => {
      status = event.status;
    }),
    loop.on("run:pauseChanged", ({ paused }) => {
      pressed = undefined;
      status = paused ? "paused" : "playing";
    }),
    loop.on("run:ended", ({ outcome }) => {
      pressed = undefined;
      status = outcome;
      focusField();
    }),
    () => stage?.removeEventListener("pointerdown", down),
    () => stage?.removeEventListener("click", click),
  ]);
}

/** Reserve Escape for the browser. Focus recovery alone never resumes combat. */
export function connectNavigation(
  loop: EventLoop<Events>,
  onStart: () => void,
): Unsubscribe {
  const pause = () => loop.emit({ type: "run:pause" });
  const onKey = (event: KeyboardEvent) => {
    if (
      event.code !== "KeyP" ||
      event.repeat ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey ||
      event.isComposing
    )
      return;
    event.preventDefault();
    loop.emit({ type: "run:togglePause" });
  };
  const visibility = () => {
    if (document.hidden) pause();
  };
  window.addEventListener("keydown", onKey);
  window.addEventListener("blur", pause);
  document.addEventListener("visibilitychange", visibility);
  return combineUnsubscribes([
    connectFocus(),
    connectClicks(loop, onStart),
    loop.on("run:pauseChanged", ({ paused }) => {
      if (!paused) focusField();
    }),
    () => window.removeEventListener("keydown", onKey),
    () => window.removeEventListener("blur", pause),
    () => document.removeEventListener("visibilitychange", visibility),
  ]);
}
