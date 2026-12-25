import { describe, expect, it } from "vitest";
import { playerConfig, type PickupKind } from "../../src/config";
import {
  dropThresholds,
  getWaveDefinition,
  pickupConfig,
} from "../../src/config/campaign";
import { maxWeaponLevel } from "../../src/config/weapons";
import { isValidCheckpoint } from "../../src/game/CheckpointSystem";
import { collectReward, createTestWorld } from "../helpers/world";

const idle = [{ tick: 10000, kind: "straight" as const, x: 120 }];

/** Collect a pickup directly through normal player movement and collision resolution. */
function collectPickup(
  world: ReturnType<typeof createTestWorld>,
  kind: PickupKind,
): void {
  world.loop.emit({
    type: "pickup:spawn",
    kind,
    x: playerConfig.startX,
    y: playerConfig.startY,
  });
  world.stepTicks(1);
}

/** Emit a regular enemy kill (or boss kill) at the player's column. */
function emitKill(
  world: ReturnType<typeof createTestWorld>,
  enemyId: number,
  options: { isBoss?: boolean; dropPickup?: PickupKind } = {},
): void {
  world.loop.emit({
    type: "enemy:killed",
    enemyId,
    kind: "straight",
    x: playerConfig.startX,
    y: playerConfig.startY,
    isBoss: options.isBoss,
    dropPickup: options.dropPickup,
  });
}

/** Simulate M11 baseline drop cadence over a fixed kill sequence for scarcity comparison. */
function simulateBaselineDrops(
  regularKills: number,
  scriptedAt: ReadonlySet<number>,
  thresholds: { first: number; normal: number; special: number },
) {
  let weaponLevel = 0;
  let killsSinceModule = 0;
  let killsSinceSpecial = 0;
  let weaponDrops = 0;
  let specialDrops = 0;
  let killAtMaxLevel: number | null = null;

  for (let kill = 1; kill <= regularKills; kill++) {
    if (weaponLevel < maxWeaponLevel) killsSinceModule += 1;
    killsSinceSpecial += 1;
    if (scriptedAt.has(kill)) continue;
    const moduleInterval =
      weaponLevel === 0 ? thresholds.first : thresholds.normal;
    if (weaponLevel < maxWeaponLevel && killsSinceModule >= moduleInterval) {
      killsSinceModule = 0;
      weaponDrops += 1;
      weaponLevel += 1;
      if (weaponLevel === maxWeaponLevel && killAtMaxLevel === null) {
        killAtMaxLevel = kill;
      }
    } else if (killsSinceSpecial >= thresholds.special) {
      killsSinceSpecial = 0;
      specialDrops += 1;
    }
  }
  return { weaponDrops, specialDrops, killAtMaxLevel };
}

