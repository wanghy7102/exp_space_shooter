import { describe, expect, it } from "vitest";
import { formationConfig } from "../../src/config";
import { getSectorBounds } from "../../src/config/sectorBounds";
import { clampSectorNumber } from "../../src/config/sectorThemes";
import { runCampaignMeasurement } from "../helpers/campaignMetrics";

describe("M15/M17 unaccelerated campaign balance review", () => {
  it(
    "keeps every sector (2-6) recoverable and clearable from weapon level 0",
    { timeout: 20000 },
    () => {
      for (let sector = 2; sector <= 6; sector++) {
        const bound = getSectorBounds(sector);
        const summary = runCampaignMeasurement({
          label: `sector-s${sector}`,
          startWave: bound.firstWave,
          endWave: bound.bossWave,
          mode: "upgrade-focus",
          initialWeaponLevel: 0,
          // M17 expands S6 to 18 encounters + boss; M19 performs full balance review.
          initialLives: sector === 6 ? 40 : 30,
          maxTicksPerSector: 60_000,
        });
        expect(summary.completed, JSON.stringify(summary)).toBe(true);
        const metrics = summary.sectors[0];
        expect(metrics).toBeDefined();
        expect(metrics?.autoWeaponDrops).toBeGreaterThanOrEqual(2);
        expect(metrics?.peakEnemies).toBeLessThanOrEqual(
          formationConfig.sectorEnemyCaps[clampSectorNumber(sector)],
        );
        expect(metrics?.bossDurationSec).not.toBeNull();
      }
    },
  );

  it("recovers cannon upgrades after deliberate early life losses in Sectors 1 and 3", () => {
    const s1Bound = getSectorBounds(1);
    const s3Bound = getSectorBounds(3);
    const summary = runCampaignMeasurement({
      label: "early-life-loss",
      startWave: 1,
      endWave: s3Bound.bossWave,
      mode: "standard",
      deliberateHitsAtWaves: [3, s3Bound.firstWave + 1],
      maxTicksPerSector: 60_000,
    });
    expect(summary.completed).toBe(true);
    const s1 = summary.sectors.find((m) => m.sector === s1Bound.sector);
    const s3 = summary.sectors.find((m) => m.sector === s3Bound.sector);
    expect(s1?.deaths).toBeGreaterThanOrEqual(1);
    expect(s3?.deaths).toBeGreaterThanOrEqual(1);
    expect(s1?.autoWeaponDrops).toBeGreaterThanOrEqual(2);
    expect(s3?.autoWeaponDrops).toBeGreaterThanOrEqual(2);
  });

  it("prevents safe corner camping from surviving Sector 1 or Sector 2", () => {
    const s1 = getSectorBounds(1);
    const campS1 = runCampaignMeasurement({
      label: "camp-s1",
      startWave: s1.firstWave,
      endWave: s1.bossWave,
      mode: "camp-corner",
      initialLives: 3,
    });
    expect(campS1.completed).toBe(false);
    expect(campS1.finalStatus).toBe("game-over");
    expect(campS1.totalActiveSec).toBeLessThan(20);

    const s2 = getSectorBounds(2);
    const campS2 = runCampaignMeasurement({
      label: "camp-s2",
      startWave: s2.firstWave,
      endWave: s2.bossWave,
      mode: "camp-corner",
      initialWeaponLevel: 0,
      initialLives: 3,
    });
    expect(campS2.completed).toBe(false);
    expect(campS2.finalStatus).toBe("game-over");
    expect(campS2.totalActiveSec).toBeLessThan(20);
  });
});
