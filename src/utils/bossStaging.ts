import { simulationConfig } from "../config";
import type { BossStagingPhase } from "../events/snapshots";

/** Fixed 60 Hz durations for the 8-second boss arrival staging sequence. */
export const bossStagingTiming = {
  emptySkyTicks: 2 * simulationConfig.ticksPerSecond, // 0–2 s
  rumbleTicks: 2 * simulationConfig.ticksPerSecond, // 2–4 s
  shadowTicks: 2 * simulationConfig.ticksPerSecond, // 4–6 s
  approachTicks: 2 * simulationConfig.ticksPerSecond, // 6–8 s
  totalTicks: 8 * simulationConfig.ticksPerSecond,
} as const;

const rumbleStart = bossStagingTiming.emptySkyTicks;
const shadowStart = rumbleStart + bossStagingTiming.rumbleTicks;
const approachStart = shadowStart + bossStagingTiming.shadowTicks;

/** Map an elapsed staging tick (0..480+) into its phase and 0..1 intra-phase progress. */
export function resolveBossStaging(tick: number): {
  readonly phase: BossStagingPhase;
  readonly progress: number;
} {
  if (tick < rumbleStart) {
    return {
      phase: "empty-sky",
      progress: Math.max(0, tick) / bossStagingTiming.emptySkyTicks,
    };
  }
  if (tick < shadowStart) {
    return {
      phase: "rumble",
      progress: (tick - rumbleStart) / bossStagingTiming.rumbleTicks,
    };
  }
  if (tick < approachStart) {
    return {
      phase: "shadow",
      progress: (tick - shadowStart) / bossStagingTiming.shadowTicks,
    };
  }
  if (tick < bossStagingTiming.totalTicks) {
    return {
      phase: "approach",
      progress: (tick - approachStart) / bossStagingTiming.approachTicks,
    };
  }
  return { phase: "combat", progress: 1 };
}

/** Return true while staging freezes temporary effects, combo timers, and combat hazards. */
export function isStagingFrozen(phase: BossStagingPhase | undefined): boolean {
  return (
    phase === "empty-sky" ||
    phase === "rumble" ||
    phase === "shadow" ||
    phase === "approach"
  );
}

/** Five component blast offsets relative to the boss hull center. */
export const bossDestructionNodes: readonly (readonly [number, number])[] = [
  [-66, 9],
  [58, -12],
  [-24, -23],
  [32, 18],
  [0, 0],
];

/** Distinct component detonation orders for Sectors 1..6 (final blast is always core node 4). */
const sectorDetonationOrders: Readonly<Record<number, readonly number[]>> = {
  1: [0, 1, 2, 3, 4],
  2: [1, 0, 3, 2, 4],
  3: [2, 3, 0, 1, 4],
  4: [3, 1, 2, 0, 4],
  5: [1, 2, 0, 3, 4],
  6: [0, 3, 1, 2, 4],
};

/** Return the ordered hull detonation node indices for a given sector boss. */
export function getDetonationOrder(sector: number): readonly number[] {
  const safe = Math.max(1, Math.min(6, Math.trunc(sector || 1)));
  return (
    sectorDetonationOrders[safe] ?? sectorDetonationOrders[1] ?? [0, 1, 2, 3, 4]
  );
}
