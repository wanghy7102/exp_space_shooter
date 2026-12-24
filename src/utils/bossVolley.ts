import { projectileConfig } from "../config";
import { bossConfig, type BossAttackPattern } from "../config/campaign";
import type { EventLoop } from "../events/EventLoop";
import type { Events } from "../events/types";
import type { BossWaveSpec } from "../config/campaign";
export interface Battery {
  x: number;
  y: number;
  stage: 1 | 2 | 3;
  leftHp: number;
  rightHp: number;
  spec: BossWaveSpec;
  patternIndex: number;
}
/** Return the unit vector from origin to target, defaulting straight down. */
function aimUnitVector(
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
function rotateVector(
  vx: number,
  vy: number,
  angleRad: number,
): { readonly x: number; readonly y: number } {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  return { x: vx * cos - vy * sin, y: vx * sin + vy * cos };
}

/** Map spread pattern names to odd projectile counts. */
function spreadCountFor(pattern: BossAttackPattern): number {
  if (pattern === "spread-3") return 3;
  if (pattern === "spread-5") return 5;
  return 7;
}

/** Emit the projectile volley for the boss's active attack pattern. */
export function fireCurrentPattern(
  loop: EventLoop<Events>,
  boss: Battery,
  targetX: number,
  targetY: number,
): void {
  const pattern =
    boss.stage === 3
      ? "spread-7"
      : (boss.spec.patterns[boss.patternIndex] ?? "spread-3");
  const muzzleY =
    boss.y + bossConfig.halfHeight + projectileConfig.enemy.halfHeight;
  const speed = boss.spec.shotSpeedPxPerTick;

  // The second phase brings both wing cannons online. Each can be disabled independently.
  if (boss.stage >= 2) {
    for (const side of [-1, 1]) {
      if ((side < 0 ? boss.leftHp : boss.rightHp) > 0)
        fireAimedBurst(
          loop,
          boss.x + side * bossConfig.cannonOffset,
          muzzleY,
          speed,
          1,
          targetX,
          targetY,
        );
    }
  }
  if (pattern === "aimed-burst-2" || pattern === "aimed-burst-3") {
    const count = pattern === "aimed-burst-2" ? 2 : 3;
    fireAimedBurst(loop, boss.x, muzzleY, speed, count, targetX, targetY);
    return;
  }

  fireSpread(loop, boss.x, muzzleY, speed, pattern);
}
/** Fan shots symmetrically about the center gun. */
function fireSpread(
  loop: EventLoop<Events>,
  x: number,
  muzzleY: number,
  speed: number,
  pattern: BossAttackPattern,
) {
  const count = spreadCountFor(pattern);
  const halfSpan = (count - 1) / 2;
  for (let i = 0; i < count; i++) {
    const angle = (i - halfSpan) * bossConfig.spreadAngleStepRad;
    const dir = rotateVector(0, 1, angle);
    loop.emit({
      type: "projectile:spawn",
      owner: "enemy",
      x,
      y: muzzleY,
      vx: dir.x * speed,
      vy: dir.y * speed,
    });
  }
}

/** Emit a narrow aimed volley directed at the player's last known position. */
function fireAimedBurst(
  loop: EventLoop<Events>,
  originX: number,
  originY: number,
  speed: number,
  count: number,
  targetX: number,
  targetY: number,
): void {
  const aim = aimUnitVector(originX, originY, targetX, targetY);
  const halfSpan = (count - 1) / 2;
  for (let i = 0; i < count; i++) {
    const offset = i - halfSpan;
    const dir = rotateVector(
      aim.x,
      aim.y,
      offset * bossConfig.aimedBurstSpreadRad,
    );
    loop.emit({
      type: "projectile:spawn",
      owner: "enemy",
      x: originX + offset * bossConfig.aimedBurstOffsetPx,
      y: originY,
      vx: dir.x * speed,
      vy: dir.y * speed,
    });
  }
}
