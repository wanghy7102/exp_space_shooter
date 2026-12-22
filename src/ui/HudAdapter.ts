import { simulationConfig } from "../config";
import { upgradeCatalog } from "../config/campaign";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type {
  BossSnapshot,
  Events,
  PlayerSnapshot,
  RunOutcome,
  RunStatus,
  UpgradeId,
  WaveSnapshot,
} from "../events/types";

export interface HudCallbacks {
  readonly onRetry: () => void;
  readonly onNextWave: () => void;
}

const hudSelectors = {
  waveNumber: "wave-number",
  lives: "lives",
  remaining: "enemies-remaining",
  shield: "shield-status",
  pickupBadge: "pickup-status",
  upgradesCount: "upgrades-count",
  bossHud: "boss-hud",
  bossName: "boss-name",
  bossWarning: "boss-warning",
  bossHpFill: "boss-hp-fill",
  runStatus: "run-status",
  overlay: "run-overlay",
  outcome: "run-outcome",
  detail: "run-detail",
  nextWaveButton: "next-wave-button",
  retryButton: "retry-button",
} as const;

type HudElements = {
  readonly [K in keyof typeof hudSelectors]: K extends
    "nextWaveButton" | "retryButton"
    ? HTMLButtonElement
    : HTMLElement;
};

/** Format remaining ticks as compact tenths of seconds. */
function formatSeconds(ticks: number): string {
  return (ticks / simulationConfig.ticksPerSecond).toFixed(1);
}

/** Look up a human-readable upgrade label by ID. */
function upgradeName(upgradeId: UpgradeId): string {
  return (
    upgradeCatalog.find((entry) => entry.id === upgradeId)?.name ?? upgradeId
  );
}

