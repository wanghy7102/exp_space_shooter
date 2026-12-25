import type { EnemyKind, PickupKind, FlightPath } from "../config";
import type { BossWaveSpec } from "../config/campaign";
import type { HazardKind } from "../config/hazards";
import type {
  AxisInput,
  BossSnapshot,
  BossStagingPhase,
  BossStagingSnapshot,
  ColliderBox,
  EnemySnapshot,
  PickupSnapshot,
  PlayerHitSource,
  PlayerSnapshot,
  ProjectileOwner,
  ProjectileSnapshot,
  RunOutcome,
  RunStatus,
  SatelliteSnapshot,
  ScoreSnapshot,
  WaveBonusBreakdown,
  WaveSnapshot,
} from "./snapshots";

export type { EnemyKind, HazardKind, PickupKind };
export type {
  AxisInput,
  BossSnapshot,
  BossStagingPhase,
  BossStagingSnapshot,
  ColliderBox,
  EnemySnapshot,
  PickupSnapshot,
  PlayerHitSource,
  PlayerSnapshot,
  ProjectileOwner,
  ProjectileSnapshot,
  RunOutcome,
  RunStatus,
  SatelliteSnapshot,
  ScoreSnapshot,
  WaveBonusBreakdown,
  WaveSnapshot,
} from "./snapshots";

export type Events = {
  // Ordered simulation and frame phases.
  "render:launch": { type: "render:launch"; progress: number };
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
  "input:releaseFire": { type: "input:releaseFire" };
  "input:fire": { type: "input:fire" };

  // Campaign flow commands.
  "wave:start": { type: "wave:start"; waveNumber: number; seamless?: boolean };
  "boss:aftermath": {
    type: "boss:aftermath";
    stage: "destroying";
  };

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
  "player:livesChanged": {
    type: "player:livesChanged";
    lives: number;
    awarded?: boolean;
  };
  "satellite:incoming": {
    type: "satellite:incoming";
    x: number;
    kind?: HazardKind;
  };
  "satellite:damaged": {
    type: "satellite:damaged";
    damage: number;
    projectileId?: number;
  };
  "satellite:destroyed": {
    type: "satellite:destroyed";
    x: number;
    y: number;
    projectileId?: number;
    kind?: HazardKind;
    blastRadius?: number;
  };
  "collider:satellite": {
    type: "collider:satellite";
    box: ColliderBox;
    kind?: HazardKind;
    hp?: number;
    blastRadius?: number;
    damage?: number;
  };
  "render:satellite": {
    type: "render:satellite";
    satellite: SatelliteSnapshot | undefined;
  };
  "collision:blastHitEnemy": {
    type: "collision:blastHitEnemy";
    enemyId: number;
    damage: number;
  };
  "player:defeated": { type: "player:defeated" };
  "enemy:spawn": {
    type: "enemy:spawn";
    path?: FlightPath;
    enemyId: number;
    kind: EnemyKind;
    x: number;
    y: number;
    hp?: number;
    speedMultiplier?: number;
    dropPickup?: PickupKind;
    noUpgradeDrop?: boolean;
  };
  "enemy:killed": {
    type: "enemy:killed";
    enemyId: number;
    kind: EnemyKind;
    x: number;
    y: number;
    isBoss?: boolean;
    dropPickup?: PickupKind;
    noUpgradeDrop?: boolean;
  };
  "enemy:escaped": { type: "enemy:escaped"; enemyId: number; kind: EnemyKind };
  "boss:spawn": {
    type: "boss:spawn";
    bossId: number;
    waveNumber: number;
    spec: BossWaveSpec;
  };
  "boss:escortRequest": {
    type: "boss:escortRequest";
    sector: number;
    x: number;
    y: number;
    count: number;
  };
  "boss:defeated": {
    type: "boss:defeated";
    bossId: number;
    waveNumber: number;
    sector: number;
    name: string;
    x: number;
    y: number;
  };
  "boss:staging": {
    type: "boss:staging";
    phase: BossStagingPhase;
    sector: number;
    progress: number;
  };
  "boss:destructionBeat": {
    type: "boss:destructionBeat";
    sector: number;
    bossId: number;
    kind: "impact" | "final-blast";
    nodeIndex: number;
  };
  "boss:lifeAwarded": {
    type: "boss:lifeAwarded";
    waveNumber: number;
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
  "loadout:changed": {
    type: "loadout:changed";
    weaponLevel: number;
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
    effect?: ProjectileSnapshot["effect"];
    secondary?: boolean;
    spreadRay?: boolean;
    pierce?: boolean;
  };
  "projectile:consume": { type: "projectile:consume"; projectileId: number };
  "collider:player": { type: "collider:player"; box: ColliderBox };
  "collider:enemy": {
    type: "collider:enemy";
    enemyId: number;
    box: ColliderBox;
    hp: number;
    isBoss?: boolean;
    contactHarmless?: boolean;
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
    pierce?: boolean;
    spreadRay?: boolean;
  };
  "collision:playerShotHitEnemy": {
    type: "collision:playerShotHitEnemy";
    projectileId: number;
    enemyId: number;
    damage: number;
    remainingDamage?: number;
    wingDamage?: number;
    spreadRay?: boolean;
    x?: number;
    y?: number;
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
  "highScore:save": {
    type: "highScore:save";
    highScore: number;
  };
  "highScore:updated": {
    type: "highScore:updated";
    highScore: number;
    isNewRecord: boolean;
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
  "render:bossStaging": {
    type: "render:bossStaging";
    staging: BossStagingSnapshot | undefined;
  };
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
  "render:highScore": {
    type: "render:highScore";
    highScore: number;
    isNewRecord: boolean;
  };
  "render:run": { type: "render:run"; status: RunStatus };
};
