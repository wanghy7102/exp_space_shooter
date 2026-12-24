import { campaignConfig } from "../config/campaign";
import {
  getSectorTheme,
  launchMixLevel,
  type MixLevel,
} from "../config/sectorThemes";
import { combineUnsubscribes, type EventLoop } from "../events/EventLoop";
import type { Events } from "../events/types";

const soundtrackUrl = new URL(
  "../../assets/shared/deep-space.wav",
  import.meta.url,
).href;
const cruise = getSectorTheme(1).music.cruise;

/** Approach a target without overshooting or jumping between mix levels. */
function approach(current: number, target: number, step: number): number {
  return current + Math.max(-step, Math.min(step, target - current));
}

/** Own one looping music element. Combat cues retain a separate Web Audio mix. */
export class Soundtrack {
  private readonly track = new Audio();

  /** Retain one playhead and ease the existing recording between encounter mixes. */
  connect(loop: EventLoop<Events>) {
    let launching = false;
    let wave = 1;
    let sector = 1;
    let pressure = 0;
    let stage = 0;
    let target: MixLevel = cruise;
    this.track.volume = cruise.volume;
    return combineUnsubscribes([
      loop.on("render:launch", ({ progress }) => {
        launching = progress < 1;
      }),
      loop.on("render:wave", (event) => {
        wave = event.wave.waveNumber;
        sector = event.wave.sector;
      }),
      loop.on("render:boss", ({ boss }) => {
        stage = boss?.stage ?? 0;
      }),
      loop.on("render:enemies", ({ enemies }) => {
        pressure = enemies.length;
      }),
      loop.on("present", () => {
        target = selectMix(launching, wave, sector, stage, pressure);
      }),
      loop.on("advance", () => {
        if (this.track.paused) return;
        const track = this.track;
        if (track.volume !== target.volume)
          track.volume = approach(track.volume, target.volume, 0.004);
        if (track.playbackRate !== target.rate)
          track.playbackRate = approach(track.playbackRate, target.rate, 0.002);
      }),
    ]);
  }

  /** Pause immediately when muted, hidden or between waves and resume in place. */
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
      // Autoplay or decode failures must leave gameplay and combat cues available.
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

/**
 * Select the adaptive mix envelope for the active sector and encounter state.
 * Boss stages always take priority over wave-level defaults across all 30 waves.
 */
export function selectMix(
  launching: boolean,
  wave: number,
  sector: number,
  stage: number,
  pressure: number,
): MixLevel {
  if (launching) return launchMixLevel;
  const { music } = getSectorTheme(sector);
  if (stage === 3) return music.critical;
  if (stage > 0) return music.boss;
  const waveInSector =
    ((Math.max(1, wave) - 1) % campaignConfig.bossInterval) + 1;
  if (wave > 1 && waveInSector === 1) return music.arrival;
  if (pressure >= 3 || waveInSector >= 4) return music.combat;
  return music.cruise;
}
