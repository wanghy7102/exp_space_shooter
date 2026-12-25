import { expect, it } from "vitest";
import { createTestWorld, finishBossAftermath } from "../helpers/world";
import { playerConfig, type PickupKind } from "../../src/config";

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
  expect(drops).toEqual(["weapon", "missile"]);
  kill();
  world.stepTicks(1);
  expect(drops).toEqual(["weapon", "missile", "weapon"]);
  for (let i = 0; i < 3; i++) collect(world, "weapon");
  drops.length = 0;
  for (let i = 0; i < 41; i++) kill();
  expect(drops).toEqual(["blast", "missile", "blast"]);
});

it("carries cannon stage across boss extra life and resets weapon level on damage", () => {
  const world = createTestWorld({ startWave: 9 });
  collect(world, "weapon");
  world.loop.emit({ type: "wave:cleared", waveNumber: 9, isBossWave: true });
  finishBossAftermath(world);
  expect(world.render().player?.lives).toBe(4);
  expect(world.snapshot.player?.weaponLevel).toBe(1);

  world.loop.emit({ type: "player:hit", source: "enemy" });
  const player = world.render().player;
  expect(player?.lives).toBe(3);
  expect(player?.shotDamage).toBe(1);
  expect(player?.weaponLevel).toBe(0);
});
