import {
  playerConfig,
  projectileConfig,
  simulationConfig,
  viewport,
  waveOneSchedule,
  type PickupKind,
} from "../config";
import {
  bossWaveNumbers,
  getSectorForWave,
  isBossWaveNumber,
  totalCampaignWaves,
} from "./sectorBounds";
import { allWaveDefinitions, type WaveDefinition } from "./sectors";
import { dropThresholds } from "./upgrades";

export { dropThresholds, isBossWaveNumber, type WaveDefinition };

/** Campaign structural parameters derived from the single-source sector bounds. */
export const campaignConfig = {
  totalWaves: totalCampaignWaves,
  bossWaves: bossWaveNumbers,
} as const;

const pickupWidth = 20;
const pickupHeight = 20;

/** Scoring and combo tuning (rates per 60 Hz simulation tick). */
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

/** Temporary pickup tuning (all durations at 60 Hz). */
export const pickupConfig = {
  width: pickupWidth,
  height: pickupHeight,
  halfWidth: pickupWidth / 2,
  halfHeight: pickupHeight / 2,
  fallSpeedPxPerTick: 1.5, // 90 px/s
  specialDurationTicks: 7 * simulationConfig.ticksPerSecond, // 7.0 s at 60 Hz
  shieldDurationTicks: 360, // 6.0 s
  overchargeDurationTicks: 360, // 6.0 s
  shieldAbsorbInvulnerabilityTicks: 30, // 0.5 s grace after shield breaks
  escapeY: viewport.height + pickupHeight / 2,
} as const;

/** Chained boss destruction timing before the silent beat and automatic life award. */
export const aftermath = {
  chainTicks: 96, // 1.6 s staggered component explosions
  rumbleDecayTicks: 66, // 1.1 s final blast, shockwave, and trailing rumble decay
  silentBeatTicks: 36, // 0.6 s silent beat after sound decays
  burstTicks: 162, // chainTicks + rumbleDecayTicks
  quietTicks: 36, // silentBeatTicks
  impactIntervalTicks: 24, // 4 staggered impacts at ticks 0, 24, 48, 72; final blast at 96
} as const;

export interface ComputedPlayerStats {
  readonly shotDamage: number;
  readonly shotHalfWidth: number;
  readonly shotSpeedPxPerTick: number;
  readonly moveSpeedPxPerTick: number;
  readonly invulnerabilityDurationTicks: number;
  readonly shieldPickupDurationTicks: number;
  readonly piercingShots: boolean;
}

/** Compute effective player stats from base tuning and temporary overcharge state. */
export function computePlayerStats(
  tempOverchargeActive: boolean,
): ComputedPlayerStats {
  return {
    shotDamage: 1 + (tempOverchargeActive ? 1 : 0),
    shotHalfWidth: projectileConfig.player.halfWidth,
    shotSpeedPxPerTick: projectileConfig.player.speedPxPerTick,
    moveSpeedPxPerTick: playerConfig.speedPxPerTick,
    invulnerabilityDurationTicks: playerConfig.invulnerabilityDurationTicks,
    shieldPickupDurationTicks: pickupConfig.shieldDurationTicks,
    piercingShots: false,
  };
}

export type BossAttackPattern =
  "spread-3" | "aimed-burst-2" | "spread-5" | "aimed-burst-3" | "spread-7";
export type BossPhase2Action = "sweep" | "escort";
export type BossPhase3Signature =
  | "split-twin"
  | "cross-salvo"
  | "arc-curtain"
  | "bastion-wall"
  | "rift-pincer"
  | "eclipse-lance";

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
  readonly phase2Action: BossPhase2Action;
  readonly phase3Signature: BossPhase3Signature;
  readonly verticalBobAmplitudePx: number;
}

const bossWidth = 224;
const bossHeight = 104;
const bossHalfWidth = bossWidth / 2;
const bossHalfHeight = bossHeight / 2;

/** Boss geometry and patrol tuning (rates per 60 Hz tick). */
export const bossConfig = {
  width: bossWidth,
  cannonOffset: 72,
  cannonInnerEdge: 46,
  cannonHealthFraction: 0.18,
  stageCooldown: { 1: 1, 2: 0.75, 3: 0.42 } as const,
  stageSpeed: { 1: 1, 2: 1.15, 3: 1.35 } as const,
  // Outer cannon fan rays glance off boss main armor to curb wide-hull shotgun melting.
  spreadRayHullDamage: 1,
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
  // Descend from spawnY (-52) to patrolY (112) cleanly over the 2-second (120-tick) approach.
  enterSpeedPxPerTick: (112 - -bossHalfHeight) / 120,
  verticalBobPeriodTicks: 180,
  spreadAngleStepRad: 0.24,
  aimedBurstOffsetPx: 26,
  aimedBurstSpreadRad: 0.14,
} as const;

/** Return the deterministic wave definition for wave 1..84 (non-finite defaults to 1). */
export function getWaveDefinition(waveNumber: number): WaveDefinition {
  const safeWave = Number.isFinite(waveNumber) ? Math.trunc(waveNumber) : 1;
  const clamped = Math.max(1, Math.min(safeWave, campaignConfig.totalWaves));
  const defined = allWaveDefinitions[clamped];
  if (defined) return defined;
  return {
    waveNumber: clamped,
    sector: getSectorForWave(clamped),
    enemies: waveOneSchedule,
    boss: null,
  };
}

export type { PickupKind };
