export const viewport = { width: 480, height: 640 } as const;

/** Fixed-timestep simulation parameters (shared by session and tests). */
export const simulationConfig = {
  ticksPerSecond: 60,
  millisecondsPerSecond: 1000,
  maxCatchUpMs: 100,
} as const;

const playerWidth = 56;
const playerHeight = 56;
const playerHalfWidth = playerWidth / 2;
const playerHalfHeight = playerHeight / 2;
const playerHitHalfWidth = Math.round(playerHalfWidth * 0.625);
const playerHitHalfHeight = Math.round(playerHalfHeight * 0.625);
const enemyWidth = 56;
const enemyHeight = 48;
const enemyHalfWidth = enemyWidth / 2;
const enemyHalfHeight = enemyHeight / 2;
const enemyHitHalfWidth = Math.round(enemyHalfWidth * 0.8);
const enemyHitHalfHeight = Math.round(enemyHalfHeight * 0.8);

export const formationConfig = {
  entryHeight: 58,
  lowerEntryY: Math.round(viewport.height * 0.8),
  lowerMinEntryY: Math.round(viewport.height * 0.76),
  lowerMaxEntryY: Math.round(viewport.height * 0.91),
  laneSpacing: 90,
  flankProtectionTicks: 45,
  // Ensure at least one full player ship width stays clear around the protected endpoint.
  flankSafeClearancePx: playerWidth + enemyHitHalfWidth + playerHitHalfWidth,
  flankDelayStepTicks: 15,
  maxFlankDelayTicks: 90,
  sectorEnemyCaps: { 1: 8, 2: 10, 3: 14, 4: 14, 5: 20, 6: 20 } as const,
} as const;

export const satelliteConfig = {
  warningTicks: simulationConfig.ticksPerSecond,
  laneOffset: formationConfig.laneSpacing / 2,
  laneShiftStride: 3,
  laneShiftPx: 44,
  entryY: 138,
  speedPxPerTick: 2.25,
  halfWidth: 23,
  halfHeight: 14,
  blastRadius: 115,
  damage: 3,
} as const;

/**
 * Provisional M1 player tuning (all rates are per 60 Hz simulation tick).
 * Hit on tick T sets invulnerabilityTicks to 90; tick T+89 is the last
 * protected tick (decrements to 1) and tick T+90 is the first vulnerable tick.
 */
export const playerConfig = {
  width: playerWidth,
  // Inset the contact box to ignore sparse wing tips and engine glow.
  hitHalfWidth: playerHitHalfWidth,
  hitHalfHeight: playerHitHalfHeight,
  height: playerHeight,
  halfWidth: playerHalfWidth,
  halfHeight: playerHalfHeight,
  startX: viewport.width / 2,
  startY: viewport.height - 80,
  minX: playerHalfWidth,
  maxX: viewport.width - playerHalfWidth,
  minY: playerHalfHeight,
  maxY: viewport.height - playerHalfHeight,
  fireIntervalTicks: 10,
  speedPxPerTick: 4, // 240 px/s
  initialLives: 3,
  invulnerabilityDurationTicks: 90, // 1.5 s at 60 Hz
} as const;

const playerShotWidth = 6;
const playerShotHeight = 16;
const enemyShotWidth = 10;
const enemyShotHeight = 10;

/** Provisional M1 projectile tuning (rates per 60 Hz simulation tick). */
export const projectileConfig = {
  player: {
    width: playerShotWidth,
    height: playerShotHeight,
    halfWidth: playerShotWidth / 2,
    halfHeight: playerShotHeight / 2,
    speedPxPerTick: 9, // 540 px/s straight up
  },
  enemy: {
    width: enemyShotWidth,
    height: enemyShotHeight,
    halfWidth: enemyShotWidth / 2,
    halfHeight: enemyShotHeight / 2,
    speedPxPerTick: 3.5, // 210 px/s aimed at player
  },
} as const;

/** Provisional M1 enemy movement and firing tuning (rates per 60 Hz tick). */
export const enemyConfig = {
  width: enemyWidth,
  // Inset the contact box to ignore sparse wing tips and engine glow.
  hitHalfWidth: enemyHitHalfWidth,
  hitHalfHeight: enemyHitHalfHeight,
  height: enemyHeight,
  halfWidth: enemyHalfWidth,
  halfHeight: enemyHalfHeight,
  spawnY: -enemyHalfHeight,
  escapeY: viewport.height + enemyHalfHeight,
  minX: enemyHalfWidth,
  maxX: viewport.width - enemyHalfWidth,
  straightSpeedPxPerTick: 2.2, // 132 px/s
  zigzagSpeedPxPerTick: 1.9, // 114 px/s
  zigzagAmplitudePx: 72,
  zigzagPeriodTicks: 120, // 2.0 s full sine cycle
  shooterSpeedPxPerTick: 1.6, // 96 px/s
  shooterFirstFireDelayTicks: 45, // 0.75 s after spawn
  shooterFireIntervalTicks: 90, // 1.5 s between aimed shots
  shooterMaxFireY: viewport.height * 0.78, // stop firing near bottom edge
} as const;

export type EnemyKind = "straight" | "zigzag" | "shooter";
export type PickupKind =
  "shield" | "overcharge" | "weapon" | "missile" | "blast";

export type FlightPath =
  | "row"
  | "wing"
  | "left"
  | "right"
  | "lower-left"
  | "lower-right"
  | "escort"
  | "gunner";
export interface EnemySpawnSpec {
  readonly path?: FlightPath;
  readonly tick: number;
  readonly kind: EnemyKind;
  readonly x: number;
  readonly hp?: number;
  readonly speedMultiplier?: number;
  readonly dropPickup?: PickupKind;
  readonly noUpgradeDrop?: boolean;
}

/**
 * Provisional repeatable Wave 1 schedule: six enemies (two of each type),
 * entering 60 ticks (1.0 s) apart starting at tick 30 (0.5 s).
 */
export const waveOneSchedule: readonly EnemySpawnSpec[] = [
  { tick: 30, kind: "straight", x: 140 },
  { tick: 90, kind: "zigzag", x: 320 },
  { tick: 150, kind: "shooter", x: 240 },
  { tick: 210, kind: "straight", x: 360 },
  { tick: 270, kind: "zigzag", x: 160 },
  { tick: 330, kind: "shooter", x: 120 },
] as const;
