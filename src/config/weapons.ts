import { playerConfig, projectileConfig } from "../config";
import type { ComputedPlayerStats } from "./campaign";
import type { Events } from "../events/types";

export const maxWeaponLevel = 4;
export const piercingLevel = 3;
const railOffsetPx = 11;
const fanStepRadians = 0.22;
const missileIntervalTicks = 40;
const blastIntervalTicks = 60;

type Shot = Events["projectile:spawn"];
export interface SpecialTimers {
  missile: number;
  blast: number;
}

/** Build one volley. Cooldowns use simulation ticks so tapping cannot accelerate specials. */
export function buildVolley(
  x: number,
  y: number,
  stats: ComputedPlayerStats,
  level: number,
  active: SpecialTimers,
  cooldown: SpecialTimers,
): Shot[] {
  const plasma = level >= piercingLevel;
  const origin: Shot = {
    type: "projectile:spawn",
    owner: "player",
    x,
    y: y - playerConfig.halfHeight - projectileConfig.player.halfHeight,
    vx: 0,
    vy: -stats.shotSpeedPxPerTick,
    damage: stats.shotDamage + Number(plasma),
    halfWidth: stats.shotHalfWidth,
    pierce: plasma || stats.piercingShots,
    effect: plasma ? "plasma" : undefined,
  };
  const shots = cannonPattern(origin, level);
  addSpecials(shots, origin, active, cooldown);
  return shots.map((shot, index) => ({ ...shot, secondary: index > 0 }));
}

/** Rotate the forward velocity symmetrically without increasing diagonal speed. */
function cannonPattern(origin: Shot, level: number): Shot[] {
  const x = origin.x;
  const shots =
    level === 1
      ? [
          { ...origin, x: x - railOffsetPx },
          { ...origin, x: x + railOffsetPx },
        ]
      : [origin];
  if (level >= 2) {
    const pairs = level === maxWeaponLevel ? 2 : 1;
    for (let pair = 1; pair <= pairs; pair++) {
      for (const sign of [-1, 1]) {
        const angle = sign * pair * fanStepRadians;
        shots.push({
          ...origin,
          vx: Math.sin(angle) * -origin.vy,
          vy: Math.cos(angle) * origin.vy,
          // Only angled outer fan rays glance off boss main armor; parallel twin rails stay symmetric.
          spreadRay: true,
        });
      }
    }
  }

  return shots;
}

/** Launch missiles ahead of the slower energy wave so both remain visible. */
function addSpecials(
  shots: Shot[],
  origin: Shot,
  active: SpecialTimers,
  cooldown: SpecialTimers,
): void {
  if (active.missile && !cooldown.missile) {
    cooldown.missile = missileIntervalTicks;
    for (const side of [-1, 1])
      shots.push({
        ...origin,
        effect: "missile",
        x: origin.x + side * 20,
        vx: side * 0.55,
        vy: -11,
        damage: 3,
        halfWidth: 4,
        pierce: false,
      });
  }
  if (active.blast && !cooldown.blast) {
    cooldown.blast = blastIntervalTicks;
    shots.push({
      ...origin,
      effect: "blast",
      vy: -6,
      damage: 6,
      halfWidth: 46,
      pierce: true,
    });
  }
}
