import { combineUnsubscribes, type EventLoop } from "../events/EventLoop";
import type { Events } from "../events/types";
const soundtrackUrl = new URL("./deep-space.wav", import.meta.url).href;

const cruise = { volume: 0.29, rate: 1 };
const mixes = {
  launch: { volume: 0.18, rate: 0.92 },
  cruise,
  combat: { volume: 0.36, rate: 1.045 },
  boss: { volume: 0.43, rate: 1.1 },
  critical: { volume: 0.46, rate: 1.15 },
  arrival: { volume: 0.26, rate: 0.97 },
} as const;

/** Approach a target without overshooting or jumping between mix levels. */
function approach(current: number, target: number, step: number) {
  return current + Math.max(-step, Math.min(step, target - current));
}

/** Own one looping music element. Combat cues retain a separate Web Audio mix. */
export class Soundtrack {
  private readonly track = new Audio();

  /** Retain one playhead and ease the existing recording between encounter mixes. */
  connect(loop: EventLoop<Events>) {
    let launching = false;
    let wave = 1;
    let pressure = 0;
    let stage = 0;
    let target: typeof cruise = cruise;
    this.track.volume = cruise.volume;
    return combineUnsubscribes([
      // Resume from the silent reward at arrival intensity, without a loud boss tail.
      loop.on("wave:start", ({ waveNumber }) => {
        if (waveNumber === 6) {
          target = mixes.arrival;
          this.track.volume = target.volume;
          this.track.playbackRate = target.rate;
        }
      }),
      loop.on("render:launch", ({ progress }) => {
        launching = progress < 1;
      }),
      loop.on("render:wave", (event) => {
        wave = event.wave.waveNumber;
      }),
      loop.on("render:boss", ({ boss }) => {
        stage = boss?.stage ?? 0;
      }),
      loop.on("render:enemies", ({ enemies }) => {
        pressure = enemies.length;
      }),
      loop.on("present", () => {
        target = selectMix(launching, wave, stage, pressure);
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

/** The opening sector builds toward the boss, then relaxes on entering the next sector. */
function selectMix(
  launching: boolean,
  wave: number,
  stage: number,
  pressure: number,
) {
  if (launching) return mixes.launch;
  if (wave === 6) return mixes.arrival;
  if (wave > 6) return cruise;
  if (stage === 3) return mixes.critical;
  if (stage) return mixes.boss;
  return pressure >= 3 || wave >= 4 ? mixes.combat : cruise;
}
