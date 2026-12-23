import { campaignConfig } from "../config/campaign";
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
  RunOutcome,
  RunStatus,
  ScoreSnapshot,
  UpgradeId,
  WaveBonusBreakdown,
  WaveSnapshot,
} from "../events/types";
import { queryHudElements, type HudElements } from "./hudElements";
import {
  presentCheckpointPrompt,
  presentOutcomeOverlay,
  presentPause,
  presentTitle,
  showWaveBanner,
} from "./hudOverlays";
import { describeActivePickups } from "./hudText";

export interface HudCallbacks {
  readonly onRetry: () => void;
  readonly onNextWave: () => void;
  readonly onContinue: () => void;
  readonly onTitle: () => void;
}

/** Bind a native button action and return its cleanup. */
function bindAction(
  button: HTMLButtonElement,
  action: () => void,
): Unsubscribe {
  button.addEventListener("click", action);
  return () => button.removeEventListener("click", action);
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
  private paused = false;
  private bannerTicks = 0;
  private lastWaveUpgrade: UpgradeId | undefined;
  private lastBonuses: WaveBonusBreakdown | undefined;
  private readonly lastText = new Map<string, string>();
  private checkpointPromptShown = false;

  /** Bind HUD updates and overlay actions, cleaning up on scene shutdown. */
  connect(loop: EventLoop<Events>, callbacks: HudCallbacks): Unsubscribe {
    const elements = queryHudElements();
    if (!elements) return () => undefined;

    this.resetOverlay(elements);
    return combineUnsubscribes([
      this.subscribeEvents(loop, elements),
      bindAction(elements.retryButton, callbacks.onRetry),
      bindAction(elements.nextWaveButton, callbacks.onNextWave),
      bindAction(elements.continueButton, callbacks.onContinue),
      bindAction(elements.titleButton, callbacks.onTitle),
      bindAction(elements.resumeButton, () =>
        loop.emit({ type: "run:togglePause" }),
      ),
      () => this.resetOverlay(elements),
    ]);
  }

  /** Subscribe to render snapshots and lifecycle events emitted by the loop. */
  private subscribeEvents(
    loop: EventLoop<Events>,
    elements: HudElements,
  ): Unsubscribe {
    return combineUnsubscribes([
      this.subscribeSnapshots(loop),
      loop.on("wave:start", ({ waveNumber, seamless }) => {
        const previousBonuses = this.lastBonuses;
        this.lastWaveUpgrade = undefined;
        this.lastBonuses = undefined;
        this.resetOverlay(elements);
        if (seamless) {
          this.bannerTicks = campaignConfig.waveBannerDurationTicks;
          showWaveBanner(elements, waveNumber, previousBonuses);
        }
      }),
      loop.on("advance", () => {
        if (this.paused || this.bannerTicks <= 0) return;
        this.bannerTicks -= 1;
      }),
      loop.on("present", () => this.sync(elements)),
      loop.on("run:pauseChanged", ({ paused }) => {
        this.paused = paused;
        // Preserve bannerTicks across pause/resume; only hide while paused.
        this.resetOverlay(elements, false);
        if (paused) presentPause(elements);
      }),
      loop.on("run:ended", ({ outcome }) =>
        this.showOutcome(elements, outcome),
      ),
    ]);
  }

  /** Capture immutable render snapshots and scoring/upgrade notifications. */
  private subscribeSnapshots(loop: EventLoop<Events>): Unsubscribe {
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
    ]);
  }

  /** Present the outcome after scoring and checkpoint reactions have settled. */
  private showOutcome(elements: HudElements, outcome: RunOutcome): void {
    this.bannerTicks = 0;
    elements.waveBanner.hidden = true;
    this.setText("status", elements.runStatus, outcome);
    presentOutcomeOverlay(
      elements,
      outcome,
      this.wave?.waveNumber ?? 1,
      this.lastWaveUpgrade,
      this.lastBonuses ?? this.score?.lastBonuses,
      this.checkpoint,
    );
  }

  /** Update text content only when changed to avoid per-frame DOM churn. */
  private setText(key: string, el: HTMLElement, text: string): void {
    if (this.lastText.get(key) === text) return;
    this.lastText.set(key, text);
    el.textContent = text;
  }

  /** Hide the overlay and restore active-play button visibility. */
  private resetOverlay(elements: HudElements, hideBanner = true): void {
    this.checkpointPromptShown = false;
    elements.overlay.hidden = true;
    elements.upgradeEarned.hidden = true;
    elements.nextWaveButton.hidden = true;
    elements.continueButton.hidden = true;
    elements.bonusBreakdown.hidden = true;
    elements.retryButton.hidden = false;
    elements.resumeButton.hidden = true;
    elements.titleButton.hidden = true;
    if (hideBanner) {
      this.bannerTicks = 0;
      elements.waveBanner.hidden = true;
    }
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
        this.status === "title" ? "—" : String(this.wave.remainingEnemies),
      );
    }
    this.syncBoss(elements, this.boss);
    this.syncStorageNotice(elements, this.checkpoint);
    elements.waveBanner.hidden = this.paused || this.bannerTicks <= 0;
    this.setText("status", elements.runStatus, this.status);

    if (
      !this.checkpointPromptShown &&
      (this.status === "title" || this.status === "checkpoint-prompt")
    ) {
      this.checkpointPromptShown = true;
      if (this.status === "title") presentTitle(elements, this.checkpoint);
      else presentCheckpointPrompt(elements, this.checkpoint);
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
