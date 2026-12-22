import {
  playerConfig,
  projectileConfig,
  viewport,
  waveOneSchedule,
  type PickupKind,
} from "../config";
import { m2aWaveDefinitions, type WaveDefinition } from "./sectors";

export type { WaveDefinition };

/** Campaign structural parameters (approved 30-wave, 6-boss structure). */
export const campaignConfig = {
  totalWaves: 30,
  bossInterval: 5,
  bossWaves: [5, 10, 15, 20, 25, 30] as const,
} as const;

const pickupWidth = 20;
const pickupHeight = 20;

/** Provisional M2 scoring and combo tuning (rates per 60 Hz simulation tick). */
export const scoringConfig = {
  enemyPoints: {
    straight: 100,
    zigzag: 150,
    shooter: 200,
  },
  bossPoints: 1000,
  comboWindowTicks: 120, // 2.0 s between consecutive kills
  maxComboMultiplier: 5,
  accuracyMaxBonus: 500,
  survivalBonusPerLife: 100,
  flawlessBonus: 500,
} as const;

/** Provisional M2 temporary pickup tuning (all durations at 60 Hz). */
export const pickupConfig = {
  width: pickupWidth,
  height: pickupHeight,
  halfWidth: pickupWidth / 2,
  halfHeight: pickupHeight / 2,
  fallSpeedPxPerTick: 1.5, // 90 px/s
  shieldDurationTicks: 360, // 6.0 s
  overchargeDurationTicks: 360, // 6.0 s
  shieldAbsorbInvulnerabilityTicks: 30, // 0.5 s grace after shield breaks
  escapeY: viewport.height + pickupHeight / 2,
} as const;

export type UpgradeId =
  | "plasma-core-1"
  | "thruster-boost-1"
  | "plasma-core-2"
  | "aegis-capacitor"
  | "plasma-core-3"
  | "vanguard-emblem";

export interface UpgradeSpec {
  readonly id: UpgradeId;
  readonly name: string;
  readonly description: string;
  readonly bossWave: number;
}

/** Provisional M2 permanent boss upgrade rewards (one granted per boss wave). */
export const upgradeCatalog: readonly UpgradeSpec[] = [
  {
    id: "plasma-core-1",
    name: "Plasma Core I",
    description: "+1 shot damage",
    bossWave: 5,
  },
  {
    id: "thruster-boost-1",
    name: "Thruster Boost",
    description: "+15% ship & shot speed",
    bossWave: 10,
  },
  {
    id: "plasma-core-2",
    name: "Plasma Core II",
    description: "+1 shot damage",
    bossWave: 15,
  },
  {
    id: "aegis-capacitor",
    name: "Aegis Capacitor",
    description: "+0.5 s hit shield & +2 s pickup shield",
    bossWave: 20,
  },
  {
    id: "plasma-core-3",
    name: "Plasma Core III",
    description: "+1 shot damage & wider bolts",
    bossWave: 25,
  },
  {
    id: "vanguard-emblem",
    name: "Vanguard Emblem",
    description: "+1 shot damage (campaign complete)",
    bossWave: 30,
  },
] as const;

/** Look up the permanent upgrade granted by defeating a given boss wave. */
export function upgradeForBossWave(
  waveNumber: number,
): UpgradeSpec | undefined {
  return upgradeCatalog.find((entry) => entry.bossWave === waveNumber);
}

/** Check whether a string is a valid permanent upgrade identifier. */
export function isUpgradeId(value: unknown): value is UpgradeId {
  return (
    typeof value === "string" &&
    upgradeCatalog.some((entry) => entry.id === value)
  );
}

export interface ComputedPlayerStats {
  readonly shotDamage: number;
  readonly shotHalfWidth: number;
  readonly shotSpeedPxPerTick: number;
  readonly moveSpeedPxPerTick: number;
  readonly invulnerabilityDurationTicks: number;
  readonly shieldPickupDurationTicks: number;
}

/** Provisional M2 upgrade scaling constants. */
const upgradeScaling = {
  damageUpgradeIds: [
    "plasma-core-1",
    "plasma-core-2",
    "plasma-core-3",
    "vanguard-emblem",
  ] as readonly UpgradeId[],
  thrusterSpeedMultiplier: 1.15,
  plasmaCore3ExtraHalfWidthPx: 2,
  aegisExtraInvulnerabilityTicks: 30, // +0.5 s
  aegisExtraShieldPickupTicks: 120, // +2.0 s
} as const;

