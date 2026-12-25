import { maxWeaponLevel } from "../config/weapons";
import { playerConfig } from "../config";
import { campaignConfig } from "../config/campaign";
import type { RunStatus } from "../events/types";

export interface SceneStartData {
  readonly mode?: "new" | "title";
}

export interface StartConfig {
  readonly startWave: number;
  readonly initialLives: number;
  readonly initialScore: number;
  readonly initialWeaponLevel?: number;
  readonly initialStatus: RunStatus;
}

const maxFixtureLives = 20;

/** Parse a bounded integer query parameter, returning undefined when invalid. */
function parseBoundedInt(
  raw: string | null,
  min: number,
  max: number,
): number | undefined {
  if (raw === null) return undefined;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    return undefined;
  }
  return parsed;
}

/** Parse optional URL fixture parameters for deterministic browser testing. */
function readFixtureParams(search: string) {
  const params = new URLSearchParams(search);
  const startWave = parseBoundedInt(
    params.get("wave"),
    1,
    campaignConfig.totalWaves,
  );
  const initialLives =
    parseBoundedInt(params.get("lives"), 1, maxFixtureLives) ??
    playerConfig.initialLives;
  const rawScore = Number(params.get("score"));
  const initialScore =
    Number.isFinite(rawScore) && rawScore > 0 ? Math.trunc(rawScore) : 0;

  return {
    hasFixture: startWave !== undefined || params.get("autostart") === "1",
    startWave: startWave ?? 1,
    initialLives,
    initialScore,
    initialWeaponLevel:
      parseBoundedInt(params.get("weaponLevel"), 0, maxWeaponLevel) ?? 0,
  };
}

/**
 * Resolve starting wave, lives, score, weapon level, and status.
 * Always ignores legacy checkpoint saves and opens to title unless starting
 * a new run or running a dev-mode browser-test fixture.
 */
export function resolveStartConfig(
  mode: SceneStartData["mode"],
  search: string,
): StartConfig {
  if (mode === "new" || mode === "title") {
    return freshCampaign(mode === "title" ? "title" : "playing");
  }
  const fixture = readFixtureParams(search);
  if (!fixture.hasFixture) return freshCampaign("title");
  return {
    startWave: fixture.startWave,
    initialLives: fixture.initialLives,
    initialScore: fixture.initialScore,
    initialWeaponLevel: fixture.initialWeaponLevel,
    initialStatus: "playing",
  };
}

/** Return the initial loadout for a fresh title or campaign. */
function freshCampaign(initialStatus: "title" | "playing"): StartConfig {
  return {
    startWave: 1,
    initialLives: playerConfig.initialLives,
    initialScore: 0,
    initialStatus,
  };
}
