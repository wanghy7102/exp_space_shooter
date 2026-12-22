import { playerConfig } from "../config";
import { campaignConfig } from "../config/campaign";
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
  readonly bonusBreakdown: HTMLElement;
  readonly nextWaveButton: HTMLButtonElement;
  readonly continueButton: HTMLButtonElement;
  readonly retryButton: HTMLButtonElement;
}

/** Reveal the checkpoint resume prompt when reloading with an unfinished save. */
export function presentCheckpointPrompt(
  elements: OverlayElements,
  checkpoint: CheckpointSnapshot | undefined,
): void {
  const nextWave = checkpoint?.record?.nextWave ?? 1;
  const upgradeCount = checkpoint?.record?.upgrades.length ?? 0;
  elements.outcome.textContent = "Checkpoint Ready";
  elements.detail.textContent = `Resume at Wave ${nextWave} with ${upgradeCount} upgrade(s), ${playerConfig.initialLives} lives, and 0 points?`;
  elements.bonusBreakdown.hidden = true;
  elements.nextWaveButton.hidden = true;
  elements.continueButton.hidden = false;
  elements.continueButton.textContent = `Continue Wave ${nextWave}`;
  elements.retryButton.textContent = "New Campaign";
  elements.overlay.hidden = false;
  elements.continueButton.focus();
}

/** Reveal the wave-clear, victory, or game-over overlay with keyboard focus. */
export function presentOutcomeOverlay(
  elements: OverlayElements,
  outcome: RunOutcome,
  waveNumber: number,
  upgradeId: UpgradeId | undefined,
  lastBonuses: WaveBonusBreakdown | undefined,
  checkpoint: CheckpointSnapshot | undefined,
): void {
  const rewardLine = upgradeId
    ? ` Upgrade earned: ${upgradeName(upgradeId)}.`
    : "";
  const bonusText = formatBonusBreakdown(lastBonuses);
  elements.bonusBreakdown.hidden = bonusText.length === 0;
  elements.bonusBreakdown.textContent = bonusText;

  if (outcome === "wave-clear") {
    elements.outcome.textContent = "Wave Clear";
    elements.detail.textContent = `Wave ${waveNumber} cleared.${rewardLine}`;
    elements.nextWaveButton.hidden = false;
    elements.continueButton.hidden = true;
    elements.retryButton.textContent = "Restart Wave 1";
    elements.overlay.hidden = false;
    elements.nextWaveButton.focus();
    return;
  }
  if (outcome === "victory") {
    elements.outcome.textContent = "Victory";
    elements.detail.textContent = `All ${campaignConfig.totalWaves} waves cleared.${rewardLine}`;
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
    ? `Out of lives. Continue from Wave ${nextWave} with ${playerConfig.initialLives} lives, saved upgrades, and 0 points, or retry.`
    : "Out of lives. Press Enter, R, or Space on Retry to try again.";
  elements.bonusBreakdown.hidden = true;
  elements.nextWaveButton.hidden = true;
  elements.continueButton.hidden = !canContinue;
  if (canContinue && nextWave !== null && nextWave !== undefined) {
    elements.continueButton.textContent = `Continue Wave ${nextWave}`;
  }
  elements.retryButton.textContent = "Retry";
  elements.overlay.hidden = false;
  (canContinue ? elements.continueButton : elements.retryButton).focus();
}
