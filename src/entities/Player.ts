import {
  piercingLevel,
  buildVolley,
  type SpecialTimers,
} from "../config/weapons";
import { playerConfig } from "../config";
import { computePlayerStats, pickupConfig } from "../config/campaign";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { AxisInput, Events, PickupKind } from "../events/types";

export interface PlayerOptions {
  readonly initialLives?: number;
  readonly initialWeaponLevel?: number;
}

/** Clamp a numeric value into the closed interval `[min, max]`. */
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Own player position, sustained fire, remaining lives (uncapped),
 * invulnerability, and temporary pickup timers.
 */
export class Player {
  private stage: Events["boss:aftermath"]["stage"] | undefined;
  private stagingFrozen = false;
  private x = playerConfig.startX;
  private y = playerConfig.startY;
  private moveX: AxisInput = 0;
  private moveY: AxisInput = 0;
  private fireQueued = false;
  private fireHeld = false;
  private repeatInTicks = 0;
  private lives: number;
  private invulnerabilityTicks = 0;
  private tempShieldTicks = 0;
  private tempOverchargeTicks = 0;
  private weaponLevel: number;
  private readonly specials: SpecialTimers = { missile: 0, blast: 0 };
  private readonly cooldown: SpecialTimers = { missile: 0, blast: 0 };

  /** Create a player with optional starting lives and cannon stage. */
  constructor(options: PlayerOptions = {}) {
    this.weaponLevel = options.initialWeaponLevel ?? 0;
    this.lives = options.initialLives ?? playerConfig.initialLives;
  }

