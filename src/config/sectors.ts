import { waveOneSchedule, type EnemySpawnSpec } from "../config";
import type { BossWaveSpec } from "./campaign";

export interface WaveDefinition {
  readonly waveNumber: number;
  readonly sector: number;
  readonly enemies: readonly EnemySpawnSpec[];
  readonly boss: BossWaveSpec | null;
}

/**
 * Sector overview (all tuning values are provisional M2 starting points):
 * - Sector 1 (1–5):   Vanguard Approach — 1 HP mixed enemies; Boss: Iron Sentinel (10 HP)
 * - Sector 2 (6–10):  Armored Flotilla — 2 HP elites; Boss: Twin Striker (22 HP)
 * - Sector 3 (11–15): Crossfire Belt — dual shooters, 2 HP; Boss: Arc Weaver (28 HP)
 * - Sector 4 (16–20): Heavy Interceptor Corps — 3 HP elites; Boss: Bastion Cruiser (45 HP)
 * - Sector 5 (21–25): Rift Stalkers — 3–4 HP fast waves; Boss: Void Harbinger (54 HP)
 * - Sector 6 (26–30): Citadel Core — 4 HP elites; Boss: Eclipse Sovereign (80 HP)
 */
const sectorBosses: Readonly<Record<number, BossWaveSpec>> = {
  5: {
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
  10: {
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
  15: {
    sector: 3,
    name: "Arc Weaver",
    maxHp: 28,
    spawnTick: 95,
    patrolSpeedPxPerTick: 2.3,
    attackCooldownTicks: 64,
    telegraphTicks: 40,
    shotSpeedPxPerTick: 3.5,
    patterns: ["spread-5", "aimed-burst-2"],
    verticalBobAmplitudePx: 14,
  },
  20: {
    sector: 4,
    name: "Bastion Cruiser",
    maxHp: 45,
    spawnTick: 100,
    patrolSpeedPxPerTick: 2.4,
    attackCooldownTicks: 60,
    telegraphTicks: 38,
    shotSpeedPxPerTick: 3.6,
    patterns: ["spread-5", "aimed-burst-3"],
    verticalBobAmplitudePx: 16,
  },
  25: {
    sector: 5,
    name: "Void Harbinger",
    maxHp: 54,
    spawnTick: 100,
    patrolSpeedPxPerTick: 2.6,
    attackCooldownTicks: 56,
    telegraphTicks: 36,
    shotSpeedPxPerTick: 3.8,
    patterns: ["spread-7", "aimed-burst-3"],
    verticalBobAmplitudePx: 18,
  },
  30: {
    sector: 6,
    name: "Eclipse Sovereign",
    maxHp: 80,
    spawnTick: 100,
    patrolSpeedPxPerTick: 2.8,
    attackCooldownTicks: 52,
    telegraphTicks: 34,
    shotSpeedPxPerTick: 4.0,
    patterns: ["spread-7", "aimed-burst-3", "spread-5"],
    verticalBobAmplitudePx: 20,
  },
};

const lanePresets = [
  110, 370, 240, 140, 340, 180, 300, 95, 385, 220, 260, 150, 330,
] as const;

/** Choose a deterministic optional pickup drop for a wave enemy slot. */
function pickDropKind(
  waveNumber: number,
  stepInSector: number,
  enemyIndex: number,
  enemyCount: number,
) {
  const isEvenWave = waveNumber % 2 === 0;
  if (enemyIndex === 2) return isEvenWave ? "shield" : "overcharge";
  if (enemyIndex === enemyCount - 1 && stepInSector >= 3) {
    return isEvenWave ? "overcharge" : "shield";
  }
  return undefined;
}

/** Build deterministic escalating enemy schedules for non-boss waves. */
function buildStandardWave(waveNumber: number, sector: number): WaveDefinition {
  const stepInSector = ((waveNumber - 1) % 5) + 1;
  const enemyCount = Math.min(13, 5 + sector + stepInSector);
  const spacingTicks = Math.max(28, 52 - sector * 3 - stepInSector);
  const subWaveGapTicks = 80;
  const halfIndex = Math.ceil(enemyCount / 2);
  const baseHp = Math.min(4, Math.ceil((sector + 1) / 2));
  const speedMultiplier = Number(
    (1 + (sector - 1) * 0.06 + (stepInSector - 1) * 0.02).toFixed(2),
  );
  const enemies: EnemySpawnSpec[] = [];
  const kinds = ["straight", "zigzag", "shooter"] as const;

  for (let i = 0; i < enemyCount; i++) {
    const gap = i >= halfIndex ? subWaveGapTicks : 0;
    const tick = 28 + i * spacingTicks + gap;
    const kind = kinds[i % kinds.length] ?? "straight";
    const x = lanePresets[(i + waveNumber) % lanePresets.length] ?? 240;
    const hp = sector === 5 && i % 2 === 1 ? 4 : baseHp;
    const dropPickup = pickDropKind(waveNumber, stepInSector, i, enemyCount);
    enemies.push({ tick, kind, x, hp, speedMultiplier, dropPickup });
  }
  return { waveNumber, sector, enemies, boss: null };
}

/** Build deterministic escort + boss definitions for every fifth wave. */
function buildBossWave(waveNumber: number, boss: BossWaveSpec): WaveDefinition {
  const escortHp = Math.min(4, Math.ceil((boss.sector + 1) / 2));
  const escortKind = boss.sector === 1 ? "straight" : "shooter";
  const speedMultiplier = Number((1 + (boss.sector - 1) * 0.05).toFixed(2));
  return {
    waveNumber,
    sector: boss.sector,
    enemies: [
      {
        tick: 30,
        kind: escortKind,
        x: 110,
        hp: escortHp,
        speedMultiplier,
        dropPickup: "shield",
      },
      {
        tick: 75,
        kind: escortKind,
        x: 370,
        hp: escortHp,
        speedMultiplier,
      },
    ],
    boss,
  };
}

/** Hand-tuned early wave overrides preserving M1 Wave 1 and M2a test invariants. */
const earlyWaveOverrides: Readonly<Record<number, WaveDefinition>> = {
  1: { waveNumber: 1, sector: 1, enemies: waveOneSchedule, boss: null },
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
};

/** Generate all 30 deterministic campaign wave definitions once at module load. */
function generateAllWaves(): Readonly<Record<number, WaveDefinition>> {
  const waves: Record<number, WaveDefinition> = {};
  for (let waveNumber = 1; waveNumber <= 30; waveNumber++) {
    const override = earlyWaveOverrides[waveNumber];
    if (override) {
      waves[waveNumber] = override;
      continue;
    }
    const boss = sectorBosses[waveNumber];
    if (boss) {
      waves[waveNumber] = buildBossWave(waveNumber, boss);
      continue;
    }
    const sector = Math.ceil(waveNumber / 5);
    waves[waveNumber] = buildStandardWave(waveNumber, sector);
  }
  return waves;
}

/** Complete deterministic 30-wave, 6-sector campaign definition table. */
export const allWaveDefinitions: Readonly<Record<number, WaveDefinition>> =
  generateAllWaves();
