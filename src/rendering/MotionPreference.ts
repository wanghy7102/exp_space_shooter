import type { Unsubscribe } from "../events/EventLoop";

const storageKey = "space-shooter:reduced-motion";
let sessionPreference: boolean | undefined;

/** Follow the OS preference until the player explicitly picks a setting. */
export class MotionPreference {
  private readonly system = matchMedia("(prefers-reduced-motion: reduce)");
  private chosen = sessionPreference ?? readPreference();

  /** Read the effective preference, including live OS changes. */
  get reduced(): boolean {
    return this.chosen ?? this.system.matches;
  }

  /** Connect the accessible toggle and clean up when the scene is replaced. */
  connect(button: HTMLButtonElement): Unsubscribe {
    const sync = () =>
      button.setAttribute("aria-pressed", String(this.reduced));
    const toggle = (event: MouseEvent) => {
      this.chosen = !this.reduced;
      sessionPreference = this.chosen;
      if (event.detail > 0) button.blur();
      try {
        localStorage.setItem(storageKey, String(this.chosen));
      } catch {
        // The choice still applies for the current page.
      }
      sync();
    };
    button.addEventListener("click", toggle);
    this.system.addEventListener("change", sync);
    sync();
    return () => {
      button.removeEventListener("click", toggle);
      this.system.removeEventListener("change", sync);
    };
  }
}

/** Read a valid stored preference or leave the system default in effect. */
function readPreference(): boolean | undefined {
  try {
    const value = localStorage.getItem(storageKey);
    if (value === "true") return true;
    if (value === "false") return false;
  } catch {
    // Storage access is optional.
  }
  return undefined;
}
