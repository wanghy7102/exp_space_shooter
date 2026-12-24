import { satelliteConfig } from "../config";

export type HazardKind =
  | "satellite"
  | "cryo-mine"
  | "arc-beacon"
  | "fuel-barge"
  | "rift-core"
  | "solar-relay";

export type HazardDrift = "straight" | "sway" | "bounce";

export interface HazardSpec {
  readonly kind: HazardKind;
  readonly warningTicks: number;
  readonly entryY: number;
  readonly speedPxPerTick: number;
  readonly halfWidth: number;
  readonly halfHeight: number;
  readonly blastRadius: number;
  readonly damage: number;
  readonly maxHp: number;
  readonly drift: HazardDrift;
  readonly swayAmplitudePx?: number;
  readonly swayPeriodTicks?: number;
  readonly bounceVxPxPerTick?: number;
  readonly coreColor: number;
  readonly accentColor: number;
}

/**
 * Deterministic interactive hazard definitions shared by all six sectors.
 * Every hazard warns for `warningTicks`, freezes on pause, and can be shot
 * to detonate against nearby enemies without harming the player.
 */
export const hazardSpecs: Readonly<Record<HazardKind, HazardSpec>> = {
  satellite: {
    kind: "satellite",
    warningTicks: satelliteConfig.warningTicks,
    entryY: satelliteConfig.entryY,
    speedPxPerTick: satelliteConfig.speedPxPerTick,
    halfWidth: satelliteConfig.halfWidth,
    halfHeight: satelliteConfig.halfHeight,
    blastRadius: satelliteConfig.blastRadius,
    damage: satelliteConfig.damage,
    maxHp: 1,
    drift: "straight",
    coreColor: 0xff5019,
    accentColor: 0xffbb36,
  },
  "cryo-mine": {
    kind: "cryo-mine",
    warningTicks: satelliteConfig.warningTicks,
    entryY: satelliteConfig.entryY,
    speedPxPerTick: 1.75,
    halfWidth: 20,
    halfHeight: 20,
    blastRadius: 135,
    damage: 3,
    maxHp: 1,
    drift: "straight",
    coreColor: 0x38d9ff,
    accentColor: 0x8ef2ff,
  },
  "arc-beacon": {
    kind: "arc-beacon",
    warningTicks: satelliteConfig.warningTicks,
    entryY: satelliteConfig.entryY,
    speedPxPerTick: 1.9,
    halfWidth: 18,
    halfHeight: 22,
    blastRadius: 145,
    damage: 4,
    maxHp: 1,
    drift: "sway",
    swayAmplitudePx: 54,
    swayPeriodTicks: 110,
    coreColor: 0xffd24d,
    accentColor: 0xff9f2e,
  },
  "fuel-barge": {
    kind: "fuel-barge",
    warningTicks: satelliteConfig.warningTicks,
    entryY: satelliteConfig.entryY,
    speedPxPerTick: 2.0,
    halfWidth: 24,
    halfHeight: 18,
    blastRadius: 160,
    damage: 5,
    maxHp: 2,
    drift: "straight",
    coreColor: 0xff5c33,
    accentColor: 0xffb347,
  },
  "rift-core": {
    kind: "rift-core",
    warningTicks: satelliteConfig.warningTicks,
    entryY: satelliteConfig.entryY,
    speedPxPerTick: 2.35,
    halfWidth: 20,
    halfHeight: 20,
    blastRadius: 150,
    damage: 5,
    maxHp: 1,
    drift: "bounce",
    bounceVxPxPerTick: 1.65,
    coreColor: 0xd966ff,
    accentColor: 0x99d6ff,
  },
  "solar-relay": {
    kind: "solar-relay",
    warningTicks: satelliteConfig.warningTicks,
    entryY: satelliteConfig.entryY,
    speedPxPerTick: 2.55,
    halfWidth: 24,
    halfHeight: 16,
    blastRadius: 170,
    damage: 6,
    maxHp: 2,
    drift: "straight",
    coreColor: 0xffe066,
    accentColor: 0xff5a36,
  },
};

/** Resolve a hazard spec by kind, defaulting to the Sector 1 satellite. */
export function getHazardSpec(kind: HazardKind = "satellite"): HazardSpec {
  return hazardSpecs[kind];
}
