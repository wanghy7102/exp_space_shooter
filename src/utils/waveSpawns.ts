import { formationConfig, viewport, type EnemySpawnSpec } from "../config";
import { bossPatternConfig } from "../config/bosses";
import {
  flankProtectionEndPoint,
  isLowerFlank,
  selectSafeFlankAltitude,
} from "./flightPaths";

export interface DeferredSpawn {
  readonly entry: EnemySpawnSpec;
  readyTick: number;
  delayCount: number;
  entryY: number;
}

/** Check whether a lower-flank entry clears the player or delay/reroute to a safe altitude. */
export function approveFlankEntry(
  item: DeferredSpawn,
  elapsedTicks: number,
  playerX: number,
  playerY: number,
): boolean {
  const path = item.entry.path;
  if (!isLowerFlank(path)) return true;
  const speed = item.entry.speedMultiplier ?? 1;
  const end = flankProtectionEndPoint(path, item.entryY, speed);
  const clearance = Math.hypot(end.x - playerX, end.y - playerY);
  if (clearance >= formationConfig.flankSafeClearancePx) return true;
  if (item.delayCount >= formationConfig.maxFlankDelayTicks) {
    // Pick the safer bottom-quarter altitude so a corner camper cannot deadlock the wave.
    item.entryY = selectSafeFlankAltitude(path, speed, playerX, playerY);
    return true;
  }
  item.delayCount += formationConfig.flankDelayStepTicks;
  item.readyTick = elapsedTicks + formationConfig.flankDelayStepTicks;
  return false;
}

/** Build non-farmable flank escort spawn definitions bounded by the remaining sector cap. */
export function buildBossEscortSpecs(
  sector: number,
  slots: number,
): readonly EnemySpawnSpec[] {
  const hp = Math.min(bossPatternConfig.escortMaxHp, Math.ceil(sector / 2));
  const speedMultiplier = Number(
    (1 + (sector - 1) * bossPatternConfig.escortSpeedStep).toFixed(2),
  );
  const specs: EnemySpawnSpec[] = [];
  for (let i = 0; i < slots; i++) {
    const path = i % 2 === 0 ? "left" : "right";
    specs.push({
      tick: 0,
      kind: sector === 1 ? "straight" : "shooter",
      path,
      x:
        path === "left"
          ? bossPatternConfig.escortLaneInsetPx
          : viewport.width - bossPatternConfig.escortLaneInsetPx,
      hp,
      speedMultiplier,
      noUpgradeDrop: true,
    });
  }
  return specs;
}
