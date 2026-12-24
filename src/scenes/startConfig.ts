import { maxWeaponLevel } from "../config/weapons";
import { playerConfig } from "../config";
import {
  campaignConfig,
  upgradeCatalog,
  type UpgradeId,
} from "../config/campaign";
import type { CheckpointRecord, RunStatus } from "../events/types";
import { canContinueCheckpoint } from "../game/CheckpointSystem";

export interface SceneStartData {
  readonly mode?: "new" | "continue" | "title";
}

export interface StartConfig {
  readonly startWave: number;
  readonly initialLives: number;
  readonly initialScore: number;
  readonly initialWeaponLevel?: number;
  readonly initialUpgrades: readonly UpgradeId[];
  readonly initialStatus: RunStatus;
}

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
    parseBoundedInt(params.get("lives"), 1, playerConfig.initialLives) ??
    playerConfig.initialLives;
  const rawScore = Number(params.get("score"));
  const initialScore =
    Number.isFinite(rawScore) && rawScore > 0 ? Math.trunc(rawScore) : 0;
  const upgradeCount =
    parseBoundedInt(params.get("upgrades"), 1, upgradeCatalog.length) ?? 0;

  return {
    hasFixture: startWave !== undefined || params.get("autostart") === "1",
    startWave: startWave ?? 1,
    initialLives,
    initialScore,
    initialWeaponLevel:
      parseBoundedInt(params.get("weaponLevel"), 0, maxWeaponLevel) ?? 0,
    initialUpgrades: upgradeCatalog.slice(0, upgradeCount).map((u) => u.id),
  };
}

/** Build a start configuration from a loaded checkpoint with fresh lives and zero score. */
function fromCheckpoint(
  loaded: CheckpointRecord,
  initialStatus: RunStatus,
): StartConfig {
  return {
    startWave: loaded.nextWave ?? 1,
    initialLives: playerConfig.initialLives,
    initialScore: 0,
    initialUpgrades: [...loaded.upgrades],
    initialWeaponLevel: loaded.weaponLevel,
    initialStatus,
  };
}

/** Resolve starting wave, lives, score, upgrades, and status from mode and checkpoint. */
export function resolveStartConfig(
  mode: SceneStartData["mode"],
  loaded: CheckpointRecord | null,
  search: string,
): StartConfig {
  if (mode === "new" || mode === "title") {
    return freshCampaign(mode === "title" ? "title" : "playing");
  }
  const fixture = readFixtureParams(search);
  if (
    loaded &&
    canContinueCheckpoint(loaded) &&
    (mode === "continue" || !fixture.hasFixture)
  ) {
    return fromCheckpoint(
      loaded,
      mode === "continue" ? "playing" : "checkpoint-prompt",
    );
  }
  if (!fixture.hasFixture) return freshCampaign("title");
  return {
    startWave: fixture.startWave,
    initialLives: fixture.initialLives,
    initialScore: fixture.initialScore,
    initialUpgrades: fixture.initialUpgrades,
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
    initialUpgrades: [],
    initialStatus,
  };
}
