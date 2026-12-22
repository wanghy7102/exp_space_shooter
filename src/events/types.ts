import type { EnemyKind } from "../config";

export type { EnemyKind };

export type AxisInput = -1 | 0 | 1;
export type ProjectileOwner = "player" | "enemy";
export type RunOutcome = "wave-clear" | "game-over";
export type RunStatus = "playing" | RunOutcome;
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
}

export interface EnemySnapshot {
  readonly id: number;
  readonly kind: EnemyKind;
  readonly x: number;
  readonly y: number;
}

export interface ProjectileSnapshot {
  readonly id: number;
  readonly owner: ProjectileOwner;
  readonly x: number;
  readonly y: number;
}

export interface WaveSnapshot {
  readonly totalEnemies: number;
  readonly remainingEnemies: number;
}

export type Events = {
  // Ordered simulation and frame phases.
  advance: { type: "advance" };
  spawn: { type: "spawn" };
  move: { type: "move" };
  collectColliders: { type: "collectColliders" };
  resolveCollisions: { type: "resolveCollisions" };
  evaluateOutcome: { type: "evaluateOutcome" };
  render: { type: "render" };
  present: { type: "present" };

  // Input commands emitted by adapters.
  "input:move": { type: "input:move"; x: AxisInput; y: AxisInput };
  "input:fire": { type: "input:fire" };

  // Simulation facts and synchronous reactions.
  "player:position": { type: "player:position"; x: number; y: number };
  "player:hit": { type: "player:hit"; source: PlayerHitSource };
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
  };
  "enemy:killed": {
    type: "enemy:killed";
    enemyId: number;
    kind: EnemyKind;
    x: number;
    y: number;
  };
  "enemy:escaped": { type: "enemy:escaped"; enemyId: number; kind: EnemyKind };
  "projectile:spawn": {
    type: "projectile:spawn";
    owner: ProjectileOwner;
    x: number;
    y: number;
    vx: number;
    vy: number;
  };
  "projectile:consume": { type: "projectile:consume"; projectileId: number };
  "collider:player": { type: "collider:player"; box: ColliderBox };
  "collider:enemy": {
    type: "collider:enemy";
    enemyId: number;
    box: ColliderBox;
  };
  "collider:projectile": {
    type: "collider:projectile";
    projectileId: number;
    owner: ProjectileOwner;
    box: ColliderBox;
  };
  "collision:playerShotHitEnemy": {
    type: "collision:playerShotHitEnemy";
    projectileId: number;
    enemyId: number;
  };
  "wave:cleared": { type: "wave:cleared" };
  "run:ended": { type: "run:ended"; outcome: RunOutcome };

  // Render snapshots emitted during `render` and drawn on `present`.
  "render:player": { type: "render:player"; player: PlayerSnapshot };
  "render:enemies": {
    type: "render:enemies";
    enemies: readonly EnemySnapshot[];
  };
  "render:projectiles": {
    type: "render:projectiles";
    projectiles: readonly ProjectileSnapshot[];
  };
  "render:wave": { type: "render:wave"; wave: WaveSnapshot };
  "render:run": { type: "render:run"; status: RunStatus };
};
