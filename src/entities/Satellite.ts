import { viewport } from "../config";
import { getHazardSpec, type HazardKind } from "../config/hazards";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events, SatelliteSnapshot } from "../events/types";

interface ActiveHazard {
  readonly kind: HazardKind;
  readonly spawnX: number;
  readonly maxHp: number;
  x: number;
  y: number;
  vx: number;
  hp: number;
  warningTicks: number;
  ageTicks: number;
}

/** Clamp a numeric value into `[min, max]`. */
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** One telegraphed interactive hazard per scheduled encounter. Warning has no collider. */
export class Satellite {
  private current?: ActiveHazard;

  /** Track warning, descent, horizontal drift, damage, and removal independently of wave objectives. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("boss:aftermath", () => {
        this.current = undefined;
      }),
      loop.on("boss:staging", ({ phase }) => {
        if (phase === "clearing-drops" || phase === "empty-sky") {
          this.current = undefined;
        }
      }),
      loop.on("wave:start", () => {
        this.current = undefined;
      }),
      loop.on("satellite:incoming", ({ x, kind }) => {
        this.spawn(x, kind ?? "satellite");
      }),
      loop.on("satellite:damaged", ({ damage }) => {
        if (!this.current) return;
        this.current.hp = Math.max(0, this.current.hp - Math.max(1, damage));
      }),
      loop.on("move", () => this.advance()),
      loop.on("collectColliders", () => this.emitCollider(loop)),
      loop.on("satellite:destroyed", () => {
        this.current = undefined;
      }),
      loop.on("render", () =>
        loop.emit({ type: "render:satellite", satellite: this.snapshot() }),
      ),
    ]);
  }

  /** Initialize a fresh hazard from its spec definition. */
  private spawn(x: number, kind: HazardKind): void {
    const spec = getHazardSpec(kind);
    const bounceDir = x < viewport.width / 2 ? 1 : -1;
    const vx =
      spec.drift === "bounce" ? bounceDir * (spec.bounceVxPxPerTick ?? 0) : 0;
    this.current = {
      kind,
      spawnX: x,
      maxHp: spec.maxHp,
      x,
      y: spec.entryY,
      vx,
      hp: spec.maxHp,
      // The spawn phase precedes the first decrement on this same tick.
      warningTicks: spec.warningTicks + 1,
      ageTicks: 0,
    };
  }

  /** Emit the hazard's active collider metadata once its warning completes. */
  private emitCollider(loop: EventLoop<Events>): void {
    const hazard = this.current;
    if (!hazard || hazard.warningTicks > 0) return;
    const spec = getHazardSpec(hazard.kind);
    loop.emit({
      type: "collider:satellite",
      kind: hazard.kind,
      hp: hazard.hp,
      blastRadius: spec.blastRadius,
      damage: spec.damage,
      box: {
        x: hazard.x,
        y: hazard.y,
        halfWidth: spec.halfWidth,
        halfHeight: spec.halfHeight,
      },
    });
  }

  /** Count the incoming tick as the first full warning frame, then descend with drift. */
  private advance(): void {
    const hazard = this.current;
    if (!hazard) return;
    if (hazard.warningTicks > 0) {
      hazard.warningTicks -= 1;
      return;
    }
    const spec = getHazardSpec(hazard.kind);
    hazard.ageTicks += 1;
    hazard.y += spec.speedPxPerTick;
    this.applyDrift(hazard, spec);
    if (hazard.y > viewport.height + spec.halfHeight) {
      this.current = undefined;
    }
  }

  /** Update horizontal position for swaying or bouncing hazard variants. */
  private applyDrift(
    hazard: ActiveHazard,
    spec: ReturnType<typeof getHazardSpec>,
  ): void {
    const minX = spec.halfWidth;
    const maxX = viewport.width - spec.halfWidth;
    if (spec.drift === "sway") {
      const period = spec.swayPeriodTicks ?? 110;
      const amplitude = spec.swayAmplitudePx ?? 0;
      const phase = (hazard.ageTicks * Math.PI * 2) / period;
      hazard.x = clamp(hazard.spawnX + Math.sin(phase) * amplitude, minX, maxX);
      return;
    }
    if (spec.drift === "bounce") {
      hazard.x += hazard.vx;
      if (hazard.x <= minX) {
        hazard.x = minX;
        hazard.vx = Math.abs(hazard.vx);
      } else if (hazard.x >= maxX) {
        hazard.x = maxX;
        hazard.vx = -Math.abs(hazard.vx);
      }
    }
  }

  /** Build an immutable snapshot for hazard rendering. */
  private snapshot(): SatelliteSnapshot | undefined {
    const hazard = this.current;
    if (!hazard) return undefined;
    return {
      x: hazard.x,
      y: hazard.y,
      warningTicks: hazard.warningTicks,
      kind: hazard.kind,
      hp: hazard.hp,
      maxHp: hazard.maxHp,
    };
  }
}
