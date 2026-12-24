import { playerConfig } from "../config";
import type {
  CheckpointSnapshot,
  RunOutcome,
  UpgradeId,
  WaveBonusBreakdown,
} from "../events/types";
import { formatBonusBreakdown, upgradeName } from "./hudText";

export interface OverlayElements {
  readonly overlay: HTMLElement;
  readonly outcome: HTMLElement;
  readonly detail: HTMLElement;
  readonly upgradeEarned: HTMLElement;
  readonly bonusBreakdown: HTMLElement;
  readonly nextWaveButton: HTMLButtonElement;
  readonly continueButton: HTMLButtonElement;
  readonly resumeButton: HTMLButtonElement;
  readonly titleButton: HTMLButtonElement;
  readonly retryButton: HTMLButtonElement;
}

/** Reveal the quiet title screen with keyboard access to campaign actions. */
export function presentTitle(
  elements: OverlayElements,
  checkpoint: CheckpointSnapshot | undefined,
): void {
  elements.outcome.textContent = "Space Shooter";
  const canContinue = Boolean(checkpoint?.canContinue);
  elements.detail.textContent = canContinue
    ? "Start a campaign or continue from a boss checkpoint."
    : "Break through the enemy fleet and defeat six bosses.";
  elements.upgradeEarned.hidden = true;
  elements.continueButton.hidden = !canContinue;
  elements.continueButton.textContent = "Continue";
  elements.retryButton.textContent = "New Campaign";
  elements.overlay.hidden = false;
  (canContinue ? elements.continueButton : elements.retryButton).focus();
}

/** Show a pause overlay with Resume first in the keyboard order. */
export function presentPause(elements: OverlayElements): void {
  elements.outcome.textContent = "Paused";
  elements.detail.textContent =
    "Press Escape or choose Resume to return to combat. Returning to title ends this run.";
  elements.upgradeEarned.hidden = true;
  elements.resumeButton.hidden = false;
  elements.titleButton.hidden = false;
  elements.retryButton.hidden = true;
  elements.overlay.hidden = false;
  elements.resumeButton.focus();
}

/** Reveal the checkpoint resume prompt when reloading with an unfinished save. */
export function presentCheckpointPrompt(
  elements: OverlayElements,
  checkpoint: CheckpointSnapshot | undefined,
): void {
  const upgradeCount = checkpoint?.record?.upgrades.length ?? 0;
  elements.outcome.textContent = "Checkpoint Ready";
  elements.detail.textContent = `Resume from your checkpoint with ${upgradeCount} upgrade(s), ${playerConfig.initialLives} lives, and 0 points?`;
  elements.upgradeEarned.hidden = true;
  elements.bonusBreakdown.hidden = true;
  elements.nextWaveButton.hidden = true;
  elements.continueButton.hidden = false;
  elements.continueButton.textContent = "Continue";
  elements.retryButton.textContent = "New Campaign";
  elements.overlay.hidden = false;
  elements.continueButton.focus();
}

/** Reveal the wave-clear, victory, or game-over overlay with keyboard focus. */
export function presentOutcomeOverlay(
  elements: OverlayElements,
  outcome: RunOutcome,
  upgradeId: UpgradeId | undefined,
  lastBonuses: WaveBonusBreakdown | undefined,
  checkpoint: CheckpointSnapshot | undefined,
): void {
  const hasUpgrade = Boolean(upgradeId);
  elements.upgradeEarned.hidden = !hasUpgrade;
  elements.upgradeEarned.textContent = upgradeId
    ? `Upgrade earned: ${upgradeName(upgradeId)}.`
    : "";
  const bonusText = formatBonusBreakdown(lastBonuses);
  elements.bonusBreakdown.hidden = bonusText.length === 0;
  elements.bonusBreakdown.textContent = bonusText;

  if (outcome === "wave-clear") {
    elements.outcome.textContent = "Sector Clear";
    elements.detail.textContent = `Boss defeated.`;
    elements.nextWaveButton.hidden = false;
    elements.continueButton.hidden = true;
    elements.retryButton.textContent = "Restart Campaign";
    elements.overlay.hidden = false;
    elements.nextWaveButton.focus();
    return;
  }
  elements.titleButton.hidden = false;
  if (outcome === "victory") {
    elements.outcome.textContent = "Victory";
    elements.detail.textContent = "All six sectors cleared.";
    elements.nextWaveButton.hidden = true;
    elements.continueButton.hidden = true;
    elements.retryButton.textContent = "Play Again";
    elements.overlay.hidden = false;
    elements.retryButton.focus();
    return;
  }
  presentGameOverOverlay(elements, checkpoint);
}

/** Show Game Over with Continue visible strictly when an unfinished checkpoint exists. */
function presentGameOverOverlay(
  elements: OverlayElements,
  checkpoint: CheckpointSnapshot | undefined,
): void {
  const canContinue = Boolean(checkpoint?.canContinue);
  const nextWave = checkpoint?.record?.nextWave;
  elements.outcome.textContent = "Game Over";
  elements.detail.textContent = canContinue
    ? `Out of lives. Continue from your checkpoint with ${playerConfig.initialLives} lives, saved upgrades, and 0 points, or retry.`
    : "Out of lives. Press Enter, R, or Space on Retry to try again.";
  elements.upgradeEarned.hidden = true;
  elements.bonusBreakdown.hidden = true;
  elements.nextWaveButton.hidden = true;
  elements.continueButton.hidden = !canContinue;
  if (canContinue && nextWave !== null && nextWave !== undefined) {
    elements.continueButton.textContent = "Continue";
  }
  elements.retryButton.textContent = "Retry";
  elements.overlay.hidden = false;
  (canContinue ? elements.continueButton : elements.retryButton).focus();
}
