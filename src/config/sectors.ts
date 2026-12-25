import {
  viewport,
  formationConfig,
  waveOneSchedule,
  type EnemySpawnSpec,
} from "../config";
import { sectorBosses } from "./bosses";
import type { BossWaveSpec } from "./campaign";

export interface WaveDefinition {
  readonly waveNumber: number;
  readonly sector: number;
  readonly enemies: readonly EnemySpawnSpec[];
  readonly boss: BossWaveSpec | null;
}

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

type Formation =
  "row" | "wing" | "left" | "right" | "lower-left" | "lower-right" | "escort";
const patterns: readonly Formation[] = [
  "escort",
  "left",
  "lower-left",
  "wing",
  "right",
  "lower-right",
  "row",
];

/** Pair overlapping formations by sector while keeping early waves readable. */
function waveFormations(wave: number, sector: number): readonly Formation[] {
  if (wave === 2) return ["row", "left"];
  if (wave === 3) return ["wing", "right"];
  if (wave === 4) return ["escort", "lower-right"];
  if (sector === 2) {
    if (wave === 7) return ["wing", "lower-left"];
    if (wave === 8) return ["escort", "lower-right"];
    return ["left", "right"];
  }
  if (sector <= 4) {
    return wave % 2 === 0
      ? ["left", "right", "wing"]
      : ["escort", "lower-left", "lower-right"];
  }
  return wave % 2 === 0
    ? ["escort", "left", "right", "lower-left"]
    : ["wing", "lower-left", "lower-right", "row"];
}

/** Pick a deterministic formation pattern from the rotating pool. */
function groupFormation(wave: number, group: number): Formation {
  return patterns[(wave + group) % patterns.length] ?? "row";
}

/** Return true for upper or lower flank file formations. */
function isSideFormation(formation: Formation): boolean {
  return (
    formation === "left" ||
    formation === "right" ||
    formation === "lower-left" ||
    formation === "lower-right"
  );
}

/** Offset arrivals in ticks so common flight speed holds rows, diagonals and chevrons. */
function slotFor(
  formation: Formation,
  index: number,
  size: number,
): EnemySpawnSpec {
  const offset = index - (size - 1) / 2;
  const x = viewport.width / 2 + offset * formationConfig.laneSpacing;
  if (isSideFormation(formation)) {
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

/** Target total regular ships per non-boss wave under M12 overlapping pacing. */
function waveEnemyCount(
  waveNumber: number,
  sector: number,
  stepInSector: number,
): number {
  if (waveNumber === 2) return 7;
  if (waveNumber === 3) return 8;
  if (waveNumber === 4) return 8;
  if (sector === 2) return Math.min(10, 8 + stepInSector - 1);
  if (sector <= 4) return Math.min(14, 10 + stepInSector);
  return Math.min(20, 14 + stepInSector + (sector === 6 ? 1 : 0));
}

/** Stagger group launch intervals so formations overlap without blocking every lane. */
function groupGapFor(waveNumber: number, sector: number): number {
  if (waveNumber === 2) return 176;
  if (waveNumber === 3) return 153;
  if (sector <= 1) return 148;
  if (sector === 2) return 96;
  if (sector <= 4) return 78;
  return 62;
}

/** Build deterministic escalating enemy formations for non-boss waves. */
function buildStandardWave(waveNumber: number, sector: number): WaveDefinition {
  const stepInSector = ((waveNumber - 1) % 5) + 1;
  const formations = waveFormations(waveNumber, sector);
  const enemyCount = waveEnemyCount(waveNumber, sector, stepInSector);
  const groupGapTicks = groupGapFor(waveNumber, sector);
  const baseHp = Math.min(4, Math.ceil((sector + 1) / 2));
  const speedMultiplier = Number(
    (1 + (sector - 1) * 0.06 + (stepInSector - 1) * 0.02).toFixed(2),
  );
  const enemies: EnemySpawnSpec[] = [];
  const groups = formations.length;
  for (let group = 0; group < groups; group++) {
    const remaining = enemyCount - enemies.length;
    if (remaining <= 0) break;
    const minReserve = waveNumber === 2 || waveNumber === 3 ? 3 : 2;
    const minLeft = Math.max(0, groups - group - 1) * minReserve;
    const size = Math.max(1, Math.min(5, remaining - minLeft));
    const formation = formations[group] ?? groupFormation(waveNumber, group);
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
