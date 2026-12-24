import { describe, expect, it } from "vitest";
import { selectMix } from "../../src/audio/Soundtrack";
import {
  computePlayerStats,
  getRewardModule,
  rewardModules,
  upgradeNames,
  type UpgradeId,
} from "../../src/config/campaign";
import { getHazardSpec, type HazardKind } from "../../src/config/hazards";
import { getSectorTheme } from "../../src/config/sectorThemes";
import { createTestWorld } from "../helpers/world";

describe("M11 multi-sector interactive hazards", () => {
  it("emits the sector-appropriate hazard kind on scheduled squadrons", () => {
    const cases: readonly (readonly [number, HazardKind])[] = [
      [2, "satellite"],
      [7, "cryo-mine"],
      [11, "arc-beacon"],
      [16, "fuel-barge"],
      [21, "rift-core"],
      [26, "solar-relay"],
    ];
    for (const [startWave, expectedKind] of cases) {
      const world = createTestWorld({ startWave });
      let seenKind: HazardKind | undefined;
      world.loop.on("satellite:incoming", ({ kind }) => {
        seenKind = kind;
      });
      world.stepTicks(30);
      expect(seenKind).toBe(expectedKind);
      expect(world.snapshot.wave?.sector).toBe(Math.ceil(startWave / 5));
    }
  });

  it("sways arc-beacons and bounces rift-cores off playfield edges", () => {
    const swayWorld = createTestWorld([
      { tick: 999, kind: "straight", x: 100 },
    ]);
    const xPositions = new Set<number>();
    swayWorld.loop.on("render:satellite", ({ satellite }) => {
      if (satellite && satellite.warningTicks === 0) {
        xPositions.add(Math.round(satellite.x));
      }
    });
    swayWorld.loop.emit({
      type: "satellite:incoming",
      x: 240,
      kind: "arc-beacon",
    });
    swayWorld.stepTicks(61);
    for (let i = 0; i < 40; i++) swayWorld.stepTicks(1);
    expect(xPositions.size).toBeGreaterThan(5);

    const riftSpec = getHazardSpec("rift-core");
    const bounceWorld = createTestWorld([
      { tick: 999, kind: "straight", x: 100 },
    ]);
    const xs: number[] = [];
    bounceWorld.loop.on("render:satellite", ({ satellite }) => {
      if (satellite && satellite.warningTicks === 0) xs.push(satellite.x);
    });
    // Start near the right edge moving right (x >= 240 bounces left, so start at x=235 moving right).
    bounceWorld.loop.emit({
      type: "satellite:incoming",
      x: 235,
      kind: "rift-core",
    });
    bounceWorld.stepTicks(61);
    for (let i = 0; i < 160; i++) bounceWorld.stepTicks(1);
    const maxObserved = Math.max(...xs);
    expect(maxObserved).toBeLessThanOrEqual(480 - riftSpec.halfWidth);
    const peakIndex = xs.indexOf(maxObserved);
    expect(peakIndex).toBeGreaterThan(0);
    expect(peakIndex).toBeLessThan(xs.length - 1);
    expect(xs[xs.length - 1] ?? maxObserved).toBeLessThan(maxObserved);
  });

  it("freezes armored hazards on pause, absorbs 1 dmg, then blasts nearby enemies without harming the pilot", () => {
    for (const kind of ["fuel-barge", "solar-relay"] as const) {
      const world = createTestWorld([
        { tick: 1, kind: "straight", x: 240, hp: 2 },
      ]);
      let destroyedCount = 0;
      let damagedCount = 0;
      let blastDamage = 0;
      let lastBlastRadius: number | undefined;
      let currentSat:
        { x: number; y: number; warningTicks: number; hp: number } | undefined;
      world.loop.on("render:satellite", ({ satellite }) => {
        currentSat = satellite;
      });
      world.loop.on("satellite:damaged", () => {
        damagedCount += 1;
      });
      world.loop.on("collision:blastHitEnemy", ({ damage }) => {
        blastDamage += damage;
      });
      world.loop.on("satellite:destroyed", ({ blastRadius }) => {
        destroyedCount += 1;
        lastBlastRadius = blastRadius;
      });

      world.loop.emit({ type: "satellite:incoming", x: 240, kind });
      world.stepTicks(60);
      const yBeforePause = currentSat?.y;
      const warnBeforePause = currentSat?.warningTicks;
      world.loop.emit({ type: "run:pause" });
      world.stepTicks(30);
      expect(currentSat?.y).toBe(yBeforePause);
      expect(currentSat?.warningTicks).toBe(warnBeforePause);
      expect(destroyedCount).toBe(0);
      world.loop.emit({ type: "run:togglePause" });
      world.stepTicks(1);

      // First 1-damage shot weakens the armored hazard without detonating it.
      world.loop.emit({
        type: "projectile:spawn",
        owner: "player",
        x: 240,
        y: currentSat?.y ?? 138,
        vx: 0,
        vy: 0,
        damage: 1,
      });
      world.stepTicks(1);
      expect(damagedCount).toBe(1);
      expect(currentSat?.hp).toBe(1);
      expect(destroyedCount).toBe(0);

      // Second 1-damage shot detonates it, hits the nearby enemy, and spares the player.
      world.loop.emit({
        type: "projectile:spawn",
        owner: "player",
        x: 240,
        y: currentSat?.y ?? 140,
        vx: 0,
        vy: 0,
        damage: 1,
      });
      world.stepTicks(1);
      expect(destroyedCount).toBe(1);
      expect(lastBlastRadius).toBe(getHazardSpec(kind).blastRadius);
      expect(blastDamage).toBeGreaterThan(0);
      expect(world.snapshot.player?.lives).toBe(3);
    }
  });

  it("clears an active descending hazard on boss:aftermath and wave:start", () => {
    for (const clearEvent of [
      { type: "boss:aftermath", stage: "destroying" },
      { type: "wave:start", waveNumber: 8, seamless: true },
    ] as const) {
      const world = createTestWorld([{ tick: 999, kind: "straight", x: 120 }]);
      let currentSat: unknown = undefined;
      let colliders = 0;
      world.loop.on("render:satellite", ({ satellite }) => {
        currentSat = satellite;
      });
      world.loop.on("collider:satellite", () => {
        colliders += 1;
      });
      world.loop.emit({
        type: "satellite:incoming",
        x: 240,
        kind: "cryo-mine",
      });
      world.stepTicks(65);
      expect(currentSat).toBeDefined();
      const collidersBeforeClear = colliders;
      world.loop.emit(clearEvent);
      world.stepTicks(1);
      expect(currentSat).toBeUndefined();
      expect(colliders).toBe(collidersBeforeClear);
    }
  });
});

