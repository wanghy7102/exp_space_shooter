import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type {
  Events,
  PlayerSnapshot,
  RunOutcome,
  RunStatus,
  WaveSnapshot,
} from "../events/types";

interface HudElements {
  readonly lives: HTMLElement;
  readonly remaining: HTMLElement;
  readonly shield: HTMLElement;
  readonly runStatus: HTMLElement;
  readonly overlay: HTMLElement;
  readonly outcome: HTMLElement;
  readonly detail: HTMLElement;
  readonly retryButton: HTMLButtonElement;
}

/** Look up a required element by its `data-testid` attribute. */
function byTestId<T extends HTMLElement>(id: string): T | null {
  return document.querySelector<T>(`[data-testid="${id}"]`);
}

/** Query and validate the DOM nodes required by the M1 HUD overlay. */
function queryHudElements(): HudElements | undefined {
  const lives = byTestId<HTMLElement>("lives");
  const remaining = byTestId<HTMLElement>("enemies-remaining");
  const shield = byTestId<HTMLElement>("shield-status");
  const runStatus = byTestId<HTMLElement>("run-status");
  const overlay = byTestId<HTMLElement>("run-overlay");
  const outcome = byTestId<HTMLElement>("run-outcome");
  const detail = byTestId<HTMLElement>("run-detail");
  const retryButton = byTestId<HTMLButtonElement>("retry-button");
  if (
    !lives ||
    !remaining ||
    !shield ||
    !runStatus ||
    !overlay ||
    !outcome ||
    !detail ||
    !retryButton
  ) {
    return undefined;
  }
  return {
    lives,
    remaining,
    shield,
    runStatus,
    overlay,
    outcome,
    detail,
    retryButton,
  };
}

/**
 * Mirror live run state into the minimal M1 DOM HUD and manage the
 * keyboard-focusable end-of-run Retry overlay.
 */
export class HudAdapter {
  private player: PlayerSnapshot | undefined;
  private wave: WaveSnapshot | undefined;
  private status: RunStatus = "playing";
  private lastLives = "";
  private lastRemaining = "";
  private lastShield = "";
  private lastStatus = "";

  /** Bind HUD updates and the Retry button, cleaning up on scene shutdown. */
  connect(loop: EventLoop<Events>, onRetry: () => void): Unsubscribe {
    const elements = queryHudElements();
    if (!elements) return () => undefined;

    this.resetOverlay(elements);
    const handleRetryClick = (): void => onRetry();
    elements.retryButton.addEventListener("click", handleRetryClick);

    const stopEvents = combineUnsubscribes([
      loop.on("render:player", ({ player }) => {
        this.player = player;
      }),
      loop.on("render:wave", ({ wave }) => {
        this.wave = wave;
      }),
      loop.on("render:run", ({ status }) => {
        this.status = status;
      }),
      loop.on("present", () => this.sync(elements)),
      loop.on("run:ended", ({ outcome }) =>
        this.showOutcome(elements, outcome),
      ),
    ]);

    return combineUnsubscribes([
      stopEvents,
      () => elements.retryButton.removeEventListener("click", handleRetryClick),
      () => this.resetOverlay(elements),
    ]);
  }

  /** Hide the overlay and restore initial HUD labels. */
  private resetOverlay(elements: HudElements): void {
    elements.overlay.hidden = true;
    elements.runStatus.textContent = "playing";
    this.lastStatus = "playing";
  }

  /** Update changed HUD counters without thrashing the DOM each frame. */
  private sync(elements: HudElements): void {
    if (this.player) {
      const livesText = String(this.player.lives);
      if (livesText !== this.lastLives) {
        this.lastLives = livesText;
        elements.lives.textContent = livesText;
      }

      const shieldText =
        this.player.invulnerabilityTicks > 0 ? "SHIELD" : "VULNERABLE";
      if (shieldText !== this.lastShield) {
        this.lastShield = shieldText;
        elements.shield.textContent = shieldText;
        elements.shield.dataset.active = String(
          this.player.invulnerabilityTicks > 0,
        );
      }
    }

    if (this.wave) {
      const remainingText = String(this.wave.remainingEnemies);
      if (remainingText !== this.lastRemaining) {
        this.lastRemaining = remainingText;
        elements.remaining.textContent = remainingText;
      }
    }

    if (this.status !== this.lastStatus) {
      this.lastStatus = this.status;
      elements.runStatus.textContent = this.status;
    }
  }

  /** Reveal the end-of-run overlay and move keyboard focus to Retry. */
  private showOutcome(elements: HudElements, outcome: RunOutcome): void {
    elements.runStatus.textContent = outcome;
    this.lastStatus = outcome;
    elements.outcome.textContent =
      outcome === "wave-clear" ? "Wave Clear" : "Game Over";
    elements.detail.textContent =
      outcome === "wave-clear"
        ? "Wave 1 cleared. Press Enter, R, or click Retry to play again."
        : "Out of lives. Press Enter, R, or click Retry to try again.";
    elements.overlay.hidden = false;
    elements.retryButton.focus();
  }
}
