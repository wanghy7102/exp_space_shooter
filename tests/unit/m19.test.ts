import { describe, expect, it } from "vitest";
import { formationConfig } from "../../src/config";
import {
  bossWaveNumbers,
  getSectorBounds,
} from "../../src/config/sectorBounds";
import { clampSectorNumber } from "../../src/config/sectorThemes";
import {
  baselineBossLoadout,
  maxBossLoadout,
  runBossFight,
  typicalM13BossLoadouts,
} from "../helpers/bossPilot";
import { runCampaignMeasurement } from "../helpers/campaignMetrics";

describe("M19 full 84-wave arcade campaign review", () => {
  it("completes the full uninterrupted 84-wave campaign under unaccelerated upgrade-focus play", () => {
    const summary = runCampaignMeasurement({
      label: "m19-full-84",
      startWave: 1,
      endWave: 84,
      mode: "upgrade-focus",
      initialLives: 60,
      maxTicksPerSector: 60_000,
    });
    expect(summary.completed, JSON.stringify(summary)).toBe(true);
    expect(summary.finalStatus).toBe("victory");
    expect(summary.sectors).toHaveLength(6);
    expect(summary.totalLivesGained).toBe(6);
    for (const metrics of summary.sectors) {
      expect(metrics.peakEnemies).toBeLessThanOrEqual(
        formationConfig.sectorEnemyCaps[clampSectorNumber(metrics.sector)],
      );
      expect(metrics.bossDurationSec).not.toBeNull();
    }
    if (process.env.M19_PRINT === "1") {
      console.log("M19_FULL_84=" + JSON.stringify(summary));
    }
  });

  it("verifies late-sector (5–6) weapon-loss recovery without permanent upgrades", () => {
    const s5 = getSectorBounds(5);
    const s6 = getSectorBounds(6);
    const recovery5 = runCampaignMeasurement({
      label: "m19-recovery-s5",
      startWave: s5.firstWave,
      endWave: s5.bossWave,
      mode: "upgrade-focus",
      initialWeaponLevel: 0,
      initialLives: 45,
      deliberateHitsAtWaves: [s5.firstWave + 3],
      maxTicksPerSector: 60_000,
    });
    const recovery6 = runCampaignMeasurement({
      label: "m19-recovery-s6",
      startWave: s6.firstWave,
      endWave: s6.bossWave,
      mode: "upgrade-focus",
      initialWeaponLevel: 0,
      initialLives: 60,
      deliberateHitsAtWaves: [s6.firstWave + 4],
      maxTicksPerSector: 60_000,
    });
    expect(recovery5.completed, JSON.stringify(recovery5)).toBe(true);
    expect(recovery6.completed, JSON.stringify(recovery6)).toBe(true);
    expect(recovery5.sectors[0]?.autoWeaponDrops).toBeGreaterThanOrEqual(2);
    expect(recovery6.sectors[0]?.autoWeaponDrops).toBeGreaterThanOrEqual(2);
    if (process.env.M19_PRINT === "1") {
      console.log("M19_REC_5=" + JSON.stringify(recovery5));
      console.log("M19_REC_6=" + JSON.stringify(recovery6));
    }
  });

  it("measures the isolated 6-boss endurance matrix at baseline, typical, and max cannon levels", () => {
    const rows = bossWaveNumbers.map((wave) => {
      const typical = typicalM13BossLoadouts[wave] ?? {
        label: "typical",
        weaponLevel: 2,
      };
      const baseRun = runBossFight(wave, baselineBossLoadout, {
        initialLives: 99,
        keepLoadoutOnHit: true,
        maxTicks: 45_000,
      });
      const typRun = runBossFight(wave, typical, {
        initialLives: 99,
        keepLoadoutOnHit: true,
        maxTicks: 45_000,
      });
      const maxRun = runBossFight(wave, maxBossLoadout, {
        initialLives: 99,
        keepLoadoutOnHit: true,
        maxTicks: 45_000,
      });
      expect(baseRun.defeated).toBe(true);
      expect(typRun.defeated).toBe(true);
      expect(maxRun.defeated).toBe(true);
      return {
        wave,
        sector: typRun.sector,
        hp: typRun.maxHp,
        baseSec: baseRun.exposedToDefeatSec,
        baseHits: baseRun.damageTaken,
        typSec: typRun.exposedToDefeatSec,
        typHits: typRun.damageTaken,
        maxSec: maxRun.exposedToDefeatSec,
        maxHits: maxRun.damageTaken,
      };
    });
    if (process.env.M19_PRINT === "1") {
      console.log("M19_BOSSES=" + JSON.stringify(rows));
    }
  });

  it("prevents safe corner camping with real 3 lives", () => {
    const camp = runCampaignMeasurement({
      label: "m19-camp-3lives",
      startWave: 1,
      endWave: 9,
      mode: "camp-corner",
      initialLives: 3,
    });
    expect(camp.completed).toBe(false);
    expect(camp.finalStatus).toBe("game-over");
    expect(camp.totalActiveSec).toBeLessThan(20);
    if (process.env.M19_PRINT === "1") {
      console.log("M19_CAMP=" + JSON.stringify(camp));
    }
  });
});
