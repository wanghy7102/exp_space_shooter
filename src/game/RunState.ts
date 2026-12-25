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
 * on `player:defeated` (beating simultaneous clears and preventing extra life
 * awards). Defers victory and sector transitions until `finalizeOutcome` so
 * bonus and life-award reactions always drain first.
 */
export class RunState {
  private status: RunStatus;
  private stage: Events["boss:aftermath"]["stage"] | undefined;
  private currentWave: number;
  private pendingOutcome: RunOutcome | undefined;
  private pendingAutoAdvance = false;

  /** Create run state starting at the given wave and initial status. */
  constructor(options: RunStateOptions = {}) {
    this.currentWave = options.initialWave ?? 1;
    this.status = options.initialStatus ?? "playing";
  }

  /** Subscribe to defeat, wave clear, life award, outcome finalization, and render events. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("run:pause", () => this.setPaused(loop, true)),
      loop.on("run:togglePause", () =>
        this.setPaused(loop, this.status === "playing"),
      ),
      loop.on("player:defeated", () => {
        this.pendingOutcome = undefined;
        this.pendingAutoAdvance = false;
        this.stage = undefined;
        this.finish(loop, "game-over");
      }),
      loop.on("wave:cleared", ({ isBossWave }) => {
        if (this.status === "playing" && !isBossWave)
          this.pendingAutoAdvance = true;
      }),
      loop.on("boss:aftermath", ({ stage }) => {
        if (this.status === "playing") this.stage = stage;
      }),
      loop.on("boss:lifeAwarded", ({ waveNumber }) => {
        if (this.status !== "playing" || !this.stage) return;
        if (waveNumber !== this.currentWave) return;
        if (waveNumber === campaignConfig.totalWaves) {
          this.pendingOutcome = "victory";
        } else {
          this.pendingAutoAdvance = true;
        }
      }),
      loop.on("finalizeOutcome", () => this.finalize(loop)),
      loop.on("render", () =>
        loop.emit({
          type: "render:run",
          status:
            this.status === "playing" ? (this.stage ?? "playing") : this.status,
        }),
      ),
    ]);
  }

  /** Drain either a blocking outcome or a seamless wave/sector transition. */
  private finalize(loop: EventLoop<Events>): void {
    if (this.pendingAutoAdvance) {
      this.pendingAutoAdvance = false;
      this.autoAdvanceWave(loop);
      return;
    }
    if (!this.pendingOutcome) return;
    const outcome = this.pendingOutcome;
    this.pendingOutcome = undefined;
    this.stage = undefined;
    this.finish(loop, outcome);
  }

  /** Seamlessly advance to the next wave while keeping flight uninterrupted. */
  private autoAdvanceWave(loop: EventLoop<Events>): void {
    if (this.status !== "playing") return;
    if (this.currentWave >= campaignConfig.totalWaves) return;
    this.currentWave += 1;
    loop.emit({
      type: "wave:start",
      waveNumber: this.currentWave,
      seamless: true,
    });
    this.stage = undefined;
  }

  /** Apply pause commands only to a live run and publish the resulting state. */
  private setPaused(loop: EventLoop<Events>, paused: boolean): void {
    if (this.status !== (paused ? "playing" : "paused")) return;
    this.status = paused ? "paused" : "playing";
    loop.emit({ type: "run:pauseChanged", paused });
  }

  /** Lock in the first outcome for the active run and broadcast `run:ended`. */
  private finish(loop: EventLoop<Events>, outcome: RunOutcome): void {
    if (this.status !== "playing") return;
    this.status = outcome;
    loop.emit({ type: "run:ended", outcome });
  }
}
