import type { RunOutcome } from "../events/types";

export interface OverlayElements {
  readonly overlay: HTMLElement;
  readonly outcome: HTMLElement;
  readonly detail: HTMLElement;
  readonly finalScore: HTMLElement;
  readonly highScore: HTMLElement;
  readonly restartPrompt: HTMLElement;
  readonly overlayActions: HTMLElement;
  readonly overlayControls: HTMLElement;
  readonly resumeButton: HTMLButtonElement;
  readonly titleButton: HTMLButtonElement;
  readonly retryButton: HTMLButtonElement;
}

/** Reveal the quiet title screen with keyboard access to New Campaign. */
export function presentTitle(elements: OverlayElements): void {
  elements.outcome.textContent = "Space Shooter";
  elements.detail.hidden = false;
  elements.detail.textContent =
    "Break through the enemy fleet and defeat six bosses.";
  elements.finalScore.hidden = true;
  elements.highScore.hidden = true;
  elements.restartPrompt.hidden = true;
  elements.overlayActions.hidden = false;
  elements.overlayControls.hidden = false;
  elements.resumeButton.hidden = true;
  elements.titleButton.hidden = true;
  elements.retryButton.hidden = false;
  elements.retryButton.textContent = "New Campaign";
  elements.overlay.hidden = false;
  elements.retryButton.focus();
}

/** Show a pause overlay with Resume first in the keyboard order. */
export function presentPause(elements: OverlayElements): void {
  elements.outcome.textContent = "Paused";
  elements.detail.hidden = false;
  elements.detail.textContent =
    "Press Escape or choose Resume to return to combat. Returning to title ends this run.";
  elements.finalScore.hidden = true;
  elements.highScore.hidden = true;
  elements.restartPrompt.hidden = true;
  elements.overlayActions.hidden = false;
  elements.overlayControls.hidden = false;
  elements.resumeButton.hidden = false;
  elements.titleButton.hidden = false;
  elements.retryButton.hidden = true;
  elements.overlay.hidden = false;
  elements.resumeButton.focus();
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
  elements.restartPrompt.textContent = "Press Enter to restart";
  elements.overlayActions.hidden = true;
  elements.overlayControls.hidden = true;
  elements.resumeButton.hidden = true;
  elements.titleButton.hidden = true;
  elements.retryButton.hidden = true;
  elements.overlay.hidden = false;
}
