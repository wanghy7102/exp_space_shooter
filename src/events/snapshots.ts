import type { EnemyKind, PickupKind } from "../config";
import type { UpgradeId } from "../config/campaign";
import type { HazardKind } from "../config/hazards";

export type AxisInput = -1 | 0 | 1;
export type ProjectileOwner = "player" | "enemy";
export type RunOutcome = "game-over" | "victory";
export type RunStatus =
  | "playing"
  | "destroying"
  | "choosing"
  | "paused"
  | "title"
  | RunOutcome
  | "checkpoint-prompt";
export type PlayerHitSource = "satellite" | "enemy" | "enemy-projectile";

export interface ColliderBox {
  readonly x: number;
  readonly y: number;
  readonly halfWidth: number;
  readonly halfHeight: number;
}

export interface PlayerSnapshot {
  readonly x: number;
  readonly y: number;
  readonly lives: number;
  readonly invulnerabilityTicks: number;
  readonly tempShieldTicks: number;
  readonly tempOverchargeTicks: number;
  readonly upgrades: readonly UpgradeId[];
  readonly weaponLevel: number;
  readonly missileTicks: number;
  readonly blastTicks: number;
  readonly shotDamage: number;
}

export interface EnemySnapshot {
  readonly id: number;
  readonly kind: EnemyKind;
  readonly x: number;
  readonly y: number;
  readonly hp: number;
  readonly maxHp: number;
}

export interface BossSnapshot {
  readonly id: number;
  readonly name: string;
  readonly sector: number;
  readonly x: number;
  readonly y: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly shielded: boolean;
  readonly stage: 1 | 2 | 3;
  readonly leftHp: number;
  readonly rightHp: number;
  readonly telegraphing: boolean;
  readonly telegraphProgress: number;
  readonly entering: boolean;
}

export interface PickupSnapshot {
  readonly id: number;
  readonly kind: PickupKind;
  readonly x: number;
  readonly y: number;
}

export interface ProjectileSnapshot {
  readonly id: number;
  readonly owner: ProjectileOwner;
  readonly x: number;
  readonly y: number;
  readonly damage: number;
  readonly halfWidth: number;
  readonly effect?: "missile" | "blast" | "plasma";
  readonly pierce?: boolean;
}

export interface SatelliteSnapshot {
  readonly x: number;
  readonly y: number;
  readonly warningTicks: number;
  readonly kind: HazardKind;
  readonly hp: number;
  readonly maxHp: number;
}

export interface WaveSnapshot {
  readonly incomingSide?: "left" | "right";
  readonly waveNumber: number;
  readonly sector: number;
  readonly totalWaves: number;
  readonly isBossWave: boolean;
  readonly totalEnemies: number;
  readonly remainingEnemies: number;
}

export interface WaveBonusBreakdown {
  readonly waveNumber: number;
  readonly accuracyRatio: number;
  readonly accuracyBonus: number;
  readonly survivalBonus: number;
  readonly flawlessBonus: number;
  readonly totalBonus: number;
  readonly escapedCount: number;
}

export interface ScoreSnapshot {
  readonly score: number;
  readonly comboMultiplier: number;
  readonly comboTimerTicks: number;
  readonly lastBonuses: WaveBonusBreakdown | undefined;
}

export interface CheckpointRecord {
  readonly version: 1;
  readonly weaponLevel?: number;
  readonly completedBossWave: number;
  readonly nextWave: number | null;
  readonly upgrades: readonly UpgradeId[];
  readonly campaignCompleted: boolean;
}

export interface CheckpointSnapshot {
  readonly record: CheckpointRecord | null;
  readonly canContinue: boolean;
  readonly storageError: string | null;
}