/** Query and validate all DOM elements declared in `hudSelectors`. */
function queryHudElements(): HudElements | undefined {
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

/** Build the compact pickup timer label for the HUD badge. */
function describeActivePickups(player: PlayerSnapshot): string {
  const parts: string[] = [];
  if (player.tempShieldTicks > 0) {
    parts.push(`SHIELD ${formatSeconds(player.tempShieldTicks)}s`);
  }
  if (player.tempOverchargeTicks > 0) {
    parts.push(`OVERCHARGE ${formatSeconds(player.tempOverchargeTicks)}s`);
  }
  return parts.length > 0 ? parts.join(" · ") : "NO PICKUP";
}

/**
 * Mirror live campaign state, active temporary pickup timers, boss health and
 * telegraph warnings, and end-of-wave / end-of-run overlays into the DOM.
 */
export class HudAdapter {
  private player: PlayerSnapshot | undefined;
  private wave: WaveSnapshot | undefined;
  private boss: BossSnapshot | undefined;
  private status: RunStatus = "playing";
  private lastWaveUpgrade: UpgradeId | undefined;
  private readonly lastText = new Map<string, string>();

  /** Bind HUD updates and overlay actions, cleaning up on scene shutdown. */
  connect(loop: EventLoop<Events>, callbacks: HudCallbacks): Unsubscribe {
    const elements = queryHudElements();
    if (!elements) return () => undefined;

    this.resetOverlay(elements);
    const onRetryClick = (): void => callbacks.onRetry();
    const onNextWaveClick = (): void => callbacks.onNextWave();
    elements.retryButton.addEventListener("click", onRetryClick);
    elements.nextWaveButton.addEventListener("click", onNextWaveClick);

    const stopEvents = this.subscribeEvents(loop, elements);
    return combineUnsubscribes([
      stopEvents,
      () => elements.retryButton.removeEventListener("click", onRetryClick),
      () =>
        elements.nextWaveButton.removeEventListener("click", onNextWaveClick),
      () => this.resetOverlay(elements),
    ]);
  }

  /** Subscribe to render snapshots and lifecycle events emitted by the loop. */
  private subscribeEvents(
    loop: EventLoop<Events>,
    elements: HudElements,
  ): Unsubscribe {
    return combineUnsubscribes([
      loop.on("render:player", ({ player }) => {
        this.player = player;
      }),
      loop.on("render:wave", ({ wave }) => {
        this.wave = wave;
      }),
      loop.on("render:boss", ({ boss }) => {
        this.boss = boss;
      }),
      loop.on("render:run", ({ status }) => {
        this.status = status;
      }),
      loop.on("upgrade:granted", ({ upgradeId }) => {
        this.lastWaveUpgrade = upgradeId;
      }),
      loop.on("wave:start", () => {
        this.lastWaveUpgrade = undefined;
        this.resetOverlay(elements);
      }),
      loop.on("present", () => this.sync(elements)),
      loop.on("run:ended", ({ outcome }) =>
        this.showOutcome(elements, outcome),
      ),
    ]);
  }

  /** Update text content only when changed to avoid per-frame DOM churn. */
  private setText(key: string, el: HTMLElement, text: string): void {
    if (this.lastText.get(key) === text) return;
    this.lastText.set(key, text);
    el.textContent = text;
  }

  /** Hide the overlay and restore active-play button visibility. */
  private resetOverlay(elements: HudElements): void {
    elements.overlay.hidden = true;
    elements.nextWaveButton.hidden = true;
    elements.retryButton.hidden = false;
    this.setText("status", elements.runStatus, "playing");
  }

  /** Sync live player, wave, pickup, upgrade, and boss indicators. */
  private sync(elements: HudElements): void {
    if (this.player) this.syncPlayer(elements, this.player);
    if (this.wave) {
      this.setText(
        "wave",
        elements.waveNumber,
        `${this.wave.waveNumber} / ${this.wave.totalWaves}`,
      );
      this.setText(
        "remaining",
        elements.remaining,
        String(this.wave.remainingEnemies),
      );
    }
    this.syncBoss(elements, this.boss);
    this.setText("status", elements.runStatus, this.status);
  }

  /** Sync player lives, invulnerability badge, pickup timers, and upgrade count. */
  private syncPlayer(elements: HudElements, player: PlayerSnapshot): void {
    this.setText("lives", elements.lives, String(player.lives));
    const shielded = player.invulnerabilityTicks > 0;
    this.setText("shield", elements.shield, shielded ? "SHIELD" : "VULNERABLE");
    elements.shield.dataset.active = String(shielded);
    this.setText("pickup", elements.pickupBadge, describeActivePickups(player));
    elements.pickupBadge.dataset.active = String(
      player.tempShieldTicks > 0 || player.tempOverchargeTicks > 0,
    );
    this.setText(
      "upgrades",
      elements.upgradesCount,
      String(player.upgrades.length),
    );
  }

  /** Sync boss HP bar and attack warning banner visibility. */
  private syncBoss(
    elements: HudElements,
    boss: BossSnapshot | undefined,
  ): void {
    if (!boss) {
      elements.bossHud.hidden = true;
      return;
    }
    elements.bossHud.hidden = false;
    this.setText(
      "bossName",
      elements.bossName,
      `${boss.name} (${boss.hp}/${boss.maxHp})`,
    );
    const ratio = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
    elements.bossHpFill.style.width = `${Math.round(ratio * 100)}%`;
    elements.bossWarning.hidden = !boss.telegraphing;
  }

  /** Reveal the wave-clear, game-over, or victory overlay with proper focus. */
  private showOutcome(elements: HudElements, outcome: RunOutcome): void {
    this.setText("status", elements.runStatus, outcome);
    const waveNumber = this.wave?.waveNumber ?? 1;
    const rewardLine = this.lastWaveUpgrade
      ? ` Upgrade earned: ${upgradeName(this.lastWaveUpgrade)}.`
      : "";

    if (outcome === "wave-clear") {
      elements.outcome.textContent = "Wave Clear";
      elements.detail.textContent = `Wave ${waveNumber} cleared.${rewardLine}`;
      elements.nextWaveButton.hidden = false;
      elements.retryButton.textContent = "Restart Wave 1";
      elements.overlay.hidden = false;
      elements.nextWaveButton.focus();
      return;
    }

    const isVictory = outcome === "victory";
    elements.outcome.textContent = isVictory ? "Victory" : "Game Over";
    elements.detail.textContent = isVictory
      ? `All 30 waves cleared.${rewardLine}`
      : "Out of lives. Press Enter, R, Space, or click Retry to try again.";
    elements.nextWaveButton.hidden = true;
    elements.retryButton.textContent = isVictory ? "Play Again" : "Retry";
    elements.overlay.hidden = false;
    elements.retryButton.focus();
  }
}
