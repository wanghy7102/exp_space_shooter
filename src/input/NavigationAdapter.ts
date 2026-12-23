import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events } from "../events/types";

/** Pause on Escape, window blur or a hidden tab. Return to play only on input. */
export function connectNavigation(loop: EventLoop<Events>): Unsubscribe {
  const pauseButton =
    document.querySelector<HTMLButtonElement>("#pause-toggle");
  const toggle = () => loop.emit({ type: "run:togglePause" });
  const pause = () => loop.emit({ type: "run:pause" });
  const onEscape = (event: KeyboardEvent) => {
    if (event.code !== "Escape" || event.repeat) return;
    event.preventDefault();
    toggle();
  };
  const onVisibility = () => {
    if (document.hidden) pause();
  };
  window.addEventListener("keydown", onEscape);
  window.addEventListener("blur", pause);
  document.addEventListener("visibilitychange", onVisibility);
  pauseButton?.addEventListener("click", toggle);

  return combineUnsubscribes([
    loop.on("render:run", ({ status }) => {
      if (!pauseButton) return;
      const canPause = status === "playing";
      if (pauseButton.disabled === canPause) pauseButton.disabled = !canPause;
    }),
    loop.on("run:pauseChanged", ({ paused }) => {
      if (!paused) document.querySelector<HTMLElement>("#playfield")?.focus();
    }),
    () => window.removeEventListener("keydown", onEscape),
    () => window.removeEventListener("blur", pause),
    () => document.removeEventListener("visibilitychange", onVisibility),
    () => pauseButton?.removeEventListener("click", toggle),
  ]);
}
