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
  ScoreSnapshot,
  WaveSnapshot,
} from "../events/types";
import { queryHudElements, type HudElements } from "./hudElements";
import {
  presentOutcomeOverlay,
  presentPause,
  presentTitle,
} from "./hudOverlays";

import { showLeaderboard } from "./EndLeaderboard";
export interface HudCallbacks {
  readonly finishRun: (score: number) => {
    rank: number | null;
    scores: readonly number[];
  };
  readonly onTitle: () => void;
}

const lifeAwardHighlightTicks = 90;

/**
 * Mirror live campaign state, uncapped lives with extra-life award highlight,
 * score, local high score, boss health/warning, and title/pause/result overlays.
 */
export class HudAdapter {
  private player: PlayerSnapshot | undefined;
  private wave: WaveSnapshot | undefined;
  private boss: BossSnapshot | undefined;
  private score: ScoreSnapshot | undefined;
  private latestScore = 0;
  private highScore = 0;
  private isNewRecord = false;
  private status: RunStatus = "playing";
  private readonly lastText = new Map<string, string>();
  private titleShown = false;
  private awardTicks = 0;
  private paused = false;

  /** Bind HUD updates and overlay actions, cleaning up on scene shutdown. */
  connect(loop: EventLoop<Events>, callbacks: HudCallbacks): Unsubscribe {
    const elements = queryHudElements();
    if (!elements) return () => undefined;

    const shortcuts = (event: KeyboardEvent) => {
      if (
        !this.paused ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      if (event.code === "KeyT") callbacks.onTitle();
      if (event.code === "KeyM")
        document
          .getElementById("sound-toggle")
          ?.dispatchEvent(new Event("toggle-setting"));
      if (event.code === "KeyR")
        document
          .getElementById("motion-toggle")
          ?.dispatchEvent(new Event("toggle-setting"));
    };
    window.addEventListener("keydown", shortcuts);
    this.resetOverlay(elements);
    return combineUnsubscribes([
      this.subscribeEvents(loop, elements, callbacks),
      () => window.removeEventListener("keydown", shortcuts),
      () => this.resetOverlay(elements),
    ]);
  }

  /** Subscribe to render snapshots and lifecycle events emitted by the loop. */
  private subscribeEvents(
    loop: EventLoop<Events>,
    elements: HudElements,
    callbacks: HudCallbacks,
  ): Unsubscribe {
    return combineUnsubscribes([
      this.subscribeSnapshots(loop),
      loop.on("boss:lifeAwarded", () => {
        this.awardTicks = lifeAwardHighlightTicks;
      }),
      loop.on("advance", () => {
        if (!this.paused && this.awardTicks > 0) this.awardTicks -= 1;
      }),
      loop.on("wave:start", () => {
        this.resetOverlay(elements);
      }),
      loop.on("present", () => this.sync(elements)),
      loop.on("run:pauseChanged", ({ paused }) => {
        this.paused = paused;
        this.resetOverlay(elements);
        if (paused) presentPause(elements);
      }),
      loop.on("run:ended", ({ outcome }) => {
        this.showOutcome(elements, outcome);
        const { scores, rank } = callbacks.finishRun(this.latestScore);
        showLeaderboard(elements.restartPrompt, scores, rank);
      }),
    ]);
  }

  /** Capture immutable render snapshots and scoring/high-score notifications. */
  private subscribeSnapshots(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("render:player", ({ player }) => (this.player = player)),
      loop.on("render:wave", ({ wave }) => (this.wave = wave)),
      loop.on("render:boss", ({ boss }) => (this.boss = boss)),
      loop.on("render:score", ({ score }) => {
        this.score = score;
        this.latestScore = score.score;
      }),
      loop.on("score:updated", ({ score }) => {
        this.latestScore = score;
      }),
      loop.on("render:highScore", ({ highScore, isNewRecord }) => {
        this.highScore = highScore;
        this.isNewRecord = isNewRecord;
      }),
      loop.on("highScore:updated", ({ highScore, isNewRecord }) => {
        this.highScore = highScore;
        this.isNewRecord = isNewRecord;
      }),
      loop.on("render:run", ({ status }) => (this.status = status)),
    ]);
  }

  /** Present the shared button-free outcome layout after final score settles. */
  private showOutcome(elements: HudElements, outcome: RunOutcome): void {
    this.status = outcome;
    elements.runStatus.dataset.mode = outcome;
    this.setText("status", elements.runStatus, outcome);
    presentOutcomeOverlay(
      elements,
      outcome,
      this.latestScore,
      this.highScore,
      this.isNewRecord,
    );
  }

  /** Update text content only when changed to avoid per-frame DOM churn. */
  private setText(key: string, el: HTMLElement, text: string): void {
    if (this.lastText.get(key) === text) return;
    this.lastText.set(key, text);
    el.textContent = text;
  }

  /** Hide the overlay and restore active-play defaults. */
  private resetOverlay(elements: HudElements): void {
    elements.overlay.querySelector(".leaderboard")?.remove();
    this.titleShown = false;
    elements.overlay.hidden = true;
    elements.finalScore.hidden = true;
    elements.highScore.hidden = true;
    elements.restartPrompt.hidden = true;
    elements.overlayControls.hidden = false;
    this.setText("status", elements.runStatus, "playing");
  }

  /** Sync live player, score, wave, boss, life-award indicator, and title UI. */
  private sync(elements: HudElements): void {
    if (this.player) this.syncPlayer(elements, this.player);
    if (this.score) {
      this.setText("score", elements.score, String(this.score.score));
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
    if (elements.runStatus.dataset.mode !== this.status) {
      elements.runStatus.dataset.mode = this.status;
    }
    this.setText("status", elements.runStatus, this.status);

    if (this.status === "game-over" || this.status === "victory") {
      presentOutcomeOverlay(
        elements,
        this.status,
        this.latestScore,
        this.highScore,
        this.isNewRecord,
      );
      return;
    }
    if (!this.titleShown && this.status === "title") {
      this.titleShown = true;
      presentTitle(elements);
    }
  }

  /** Sync player lives, invulnerability badge, and boss extra-life award highlight. */
  private syncPlayer(elements: HudElements, player: PlayerSnapshot): void {
    this.setText("lives", elements.lives, String(player.lives));
    const shielded = player.invulnerabilityTicks > 0;
    this.setText("shield", elements.shield, shielded ? "SHIELD" : "VULNERABLE");
    elements.shield.dataset.active = String(shielded);
    const awarded = this.awardTicks > 0;
    elements.lifeAward.hidden = !awarded;
    elements.livesSlot.classList.toggle("life-awarded", awarded);
    if (awarded) {
      const opacity = Math.min(1, this.awardTicks / 24);
      elements.lifeAward.style.opacity = opacity.toFixed(2);
    } else {
      elements.lifeAward.style.opacity = "";
    }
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
}
