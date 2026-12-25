import { bossPatternConfig } from "../config/bosses";
import type { BossPhase3Signature } from "../config/campaign";
import type { EventLoop } from "../events/EventLoop";
import type { Events } from "../events/types";

export interface VolleyOrigin {
  readonly x: number;
  readonly muzzleY: number;
  readonly speed: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly volleyIndex: number;
}

/** Return the unit vector from origin to target, defaulting straight down. */
export function aimUnitVector(
  originX: number,
  originY: number,
  targetX: number,
  targetY: number,
): { readonly x: number; readonly y: number } {
  const dx = targetX - originX;
  const dy = targetY - originY;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return { x: 0, y: 1 };
  return { x: dx / distance, y: dy / distance };
}

/** Rotate a 2D vector by `angleRad` radians. */
export function rotateVector(
  vx: number,
  vy: number,
  angleRad: number,
): { readonly x: number; readonly y: number } {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  return { x: vx * cos - vy * sin, y: vx * sin + vy * cos };
}

/** Emit one enemy projectile moving along `(dx, dy)` scaled by `speed`. */
function spawnShot(
  loop: EventLoop<Events>,
  x: number,
  y: number,
  dx: number,
  dy: number,
  speed: number,
): void {
  loop.emit({
    type: "projectile:spawn",
    owner: "enemy",
    x,
    y,
    vx: dx * speed,
    vy: dy * speed,
  });
}

/**
 * Emit a directional Phase 2 sweep arc biased left or right each volley so
 * the opposite lane stays open for dodging.
 */
export function firePhase2Sweep(
  loop: EventLoop<Events>,
  origin: VolleyOrigin,
): void {
  const side = origin.volleyIndex % 2 === 0 ? -1 : 1;
  const centerAngle = side * bossPatternConfig.phase2SweepOffsetRad;
  const count = bossPatternConfig.phase2SweepShotCount;
  const halfSpan = (count - 1) / 2;
  for (let i = 0; i < count; i++) {
    const angle =
      centerAngle + (i - halfSpan) * bossPatternConfig.phase2SweepStepRad;
    const dir = rotateVector(0, 1, angle);
    spawnShot(loop, origin.x, origin.muzzleY, dir.x, dir.y, origin.speed);
  }
}

/** Sector 1 Phase 3: twin angled fans splitting around a safe center corridor. */
function fireSplitTwin(loop: EventLoop<Events>, o: VolleyOrigin): void {
  for (const side of [-1, 1]) {
    const sx = o.x + side * bossPatternConfig.phase3SplitOffsetPx;
    for (let i = 0; i < bossPatternConfig.phase3SplitCount; i++) {
      const offset = i - (bossPatternConfig.phase3SplitCount - 1) / 2;
      const angle =
        side * 0.24 + offset * bossPatternConfig.phase3SplitSpreadRad;
      const dir = rotateVector(0, 1, angle);
      spawnShot(loop, sx, o.muzzleY, dir.x, dir.y, o.speed);
    }
  }
}

/** Sector 2 Phase 3: intersecting diagonal salvos leaving wide center and flank lanes. */
function fireCrossSalvo(loop: EventLoop<Events>, o: VolleyOrigin): void {
  const base = bossPatternConfig.phase3CrossSpreadRad;
  for (const side of [-1, 1]) {
    const originX = o.x + side * bossPatternConfig.phase3SplitOffsetPx;
    for (const step of [0, 1, 2]) {
      const dir = rotateVector(0, 1, -side * (base + step * 0.14));
      spawnShot(loop, originX, o.muzzleY, dir.x, dir.y, o.speed);
    }
  }
}

/** Sector 3 Phase 3: parted curtain arc with an explicit wide gap straight beneath the hull. */
function fireArcCurtain(loop: EventLoop<Events>, o: VolleyOrigin): void {
  const half = bossPatternConfig.phase3ArcCount / 2;
  for (const side of [-1, 1]) {
    for (let i = 0; i < half; i++) {
      const angle =
        side *
        (bossPatternConfig.phase3ArcGapRad +
          i * bossPatternConfig.phase3ArcStepRad);
      const dir = rotateVector(0, 1, angle);
      spawnShot(loop, o.x, o.muzzleY, dir.x, dir.y, o.speed);
    }
  }
}

