import { playerConfig } from "../config";
import { pickupConfig } from "../config/campaign";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events, PickupKind, PickupSnapshot } from "../events/types";

interface PickupRecord {
  readonly id: number;
  readonly kind: PickupKind;
  readonly x: number;
  y: number;
}

/**
 * Own falling temporary pickups, emit miss events when they leave the bottom
 * edge, and grant single collection when touched by the player.
 */
export class PickupPool {
  private readonly pickups = new Map<number, PickupRecord>();
  private nextId = 1;

  /** Subscribe to spawning, enemy drops, movement, collection, wave start, and render events. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("boss:aftermath", () => this.pickups.clear()),
      loop.on("wave:start", ({ seamless }) => {
        if (!seamless) this.pickups.clear();
      }),
      loop.on("pickup:spawn", ({ kind, x, y }) => this.spawn(kind, x, y)),
      loop.on("enemy:killed", ({ dropPickup, x, y }) => {
        if (dropPickup) this.spawn(dropPickup, x, y);
      }),
      loop.on("move", () => this.stepAll(loop)),
      loop.on("collectColliders", () => this.emitColliders(loop)),
      loop.on("collision:playerCollectedPickup", ({ pickupId }) =>
        this.collect(loop, pickupId),
      ),
      loop.on("render", () =>
        loop.emit({
          type: "render:pickups",
          pickups: this.createSnapshots(),
        }),
      ),
    ]);
  }

  /** Create a new falling pickup record. */
  private spawn(kind: PickupKind, x: number, y: number): void {
    const id = this.nextId;
    this.nextId += 1;
    // An entering or retreating ship can be destroyed while its center is offscreen.
    const lane = Math.max(playerConfig.minX, Math.min(playerConfig.maxX, x));
    this.pickups.set(id, { id, kind, x: lane, y });
  }

  /** Fall downward and emit `pickup:missed` once a pickup exits the bottom edge. */
  private stepAll(loop: EventLoop<Events>): void {
    for (const [id, pickup] of Array.from(this.pickups.entries())) {
      pickup.y += pickupConfig.fallSpeedPxPerTick;
      if (pickup.y > pickupConfig.escapeY) {
        this.pickups.delete(id);
        loop.emit({
          type: "pickup:missed",
          pickupId: pickup.id,
          kind: pickup.kind,
        });
      }
    }
  }

  /** Emit collision boxes for all active falling pickups. */
  private emitColliders(loop: EventLoop<Events>): void {
    for (const pickup of this.pickups.values()) {
      loop.emit({
        type: "collider:pickup",
        pickupId: pickup.id,
        kind: pickup.kind,
        box: {
          x: pickup.x,
          y: pickup.y,
          halfWidth: pickupConfig.halfWidth,
          halfHeight: pickupConfig.halfHeight,
        },
      });
    }
  }

  /** Remove a pickup once and notify subscribers of its temporary effect duration. */
  private collect(loop: EventLoop<Events>, pickupId: number): void {
    const pickup = this.pickups.get(pickupId);
    if (!pickup) return;
    this.pickups.delete(pickupId);
    const durationTicks = {
      shield: pickupConfig.shieldDurationTicks,
      overcharge: pickupConfig.overchargeDurationTicks,
      weapon: 0,
      missile: pickupConfig.specialDurationTicks,
      blast: pickupConfig.specialDurationTicks,
    }[pickup.kind];
    loop.emit({
      type: "pickup:collected",
      pickupId: pickup.id,
      kind: pickup.kind,
      durationTicks,
    });
  }

  /** Build immutable snapshots for rendering. */
  private createSnapshots(): PickupSnapshot[] {
    const snapshots: PickupSnapshot[] = [];
    for (const pickup of this.pickups.values()) {
      snapshots.push({
        id: pickup.id,
        kind: pickup.kind,
        x: pickup.x,
        y: pickup.y,
      });
    }
    return snapshots;
  }
}
