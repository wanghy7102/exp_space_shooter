import type { HazardKind } from "./hazards";

export type SectorNumber = 1 | 2 | 3 | 4 | 5 | 6;

export interface MixLevel {
  readonly volume: number;
  readonly rate: number;
}

export interface SectorMusicProfile {
  readonly arrival: MixLevel;
  readonly cruise: MixLevel;
  readonly combat: MixLevel;
  readonly boss: MixLevel;
  readonly critical: MixLevel;
}

export interface SectorTheme {
  readonly sector: SectorNumber;
  readonly name: string;
  readonly backdropKey: string;
  readonly crossingTrailColor: number;
  readonly skyTintColor: number;
  readonly skyTintAlpha: number;
  readonly hazard: HazardKind;
  readonly music: SectorMusicProfile;
}

/** Shared launch mix level used before combat begins on a new campaign. */
export const launchMixLevel: MixLevel = { volume: 0.18, rate: 0.92 };

/**
 * Per-sector atmosphere, hazard pairing, and adaptive soundtrack envelopes.
 * Sector 1 preserves exact M10 mix rates and Sector 2 keeps the 0.97 arrival rate.
 */
export const sectorThemes: Readonly<Record<SectorNumber, SectorTheme>> = {
  1: {
    sector: 1,
    name: "Vanguard Approach",
    backdropKey: "deep-space",
    crossingTrailColor: 0x9deaff,
    skyTintColor: 0x000000,
    skyTintAlpha: 0,
    hazard: "satellite",
    music: {
      arrival: { volume: 0.26, rate: 0.97 },
      cruise: { volume: 0.29, rate: 1 },
      combat: { volume: 0.36, rate: 1.045 },
      boss: { volume: 0.43, rate: 1.1 },
      critical: { volume: 0.46, rate: 1.15 },
    },
  },
  2: {
    sector: 2,
    name: "Armored Flotilla",
    backdropKey: "sector-2",
    crossingTrailColor: 0x7ef0ff,
    skyTintColor: 0x006875,
    skyTintAlpha: 0.08,
    hazard: "cryo-mine",
    music: {
      arrival: { volume: 0.26, rate: 0.97 },
      cruise: { volume: 0.3, rate: 1.01 },
      combat: { volume: 0.37, rate: 1.06 },
      boss: { volume: 0.43, rate: 1.11 },
      critical: { volume: 0.47, rate: 1.16 },
    },
  },
  3: {
    sector: 3,
    name: "Crossfire Belt",
    backdropKey: "sector-3",
    crossingTrailColor: 0xffd07a,
    skyTintColor: 0x6b4212,
    skyTintAlpha: 0.07,
    hazard: "arc-beacon",
    music: {
      arrival: { volume: 0.27, rate: 0.96 },
      cruise: { volume: 0.31, rate: 1.02 },
      combat: { volume: 0.38, rate: 1.07 },
      boss: { volume: 0.44, rate: 1.12 },
      critical: { volume: 0.48, rate: 1.17 },
    },
  },
  4: {
    sector: 4,
    name: "Heavy Interceptor Corps",
    backdropKey: "sector-4",
    crossingTrailColor: 0xff9266,
    skyTintColor: 0x5c1a12,
    skyTintAlpha: 0.07,
    hazard: "fuel-barge",
    music: {
      arrival: { volume: 0.27, rate: 0.95 },
      cruise: { volume: 0.32, rate: 1.03 },
      combat: { volume: 0.39, rate: 1.08 },
      boss: { volume: 0.45, rate: 1.13 },
      critical: { volume: 0.49, rate: 1.18 },
    },
  },
  5: {
    sector: 5,
    name: "Rift Stalkers",
    backdropKey: "sector-5",
    crossingTrailColor: 0xd99cff,
    skyTintColor: 0x3b145c,
    skyTintAlpha: 0.08,
    hazard: "rift-core",
    music: {
      arrival: { volume: 0.28, rate: 0.98 },
      cruise: { volume: 0.33, rate: 1.04 },
      combat: { volume: 0.4, rate: 1.09 },
      boss: { volume: 0.46, rate: 1.14 },
      critical: { volume: 0.5, rate: 1.19 },
    },
  },
  6: {
    sector: 6,
    name: "Citadel Core",
    backdropKey: "sector-6",
    crossingTrailColor: 0xffe07a,
    skyTintColor: 0x4d1018,
    skyTintAlpha: 0.07,
    hazard: "solar-relay",
    music: {
      arrival: { volume: 0.28, rate: 0.99 },
      cruise: { volume: 0.34, rate: 1.05 },
      combat: { volume: 0.41, rate: 1.11 },
      boss: { volume: 0.47, rate: 1.16 },
      critical: { volume: 0.51, rate: 1.21 },
    },
  },
};

/** Clamp any sector index into the valid 1..6 campaign range. */
export function clampSectorNumber(sector: number): SectorNumber {
  const safe = Number.isFinite(sector) ? Math.trunc(sector) : 1;
  const clamped = Math.max(1, Math.min(6, safe));
  return clamped as SectorNumber;
}

/** Return the theme configuration for a campaign sector (clamped to 1..6). */
export function getSectorTheme(sector: number): SectorTheme {
  return sectorThemes[clampSectorNumber(sector)];
}