/** Sector 4 Phase 3: horizontal wall salvo with one deliberate player-width+ dodge gap. */
function fireBastionWall(loop: EventLoop<Events>, o: VolleyOrigin): void {
  const gapSide = o.volleyIndex % 2 === 0 ? -1 : 1;
  const gapX = o.x + gapSide * bossPatternConfig.phase3WallGapOffsetPx;
  const half = (bossPatternConfig.phase3WallCount - 1) / 2;
  for (let i = -half; i <= half; i++) {
    const shotX = o.x + i * bossPatternConfig.phase3WallSpacingPx;
    // Skip shots near gapX so the wall leaves a wide, double-slot dodge lane.
    if (Math.abs(shotX - gapX) < bossPatternConfig.phase3WallSpacingPx * 0.85) {
      continue;
    }
    spawnShot(loop, shotX, o.muzzleY, 0, 1, o.speed * 0.92);
  }
}

/** Sector 5 Phase 3: flanking pincer fans aimed just outside the pilot center line. */
function fireRiftPincer(loop: EventLoop<Events>, o: VolleyOrigin): void {
  for (const side of [-1, 1]) {
    const ox = o.x + side * bossPatternConfig.phase3PincerOffsetPx;
    const aim = aimUnitVector(ox, o.muzzleY, o.targetX, o.targetY);
    const half = (bossPatternConfig.phase3PincerCount - 1) / 2;
    for (let i = 0; i < bossPatternConfig.phase3PincerCount; i++) {
      // Offset both flanking fans outward so the central dodge corridor stays wide open.
      const angle =
        side * 0.28 + (i - half) * bossPatternConfig.phase3PincerStepRad;
      const dir = rotateVector(aim.x, aim.y, angle);
      spawnShot(loop, ox, o.muzzleY, dir.x, dir.y, o.speed);
    }
  }
}

/** Sector 6 Phase 3: parallel center lance flanked by two angled sweeping rails. */
function fireEclipseLance(loop: EventLoop<Events>, o: VolleyOrigin): void {
  // Signatures fire only on odd Phase 3 volley indices (1, 3, 5...), so mod 4 alternates sides.
  const offset = o.volleyIndex % 4 === 1 ? -1 : 1;
  for (let i = 0; i < bossPatternConfig.phase3LanceCount; i++) {
    const lx =
      o.x +
      (i - (bossPatternConfig.phase3LanceCount - 1) / 2) *
        bossPatternConfig.phase3LanceOffsetPx;
    spawnShot(loop, lx, o.muzzleY, 0, 1, o.speed);
  }
  for (const side of [-1, 1]) {
    const dir = rotateVector(
      0,
      1,
      side * bossPatternConfig.phase3LanceSideAngleRad + offset * 0.08,
    );
    spawnShot(
      loop,
      o.x + side * bossPatternConfig.phase3SplitOffsetPx,
      o.muzzleY,
      dir.x,
      dir.y,
      o.speed * 0.95,
    );
  }
}

/** Dispatch the boss's sector-specific Phase 3 signature attack. */
export function firePhase3Signature(
  loop: EventLoop<Events>,
  signature: BossPhase3Signature,
  origin: VolleyOrigin,
): void {
  const handlers: Readonly<
    Record<BossPhase3Signature, (l: EventLoop<Events>, o: VolleyOrigin) => void>
  > = {
    "split-twin": fireSplitTwin,
    "cross-salvo": fireCrossSalvo,
    "arc-curtain": fireArcCurtain,
    "bastion-wall": fireBastionWall,
    "rift-pincer": fireRiftPincer,
    "eclipse-lance": fireEclipseLance,
  };
  handlers[signature](loop, origin);
}
