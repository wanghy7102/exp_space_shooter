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
 * Own the current campaign wave and run status. Locks in the first outcome per
 * wave (`game-over` beats simultaneous `wave-clear` or `victory`), prevents
 * duplicate wave advances, and never starts wave 31.
 */
export class RunState {
  private status: RunStatus;
  private currentWave: number;

  /** Create run state starting at the given wave and initial status. */
  constructor(options: RunStateOptions = {}) {
    this.currentWave = options.initialWave ?? 1;
    this.status = options.initialStatus ?? "playing";
  }

  /** Subscribe to defeat, wave clear, campaign advance, and render events. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("player:defeated", () => this.finish(loop, "game-over")),
      loop.on("wave:cleared", ({ waveNumber }) => {
        const outcome: RunOutcome =
          waveNumber >= campaignConfig.totalWaves ? "victory" : "wave-clear";
        this.finish(loop, outcome);
      }),
      loop.on("campaign:nextWave", () => this.advanceWave(loop)),
      loop.on("render", () =>
        loop.emit({ type: "render:run", status: this.status }),
      ),
    ]);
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
    loop.emit({ type: "wave:start", waveNumber: this.currentWave });
  }
}
