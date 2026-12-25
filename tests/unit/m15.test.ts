import { describe, expect, it } from "vitest";
import { formationConfig } from "../../src/config";
import { clampSectorNumber } from "../../src/config/sectorThemes";
import {
  checkpointUpgradesForSector,
  runCampaignMeasurement,
} from "../helpers/campaignMetrics";

describe("M15 unaccelerated campaign balance review", () => {
  it("keeps every checkpoint sector (2-6) recoverable and clearable from weapon level 0", () => {
    for (let sector = 2; sector <= 6; sector++) {
      const summary = runCampaignMeasurement({
        label: `checkpoint-s${sector}`,
        startWave: (sector - 1) * 5 + 1,
        endWave: sector * 5,
        mode: "upgrade-focus",
        initialWeaponLevel: 0,
        initialUpgrades: checkpointUpgradesForSector(sector),
        maxTicksPerSector: 24_000,
      });
      expect(summary.completed).toBe(true);
      const metrics = summary.sectors[0];
      expect(metrics).toBeDefined();
      expect(metrics?.autoWeaponDrops).toBeGreaterThanOrEqual(2);
      expect(metrics?.peakEnemies).toBeLessThanOrEqual(
        formationConfig.sectorEnemyCaps[clampSectorNumber(sector)],
      );
      expect(metrics?.bossDurationSec).not.toBeNull();
    }
  });

  it("completes the full 30-wave campaign under unaccelerated upgrade-focus play within caps", () => {
    const summary = runCampaignMeasurement({
      label: "upgrade-focus-full",
      startWave: 1,
      endWave: 30,
      mode: "upgrade-focus",
    });
    expect(summary.completed).toBe(true);
    expect(summary.finalStatus).toBe("victory");
    expect(summary.sectors).toHaveLength(6);
    for (const metrics of summary.sectors) {
      expect(metrics.peakEnemies).toBeLessThanOrEqual(
        formationConfig.sectorEnemyCaps[clampSectorNumber(metrics.sector)],
      );
      expect(metrics.bossDurationSec).not.toBeNull();
    }
  });

  it("recovers cannon upgrades after deliberate early life losses in Sectors 1 and 3", () => {
    const summary = runCampaignMeasurement({
      label: "early-life-loss",
      startWave: 1,
      endWave: 20,
      mode: "standard",
      deliberateHitsAtWaves: [3, 12],
    });
    expect(summary.completed).toBe(true);
    const s1 = summary.sectors.find((m) => m.sector === 1);
    const s3 = summary.sectors.find((m) => m.sector === 3);
    expect(s1?.deaths).toBeGreaterThanOrEqual(1);
    expect(s3?.deaths).toBeGreaterThanOrEqual(1);
    expect(s1?.autoWeaponDrops).toBeGreaterThanOrEqual(2);
    expect(s3?.autoWeaponDrops).toBeGreaterThanOrEqual(2);
  });

  it("prevents safe corner camping from surviving Sector 1 or Sector 2", () => {
    const campS1 = runCampaignMeasurement({
      label: "camp-s1",
      startWave: 1,
      endWave: 5,
      mode: "camp-corner",
      initialLives: 3,
    });
    expect(campS1.completed).toBe(false);
    expect(campS1.finalStatus).toBe("game-over");
    expect(campS1.totalActiveSec).toBeLessThan(20);

    const campS2 = runCampaignMeasurement({
      label: "camp-s2",
      startWave: 6,
      endWave: 10,
      mode: "camp-corner",
      initialWeaponLevel: 0,
      initialUpgrades: checkpointUpgradesForSector(2),
      initialLives: 3,
    });
    expect(campS2.completed).toBe(false);
    expect(campS2.finalStatus).toBe("game-over");
    expect(campS2.totalActiveSec).toBeLessThan(20);
  });
});
