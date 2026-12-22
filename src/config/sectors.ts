import { waveOneSchedule, type EnemySpawnSpec } from "../config";
import type { BossWaveSpec } from "./campaign";

export interface WaveDefinition {
  readonly waveNumber: number;
  readonly sector: number;
  readonly enemies: readonly EnemySpawnSpec[];
  readonly boss: BossWaveSpec | null;
}

/**
 * Provisional M2 sector 1 + wave 6 definitions (slice M2a).
 * Slice M2c populates all 30 escalating waves and 6 bosses here.
 */
export const m2aWaveDefinitions: Readonly<Record<number, WaveDefinition>> = {
  1: {
    waveNumber: 1,
    sector: 1,
    enemies: waveOneSchedule,
    boss: null,
  },
  2: {
    waveNumber: 2,
    sector: 1,
    enemies: [
      { tick: 30, kind: "straight", x: 100 },
      { tick: 65, kind: "straight", x: 380 },
      { tick: 110, kind: "zigzag", x: 240, dropPickup: "shield" },
      // Intentional 90-tick gap between sub-waves to verify waves cannot clear early.
      { tick: 200, kind: "shooter", x: 140 },
      { tick: 250, kind: "zigzag", x: 340 },
      { tick: 300, kind: "shooter", x: 320 },
      { tick: 350, kind: "straight", x: 240 },
    ],
    boss: null,
  },
  3: {
    waveNumber: 3,
    sector: 1,
    enemies: [
      { tick: 30, kind: "zigzag", x: 130 },
      { tick: 70, kind: "zigzag", x: 350 },
      { tick: 120, kind: "shooter", x: 240, dropPickup: "overcharge" },
      { tick: 205, kind: "straight", x: 90, speedMultiplier: 1.05 },
      { tick: 235, kind: "straight", x: 390, speedMultiplier: 1.05 },
      { tick: 285, kind: "shooter", x: 150 },
      { tick: 330, kind: "zigzag", x: 280 },
      { tick: 380, kind: "shooter", x: 340 },
    ],
    boss: null,
  },
  4: {
    waveNumber: 4,
    sector: 1,
    enemies: [
      { tick: 25, kind: "straight", x: 120, speedMultiplier: 1.08 },
      { tick: 55, kind: "straight", x: 360, speedMultiplier: 1.08 },
      { tick: 95, kind: "shooter", x: 240, dropPickup: "shield" },
      { tick: 140, kind: "zigzag", x: 180 },
      { tick: 225, kind: "zigzag", x: 320 },
      { tick: 265, kind: "shooter", x: 110 },
      { tick: 305, kind: "shooter", x: 370 },
      { tick: 355, kind: "straight", x: 240, speedMultiplier: 1.1 },
      { tick: 400, kind: "zigzag", x: 240, dropPickup: "overcharge" },
    ],
    boss: null,
  },
  5: {
    waveNumber: 5,
    sector: 1,
    enemies: [
      { tick: 30, kind: "straight", x: 110, dropPickup: "shield" },
      { tick: 75, kind: "straight", x: 370 },
    ],
    boss: {
      sector: 1,
      name: "Iron Sentinel",
      maxHp: 10,
      spawnTick: 90,
      patrolSpeedPxPerTick: 1.8,
      attackCooldownTicks: 75,
      telegraphTicks: 45,
      shotSpeedPxPerTick: 3.1,
      patterns: ["spread-3"],
      verticalBobAmplitudePx: 0,
    },
  },
  6: {
    waveNumber: 6,
    sector: 2,
    enemies: [
      { tick: 30, kind: "straight", x: 120, hp: 2 },
      { tick: 75, kind: "straight", x: 360, hp: 2 },
      { tick: 120, kind: "zigzag", x: 240, hp: 2, dropPickup: "overcharge" },
      { tick: 205, kind: "shooter", x: 150, hp: 2 },
      { tick: 255, kind: "zigzag", x: 330, hp: 2 },
      { tick: 310, kind: "shooter", x: 320, hp: 2 },
      { tick: 360, kind: "straight", x: 240, hp: 2 },
    ],
    boss: null,
  },
  7: {
    waveNumber: 7,
    sector: 2,
    enemies: [
      { tick: 30, kind: "zigzag", x: 140, hp: 2 },
      { tick: 65, kind: "zigzag", x: 340, hp: 2 },
      { tick: 110, kind: "shooter", x: 240, hp: 2, dropPickup: "shield" },
      { tick: 195, kind: "straight", x: 100, hp: 2, speedMultiplier: 1.08 },
      { tick: 225, kind: "straight", x: 380, hp: 2, speedMultiplier: 1.08 },
      { tick: 270, kind: "shooter", x: 160, hp: 2 },
      { tick: 315, kind: "shooter", x: 320, hp: 2 },
      { tick: 360, kind: "zigzag", x: 240, hp: 2 },
    ],
    boss: null,
  },
  8: {
    waveNumber: 8,
    sector: 2,
    enemies: [
      { tick: 25, kind: "straight", x: 110, hp: 2, speedMultiplier: 1.1 },
      { tick: 55, kind: "straight", x: 240, hp: 2, speedMultiplier: 1.1 },
      { tick: 85, kind: "straight", x: 370, hp: 2, speedMultiplier: 1.1 },
      { tick: 135, kind: "shooter", x: 150, hp: 2, dropPickup: "overcharge" },
      { tick: 215, kind: "zigzag", x: 320, hp: 2 },
      { tick: 255, kind: "shooter", x: 340, hp: 2 },
      { tick: 300, kind: "zigzag", x: 150, hp: 2 },
      { tick: 345, kind: "shooter", x: 240, hp: 2 },
    ],
    boss: null,
  },
  9: {
    waveNumber: 9,
    sector: 2,
    enemies: [
      { tick: 25, kind: "zigzag", x: 120, hp: 2, speedMultiplier: 1.1 },
      { tick: 60, kind: "zigzag", x: 360, hp: 2, speedMultiplier: 1.1 },
      { tick: 100, kind: "shooter", x: 100, hp: 2 },
      { tick: 135, kind: "shooter", x: 380, hp: 2, dropPickup: "shield" },
      { tick: 215, kind: "straight", x: 200, hp: 2, speedMultiplier: 1.12 },
      { tick: 245, kind: "straight", x: 280, hp: 2, speedMultiplier: 1.12 },
      { tick: 295, kind: "shooter", x: 240, hp: 2 },
      { tick: 340, kind: "zigzag", x: 160, hp: 2 },
      { tick: 380, kind: "zigzag", x: 320, hp: 2 },
    ],
    boss: null,
  },
  10: {
    waveNumber: 10,
    sector: 2,
    enemies: [
      { tick: 30, kind: "shooter", x: 110, hp: 2, dropPickup: "shield" },
      { tick: 75, kind: "shooter", x: 370, hp: 2 },
    ],
    boss: {
      sector: 2,
      name: "Twin Striker",
      maxHp: 22,
      spawnTick: 95,
      patrolSpeedPxPerTick: 2.1,
      attackCooldownTicks: 68,
      telegraphTicks: 42,
      shotSpeedPxPerTick: 3.3,
      patterns: ["aimed-burst-2", "spread-3"],
      verticalBobAmplitudePx: 10,
    },
  },
  11: {
    waveNumber: 11,
    sector: 3,
    enemies: [
      { tick: 25, kind: "straight", x: 100, hp: 2, speedMultiplier: 1.12 },
      { tick: 55, kind: "zigzag", x: 240, hp: 2, speedMultiplier: 1.1 },
      { tick: 85, kind: "straight", x: 380, hp: 2, speedMultiplier: 1.12 },
      { tick: 130, kind: "shooter", x: 140, hp: 2, dropPickup: "overcharge" },
      { tick: 165, kind: "shooter", x: 340, hp: 2 },
      { tick: 245, kind: "zigzag", x: 180, hp: 2 },
      { tick: 280, kind: "zigzag", x: 300, hp: 2 },
      { tick: 325, kind: "shooter", x: 240, hp: 2 },
    ],
    boss: null,
  },
};
