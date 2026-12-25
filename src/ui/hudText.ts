import type { WaveBonusBreakdown } from "../events/types";

/** Format wave performance bonus breakdown when needed by presentation helpers. */
export function formatBonusBreakdown(
  breakdown: WaveBonusBreakdown | undefined,
): string {
  if (!breakdown) return "";
  const pct = Math.round(breakdown.accuracyRatio * 100);
  const escapeNote =
    breakdown.escapedCount > 0 ? ` (${breakdown.escapedCount} escaped)` : "";
  return `Bonuses — Accuracy (${pct}%): +${breakdown.accuracyBonus} · Survival: +${breakdown.survivalBonus} · Flawless: +${breakdown.flawlessBonus}${escapeNote} · Total +${breakdown.totalBonus}`;
}
