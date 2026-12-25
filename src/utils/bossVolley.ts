import { projectileConfig } from "../config";
import { bossPatternConfig } from "../config/bosses";
import {
  bossConfig,
  type BossAttackPattern,
  type BossWaveSpec,
} from "../config/campaign";
import type { EventLoop } from "../events/EventLoop";
import type { Events } from "../events/types";
import {
  aimUnitVector,
  firePhase2Sweep,
  firePhase3Signature,
  rotateVector,
} from "./bossPatterns";

export interface Battery {
  x: number;
  y: number;
  stage: 1 | 2 | 3;
  leftHp: number;
  rightHp: number;
  spec: BossWaveSpec;
  patternIndex: number;
  phase2VolleyCount: number;
  phase3VolleyCount: number;
}

/** Map spread pattern names to odd projectile counts. */
function spreadCountFor(pattern: BossAttackPattern): number {
  if (pattern === "spread-3") return 3;
  if (pattern === "spread-5") return 5;
  return 7;
}

/** Emit aimed shots from whichever wing cannons remain intact in Phases 2 and 3. */
function fireSurvivingWings(
  loop: EventLoop<Events>,
  boss: Battery,
  muzzleY: number,
  speed: number,
  targetX: number,
  targetY: number,
): void {
  for (const side of [-1, 1]) {
    if ((side < 0 ? boss.leftHp : boss.rightHp) <= 0) continue;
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

/** Handle Phase 2 directional sweep or cap-counted escort summoning plus primary attack. */
function fireStage2Action(
  loop: EventLoop<Events>,
  boss: Battery,
  muzzleY: number,
  speed: number,
  targetX: number,
  targetY: number,
): boolean {
  if (boss.spec.phase2Action === "sweep") {
    firePhase2Sweep(loop, {
      x: boss.x,
      muzzleY,
      speed,
      targetX,
      targetY,
      volleyIndex: boss.phase2VolleyCount,
    });
    return true;
  }
  if (boss.phase2VolleyCount % bossPatternConfig.phase2EscortCadence === 0) {
    loop.emit({
      type: "boss:escortRequest",
      sector: boss.spec.sector,
      x: boss.x,
      y: boss.y,
      count: bossPatternConfig.phase2EscortCount,
    });
  }
  return false;
}

/** Handle Phase 3 alternation between the 7-shot fan and the sector-specific signature. */
function fireStage3Pattern(
  loop: EventLoop<Events>,
  boss: Battery,
  muzzleY: number,
  speed: number,
  targetX: number,
  targetY: number,
): void {
  const volleyIndex = boss.phase3VolleyCount;
  if (volleyIndex % 2 === 0) {
    fireSpread(loop, boss.x, muzzleY, speed, "spread-7");
    return;
  }
  firePhase3Signature(loop, boss.spec.phase3Signature, {
    x: boss.x,
    muzzleY,
    speed,
    targetX,
    targetY,
    volleyIndex,
  });
}

/** Emit the projectile volley (and any Phase 2 escort request) for the boss's active stage. */
export function fireCurrentPattern(
  loop: EventLoop<Events>,
  boss: Battery,
  targetX: number,
  targetY: number,
): void {
  const muzzleY =
    boss.y + bossConfig.halfHeight + projectileConfig.enemy.halfHeight;
  const speed = boss.spec.shotSpeedPxPerTick;

  if (boss.stage >= 2) {
    fireSurvivingWings(loop, boss, muzzleY, speed, targetX, targetY);
  }
  if (boss.stage === 3) {
    fireStage3Pattern(loop, boss, muzzleY, speed, targetX, targetY);
    return;
  }
  if (
    boss.stage === 2 &&
    fireStage2Action(loop, boss, muzzleY, speed, targetX, targetY)
  ) {
    return;
  }

  const pattern = boss.spec.patterns[boss.patternIndex] ?? "spread-3";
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
): void {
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