describe("M13 scarcer upgrades and recovery", () => {
  it("enforces exact first (9), further (18), and alternating special (14) thresholds", () => {
    const world = createTestWorld(idle);
    const drops: PickupKind[] = [];
    world.loop.on("pickup:spawn", ({ kind }) => drops.push(kind));

    // Kills 1..8: no drops (one kill early for first weapon).
    for (let id = 1; id <= dropThresholds.first - 1; id++) emitKill(world, id);
    expect(drops).toEqual([]);

    // Kill 9: exact first weapon drop.
    emitKill(world, 9);
    world.stepTicks(1);
    expect(drops).toEqual(["weapon"]);
    expect(world.snapshot.player?.weaponLevel).toBe(1);

    // Kills 10..13: no drops (one kill early for first special).
    for (let id = 10; id <= 13; id++) emitKill(world, id);
    expect(drops).toEqual(["weapon"]);

    // Kill 14: exact first special drop ("missile").
    emitKill(world, 14);
    expect(drops).toEqual(["weapon", "missile"]);

    // Kills 15..26: 17 kills after level 1 is one kill early for normal weapon.
    for (let id = 15; id <= 26; id++) emitKill(world, id);
    expect(drops).toEqual(["weapon", "missile"]);

    // Kill 27: 18th kill since level 1 drops the second weapon.
    emitKill(world, 27);
    world.stepTicks(1);
    expect(drops).toEqual(["weapon", "missile", "weapon"]);
    expect(world.snapshot.player?.weaponLevel).toBe(2);

    // Kill 28: 14th kill since first special drops the alternating special ("blast").
    emitKill(world, 28);
    expect(drops).toEqual(["weapon", "missile", "weapon", "blast"]);
  });

  it("ignores escapes and boss kills when advancing counters across waves", () => {
    const world = createTestWorld(idle);
    const drops: PickupKind[] = [];
    world.loop.on("pickup:spawn", ({ kind }) => drops.push(kind));

    for (let id = 1; id <= 5; id++) emitKill(world, id);
    // Neither escaped ships nor boss defeats may advance counters.
    for (let id = 100; id <= 110; id++) {
      world.loop.emit({ type: "enemy:escaped", enemyId: id, kind: "straight" });
    }
    emitKill(world, 200, { isBoss: true });
    world.loop.emit({ type: "wave:start", waveNumber: 2, seamless: true });
    for (let id = 6; id <= 8; id++) emitKill(world, id);
    expect(drops).toEqual([]);

    emitKill(world, 9);
    expect(drops).toEqual(["weapon"]);
  });

  it("preserves scripted pickups and defers competing drops to one item per kill", () => {
    const world = createTestWorld(idle);
    const spawned: PickupKind[] = [];
    world.loop.on("pickup:spawn", ({ kind }) => spawned.push(kind));

    for (let id = 1; id <= 8; id++) emitKill(world, id);
    // Kill 9 carries a scripted shield drop: PickupPool spawns shield directly, weapon is deferred.
    emitKill(world, 9, { dropPickup: "shield" });
    expect(spawned).toEqual([]);
    expect(world.render().pickups.map((p) => p.kind)).toEqual(["shield"]);

    // Kill 10 releases the deferred weapon drop (one item from UpgradeSystem).
    emitKill(world, 10);
    expect(spawned).toEqual(["weapon"]);
    expect(world.render().pickups.map((p) => p.kind)).toEqual([
      "shield",
      "weapon",
    ]);

    // Now test simultaneous weapon + special readiness after scripted drops defer both.
    const bothWorld = createTestWorld(idle);
    const bothDrops: PickupKind[] = [];
    bothWorld.loop.on("pickup:spawn", ({ kind }) => bothDrops.push(kind));
    for (let id = 1; id <= 13; id++) {
      emitKill(bothWorld, id, id >= 9 ? { dropPickup: "shield" } : {});
    }
    expect(bothWorld.render().pickups.map((p) => p.kind)).toEqual([
      "shield",
      "shield",
      "shield",
      "shield",
      "shield",
    ]);
    bothDrops.length = 0;
    // Both killsSinceModule (13) and killsSinceSpecial (13) are ready on kill 14.
    emitKill(bothWorld, 14);
    expect(bothDrops).toEqual(["weapon"]);
    emitKill(bothWorld, 15);
    expect(bothDrops).toEqual(["weapon", "missile"]);
  });

  it("recovers at 6 kills per stage after losing level 2 or max cannon level", () => {
    const world = createTestWorld({ initialWeaponLevel: 2 });
    const drops: PickupKind[] = [];
    world.loop.on("pickup:spawn", ({ kind }) => drops.push(kind));

    world.loop.emit({ type: "player:hit", source: "enemy" });
    expect(world.render().player?.weaponLevel).toBe(0);

    // Stage 1 recovery: 5 kills early -> none; 6th kill -> weapon.
    for (let id = 1; id <= 5; id++) emitKill(world, id);
    expect(drops).toEqual([]);
    emitKill(world, 6);
    world.stepTicks(1);
    expect(drops).toEqual(["weapon"]);
    expect(world.snapshot.player?.weaponLevel).toBe(1);

    // Stage 2 recovery: 5 kills early -> none; 6th kill -> weapon.
    for (let id = 7; id <= 11; id++) emitKill(world, id);
    expect(drops).toEqual(["weapon"]);
    emitKill(world, 12);
    world.stepTicks(1);
    expect(drops).toEqual(["weapon", "weapon"]);
    expect(world.snapshot.player?.weaponLevel).toBe(2);

    // Back at previous stage (2): next cannon stage reverts to 18-kill normal cadence.
    for (let id = 13; id <= 29; id++) emitKill(world, id);
    expect(drops.filter((d) => d === "weapon")).toHaveLength(2);
    emitKill(world, 30);
    expect(drops.filter((d) => d === "weapon")).toHaveLength(3);

    // Reaching max cannon level mid-counter resets banked module kills so loss needs 6 full kills.
    const maxWorld = createTestWorld({
      initialWeaponLevel: maxWeaponLevel - 1,
    });
    const maxDrops: PickupKind[] = [];
    maxWorld.loop.on("pickup:spawn", ({ kind }) => maxDrops.push(kind));
    for (let id = 1; id <= 5; id++) emitKill(maxWorld, id);
    collectPickup(maxWorld, "weapon");
    expect(maxWorld.snapshot.player?.weaponLevel).toBe(maxWeaponLevel);
    maxDrops.length = 0;
    for (let id = 6; id <= 12; id++) emitKill(maxWorld, id);
    expect(maxDrops).toEqual([]);
    maxWorld.loop.emit({ type: "player:hit", source: "enemy" });
    for (let id = 13; id <= 17; id++) emitKill(maxWorld, id);
    expect(maxDrops).toEqual(["missile"]);
    emitKill(maxWorld, 18);
    expect(maxDrops).toEqual(["missile", "weapon"]);
  });

  it("expires specials after 420 active ticks (7s), freezes on pause, and preserves v1 reloads", () => {
    const world = createTestWorld({
      customWave: { waveNumber: 1, sector: 1, enemies: idle, boss: null },
      initialUpgrades: ["thruster-boost-1"],
      storage: { getItem: () => null, setItem: () => {} },
    });
    expect(pickupConfig.specialDurationTicks).toBe(420);
    const expired: PickupKind[] = [];
    world.loop.on("pickup:expired", ({ kind }) => expired.push(kind));

    collectPickup(world, "missile");
    world.loop.emit({ type: "run:pause" });
    world.stepTicks(180);
    expect(expired).toEqual([]);
    expect(world.snapshot.player?.missileTicks).toBe(420);
    world.loop.emit({ type: "run:togglePause" });
    world.stepTicks(419);
    expect(expired).toEqual([]);
    world.stepTicks(1);
    expect(expired).toEqual(["missile"]);

    // Verify guaranteed boss reward selection and v1 checkpoint reload compatibility.
    collectPickup(world, "weapon");
    world.loop.emit({ type: "wave:cleared", waveNumber: 5, isBossWave: true });
    collectReward(world, 5);
    const saved = world.render().checkpoint?.record;
    expect(isValidCheckpoint(saved)).toBe(true);
    expect(saved?.weaponLevel).toBe(1);
    expect(saved?.upgrades).toContain("plasma-core-1");
  });

  it("delivers meaningful scarcity compared to M11 thresholds on the same wave kills", () => {
    // Tally regular enemy count and scripted drop slots across Sectors 1-3 (waves 1..15).
    const world = createTestWorld(idle);
    let totalKills = 0;
    const scriptedAt = new Set<number>();
    let m13SpecialDrops = 0;
    let m13WeaponDrops = 0;
    let m13KillAtMax: number | null = null;
    world.loop.on("pickup:spawn", ({ kind }) => {
      if (kind === "weapon") m13WeaponDrops += 1;
      if (kind === "missile" || kind === "blast") m13SpecialDrops += 1;
    });
    for (let wave = 1; wave <= 15; wave++) {
      const def = getWaveDefinition(wave);
      for (const entry of def.enemies) {
        totalKills += 1;
        if (entry.dropPickup) scriptedAt.add(totalKills);
        emitKill(world, totalKills, { dropPickup: entry.dropPickup });
        if (m13WeaponDrops > 0) {
          world.stepTicks(1);
          if (
            world.snapshot.player?.weaponLevel === maxWeaponLevel &&
            m13KillAtMax === null
          ) {
            m13KillAtMax = totalKills;
          }
        }
      }
    }
    const m11 = simulateBaselineDrops(totalKills, scriptedAt, {
      first: 3,
      normal: 6,
      special: 5,
    });

    expect(totalKills).toBeGreaterThan(100);
    expect(m13WeaponDrops).toBe(maxWeaponLevel);
    expect(m13KillAtMax).not.toBeNull();
    expect(m11.killAtMaxLevel).not.toBeNull();
    expect(m13KillAtMax ?? 0).toBeGreaterThan((m11.killAtMaxLevel ?? 0) * 2);
    expect(m13SpecialDrops).toBeLessThan(m11.specialDrops / 2);
  });
});
