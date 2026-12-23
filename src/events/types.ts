import type { EnemyKind, PickupKind } from "../config";
import type { BossWaveSpec, UpgradeId } from "../config/campaign";

export type { EnemyKind, PickupKind, UpgradeId };

export type AxisInput = -1 | 0 | 1;
export type ProjectileOwner = "player" | "enemy";
export type RunOutcome = "wave-clear" | "game-over" | "victory";
export type RunStatus =
  "playing" | "paused" | "title" | RunOutcome | "checkpoint-prompt";
export type PlayerHitSource = "enemy" | "enemy-projectile";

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
}

export interface WaveSnapshot {
  readonly waveNumber: number;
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
}

export interface ScoreSnapshot {
  readonly score: number;
  readonly comboMultiplier: number;
  readonly comboTimerTicks: number;
  readonly lastBonuses: WaveBonusBreakdown | undefined;
}

export interface CheckpointRecord {
  readonly version: 1;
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

export type Events = {
  // Ordered simulation and frame phases.
  advance: { type: "advance" };
  spawn: { type: "spawn" };
  move: { type: "move" };
  collectColliders: { type: "collectColliders" };
  resolveCollisions: { type: "resolveCollisions" };
  evaluateOutcome: { type: "evaluateOutcome" };
  finalizeOutcome: { type: "finalizeOutcome" };
  render: { type: "render" };
  present: { type: "present" };

  // Input commands emitted by adapters.
  "input:move": { type: "input:move"; x: AxisInput; y: AxisInput };
  "input:fire": { type: "input:fire" };

  // Campaign flow commands.
  "wave:start": { type: "wave:start"; waveNumber: number };
  "campaign:nextWave": { type: "campaign:nextWave" };

  // Simulation facts and synchronous reactions.
  "player:position": { type: "player:position"; x: number; y: number };
  "player:hit": { type: "player:hit"; source: PlayerHitSource };
  "player:shieldAbsorbed": {
    type: "player:shieldAbsorbed";
    source: PlayerHitSource;
  };
  "player:damaged": {
    type: "player:damaged";
    livesRemaining: number;
    invulnerabilityTicks: number;
  };
  "player:defeated": { type: "player:defeated" };
  "enemy:spawn": {
    type: "enemy:spawn";
    enemyId: number;
    kind: EnemyKind;
    x: number;
    y: number;
    hp?: number;
    speedMultiplier?: number;
    dropPickup?: PickupKind;
  };
  "enemy:killed": {
    type: "enemy:killed";
    enemyId: number;
    kind: EnemyKind;
    x: number;
    y: number;
    isBoss?: boolean;
    dropPickup?: PickupKind;
  };
  "enemy:escaped": { type: "enemy:escaped"; enemyId: number; kind: EnemyKind };
  "boss:spawn": {
    type: "boss:spawn";
    bossId: number;
    waveNumber: number;
    spec: BossWaveSpec;
  };
  "boss:defeated": {
    type: "boss:defeated";
    bossId: number;
    waveNumber: number;
    name: string;
    x: number;
    y: number;
  };
  "pickup:spawn": {
    type: "pickup:spawn";
    kind: PickupKind;
    x: number;
    y: number;
  };
  "pickup:collected": {
    type: "pickup:collected";
    pickupId: number;
    kind: PickupKind;
    durationTicks: number;
  };
  "pickup:missed": {
    type: "pickup:missed";
    pickupId: number;
    kind: PickupKind;
  };
  "pickup:expired": { type: "pickup:expired"; kind: PickupKind };
  "upgrade:granted": {
    type: "upgrade:granted";
    waveNumber: number;
    upgradeId: UpgradeId;
    upgrades: readonly UpgradeId[];
  };
  "projectile:spawn": {
    type: "projectile:spawn";
    owner: ProjectileOwner;
    x: number;
    y: number;
    vx: number;
    vy: number;
    damage?: number;
    halfWidth?: number;
  };
  "projectile:consume": { type: "projectile:consume"; projectileId: number };
  "collider:player": { type: "collider:player"; box: ColliderBox };
  "collider:enemy": {
    type: "collider:enemy";
    enemyId: number;
    box: ColliderBox;
    hp: number;
  };
  "collider:pickup": {
    type: "collider:pickup";
    pickupId: number;
    kind: PickupKind;
    box: ColliderBox;
  };
  "collider:projectile": {
    type: "collider:projectile";
    projectileId: number;
    owner: ProjectileOwner;
    box: ColliderBox;
    damage: number;
  };
  "collision:playerShotHitEnemy": {
    type: "collision:playerShotHitEnemy";
    projectileId: number;
    enemyId: number;
    damage: number;
  };
  "collision:playerCollectedPickup": {
    type: "collision:playerCollectedPickup";
    pickupId: number;
    kind: PickupKind;
  };
  "wave:cleared": {
    type: "wave:cleared";
    waveNumber: number;
    isBossWave: boolean;
  };
  "score:updated": {
    type: "score:updated";
    score: number;
    comboMultiplier: number;
    comboTimerTicks: number;
  };
  "score:bonusesSettled": {
    type: "score:bonusesSettled";
    breakdown: WaveBonusBreakdown;
  };
  "checkpoint:save": {
    type: "checkpoint:save";
    checkpoint: CheckpointRecord;
  };
  "checkpoint:saved": {
    type: "checkpoint:saved";
    checkpoint: CheckpointRecord;
  };
  "checkpoint:error": {
    type: "checkpoint:error";
    message: string;
  };
  "run:pause": { type: "run:pause" };
  "run:togglePause": { type: "run:togglePause" };
  "run:pauseChanged": { type: "run:pauseChanged"; paused: boolean };
  "run:ended": { type: "run:ended"; outcome: RunOutcome };

  // Render snapshots emitted during `render` and drawn on `present`.
  "render:player": { type: "render:player"; player: PlayerSnapshot };
  "render:enemies": {
    type: "render:enemies";
    enemies: readonly EnemySnapshot[];
  };
  "render:boss": { type: "render:boss"; boss: BossSnapshot | undefined };
  "render:pickups": {
    type: "render:pickups";
    pickups: readonly PickupSnapshot[];
  };
  "render:projectiles": {
    type: "render:projectiles";
    projectiles: readonly ProjectileSnapshot[];
  };
  "render:wave": { type: "render:wave"; wave: WaveSnapshot };
  "render:score": { type: "render:score"; score: ScoreSnapshot };
  "render:checkpoint": {
    type: "render:checkpoint";
    checkpoint: CheckpointSnapshot;
  };
  "render:run": { type: "render:run"; status: RunStatus };
};
