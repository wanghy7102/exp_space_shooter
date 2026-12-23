const soundtrackUrl = new URL("./deep-space.wav", import.meta.url).href;
const soundtrackVolume = 0.34;

/** Own one looping music element. Combat cues retain a separate Web Audio mix. */
export class Soundtrack {
  private readonly track = new Audio();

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
      this.track.volume = soundtrackVolume;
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
