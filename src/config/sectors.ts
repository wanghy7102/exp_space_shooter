import {
  viewport,
  formationConfig,
  waveOneSchedule,
  type EnemySpawnSpec,
} from "../config";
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

type Formation = "row" | "wing" | "left" | "right" | "escort";
const patterns: readonly Formation[] = [
  "escort",
  "left",
  "wing",
  "right",
  "row",
];

/** Introduce one maneuver at a time before combining them in later sectors. */
function formationFor(wave: number, group: number): Formation {
  if (wave === 2) return group === 0 ? "row" : "left";
  if (wave === 3) return group === 0 ? "wing" : "right";
  if (wave === 4) return group === 0 ? "escort" : "wing";
  return patterns[(wave + group) % patterns.length] ?? "row";
}

/** Offset arrivals in ticks so common flight speed holds rows, diagonals and chevrons. */
function slotFor(
  formation: Formation,
  index: number,
  size: number,
): EnemySpawnSpec {
  const offset = index - (size - 1) / 2;
  const x = viewport.width / 2 + offset * formationConfig.laneSpacing;
  if (formation === "left" || formation === "right") {
    return {
      path: formation,
      x,
      tick: index * 20,
      kind: index === size - 1 ? "shooter" : "zigzag",
    };
  }
  if (formation === "escort" && index === Math.floor(size / 2)) {
    // The gunner trails a bodyguard in the same lane until the escort dives.
    return { path: "gunner", x, tick: 32, kind: "shooter" };
  }
  return {
    path: formation,
    x:
      formation === "escort" && index === Math.floor(size / 2) - 1
        ? x + formationConfig.laneSpacing
        : x,
    tick: formation === "wing" ? Math.floor(Math.abs(offset) * 25) : 0,
    kind: formation === "row" ? "straight" : "zigzag",
  };
}

/** Build deterministic escalating enemy formations for non-boss waves. */
function buildStandardWave(waveNumber: number, sector: number): WaveDefinition {
  const stepInSector = ((waveNumber - 1) % 5) + 1;
  const enemyCount = Math.min(
    13,
    5 + sector + stepInSector - Number(sector === 1),
  );

  const groupGapTicks =
    waveNumber === 2 ? 176 : Math.max(118, 160 - sector * 7);
  const baseHp = Math.min(4, Math.ceil((sector + 1) / 2));
  const speedMultiplier = Number(
    (1 + (sector - 1) * 0.06 + (stepInSector - 1) * 0.02).toFixed(2),
  );
  const enemies: EnemySpawnSpec[] = [];
  // Leave at least three ships for each remaining flight.
  const groups = Math.ceil(enemyCount / 5);
  for (let group = 0; group < groups; group++) {
    const remaining = enemyCount - enemies.length;
    const size = Math.min(5, remaining - 3 * (groups - group - 1));
    const formation = formationFor(waveNumber, group);
    for (let index = 0; index < size; index++) {
      const i = enemies.length;
      const slot = slotFor(formation, index, size);
      const tick = 24 + group * groupGapTicks + slot.tick;
      const hp = sector === 5 && i % 2 === 1 ? 4 : baseHp;
      const dropPickup = pickDropKind(waveNumber, stepInSector, i, enemyCount);
      enemies.push({ ...slot, tick, hp, speedMultiplier, dropPickup });
    }
  }
  enemies.sort((a, b) => a.tick - b.tick);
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
  6: {
    waveNumber: 6,
    sector: 2,
    enemies: [
      // Armored V-wing followed by crossfire shooters.
      { tick: 24, kind: "straight", x: 240, hp: 2 },
      { tick: 46, kind: "straight", x: 130, hp: 2 },
      { tick: 46, kind: "straight", x: 350, hp: 2, dropPickup: "overcharge" },
      { tick: 120, kind: "shooter", x: 145, hp: 2 },
      { tick: 120, kind: "shooter", x: 335, hp: 2 },
      { tick: 160, kind: "zigzag", x: 195, hp: 2 },
      { tick: 160, kind: "zigzag", x: 285, hp: 2 },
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
