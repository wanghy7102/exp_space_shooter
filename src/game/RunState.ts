import { campaignConfig } from "../config/campaign";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events, RunOutcome, RunStatus } from "../events/types";

export interface RunStateOptions {
  readonly initialWave?: number;
  readonly initialStatus?: RunStatus;
}

/**
 * Own the current campaign wave and run status. Locks in `game-over` immediately
 * on `player:defeated` (beating simultaneous clears). Defers boss `wave-clear`,
 * `victory`, and seamless regular wave transitions until `finalizeOutcome` so
 * bonus, upgrade, and checkpoint reactions always drain first, and never starts wave 31.
 */
export class RunState {
  private status: RunStatus;
  private currentWave: number;
  private pendingOutcome: RunOutcome | undefined;
  private pendingAutoAdvance = false;

  /** Create run state starting at the given wave and initial status. */
  constructor(options: RunStateOptions = {}) {
    this.currentWave = options.initialWave ?? 1;
    this.status = options.initialStatus ?? "playing";
  }

  /** Subscribe to defeat, wave clear, outcome finalization, advance, and render events. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("run:pause", () => this.setPaused(loop, true)),
      loop.on("run:togglePause", () =>
        this.setPaused(loop, this.status === "playing"),
      ),
      loop.on("player:defeated", () => {
        this.pendingOutcome = undefined;
        this.pendingAutoAdvance = false;
        this.finish(loop, "game-over");
      }),
      loop.on("wave:cleared", ({ waveNumber, isBossWave }) => {
        if (this.status !== "playing") return;
        if (waveNumber >= campaignConfig.totalWaves) {
          this.pendingOutcome = "victory";
          return;
        }
        if (isBossWave) {
          this.pendingOutcome = "wave-clear";
          return;
        }
        this.pendingAutoAdvance = true;
      }),
      loop.on("finalizeOutcome", () => this.finalize(loop)),
      loop.on("campaign:nextWave", () => this.advanceWave(loop)),
      loop.on("render", () =>
        loop.emit({ type: "render:run", status: this.status }),
      ),
    ]);
  }

  /** Drain either a blocking outcome or a seamless non-boss wave transition. */
  private finalize(loop: EventLoop<Events>): void {
    if (this.pendingAutoAdvance) {
      this.pendingAutoAdvance = false;
      this.autoAdvanceWave(loop);
      return;
    }
    if (!this.pendingOutcome) return;
    const outcome = this.pendingOutcome;
    this.pendingOutcome = undefined;
    this.finish(loop, outcome);
  }

  /** Seamlessly advance to the next wave while keeping play uninterrupted. */
  private autoAdvanceWave(loop: EventLoop<Events>): void {
    if (this.status !== "playing") return;
    if (this.currentWave >= campaignConfig.totalWaves) return;
    this.currentWave += 1;
    loop.emit({
      type: "wave:start",
      waveNumber: this.currentWave,
      seamless: true,
    });
  }

  /** Apply pause commands only to a live run and publish the resulting state. */
  private setPaused(loop: EventLoop<Events>, paused: boolean): void {
    if (this.status !== (paused ? "playing" : "paused")) return;
    this.status = paused ? "paused" : "playing";
    loop.emit({ type: "run:pauseChanged", paused });
  }

  /** Lock in the first outcome for the active wave and broadcast `run:ended`. */
  private finish(loop: EventLoop<Events>, outcome: RunOutcome): void {
    if (this.status !== "playing") return;
    this.status = outcome;
    loop.emit({ type: "run:ended", outcome });
  }

  /** Advance to the next wave strictly once from `wave-clear` and never past wave 30. */
  private advanceWave(loop: EventLoop<Events>): void {
    if (this.status !== "wave-clear") return;
    if (this.currentWave >= campaignConfig.totalWaves) return;
    this.currentWave += 1;
    this.status = "playing";
    this.pendingOutcome = undefined;
    loop.emit({ type: "wave:start", waveNumber: this.currentWave });
  }
}
