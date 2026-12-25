import { getSectorBounds, getStepInSector } from "../config/sectorBounds";
import {
  getSectorTheme,
  launchMixLevel,
  type MixLevel,
} from "../config/sectorThemes";
import { combineUnsubscribes, type EventLoop } from "../events/EventLoop";
import type { BossStagingPhase, Events } from "../events/types";

const soundtrackUrl = new URL(
  "../../assets/shared/deep-space.wav",
  import.meta.url,
).href;
const cruise = getSectorTheme(1).music.cruise;
const rumbleUnderLevel: MixLevel = { volume: 0.08, rate: 0.9 };

/** Approach a target without overshooting or jumping between mix levels. */
function approach(current: number, target: number, step: number): number {
  return current + Math.max(-step, Math.min(step, target - current));
}

/** Own one looping music element. Combat cues retain a separate Web Audio mix. */
export class Soundtrack {
  private readonly track = new Audio();

  /** Retain one playhead and ease the existing recording between encounter mixes. */
  connect(loop: EventLoop<Events>) {
    const state = {
      launching: false,
      wave: 1,
      sector: 1,
      pressure: 0,
      stage: 0,
      stagingPhase: undefined as BossStagingPhase | undefined,
      target: cruise,
    };
    this.track.volume = cruise.volume;
    return combineUnsubscribes([
      loop.on("render:launch", ({ progress }) => {
        state.launching = progress < 1;
      }),
      loop.on("render:wave", ({ wave }) => {
        state.wave = wave.waveNumber;
        state.sector = wave.sector;
      }),
      loop.on("render:boss", ({ boss }) => {
        state.stage = boss?.stage ?? 0;
      }),
      loop.on("render:bossStaging", ({ staging }) => {
        state.stagingPhase = staging?.phase;
      }),
      loop.on("render:enemies", ({ enemies }) => {
        state.pressure = enemies.length;
      }),
      loop.on("present", () => {
        state.target = selectMix(
          state.launching,
          state.wave,
          state.sector,
          state.stage,
          state.pressure,
          state.stagingPhase,
        );
      }),
      loop.on("advance", () => this.easeToward(state.target)),
    ]);
  }

  /** Ease track volume and playback rate smoothly toward the target mix. */
  private easeToward(target: MixLevel): void {
    if (this.track.paused) return;
    if (this.track.volume !== target.volume) {
      this.track.volume = approach(this.track.volume, target.volume, 0.006);
    }
    if (this.track.playbackRate !== target.rate) {
      this.track.playbackRate = approach(
        this.track.playbackRate,
        target.rate,
        0.003,
      );
    }
  }

  /** Pause immediately when muted, hidden or during boss destruction and resume in place. */
  setPlaying(playing: boolean): void {
    if (!playing) {
      this.track.pause();
      return;
    }
    if (!this.track.hasAttribute("src")) {
      this.track.hidden = true;
      this.track.dataset.testid = "soundtrack";
      this.track.loop = true;
      this.track.src = soundtrackUrl;
      document.body.append(this.track);
    }
    if (this.track.paused) {
      void this.track.play().catch(() => undefined);
    }
  }

  /** Stop playback and detach the previous scene's element before retry. */
  dispose(): void {
    this.track.pause();
    this.track.removeAttribute("src");
    this.track.load();
    this.track.remove();
  }
}

/** Return the boss/staging mix override when active, or undefined for regular combat. */
function selectBossOverride(
  music: ReturnType<typeof getSectorTheme>["music"],
  stage: number,
  stagingPhase?: BossStagingPhase,
): MixLevel | undefined {
  if (stagingPhase === "rumble" || stagingPhase === "shadow") {
    return rumbleUnderLevel;
  }
  if (stagingPhase === "approach") return music.boss;
  if (stage === 3) return music.critical;
  return stage > 0 ? music.boss : undefined;
}

/**
 * Select the adaptive mix envelope for the active sector and encounter state.
 * Boss staging fades under rumble and swells on approach across all 84 waves.
 */
export function selectMix(
  launching: boolean,
  wave: number,
  sector: number,
  stage: number,
  pressure: number,
  stagingPhase?: BossStagingPhase,
): MixLevel {
  if (launching) return launchMixLevel;
  const { music } = getSectorTheme(sector);
  const override = selectBossOverride(music, stage, stagingPhase);
  if (override) return override;
  const bound = getSectorBounds(sector);
  const stepInSector = getStepInSector(wave);
  if (wave > 1 && stepInSector === 1) return music.arrival;
  if (pressure >= 3 || stepInSector >= Math.max(2, bound.regularCount - 1)) {
    return music.combat;
  }
  return music.cruise;
}
