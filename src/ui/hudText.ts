import { upgradeCatalog } from "../config/campaign";
import type { UpgradeId, WaveBonusBreakdown } from "../events/types";

/** Look up a human-readable upgrade label by ID. */
export function upgradeName(upgradeId: UpgradeId): string {
  return (
    upgradeCatalog.find((entry) => entry.id === upgradeId)?.name ?? upgradeId
  );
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
