import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type {
  BossSnapshot,
  CheckpointSnapshot,
  Events,
  PlayerSnapshot,
  RunStatus,
  ScoreSnapshot,
  UpgradeId,
  WaveBonusBreakdown,
  WaveSnapshot,
} from "../events/types";
import { presentCheckpointPrompt, presentOutcomeOverlay } from "./hudOverlays";
import { describeActivePickups } from "./hudText";

export interface HudCallbacks {
  readonly onRetry: () => void;
  readonly onNextWave: () => void;
  readonly onContinue: () => void;
}

const hudSelectors = {
  waveNumber: "wave-number",
  lives: "lives",
  score: "score",
  combo: "combo",
  remaining: "enemies-remaining",
  shield: "shield-status",
  pickupBadge: "pickup-status",
  upgradesCount: "upgrades-count",
  storageNotice: "storage-notice",
  bossHud: "boss-hud",
  bossName: "boss-name",
  bossWarning: "boss-warning",
  bossHpFill: "boss-hp-fill",
  runStatus: "run-status",
  overlay: "run-overlay",
  outcome: "run-outcome",
  detail: "run-detail",
  bonusBreakdown: "bonus-breakdown",
  nextWaveButton: "next-wave-button",
  continueButton: "continue-button",
  retryButton: "retry-button",
} as const;

type HudElements = {
  readonly [K in keyof typeof hudSelectors]: K extends
    "nextWaveButton" | "continueButton" | "retryButton"
    ? HTMLButtonElement
    : HTMLElement;
};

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

/**
 * Mirror live campaign state, score/combo, pickup timers, boss health/warning,
 * storage notices, and wave-clear / checkpoint / game-over / victory overlays.
 */
export class HudAdapter {
  private player: PlayerSnapshot | undefined;
  private wave: WaveSnapshot | undefined;
  private boss: BossSnapshot | undefined;
  private score: ScoreSnapshot | undefined;
  private checkpoint: CheckpointSnapshot | undefined;
  private status: RunStatus = "playing";
  private lastWaveUpgrade: UpgradeId | undefined;
  private lastBonuses: WaveBonusBreakdown | undefined;
  private readonly lastText = new Map<string, string>();
  private checkpointPromptShown = false;

  /** Bind HUD updates and overlay actions, cleaning up on scene shutdown. */
  connect(loop: EventLoop<Events>, callbacks: HudCallbacks): Unsubscribe {
    const elements = queryHudElements();
    if (!elements) return () => undefined;

    this.resetOverlay(elements);
    const onRetryClick = (): void => callbacks.onRetry();
    const onNextWaveClick = (): void => callbacks.onNextWave();
    const onContinueClick = (): void => callbacks.onContinue();
    elements.retryButton.addEventListener("click", onRetryClick);
    elements.nextWaveButton.addEventListener("click", onNextWaveClick);
    elements.continueButton.addEventListener("click", onContinueClick);

    return combineUnsubscribes([
      this.subscribeEvents(loop, elements),
      () => elements.retryButton.removeEventListener("click", onRetryClick),
      () =>
        elements.nextWaveButton.removeEventListener("click", onNextWaveClick),
      () =>
        elements.continueButton.removeEventListener("click", onContinueClick),
      () => this.resetOverlay(elements),
    ]);
  }

  /** Subscribe to render snapshots and lifecycle events emitted by the loop. */
  private subscribeEvents(
    loop: EventLoop<Events>,
    elements: HudElements,
  ): Unsubscribe {
    return combineUnsubscribes([
      loop.on("render:player", ({ player }) => (this.player = player)),
      loop.on("render:wave", ({ wave }) => (this.wave = wave)),
      loop.on("render:boss", ({ boss }) => (this.boss = boss)),
      loop.on("render:score", ({ score }) => (this.score = score)),
      loop.on("render:checkpoint", ({ checkpoint }) => {
        this.checkpoint = checkpoint;
      }),
      loop.on("render:run", ({ status }) => (this.status = status)),
      loop.on("upgrade:granted", ({ upgradeId }) => {
        this.lastWaveUpgrade = upgradeId;
      }),
      loop.on("score:bonusesSettled", ({ breakdown }) => {
        this.lastBonuses = breakdown;
      }),
      loop.on("wave:start", () => {
        this.lastWaveUpgrade = undefined;
        this.lastBonuses = undefined;
        this.resetOverlay(elements);
      }),
      loop.on("present", () => this.sync(elements)),
      loop.on("run:ended", ({ outcome }) => {
        this.setText("status", elements.runStatus, outcome);
        presentOutcomeOverlay(
          elements,
          outcome,
          this.wave?.waveNumber ?? 1,
          this.lastWaveUpgrade,
          this.lastBonuses ?? this.score?.lastBonuses,
          this.checkpoint,
        );
      }),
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
    this.checkpointPromptShown = false;
    elements.overlay.hidden = true;
    elements.nextWaveButton.hidden = true;
    elements.continueButton.hidden = true;
    elements.bonusBreakdown.hidden = true;
    elements.retryButton.hidden = false;
    this.setText("status", elements.runStatus, "playing");
  }

  /** Sync live player, score, wave, boss, storage, and checkpoint-prompt UI. */
  private sync(elements: HudElements): void {
    if (this.player) this.syncPlayer(elements, this.player);
    if (this.score) {
      this.setText("score", elements.score, String(this.score.score));
      this.setText("combo", elements.combo, `${this.score.comboMultiplier}x`);
      elements.combo.dataset.active = String(this.score.comboMultiplier > 1);
    }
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
    this.syncStorageNotice(elements, this.checkpoint);
    this.setText("status", elements.runStatus, this.status);

    if (this.status === "checkpoint-prompt" && !this.checkpointPromptShown) {
      this.checkpointPromptShown = true;
      presentCheckpointPrompt(elements, this.checkpoint);
    }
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

  /** Show or hide the storage recovery warning banner. */
  private syncStorageNotice(
    elements: HudElements,
    checkpoint: CheckpointSnapshot | undefined,
  ): void {
    const message = checkpoint?.storageError;
    if (!message) {
      elements.storageNotice.hidden = true;
      return;
    }
    elements.storageNotice.hidden = false;
    this.setText("storageNotice", elements.storageNotice, message);
  }
}
