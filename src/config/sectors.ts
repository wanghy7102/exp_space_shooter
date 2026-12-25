import {
  viewport,
  formationConfig,
  waveOneSchedule,
  type EnemySpawnSpec,
} from "../config";
import { sectorBosses } from "./bosses";
import type { BossWaveSpec } from "./campaign";
import {
  getSectorBounds,
  getSectorForWave,
  getStepInSector,
  totalCampaignWaves,
} from "./sectorBounds";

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

const formationPairs: Readonly<
  Record<number, readonly (readonly Formation[])[]>
> = {
  1: [
    ["row", "left"],
    ["wing", "right"],
    ["escort", "lower-right"],
    ["wing", "lower-left"],
  ],
  2: [
    ["wing", "lower-left"],
    ["escort", "lower-right"],
    ["left", "right"],
    ["row", "escort"],
  ],
  3: [
    ["left", "right", "wing"],
    ["escort", "lower-left", "lower-right"],
    ["wing", "left", "lower-right"],
  ],
  4: [
    ["escort", "left", "right"],
    ["wing", "lower-left", "lower-right"],
    ["row", "lower-left", "right"],
  ],
  5: [
    ["escort", "left", "right", "lower-left"],
    ["wing", "lower-left", "lower-right", "row"],
    ["left", "right", "escort", "lower-right"],
  ],
  6: [
    ["escort", "left", "right", "lower-left"],
    ["wing", "lower-left", "lower-right", "row"],
    ["escort", "wing", "left", "lower-right"],
  ],
};

/** Select a varied overlapping formation set for a regular encounter. */
function waveFormations(wave: number, sector: number): readonly Formation[] {
  if (wave === 2) return ["row", "left"];
  if (wave === 3) return ["wing", "right"];
  if (wave === 4) return ["escort", "lower-right"];
  const fallback: readonly (readonly Formation[])[] = [["row", "left"]];
  const pool = formationPairs[sector] ?? fallback;
  return pool[(wave - 1) % pool.length] ?? ["row", "left"];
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

/** Target total regular ships per encounter under M12 overlapping caps. */
function waveEnemyCount(
  waveNumber: number,
  sector: number,
  stepInSector: number,
): number {
  if (waveNumber === 2) return 7;
  if (waveNumber === 3 || waveNumber === 4) return 8;
  if (sector === 1) return Math.min(8, 6 + (stepInSector % 3));
  if (sector === 2) return Math.min(10, 8 + (stepInSector % 3));
  if (sector <= 4) return Math.min(14, 10 + (stepInSector % 5));
  return Math.min(20, 14 + (stepInSector % 6) + (sector === 6 ? 1 : 0));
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

/** Number of multi-phase reinforcement rounds for pacing sectors toward 3..8 minutes. */
function phaseRoundsFor(waveNumber: number, sector: number): number {
  if (waveNumber <= 4) return 1;
  if (sector <= 5) return 2;
  return 2;
}

/** Build one reinforcement squad batch starting at `baseTick`. */
function buildPhaseSquads(
  waveNumber: number,
  sector: number,
  stepInSector: number,
  baseTick: number,
  phaseIndex: number,
): EnemySpawnSpec[] {
  const formations = waveFormations(waveNumber + phaseIndex, sector);
  const fullCount = waveEnemyCount(waveNumber, sector, stepInSector);
  const enemyCount =
    phaseIndex === 0 ? fullCount : Math.max(4, Math.ceil(fullCount * 0.55));
  const groupGapTicks = groupGapFor(waveNumber, sector);
  const baseHp = Math.min(3, Math.ceil((sector + 1) / 2));
  const speedMultiplier = Number(
    (1 + (sector - 1) * 0.05 + Math.min(5, stepInSector - 1) * 0.015).toFixed(
      2,
    ),
  );
  const enemies: EnemySpawnSpec[] = [];
  const groups = formations.length;

  for (let group = 0; group < groups; group++) {
    const remaining = enemyCount - enemies.length;
    if (remaining <= 0) break;
    const minReserve = waveNumber === 2 || waveNumber === 3 ? 3 : 2;
    const minLeft = Math.max(0, groups - group - 1) * minReserve;
    const size = Math.max(1, Math.min(5, remaining - minLeft));
    const formation = formations[group] ?? "row";
    for (let index = 0; index < size; index++) {
      const i = enemies.length;
      const slot = slotFor(formation, index, size);
      const tick = baseTick + group * groupGapTicks + slot.tick;
      const hp = sector >= 5 && i % 3 === 2 ? Math.min(4, baseHp + 1) : baseHp;
      const dropPickup =
        phaseIndex === 0
          ? pickDropKind(waveNumber, stepInSector, i, enemyCount)
          : undefined;
      enemies.push({ ...slot, tick, hp, speedMultiplier, dropPickup });
    }
  }
  return enemies;
}

/** Build deterministic multi-phase overlapping formations for regular encounters. */
function buildStandardWave(waveNumber: number, sector: number): WaveDefinition {
  const stepInSector = getStepInSector(waveNumber);
  const rounds = phaseRoundsFor(waveNumber, sector);
  const roundGapTicks = sector <= 1 ? 300 : sector <= 3 ? 340 : 400;
  const enemies: EnemySpawnSpec[] = [];
  for (let phase = 0; phase < rounds; phase++) {
    enemies.push(
      ...buildPhaseSquads(
        waveNumber,
        sector,
        stepInSector,
        24 + phase * roundGapTicks,
        phase,
      ),
    );
  }
  enemies.sort((a, b) => a.tick - b.tick);
  return { waveNumber, sector, enemies, boss: null };
}

/** Build clean boss waves with zero pre-boss escorts for the empty-sky staging interval. */
function buildBossWave(waveNumber: number, boss: BossWaveSpec): WaveDefinition {
  return {
    waveNumber,
    sector: boss.sector,
    enemies: [],
    boss,
  };
}

const sector2Start = getSectorBounds(2).firstWave;

/** Hand-tuned opening overrides preserving Wave 1 intro and Sector 2's armored opener. */
const earlyWaveOverrides: Readonly<Record<number, WaveDefinition>> = {
  1: { waveNumber: 1, sector: 1, enemies: waveOneSchedule, boss: null },
  [sector2Start]: {
    waveNumber: sector2Start,
    sector: 2,
    enemies: [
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

/** Generate all 84 deterministic campaign wave definitions once at module load. */
function generateAllWaves(): Readonly<Record<number, WaveDefinition>> {
  const waves: Record<number, WaveDefinition> = {};
  for (let waveNumber = 1; waveNumber <= totalCampaignWaves; waveNumber++) {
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
    waves[waveNumber] = buildStandardWave(
      waveNumber,
      getSectorForWave(waveNumber),
    );
  }
  return waves;
}

/** Complete deterministic 84-wave, 6-sector campaign definition table. */
export const allWaveDefinitions: Readonly<Record<number, WaveDefinition>> =
  generateAllWaves();
