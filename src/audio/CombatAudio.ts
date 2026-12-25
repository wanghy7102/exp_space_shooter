import { bossBlast } from "./bossBlast";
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
  rumble: { from: 54, to: 38, seconds: 1.8, level: 0.11, wave: "sawtooth" },
} as const;

/** Drive combat cues and dedicated boss audio from simulation events. */
export class CombatAudio {
  private output?: GainNode;
  private context?: AudioContext;
  private activated = sessionActivated;
  private readonly soundtrack = new Soundtrack();
  private readonly activeNodes = new Set<AudioScheduledSourceNode>();
  private readonly finalBlastsPlayed = new Set<number>();
  private playing = false;
  private destroying = false;
  private paused = false;
  private muted = false;
  private rumblePlayedForWave = false;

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
        this.disposeNodes();
        this.soundtrack.dispose();
        void this.context?.close().catch(() => undefined);
      },
    ]);
  }

  /** Subscribe only to committed combat outcomes and boss staging/destruction beats. */
  private connectCues(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      this.connectLifecycleCues(loop),
      loop.on("projectile:spawn", ({ owner, secondary }) => {
        if (owner === "player" && !secondary) this.playCue("fire");
      }),
      loop.on("player:damaged", () => this.playCue("hit")),
      loop.on("player:shieldAbsorbed", () => this.playCue("pickup")),
      loop.on("satellite:destroyed", () => this.playCue("explosion")),
      loop.on("enemy:killed", ({ isBoss }) => {
        if (!isBoss) this.playCue("explosion");
      }),
      loop.on("boss:spawn", () => this.playCue("warning")),
      loop.on("pickup:collected", () => this.playCue("pickup")),
    ]);
  }

  /** Subscribe to run-status, wave reset, and boss staging/destruction audio events. */
  private connectLifecycleCues(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("render:run", ({ status }) => {
        const playing = status === "playing";
        const destroying = status === "destroying";
        const paused = status === "paused";
        if (
          playing === this.playing &&
          destroying === this.destroying &&
          paused === this.paused
        ) {
          return;
        }
        this.playing = playing;
        this.destroying = destroying;
        this.paused = paused;
        this.syncPlayback();
      }),
      loop.on("wave:start", () => {
        this.rumblePlayedForWave = false;
      }),
      loop.on("boss:staging", ({ phase }) => {
        if (phase === "rumble" && !this.rumblePlayedForWave) {
          this.rumblePlayedForWave = true;
          this.playCue("rumble");
        }
      }),
      loop.on("boss:destructionBeat", ({ bossId, kind, sector, nodeIndex }) => {
        this.playBossDestructionCue(bossId, kind, sector, nodeIndex);
      }),
    ]);
  }

  /** Play sector-distinct component explosions and strictly one final blast per boss kill. */
  private playBossDestructionCue(
    bossId: number,
    kind: "impact" | "final-blast",
    sector: number,
    nodeIndex: number,
  ): void {
    const final = kind === "final-blast";
    if (final) {
      if (this.finalBlastsPlayed.has(bossId)) return;
      this.finalBlastsPlayed.add(bossId);
      if (import.meta.env.DEV && import.meta.env.MODE === "browser-test") {
        document.documentElement.dataset.finalBlastCount = String(
          this.finalBlastsPlayed.size,
        );
      }
    }
    const context = this.context;
    if (!context || !this.output || !this.canPlayCue()) return;
    const source = context.createBufferSource();
    source.buffer = bossBlast(context, final, sector, nodeIndex);
    source.connect(this.output);
    this.activeNodes.add(source);
    source.onended = () => {
      this.activeNodes.delete(source);
      source.disconnect();
    };
    source.start();
  }

  /** Gate all effects on visibility and the active combat or destruction phase. */
  private canPlayCue(): boolean {
    return (
      !this.muted &&
      !this.paused &&
      !document.hidden &&
      (this.playing || this.destroying)
    );
  }

  /** Stop and disconnect every active scheduled source node on restart/disposal. */
  private disposeNodes(): void {
    for (const node of this.activeNodes) {
      try {
        node.stop();
      } catch {
        // Already stopped.
      }
      node.disconnect();
    }
    this.activeNodes.clear();
    this.finalBlastsPlayed.clear();
    if (import.meta.env.DEV && import.meta.env.MODE === "browser-test") {
      document.documentElement.dataset.activeAudioNodes = "0";
    }
  }

  /** Unlock sound after trusted browser input, allowing later input to retry playback. */
  private activate(): void {
    this.activated = true;
    sessionActivated = true;
    this.syncPlayback();
  }

  /** Synchronize AudioContext state with paused and audible flags. */
  private syncContextState(audible: boolean): void {
    const context = this.context;
    if (!context) return;
    if (this.paused && context.state === "running") {
      void context.suspend().catch(() => undefined);
    } else if (audible && !this.paused && context.state === "suspended") {
      void context.resume().catch(() => undefined);
    }
  }

  /** Unlock, mute, pause/suspend, and silence the soundtrack during destruction. */
  private syncPlayback(): void {
    const audible = this.activated && !this.muted && !document.hidden;
    if (audible) this.unlockContext();
    if (this.output) this.output.gain.value = audible && !this.paused ? 1 : 0;
    this.syncContextState(audible);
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
      if (!this.paused && this.context.state === "suspended") {
        void this.context.resume().catch(() => undefined);
      }
    } catch {
      // Browsers without Web Audio can still run the campaign.
    }
  }

  /** Reflect the effective mute preference on the native button. */
  private updateButton(button: HTMLButtonElement): void {
    button.textContent = this.muted ? "Unmute audio" : "Mute audio";
  }

  /** Play a predefined short oscillator envelope. */
  private playCue(name: keyof typeof cues): void {
    const cue = cues[name];
    this.playTone(cue.wave, cue.from, cue.to, cue.seconds, cue.level);
  }

  /** Play and track one oscillator envelope so pause and restart never leave tails. */
  private playTone(
    wave: OscillatorType,
    fromHz: number,
    toHz: number,
    seconds: number,
    level: number,
  ): void {
    const context = this.context;
    const output = this.output;
    if (!context || !output || !this.canPlayCue()) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime;
    const end = start + seconds;
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(fromHz, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), end);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(level, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, end);
    oscillator.connect(gain);
    gain.connect(output);
    this.activeNodes.add(oscillator);
    oscillator.onended = () => {
      this.activeNodes.delete(oscillator);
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
