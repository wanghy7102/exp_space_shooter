import { describe, expect, it } from "vitest";
import { selectMix } from "../../src/audio/Soundtrack";
import { computePlayerStats } from "../../src/config/campaign";
import { getHazardSpec, type HazardKind } from "../../src/config/hazards";
import { getSectorBounds } from "../../src/config/sectorBounds";
import { getSectorTheme } from "../../src/config/sectorThemes";
import { createTestWorld } from "../helpers/world";

describe("M11 multi-sector interactive hazards", () => {
  it("emits the sector-appropriate hazard kind on scheduled squadrons", () => {
    const cases: readonly (readonly [number, HazardKind])[] = [
      [2, "satellite"],
      [11, "cryo-mine"],
      [21, "arc-beacon"],
      [34, "fuel-barge"],
      [49, "rift-core"],
      [66, "solar-relay"],
    ];
    for (const [startWave, expectedKind] of cases) {
      const world = createTestWorld({ startWave });
      let seenKind: HazardKind | undefined;
      world.loop.on("satellite:incoming", ({ kind }) => {
        seenKind = kind;
      });
      world.stepTicks(30);
      expect(seenKind).toBe(expectedKind);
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
    expect(selectMix(false, 7, 1, 0, 1)).toEqual({
      volume: 0.36,
      rate: 1.045,
    });
    expect(selectMix(false, 9, 1, 1, 1)).toEqual({ volume: 0.43, rate: 1.1 });
    expect(selectMix(false, 9, 1, 3, 1)).toEqual({ volume: 0.46, rate: 1.15 });
    expect(selectMix(false, 10, 2, 0, 1)).toEqual({ volume: 0.26, rate: 0.97 });
    expect(selectMix(false, 10, 2, 0, 4)).toEqual({ volume: 0.26, rate: 0.97 });
  });

  it("activates arrival, cruise, combat, boss, and critical mixes across Sectors 2–6", () => {
    for (let sector = 2; sector <= 6; sector++) {
      const theme = getSectorTheme(sector);
      const bound = getSectorBounds(sector);
      expect(selectMix(false, bound.firstWave, sector, 0, 1)).toEqual(
        theme.music.arrival,
      );
      expect(selectMix(false, bound.firstWave + 1, sector, 0, 1)).toEqual(
        theme.music.cruise,
      );
      expect(selectMix(false, bound.firstWave + 1, sector, 0, 4)).toEqual(
        theme.music.combat,
      );
      expect(selectMix(false, bound.lastRegularWave, sector, 0, 0)).toEqual(
        theme.music.combat,
      );
      expect(selectMix(false, bound.bossWave, sector, 1, 0)).toEqual(
        theme.music.boss,
      );
      expect(selectMix(false, bound.bossWave, sector, 3, 0)).toEqual(
        theme.music.critical,
      );
    }
  });
});

describe("M11/M16 player stats and boss sector metadata", () => {
  it("computes base stats with temporary overcharge bonus only", () => {
    expect(computePlayerStats(false).shotDamage).toBe(1);
    expect(computePlayerStats(true).shotDamage).toBe(2);
    expect(computePlayerStats(false).piercingShots).toBe(false);
  });

  it("includes sector on boss:defeated and marks boss collider isBoss", () => {
    const world = createTestWorld({ startWave: getSectorBounds(3).bossWave });
    let defeatedSector: number | undefined;
    let sawBossCollider = false;
    world.loop.on("boss:defeated", ({ sector }) => {
      defeatedSector = sector;
    });
    world.loop.on("collider:enemy", ({ isBoss }) => {
      if (isBoss) sawBossCollider = true;
    });
    world.stepTicks(580);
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
