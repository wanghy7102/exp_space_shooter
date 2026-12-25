import { expect, it } from "vitest";
import { collectReward, createTestWorld } from "../helpers/world";
import { playerConfig, type PickupKind } from "../../src/config";
import { isValidCheckpoint } from "../../src/game/CheckpointSystem";

const idle = [{ tick: 10000, kind: "straight" as const, x: 120 }];

/** Collect through normal movement and collider resolution. */
function collect(world: ReturnType<typeof createTestWorld>, kind: PickupKind) {
  world.loop.emit({
    type: "pickup:spawn",
    kind,
    x: playerConfig.startX,
    y: playerConfig.startY,
  });
  world.stepTicks(1);
}

it("evolves through five distinct cannon patterns and caps at five directions", () => {
  for (const [level, count] of [1, 2, 3, 3, 5, 5].entries()) {
    const world = createTestWorld(idle);
    for (let i = 0; i < level; i++) collect(world, "weapon");
    world.loop.emit({ type: "input:fire" });
    world.stepTicks(1);
    expect(world.snapshot.projectiles).toHaveLength(count);
    world.stepTicks(2);
    const shots = world.snapshot.projectiles;
    expect(new Set(shots.map((s) => s.x)).size).toBe(count);
    expect(shots.every((s) => s.pierce)).toBe(level >= 3);
  }
});

it("layers both specials, freezes them on pause, refreshes and expires without losing twin cannons", () => {
  const world = createTestWorld(idle);
  collect(world, "weapon");
  collect(world, "missile");
  collect(world, "blast");
  const expired: PickupKind[] = [];
  world.loop.on("pickup:expired", ({ kind }) => expired.push(kind));
  world.loop.emit({ type: "input:fire" });
  world.stepTicks(1);
  expect(world.snapshot.projectiles.map((s) => s.effect)).toEqual([
    undefined,
    undefined,
    "missile",
    "missile",
    "blast",
  ]);
  world.loop.emit({ type: "run:pause" });
  world.stepTicks(120);
  expect(world.snapshot.player?.blastTicks).toBe(419);
  world.loop.emit({ type: "run:togglePause" });
  world.stepTicks(200);
  collect(world, "blast");
  world.stepTicks(216);
  expect(expired).toEqual([]);
  world.stepTicks(1);
  expect(expired).toEqual(["missile"]);
  world.stepTicks(203);
  expect(expired).toEqual(["missile", "blast"]);
  world.loop.emit({ type: "input:fire" });
  world.stepTicks(1);
  expect(world.snapshot.projectiles).toHaveLength(2);
});

it("accelerates recovery only after damage, skips bosses and stops modules at maximum", () => {
  const world = createTestWorld(idle);
  const drops: PickupKind[] = [];
  world.loop.on("pickup:spawn", ({ kind }) => drops.push(kind));
  let enemyId = 0;
  const kill = (isBoss = false) =>
    world.loop.emit({
      type: "enemy:killed",
      enemyId: ++enemyId,
      x: 240,
      y: 560,
      kind: "straight",
      isBoss,
    });
  kill(true);
  for (let i = 0; i < 8; i++) kill();
  expect(drops).toEqual([]);
  kill();
  world.stepTicks(1);
  expect(world.snapshot.player?.weaponLevel).toBe(1);
  world.loop.emit({ type: "player:hit", source: "enemy" });
  expect(world.render().player?.weaponLevel).toBe(0);
  for (let i = 0; i < 5; i++) kill();
  // Kill 14 since run start triggers the first special while recovery waits for kill 6.
  expect(drops).toEqual(["weapon", "missile"]);
  kill();
  world.stepTicks(1);
  expect(drops).toEqual(["weapon", "missile", "weapon"]);
  for (let i = 0; i < 3; i++) collect(world, "weapon");
  drops.length = 0;
  // killsSinceSpecial is 1 after the 6th recovery kill, so 41 kills trigger 3 specials.
  for (let i = 0; i < 41; i++) kill();
  expect(drops).toEqual(["blast", "missile", "blast"]);
});

it("preserves utility and defense on damage and restores the pre-loss checkpoint", () => {
  const world = createTestWorld({
    initialUpgrades: ["thruster-boost-1", "aegis-capacitor"],
    storage: { getItem: () => null, setItem: () => {} },
  });
  collect(world, "weapon");
  world.loop.emit({ type: "wave:cleared", waveNumber: 5, isBossWave: true });
  collectReward(world, 5);
  const save = world.render().checkpoint?.record;
  expect(save?.weaponLevel).toBe(1);
  expect(isValidCheckpoint(save)).toBe(true);
  for (const level of [-1, 1.5, 5, "2", null])
    expect(isValidCheckpoint({ ...save, weaponLevel: level })).toBe(false);
  world.loop.emit({ type: "player:hit", source: "enemy" });
  const player = world.render().player;
  expect(player?.upgrades).toEqual(["thruster-boost-1", "aegis-capacitor"]);
  expect(player?.shotDamage).toBe(1);
  expect(player?.weaponLevel).toBe(0);
  expect(world.snapshot.checkpoint?.record?.upgrades).toContain(
    "plasma-core-1",
  );
});

it("keeps earned drop progress after losing a legacy plasma core", () => {
  const world = createTestWorld({ initialUpgrades: ["plasma-core-1"] });
  for (const id of [1, 2, 3, 4, 5, 6]) {
    world.loop.emit({
      type: "enemy:killed",
      kind: "straight",
      enemyId: id,
      x: 240,
      y: 560,
    });
    if (id === 1) world.loop.emit({ type: "player:hit", source: "enemy" });
  }
  world.stepTicks(1);
  expect(world.snapshot.player?.weaponLevel).toBe(1);
  expect(world.snapshot.player?.shotDamage).toBe(1);
});