  /** Subscribe to input, campaign progression, simulation phases, damage, and render snapshots. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      this.connectProgression(loop),
      this.connectInput(loop),
      loop.on("move", () => this.step(loop)),
      loop.on("collectColliders", () => this.emitCollider(loop)),
      loop.on("player:hit", ({ source }) => this.applyHit(loop, source)),
      loop.on("render", () => this.emitSnapshot(loop)),
    ]);
  }

  /** Subscribe to boss aftermath, staging freeze, extra lives, waves, and pickups. */
  private connectProgression(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("boss:aftermath", ({ stage }) => {
        this.stage = stage;
        this.stagingFrozen = false;
        this.fireHeld = false;
        this.fireQueued = false;
      }),
      loop.on("boss:staging", ({ phase }) => {
        this.stagingFrozen =
          phase === "empty-sky" ||
          phase === "rumble" ||
          phase === "shadow" ||
          phase === "approach";
      }),
      loop.on("boss:lifeAwarded", () => {
        if (this.lives <= 0) return;
        this.lives += 1;
        loop.emit({
          type: "player:livesChanged",
          lives: this.lives,
          awarded: true,
        });
      }),
      loop.on("wave:start", ({ seamless }) => this.handleWaveStart(seamless)),
      loop.on("loadout:changed", ({ weaponLevel }) => {
        this.weaponLevel = weaponLevel;
      }),
      loop.on("pickup:collected", ({ kind }) => this.applyPickup(kind)),
    ]);
  }

  /** Subscribe to movement, fire, release, and pause control boundaries. */
  private connectInput(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("input:move", ({ x, y }) => {
        this.moveX = x;
        this.moveY = y;
      }),
      loop.on("input:fire", () => {
        this.fireQueued = true;
        this.fireHeld = true;
      }),
      loop.on("input:releaseFire", () => {
        // Preserve a tap that began and ended between simulation ticks.
        this.fireHeld = false;
      }),
      loop.on("run:pauseChanged", () => this.releaseControls()),
    ]);
  }

  /** Discard steering and queued shots at an input boundary. */
  private releaseControls(): void {
    this.moveX = this.moveY = 0;
    this.fireHeld = this.fireQueued = false;
  }

  /** Clear aftermath staging while preserving seamless flight steering. */
  private handleWaveStart(seamless?: boolean): void {
    this.stage = undefined;
    this.stagingFrozen = false;
    if (!seamless) {
      this.releaseControls();
    }
  }

  /** Grant or refresh a temporary pickup effect duration. */
  private applyPickup(kind: PickupKind): void {
    const stats = computePlayerStats(this.tempOverchargeTicks > 0);
    if (kind === "shield") {
      this.tempShieldTicks = stats.shieldPickupDurationTicks;
      return;
    }
    if (kind === "overcharge") {
      this.tempOverchargeTicks = pickupConfig.overchargeDurationTicks;
    }
    if (kind === "missile" || kind === "blast") {
      this.specials[kind] = pickupConfig.specialDurationTicks;
    }
  }

  /** Tick down post-hit invulnerability and temporary pickup durations. */
  private advanceTimers(loop: EventLoop<Events>): void {
    for (const kind of ["missile", "blast"] as const) {
      if (this.cooldown[kind] > 0) this.cooldown[kind]--;
      if (this.specials[kind] > 0 && --this.specials[kind] === 0)
        loop.emit({ type: "pickup:expired", kind });
    }
    // Decrement before collision resolution: hit on tick T sets 90; tick T+89
    // decrements to 1 (last protected tick); tick T+90 reaches 0 (vulnerable).
    if (this.invulnerabilityTicks > 0) {
      this.invulnerabilityTicks -= 1;
    }
    if (this.tempShieldTicks > 0) {
      this.tempShieldTicks -= 1;
      if (this.tempShieldTicks === 0) {
        loop.emit({ type: "pickup:expired", kind: "shield" });
      }
    }
    if (this.tempOverchargeTicks > 0) {
      this.tempOverchargeTicks -= 1;
      if (this.tempOverchargeTicks === 0) {
        loop.emit({ type: "pickup:expired", kind: "overcharge" });
      }
    }
  }

  /**
   * Advance timers (frozen during boss destruction), move within clamped bounds,
   * publish player position, and emit straight-up shots on the simulation clock.
   */
  private step(loop: EventLoop<Events>): void {
    if (!this.stage && !this.stagingFrozen) this.advanceTimers(loop);
    const stats = computePlayerStats(this.tempOverchargeTicks > 0);

    const scale = this.moveX !== 0 && this.moveY !== 0 ? Math.SQRT1_2 : 1;
    const stepDistance = stats.moveSpeedPxPerTick * scale;
    this.x = clamp(
      this.x + this.moveX * stepDistance,
      playerConfig.minX,
      playerConfig.maxX,
    );
    this.y = clamp(
      this.y + this.moveY * stepDistance,
      playerConfig.minY,
      playerConfig.maxY,
    );

    loop.emit({ type: "player:position", x: this.x, y: this.y });

    if (this.stage) return;
    if (this.fireQueued || (this.fireHeld && --this.repeatInTicks <= 0)) {
      this.repeatInTicks = playerConfig.fireIntervalTicks;
      this.fireQueued = false;
      for (const shot of buildVolley(
        this.x,
        this.y,
        stats,
        this.weaponLevel,
        this.specials,
        this.cooldown,
      ))
        loop.emit(shot);
    }
  }

  /** Emit the player's current axis-aligned collider box. */
  private emitCollider(loop: EventLoop<Events>): void {
    loop.emit({
      type: "collider:player",
      box: {
        x: this.x,
        y: this.y,
        halfWidth: playerConfig.hitHalfWidth,
        halfHeight: playerConfig.hitHalfHeight,
      },
    });
  }

  /** Emit an immutable player snapshot for rendering and HUD sync. */
  private emitSnapshot(loop: EventLoop<Events>): void {
    const stats = computePlayerStats(this.tempOverchargeTicks > 0);
    loop.emit({
      type: "render:player",
      player: {
        x: this.x,
        y: this.y,
        lives: this.lives,
        invulnerabilityTicks: this.invulnerabilityTicks,
        tempShieldTicks: this.tempShieldTicks,
        tempOverchargeTicks: this.tempOverchargeTicks,
        weaponLevel: this.weaponLevel,
        missileTicks: this.specials.missile,
        blastTicks: this.specials.blast,
        shotDamage:
          stats.shotDamage + Number(this.weaponLevel >= piercingLevel),
      },
    });
  }

  /** Apply one unprotected hit, consuming a temporary shield first if active. */
  private applyHit(
    loop: EventLoop<Events>,
    source: Events["player:hit"]["source"],
  ): void {
    if (this.lives <= 0 || this.invulnerabilityTicks > 0) return;

    if (this.tempShieldTicks > 0) {
      this.tempShieldTicks = 0;
      this.invulnerabilityTicks = pickupConfig.shieldAbsorbInvulnerabilityTicks;
      loop.emit({ type: "player:shieldAbsorbed", source });
      loop.emit({ type: "pickup:expired", kind: "shield" });
      return;
    }

    const stats = computePlayerStats(this.tempOverchargeTicks > 0);
    this.lives -= 1;
    this.tempOverchargeTicks = 0;
    for (const kind of ["missile", "blast"] as const) {
      this.specials[kind] = 0;
      this.cooldown[kind] = 0;
    }

    if (this.lives <= 0) {
      loop.emit({
        type: "player:damaged",
        livesRemaining: 0,
        invulnerabilityTicks: 0,
      });
      loop.emit({ type: "player:defeated" });
      return;
    }

    this.invulnerabilityTicks = stats.invulnerabilityDurationTicks;
    loop.emit({
      type: "player:damaged",
      livesRemaining: this.lives,
      invulnerabilityTicks: this.invulnerabilityTicks,
    });
  }
}
