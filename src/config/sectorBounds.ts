import type { SectorNumber } from "./sectorThemes";

export interface SectorBound {
  readonly sector: SectorNumber;
  readonly regularCount: number;
  readonly firstWave: number;
  readonly lastRegularWave: number;
  readonly bossWave: number;
  readonly targetMinutes: number;
}

const sectorDefinitions: readonly (readonly [number, number])[] = [
  [8, 3],
  [10, 4],
  [12, 5],
  [14, 6],
  [16, 7],
  [18, 8],
];

/** Build cumulative 1-indexed sector wave boundaries from regular encounter counts. */
function buildSectorBounds(): readonly SectorBound[] {
  const result: SectorBound[] = [];
  let cursor = 1;
  for (const [
    index,
    [regularCount, targetMinutes],
  ] of sectorDefinitions.entries()) {
    const firstWave = cursor;
    const lastRegularWave = firstWave + regularCount - 1;
    const bossWave = lastRegularWave + 1;
    result.push({
      sector: (index + 1) as SectorNumber,
      regularCount,
      firstWave,
      lastRegularWave,
      bossWave,
      targetMinutes,
    });
    cursor = bossWave + 1;
  }
  return result;
}

/** Single source of truth for the 84-wave, 6-sector arcade campaign boundaries. */
export const sectorBounds: readonly SectorBound[] = buildSectorBounds();

/** Ordered boss wave numbers: [9, 20, 33, 48, 65, 84]. */
export const bossWaveNumbers: readonly number[] = sectorBounds.map(
  (b) => b.bossWave,
);

/** Total encounters in the arcade campaign (78 regular + 6 bosses = 84). */
export const totalCampaignWaves: number =
  sectorBounds[sectorBounds.length - 1]?.bossWave ?? 84;

const defaultSectorBound: SectorBound = {
  sector: 1,
  regularCount: 8,
  firstWave: 1,
  lastRegularWave: 8,
  bossWave: 9,
  targetMinutes: 3,
};

/** Return the boundary descriptor for a given sector (clamped 1..6). */
export function getSectorBounds(sector: number): SectorBound {
  const safe = Number.isFinite(sector) ? Math.trunc(sector) : 1;
  const index = Math.max(0, Math.min(sectorBounds.length - 1, safe - 1));
  return sectorBounds[index] ?? defaultSectorBound;
}

/** Return the 1-based sector number containing `waveNumber`. */
export function getSectorForWave(waveNumber: number): SectorNumber {
  const safe = Number.isFinite(waveNumber) ? Math.trunc(waveNumber) : 1;
  const clamped = Math.max(1, Math.min(totalCampaignWaves, safe));
  for (const bound of sectorBounds) {
    if (clamped <= bound.bossWave) return bound.sector;
  }
  return 6;
}

/** Return the 1-based position of `waveNumber` inside its owning sector. */
export function getStepInSector(waveNumber: number): number {
  const bound = getSectorBounds(getSectorForWave(waveNumber));
  const safe = Number.isFinite(waveNumber) ? Math.trunc(waveNumber) : 1;
  return Math.max(1, safe - bound.firstWave + 1);
}

/** Return normalized 0..1 progress through the sector containing `waveNumber`. */
export function getSectorProgress(waveNumber: number): number {
  const bound = getSectorBounds(getSectorForWave(waveNumber));
  const span = Math.max(1, bound.bossWave - bound.firstWave);
  const clamped = Math.max(
    bound.firstWave,
    Math.min(bound.bossWave, waveNumber),
  );
  return (clamped - bound.firstWave) / span;
}

/** Return true when `waveNumber` is the opening encounter of any sector. */
export function isSectorStartWave(waveNumber: number): boolean {
  return sectorBounds.some((b) => b.firstWave === waveNumber);
}

/** Return true when `waveNumber` is one of the six scheduled boss waves. */
export function isBossWaveNumber(waveNumber: number): boolean {
  return bossWaveNumbers.includes(waveNumber);
}
