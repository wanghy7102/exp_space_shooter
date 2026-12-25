export const hudSelectors = {
  waveNumber: "wave-number",
  lives: "lives",
  livesSlot: "lives-slot",
  lifeAward: "life-award",
  score: "score",
  remaining: "enemies-remaining",
  shield: "shield-status",
  bossHud: "boss-hud",
  bossName: "boss-name",
  bossWarning: "boss-warning",
  bossHpFill: "boss-hp-fill",
  runStatus: "run-status",
  overlay: "run-overlay",
  outcome: "run-outcome",
  detail: "run-detail",
  finalScore: "final-score",
  highScore: "high-score",
  restartPrompt: "restart-prompt",
  overlayActions: "overlay-actions",
  overlayControls: "overlay-controls",
  retryButton: "retry-button",
  resumeButton: "resume-button",
  titleButton: "title-button",
} as const;

export type HudElements = {
  readonly [K in keyof typeof hudSelectors]: K extends `${string}Button`
    ? HTMLButtonElement
    : HTMLElement;
};

/** Query and validate all DOM elements declared in `hudSelectors`. */
export function queryHudElements(): HudElements | undefined {
  const result = {} as Record<keyof typeof hudSelectors, HTMLElement>;
  for (const [key, testId] of Object.entries(hudSelectors) as [
    keyof typeof hudSelectors,
    string,
  ][]) {
    const el = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
    if (!el) return undefined;
    result[key] = el;
  }
  return result as HudElements;
}