describe("M11 multi-sector adaptive soundtrack", () => {
  it("preserves M10 Sector 1 rates and Sector 2 arrival rate", () => {
    expect(selectMix(true, 1, 1, 0, 0)).toEqual({ volume: 0.18, rate: 0.92 });
    expect(selectMix(false, 1, 1, 0, 1)).toEqual({ volume: 0.29, rate: 1 });
    expect(selectMix(false, 4, 1, 0, 1)).toEqual({
      volume: 0.36,
      rate: 1.045,
    });
    expect(selectMix(false, 5, 1, 1, 1)).toEqual({ volume: 0.43, rate: 1.1 });
    expect(selectMix(false, 5, 1, 3, 1)).toEqual({ volume: 0.46, rate: 1.15 });
    expect(selectMix(false, 6, 2, 0, 1)).toEqual({ volume: 0.26, rate: 0.97 });
    // Even with multiple enemies already entering on wave 6, arrival mix holds.
    expect(selectMix(false, 6, 2, 0, 4)).toEqual({ volume: 0.26, rate: 0.97 });
  });

  it("activates arrival, cruise, combat, boss, and critical mixes across waves 7–30", () => {
    for (let sector = 2; sector <= 6; sector++) {
      const theme = getSectorTheme(sector);
      const firstWave = (sector - 1) * 5 + 1;
      const bossWave = sector * 5;
      expect(selectMix(false, firstWave, sector, 0, 1)).toEqual(
        theme.music.arrival,
      );
      expect(selectMix(false, firstWave + 1, sector, 0, 1)).toEqual(
        theme.music.cruise,
      );
      expect(selectMix(false, firstWave + 1, sector, 0, 4)).toEqual(
        theme.music.combat,
      );
      expect(selectMix(false, firstWave + 3, sector, 0, 0)).toEqual(
        theme.music.combat,
      );
      expect(selectMix(false, bossWave, sector, 1, 0)).toEqual(
        theme.music.boss,
      );
      expect(selectMix(false, bossWave, sector, 3, 0)).toEqual(
        theme.music.critical,
      );
    }
  });
});

describe("M11 architectural fixes", () => {
  it("keys rewardModules by track ID and provides names for all 16 upgrades", () => {
    expect(getRewardModule("damage").label).toBe("DAMAGE");
    expect(getRewardModule("shield").label).toBe("SHIELD");
    expect(getRewardModule("speed").label).toBe("SPEED");

    const allIds: UpgradeId[] = [
      ...rewardModules.flatMap((module) => [...module.tiers]),
      "vanguard-emblem",
    ];
    expect(allIds).toHaveLength(16);
    for (const id of allIds) {
      expect(upgradeNames[id]).toBeTruthy();
      expect(upgradeNames[id]).not.toBe(id);
    }
  });

  it("derives piercing, half-width, and thruster boost from tier counts", () => {
    const highDamage = computePlayerStats(
      ["plasma-core-4", "plasma-core-5"],
      false,
    );
    expect(highDamage.piercingShots).toBe(true);
    expect(highDamage.shotHalfWidth).toBeGreaterThan(3);

    const highSpeed = computePlayerStats(["thruster-2"], false);
    expect(highSpeed.hasThrusterBoost).toBe(true);

    const highShield = computePlayerStats(["aegis-2"], false);
    expect(highShield.hasBossEntryShield).toBe(true);
  });

  it("includes sector on boss:defeated and marks boss collider isBoss", () => {
    const world = createTestWorld({ startWave: 15 });
    let defeatedSector: number | undefined;
    let sawBossCollider = false;
    world.loop.on("boss:defeated", ({ sector }) => {
      defeatedSector = sector;
    });
    world.loop.on("collider:enemy", ({ isBoss }) => {
      if (isBoss) sawBossCollider = true;
    });
    world.stepTicks(230);
    expect(sawBossCollider).toBe(true);
    const boss = world.snapshot.boss;
    if (!boss) throw new Error("Expected Sector 3 boss");
    world.loop.emit({
      type: "collision:playerShotHitEnemy",
      enemyId: boss.id,
      projectileId: 500,
      damage: boss.hp,
    });
    expect(defeatedSector).toBe(3);
  });
});
