import { simulationConfig } from "../config";
import { upgradeCatalog } from "../config/campaign";
import type {
  PlayerSnapshot,
  UpgradeId,
  WaveBonusBreakdown,
} from "../events/types";

/** Format remaining ticks as compact tenths of seconds. */
export function formatSeconds(ticks: number): string {
  return (ticks / simulationConfig.ticksPerSecond).toFixed(1);
}

/** Look up a human-readable upgrade label by ID. */
export function upgradeName(upgradeId: UpgradeId): string {
  return (
    upgradeCatalog.find((entry) => entry.id === upgradeId)?.name ?? upgradeId
  );
}

/** Build the compact pickup timer label for the HUD badge. */
export function describeActivePickups(player: PlayerSnapshot): string {
  const parts: string[] = [];
  if (player.tempShieldTicks > 0) {
    parts.push(`SHIELD ${formatSeconds(player.tempShieldTicks)}s`);
  }
  if (player.tempOverchargeTicks > 0) {
    parts.push(`OVERCHARGE ${formatSeconds(player.tempOverchargeTicks)}s`);
  }
  return parts.length > 0 ? parts.join(" · ") : "NO PICKUP";
}

/** Format wave performance bonus breakdown for the wave-clear/victory overlay. */
export function formatBonusBreakdown(
  breakdown: WaveBonusBreakdown | undefined,
): string {
  if (!breakdown) return "";
  const pct = Math.round(breakdown.accuracyRatio * 100);
  const escapeNote =
    breakdown.escapedCount > 0 ? ` (${breakdown.escapedCount} escaped)` : "";
  return `Bonuses — Accuracy (${pct}%): +${breakdown.accuracyBonus} · Survival: +${breakdown.survivalBonus} · Flawless: +${breakdown.flawlessBonus}${escapeNote} · Total +${breakdown.totalBonus}`;
}
