import type { RunOutcome } from "../events/types";

export interface OverlayElements {
  readonly overlay: HTMLElement;
  readonly outcome: HTMLElement;
  readonly detail: HTMLElement;
  readonly finalScore: HTMLElement;
  readonly highScore: HTMLElement;
  readonly restartPrompt: HTMLElement;
  readonly overlayControls: HTMLElement;
}

/** Show the same button-free entrance on launch and return from pause. */
export function presentTitle(elements: OverlayElements): void {
  elements.outcome.textContent = "Space Shooter";
  elements.detail.hidden = true;
  elements.finalScore.hidden = true;
  elements.highScore.hidden = true;
  elements.restartPrompt.textContent = "PRESS ENTER OR CLICK TO START";
  elements.restartPrompt.hidden = false;
  elements.overlayControls.hidden = true;
  elements.overlay.hidden = false;
}

/** Show just the pause heading and resume prompt. */
export function presentPause(elements: OverlayElements): void {
  elements.outcome.textContent = "Paused";
  elements.detail.hidden = false;
  elements.detail.textContent = "PRESS P OR CLICK TO RESUME";
  elements.finalScore.hidden = true;
  elements.highScore.hidden = true;
  elements.restartPrompt.hidden = true;
  elements.overlayControls.hidden = true;
  elements.overlay.hidden = false;
}

/**
 * Show the shared button-free result layout for both Game Over and Victory.
 * All buttons and controls are hidden so end screens contain zero focusable actions.
 */
export function presentOutcomeOverlay(
  elements: OverlayElements,
  outcome: RunOutcome,
  finalScore: number,
  highScore: number,
  isNewRecord: boolean,
): void {
  elements.outcome.textContent =
    outcome === "victory" ? "Victory" : "Game Over";
  elements.detail.hidden = true;
  elements.finalScore.hidden = false;
  elements.finalScore.textContent = `Score: ${finalScore}`;
  elements.highScore.hidden = false;
  elements.highScore.textContent = isNewRecord
    ? `New Best: ${highScore}`
    : `Best: ${highScore}`;
  elements.highScore.dataset.newRecord = String(isNewRecord);
  elements.restartPrompt.hidden = false;
  elements.restartPrompt.textContent = "PRESS ENTER OR CLICK TO RESTART";
  elements.overlayControls.hidden = true;
  elements.overlay.hidden = false;
}
