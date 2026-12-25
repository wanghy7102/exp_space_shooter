import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events } from "../events/types";
import { isValidHighScore } from "../storage/HighScoreStorage";

/** Sanitize an untrusted score number into a valid nonnegative safe integer. */
function normalizeScore(value: number | undefined): number {
  if (value === undefined || !isValidHighScore(value)) return 0;
  return value;
}

/**
 * Compare the final settled run score against the local best once per run
 * outcome and request persistence only when a strictly higher score is achieved.
 */
export class HighScoreSystem {
  private highScore: number;
  private latestScore: number;
  private isNewRecord = false;
  private finalized = false;

  /** Seed the system with the loaded local best and initial run score. */
  constructor(initialHighScore = 0, initialScore = 0) {
    this.highScore = normalizeScore(initialHighScore);
    this.latestScore = normalizeScore(initialScore);
  }

  /** Subscribe to score updates, run end, and render snapshot events. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("score:updated", ({ score }) => {
        this.latestScore = normalizeScore(score);
      }),
      loop.on("run:ended", () => this.finalize(loop)),
      loop.on("render", () =>
        loop.emit({
          type: "render:highScore",
          highScore: this.highScore,
          isNewRecord: this.isNewRecord,
        }),
      ),
    ]);
  }

  /** Record a new high score strictly once per completed run. */
  private finalize(loop: EventLoop<Events>): void {
    if (this.finalized) return;
    this.finalized = true;
    if (this.latestScore > this.highScore) {
      this.highScore = this.latestScore;
      this.isNewRecord = true;
      loop.emit({ type: "highScore:save", highScore: this.highScore });
    } else {
      this.isNewRecord = false;
    }
    loop.emit({
      type: "highScore:updated",
      highScore: this.highScore,
      isNewRecord: this.isNewRecord,
    });
  }
}
