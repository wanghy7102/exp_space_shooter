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
  readonly upgradeEarned: HTMLElement;
  readonly bonusBreakdown: HTMLElement;
  readonly waveBanner: HTMLElement;
  readonly waveBannerTitle: HTMLElement;
  readonly waveBannerBonus: HTMLElement;
  readonly nextWaveButton: HTMLButtonElement;
  readonly continueButton: HTMLButtonElement;
  readonly resumeButton: HTMLButtonElement;
  readonly titleButton: HTMLButtonElement;
  readonly retryButton: HTMLButtonElement;
}

/** Display the non-blocking seamless wave banner with the previous wave bonus summary. */
export function showWaveBanner(
  elements: Pick<
    OverlayElements,
    "waveBanner" | "waveBannerTitle" | "waveBannerBonus"
  >,
  waveNumber: number,
  previousBonuses: WaveBonusBreakdown | undefined,
): void {
  const bonusText = formatBonusBreakdown(previousBonuses);
  elements.waveBannerTitle.textContent = `Wave ${waveNumber}`;
  elements.waveBannerBonus.textContent = bonusText;
  elements.waveBannerBonus.hidden = bonusText.length === 0;
  elements.waveBanner.hidden = false;
}

/** Reveal the quiet title screen with keyboard access to campaign actions. */
export function presentTitle(
  elements: OverlayElements,
  checkpoint: CheckpointSnapshot | undefined,
): void {
  elements.outcome.textContent = "Space Shooter";
  const wave = checkpoint?.record?.nextWave;
  const canContinue = Boolean(checkpoint?.canContinue);
  elements.detail.textContent = canContinue
    ? "Start a campaign or continue from a boss checkpoint."
    : "Start a campaign and clear all 30 waves.";
  elements.upgradeEarned.hidden = true;
  elements.continueButton.hidden = !canContinue;
  elements.continueButton.textContent = `Continue Wave ${wave ?? 1}`;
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
  const nextWave = checkpoint?.record?.nextWave ?? 1;
  const upgradeCount = checkpoint?.record?.upgrades.length ?? 0;
  elements.outcome.textContent = "Checkpoint Ready";
  elements.detail.textContent = `Resume at Wave ${nextWave} with ${upgradeCount} upgrade(s), ${playerConfig.initialLives} lives, and 0 points?`;
  elements.upgradeEarned.hidden = true;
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
  const hasUpgrade = Boolean(upgradeId);
  elements.upgradeEarned.hidden = !hasUpgrade;
  elements.upgradeEarned.textContent = upgradeId
    ? `Upgrade earned: ${upgradeName(upgradeId)}.`
    : "";
  const bonusText = formatBonusBreakdown(lastBonuses);
  elements.bonusBreakdown.hidden = bonusText.length === 0;
  elements.bonusBreakdown.textContent = bonusText;

  if (outcome === "wave-clear") {
    elements.outcome.textContent = "Wave Clear";
    elements.detail.textContent = `Wave ${waveNumber} cleared.`;
    elements.nextWaveButton.hidden = false;
    elements.continueButton.hidden = true;
    elements.retryButton.textContent = "Restart Wave 1";
    elements.overlay.hidden = false;
    elements.nextWaveButton.focus();
    return;
  }
  elements.titleButton.hidden = false;
  if (outcome === "victory") {
    elements.outcome.textContent = "Victory";
    elements.detail.textContent = `All ${campaignConfig.totalWaves} waves cleared.`;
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
  elements.upgradeEarned.hidden = true;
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
