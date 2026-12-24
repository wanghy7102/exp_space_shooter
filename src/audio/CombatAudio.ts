import { Soundtrack } from "./Soundtrack";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events } from "../events/types";

const soundPreference = "space-shooter:muted";
let sessionMuted: boolean | undefined;
let sessionActivated = false;

const cues = {
  fire: { from: 950, to: 260, seconds: 0.12, level: 0.065, wave: "triangle" },
  hit: { from: 205, to: 45, seconds: 0.24, level: 0.12, wave: "sawtooth" },
  explosion: {
    from: 125,
    to: 29,
    seconds: 0.28,
    level: 0.15,
    wave: "triangle",
  },
  warning: { from: 62, to: 94, seconds: 0.65, level: 0.18, wave: "sawtooth" },
  pickup: { from: 440, to: 880, seconds: 0.22, level: 0.075, wave: "sine" },
} as const;

/** Drive combat cues from simulation events and own the scene's audio context. */
export class CombatAudio {
  private output?: GainNode;
  private context?: AudioContext;
  private activated = sessionActivated;
  private readonly soundtrack = new Soundtrack();
  private playing = false;
  private paused = false;
  private muted = false;

  /** Bind user activation, mute, visibility and combat events for one scene. */
  connect(loop: EventLoop<Events>, button: HTMLButtonElement): Unsubscribe {
    this.muted = sessionMuted ?? readStoredMute();
    this.updateButton(button);

    const activate = (event: Event) => {
      if (event.target === button) return;
      this.activate();
    };
    const toggle = (event: MouseEvent) => {
      this.muted = !this.muted;
      sessionMuted = this.muted;
      if (event.detail > 0) button.blur();
      try {
        localStorage.setItem(soundPreference, this.muted ? "1" : "0");
      } catch {
        // The current session can still be muted with storage disabled.
      }
      this.updateButton(button);
      this.activate();
    };
    const sync = () => this.syncPlayback();
    window.addEventListener("keydown", activate, true);
    window.addEventListener("pointerdown", activate, true);
    document.addEventListener("visibilitychange", sync);
    button.addEventListener("click", toggle);

    return combineUnsubscribes([
      this.soundtrack.connect(loop),
      this.connectCues(loop),
      () => {
        window.removeEventListener("keydown", activate, true);
        window.removeEventListener("pointerdown", activate, true);
        document.removeEventListener("visibilitychange", sync);
        button.removeEventListener("click", toggle);
        this.soundtrack.dispose();
        void this.context?.close().catch(() => undefined);
      },
    ]);
  }

  /** Subscribe only to committed combat outcomes that should play a cue. */
  private connectCues(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("render:run", ({ status }) => {
        const playing = status === "playing";
        const paused = status === "paused";
        if (playing === this.playing && paused === this.paused) return;
        this.playing = playing;
        this.paused = paused;
        this.syncPlayback();
      }),
      loop.on("projectile:spawn", ({ owner, secondary }) => {
        if (owner === "player" && !secondary) this.playCue("fire");
      }),
      loop.on("player:damaged", () => this.playCue("hit")),
      loop.on("player:shieldAbsorbed", () => this.playCue("pickup")),
      loop.on("satellite:destroyed", () => this.playCue("explosion")),
      loop.on("enemy:killed", () => this.playCue("explosion")),
      loop.on("boss:spawn", () => this.playCue("warning")),
      loop.on("pickup:collected", () => this.playCue("pickup")),
    ]);
  }

  /** Unlock sound after trusted browser input, allowing later input to retry playback. */
  private activate(): void {
    this.activated = true;
    sessionActivated = true;
    this.syncPlayback();
  }

  /** Unlock the context on input and mute immediately during visibility changes. */
  private syncPlayback(): void {
    const audible = this.activated && !this.muted && !document.hidden;
    if (audible) this.unlockContext();
    if (this.output) this.output.gain.value = audible && !this.paused ? 1 : 0;
    this.soundtrack.setPlaying(audible && this.playing);
  }

  /** Initialize Web Audio if supported and resume after trusted input. */
  private unlockContext(): void {
    try {
      if (!this.context) {
        this.context = new AudioContext();
        this.output = this.context.createGain();
        this.output.connect(this.context.destination);
      }
      if (this.context.state === "suspended")
        void this.context.resume().catch(() => undefined);
    } catch {
      // Browsers without Web Audio can still run the campaign.
    }
  }

  /** Reflect the effective mute preference on the native button. */
  private updateButton(button: HTMLButtonElement): void {
    button.textContent = this.muted ? "Unmute audio" : "Mute audio";
  }

  /** Play an independent short oscillator envelope without buffering other cues. */
  private playCue(name: keyof typeof cues): void {
    const context = this.context;
    const output = this.output;
    if (!context || !output || this.muted || document.hidden || !this.playing)
      return;
    const cue = cues[name];
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime;
    const end = start + cue.seconds;

    oscillator.type = cue.wave;
    oscillator.frequency.setValueAtTime(cue.from, start);
    oscillator.frequency.exponentialRampToValueAtTime(cue.to, end);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(cue.level, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, end);
    oscillator.connect(gain);
    gain.connect(output);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(start);
    oscillator.stop(end);
  }
}

/** Restore the preference only when the current page has no newer choice. */
function readStoredMute(): boolean {
  try {
    return localStorage.getItem(soundPreference) === "1";
  } catch {
    return false;
  }
}
