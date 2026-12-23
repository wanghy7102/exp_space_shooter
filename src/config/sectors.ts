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

const formationLanes = {
  vWing: [240, 165, 315, 95, 385],
  flankers: [105, 375, 165, 315, 240],
  crossfire: [130, 350, 240, 185, 295],
} as const;

type FormationName = keyof typeof formationLanes;
const formationOrder: readonly FormationName[] = [
  "vWing",
  "flankers",
  "crossfire",
];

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

/** Map a sub-wave enemy slot to a recognizable formation X coordinate and stagger tick. */
function formationSlot(
  formation: FormationName,
  slotIndex: number,
  waveOffset: number,
): { readonly x: number; readonly tickOffset: number } {
  const lanes = formationLanes[formation];
  const baseX = lanes[slotIndex % lanes.length] ?? 240;
  // Slightly mirror pairs across waves for variety without breaking readability.
  const x = waveOffset % 2 === 1 ? 480 - baseX : baseX;
  if (formation === "vWing") {
    const pairStep = Math.ceil(slotIndex / 2);
    return { x, tickOffset: pairStep * 20 };
  }
  if (formation === "flankers") {
    const pairStep = Math.floor(slotIndex / 2);
    return { x, tickOffset: pairStep * 26 };
  }
  return {
    x,
    tickOffset: Math.floor(slotIndex / 2) * 24 + (slotIndex % 2) * 8,
  };
}

/** Build deterministic escalating enemy formations for non-boss waves. */
function buildStandardWave(waveNumber: number, sector: number): WaveDefinition {
  const stepInSector = ((waveNumber - 1) % 5) + 1;
  const enemyCount = Math.min(13, 5 + sector + stepInSector);
  const subWaveGapTicks = Math.max(48, 66 - sector * 3);
  const halfIndex = Math.ceil(enemyCount / 2);
  const baseHp = Math.min(4, Math.ceil((sector + 1) / 2));
  const speedMultiplier = Number(
    (1 + (sector - 1) * 0.06 + (stepInSector - 1) * 0.02).toFixed(2),
  );
  const kinds = ["straight", "zigzag", "shooter"] as const;
  const enemies: EnemySpawnSpec[] = [];

  for (let i = 0; i < enemyCount; i++) {
    const inSecondGroup = i >= halfIndex;
    const localIdx = inSecondGroup ? i - halfIndex : i;
    const formation =
      formationOrder[(waveNumber + (inSecondGroup ? 1 : 0)) % 3] ?? "vWing";
    const slot = formationSlot(formation, localIdx, waveNumber);
    const groupStartTick = inSecondGroup
      ? 24 + Math.ceil(halfIndex / 2) * 26 + subWaveGapTicks
      : 24;
    const tick = groupStartTick + slot.tickOffset;
    const kind =
      kinds[(i + (inSecondGroup ? 1 : 0)) % kinds.length] ?? "straight";
    const hp = sector === 5 && i % 2 === 1 ? 4 : baseHp;
    const dropPickup = pickDropKind(waveNumber, stepInSector, i, enemyCount);
    enemies.push({ tick, kind, x: slot.x, hp, speedMultiplier, dropPickup });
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
  2: {
    waveNumber: 2,
    sector: 1,
    enemies: [
      // Paired flankers converging on center zigzag.
      { tick: 24, kind: "straight", x: 100 },
      { tick: 24, kind: "straight", x: 380 },
      { tick: 110, kind: "zigzag", x: 240, dropPickup: "shield" },
      // Intentional 90-tick gap between sub-waves to verify waves cannot clear early.
      { tick: 200, kind: "shooter", x: 135 },
      { tick: 200, kind: "shooter", x: 345 },
      { tick: 240, kind: "zigzag", x: 240 },
      { tick: 270, kind: "straight", x: 240 },
    ],
    boss: null,
  },
  3: {
    waveNumber: 3,
    sector: 1,
    enemies: [
      // V-wing spearhead opening.
      { tick: 24, kind: "straight", x: 240 },
      { tick: 44, kind: "zigzag", x: 155 },
      { tick: 44, kind: "zigzag", x: 325, dropPickup: "overcharge" },
      { tick: 120, kind: "shooter", x: 115 },
      { tick: 120, kind: "shooter", x: 365 },
      { tick: 160, kind: "straight", x: 195 },
      { tick: 160, kind: "straight", x: 285 },
      { tick: 205, kind: "zigzag", x: 240 },
    ],
    boss: null,
  },
  4: {
    waveNumber: 4,
    sector: 1,
    enemies: [
      // Twin pincer sweep + synchronized shooter line.
      { tick: 24, kind: "zigzag", x: 115 },
      { tick: 24, kind: "zigzag", x: 365 },
      { tick: 52, kind: "straight", x: 240, dropPickup: "shield" },
      { tick: 118, kind: "shooter", x: 120 },
      { tick: 118, kind: "shooter", x: 240 },
      { tick: 118, kind: "shooter", x: 360 },
      { tick: 168, kind: "straight", x: 160 },
      { tick: 168, kind: "straight", x: 320 },
      { tick: 205, kind: "zigzag", x: 240, dropPickup: "overcharge" },
    ],
    boss: null,
  },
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