/** Compute effective player stats from owned permanent upgrades and overcharge state. */
export function computePlayerStats(
  upgrades: readonly UpgradeId[],
  tempOverchargeActive: boolean,
): ComputedPlayerStats {
  const owned = new Set(upgrades);
  let damageBonus = 0;
  for (const id of upgradeScaling.damageUpgradeIds) {
    if (owned.has(id)) damageBonus += 1;
  }
  const hasThruster = owned.has("thruster-boost-1");
  const hasAegis = owned.has("aegis-capacitor");
  const hasWideBolt = owned.has("plasma-core-3");

  return {
    shotDamage: 1 + damageBonus + (tempOverchargeActive ? 1 : 0),
    shotHalfWidth:
      projectileConfig.player.halfWidth +
      (hasWideBolt ? upgradeScaling.plasmaCore3ExtraHalfWidthPx : 0),
    shotSpeedPxPerTick:
      projectileConfig.player.speedPxPerTick *
      (hasThruster ? upgradeScaling.thrusterSpeedMultiplier : 1),
    moveSpeedPxPerTick:
      playerConfig.speedPxPerTick *
      (hasThruster ? upgradeScaling.thrusterSpeedMultiplier : 1),
    invulnerabilityDurationTicks:
      playerConfig.invulnerabilityDurationTicks +
      (hasAegis ? upgradeScaling.aegisExtraInvulnerabilityTicks : 0),
    shieldPickupDurationTicks:
      pickupConfig.shieldDurationTicks +
      (hasAegis ? upgradeScaling.aegisExtraShieldPickupTicks : 0),
  };
}

export type BossAttackPattern =
  "spread-3" | "aimed-burst-2" | "spread-5" | "aimed-burst-3" | "spread-7";

export interface BossWaveSpec {
  readonly sector: number;
  readonly name: string;
  readonly maxHp: number;
  readonly spawnTick: number;
  readonly patrolSpeedPxPerTick: number;
  readonly attackCooldownTicks: number;
  readonly telegraphTicks: number;
  readonly shotSpeedPxPerTick: number;
  readonly patterns: readonly BossAttackPattern[];
  readonly verticalBobAmplitudePx: number;
}

const bossWidth = 112;
const bossHeight = 52;
const bossHalfWidth = bossWidth / 2;
const bossHalfHeight = bossHeight / 2;

/** Provisional M2 boss geometry and patrol tuning (rates per 60 Hz tick). */
export const bossConfig = {
  width: bossWidth,
  height: bossHeight,
  halfWidth: bossHalfWidth,
  halfHeight: bossHalfHeight,
  spawnX: viewport.width / 2,
  spawnY: -bossHalfHeight,
  patrolY: 92,
  minX: bossHalfWidth + 16,
  maxX: viewport.width - bossHalfWidth - 16,
  enterSpeedPxPerTick: 2.2,
  verticalBobPeriodTicks: 180,
  spreadAngleStepRad: 0.24,
  aimedBurstOffsetPx: 26,
  aimedBurstSpreadRad: 0.14,
} as const;

/** Return true when a wave number is one of the six scheduled boss waves. */
export function isBossWaveNumber(waveNumber: number): boolean {
  return (campaignConfig.bossWaves as readonly number[]).includes(waveNumber);
}

/** Return the deterministic wave definition for wave 1..30 (clamped to bounds). */
export function getWaveDefinition(waveNumber: number): WaveDefinition {
  const clamped = Math.max(
    1,
    Math.min(Math.trunc(waveNumber), campaignConfig.totalWaves),
  );
  const defined = m2aWaveDefinitions[clamped];
  if (defined) return defined;
  const sector = Math.ceil(clamped / campaignConfig.bossInterval);
  return {
    waveNumber: clamped,
    sector,
    enemies: waveOneSchedule.map((entry) => ({
      ...entry,
      hp: Math.min(4, 1 + Math.floor(sector / 2)),
    })),
    boss: null,
  };
}

export type { PickupKind };
