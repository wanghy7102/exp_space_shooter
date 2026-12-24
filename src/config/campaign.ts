import {
  playerConfig,
  projectileConfig,
  viewport,
  waveOneSchedule,
  type PickupKind,
} from "../config";
import { allWaveDefinitions, type WaveDefinition } from "./sectors";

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
  specialDurationTicks: 600, // 10 seconds at 60 Hz
  shieldDurationTicks: 360, // 6.0 s
  overchargeDurationTicks: 360, // 6.0 s
  shieldAbsorbInvulnerabilityTicks: 30, // 0.5 s grace after shield breaks
  escapeY: viewport.height + pickupHeight / 2,
} as const;

export const rewardModules = [
  {
    x: 96,
    label: "DAMAGE",
    tiers: [
      "plasma-core-1",
      "plasma-core-2",
      "plasma-core-3",
      "plasma-core-4",
      "plasma-core-5",
    ],
  },
  {
    x: 240,
    label: "SHIELD",
    tiers: ["aegis-capacitor", "aegis-2", "aegis-3", "aegis-4", "aegis-5"],
  },
  {
    x: 384,
    label: "SPEED",
    tiers: [
      "thruster-boost-1",
      "thruster-2",
      "thruster-3",
      "thruster-4",
      "thruster-5",
    ],
  },
] as const;
export const aftermath = {
  burstTicks: 78,
  quietTicks: 42,
  moduleY: 340,
  radius: 36,
} as const;
export type UpgradeId =
  (typeof rewardModules)[number]["tiers"][number] | "vanguard-emblem";
export interface UpgradeSpec {
  readonly id: UpgradeId;
  readonly name: string;
  readonly description: string;
  readonly bossWave: number;
}

/** Original v1 campaign order for legacy fixtures and completion. */
export const upgradeCatalog: readonly UpgradeSpec[] = [
  {
    id: "plasma-core-1",
    name: "Plasma Core I",
    description: "+1 shot damage & energized lance",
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
    description: "+1 shot damage & armor piercing",
    bossWave: 15,
  },
  {
    id: "aegis-capacitor",
    name: "Aegis Capacitor",
    description: "+0.5 s hit shield, +2 s pickup shield & boss entry shield",
    bossWave: 20,
  },
  {
    id: "plasma-core-3",
    name: "Plasma Core III",
    description: "+1 shot damage & wide piercing lance",
    bossWave: 25,
  },
  {
    id: "vanguard-emblem",
    name: "Vanguard Emblem",
    description: "+1 shot damage (campaign complete)",
    bossWave: 30,
  },
] as const;

/** Check whether a string is a valid permanent upgrade identifier. */
export function isUpgradeId(value: unknown): value is UpgradeId {
  return (
    typeof value === "string" &&
    (value === "vanguard-emblem" ||
      rewardModules.some((module) => module.tiers.some((id) => id === value)))
  );
}

export interface ComputedPlayerStats {
  readonly shotDamage: number;
  readonly shotHalfWidth: number;
  readonly shotSpeedPxPerTick: number;
  readonly moveSpeedPxPerTick: number;
  readonly invulnerabilityDurationTicks: number;
  readonly shieldPickupDurationTicks: number;
  readonly piercingShots: boolean;
  readonly hasBossEntryShield: boolean;
  readonly hasThrusterBoost: boolean;
}

/** Provisional M2 upgrade scaling constants. */
export const upgradeScaling = {
  damageUpgradeIds: [
    ...rewardModules[0].tiers,
    "vanguard-emblem",
  ] as readonly UpgradeId[],
  speedBonusPerTier: 0.15,
  plasmaCore1ExtraHalfWidthPx: 1,
  plasmaCore3ExtraHalfWidthPx: 3, // total extra half-width over base shot width
  aegisExtraInvulnerabilityTicks: 30, // +0.5 s
  aegisExtraShieldPickupTicks: 120, // +2.0 s
} as const;

/** Return bonus projectile half-width granted by plasma core upgrades. */
function computeExtraHalfWidth(owned: ReadonlySet<UpgradeId>): number {
  if (owned.has("plasma-core-3")) {
    return upgradeScaling.plasmaCore3ExtraHalfWidthPx;
  }
  if (owned.has("plasma-core-1")) {
    return upgradeScaling.plasmaCore1ExtraHalfWidthPx;
  }
  return 0;
}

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
  const speedLevels = rewardModules[2].tiers.filter((id) =>
    owned.has(id),
  ).length;
  const shieldLevels = rewardModules[1].tiers.filter((id) =>
    owned.has(id),
  ).length;
  const speedMultiplier = 1 + speedLevels * upgradeScaling.speedBonusPerTier;

  return {
    shotDamage: 1 + damageBonus + (tempOverchargeActive ? 1 : 0),
    shotHalfWidth:
      projectileConfig.player.halfWidth + computeExtraHalfWidth(owned),
    shotSpeedPxPerTick:
      projectileConfig.player.speedPxPerTick * speedMultiplier,
    moveSpeedPxPerTick: playerConfig.speedPxPerTick * speedMultiplier,
    invulnerabilityDurationTicks:
      playerConfig.invulnerabilityDurationTicks +
      shieldLevels * upgradeScaling.aegisExtraInvulnerabilityTicks,
    shieldPickupDurationTicks:
      pickupConfig.shieldDurationTicks +
      shieldLevels * upgradeScaling.aegisExtraShieldPickupTicks,
    piercingShots: owned.has("plasma-core-2") || owned.has("plasma-core-3"),
    hasBossEntryShield: shieldLevels > 0,
    hasThrusterBoost: speedLevels > 0,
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

const bossWidth = 224;
const bossHeight = 104;
const bossHalfWidth = bossWidth / 2;
const bossHalfHeight = bossHeight / 2;

/** Provisional M2 boss geometry and patrol tuning (rates per 60 Hz tick). */
export const bossConfig = {
  width: bossWidth,
  cannonOffset: 72,
  cannonInnerEdge: 46,
  cannonHealthFraction: 0.18,
  stageCooldown: { 1: 1, 2: 0.75, 3: 0.42 } as const,
  stageSpeed: { 1: 1, 2: 1.15, 3: 1.35 } as const,
  // Inset the contact box to ignore sparse wing tips and engine glow.
  hitHalfWidth: Math.round(bossHalfWidth * 0.875),
  hitHalfHeight: Math.round(bossHalfHeight * 0.875),
  height: bossHeight,
  halfWidth: bossHalfWidth,
  halfHeight: bossHalfHeight,
  spawnX: viewport.width / 2,
  spawnY: -bossHalfHeight,
  patrolY: 112,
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

/** Return the deterministic wave definition for wave 1..30 (non-finite defaults to 1). */
export function getWaveDefinition(waveNumber: number): WaveDefinition {
  const safeWave = Number.isFinite(waveNumber) ? Math.trunc(waveNumber) : 1;
  const clamped = Math.max(1, Math.min(safeWave, campaignConfig.totalWaves));
  const defined = allWaveDefinitions[clamped];
  if (defined) return defined;
  return {
    waveNumber: clamped,
    sector: Math.ceil(clamped / campaignConfig.bossInterval),
    enemies: waveOneSchedule,
    boss: null,
  };
}

export type { PickupKind };
