import { rewardModules, computePlayerStats } from "../../src/config/campaign";
import { isValidCheckpoint } from "../../src/game/CheckpointSystem";
import { expect, it } from "vitest";
import { createTestWorld } from "../helpers/world";

it("keeps the checkpoint unchanged until the pilot collects one reward", () => {
  const w = createTestWorld({
    startWave: 5,
    storage: { getItem: () => null, setItem: () => {} },
  });
  w.stepTicks(180);
  const boss = w.snapshot.boss;
  if (!boss) throw Error("Missing boss");
  w.loop.emit({
    type: "collision:playerShotHitEnemy",
    enemyId: boss.id,
    projectileId: 111,
    damage: boss.hp,
  });
  w.stepTicks(1);
  expect(w.snapshot.status).toBe("destroying");
  expect(w.snapshot.projectiles).toEqual([]);
  expect(w.snapshot.enemies).toEqual([]);
  expect(w.snapshot.checkpoint?.record).toBeNull();
  const combo = w.snapshot.score?.comboTimerTicks;
  expect(combo).toBeGreaterThan(0);
  w.loop.emit({ type: "run:togglePause" });
  w.stepTicks(150);
  expect(w.snapshot.status).toBe("paused");
  w.loop.emit({ type: "run:togglePause" });
  w.stepTicks(119);
  expect(w.snapshot.status).toBe("destroying");
  w.stepTicks(1);
  expect(w.snapshot.status).toBe("choosing");
  w.loop.emit({ type: "input:fire" });
  w.stepTicks(100);
  expect(w.snapshot.score?.comboTimerTicks).toBe(combo);
  expect(w.snapshot.projectiles).toEqual([]);
  expect(w.snapshot.checkpoint?.record).toBeNull();
  w.loop.emit({ type: "input:move", x: 0, y: -1 });
  w.stepTicks(50);
  expect(w.snapshot.checkpoint?.record?.upgrades).toEqual(["aegis-capacitor"]);
  expect(w.snapshot.wave?.waveNumber).toBe(6);
});

it.each([5, 10, 15, 20, 25, 30])(
  "disables the left gun and telegraphs a final fan on boss wave %i",
  (startWave) => {
    const world = createTestWorld({ startWave });
    world.stepTicks(210);
    const boss = world.snapshot.boss;
    if (!boss) throw Error("Missing boss");
    expect(boss.stage).toBe(1);
    const hit = (damage: number, x: number) =>
      world.loop.emit({
        type: "collision:playerShotHitEnemy",
        enemyId: boss.id,
        projectileId: 999,
        damage,
        x,
      });
    hit(Math.ceil(boss.maxHp / 3), boss.x - 72);
    expect(world.render().boss).toMatchObject({
      stage: 2,
      leftHp: 0,
      rightHp: boss.rightHp,
    });
    world.stepTicks(1);
    expect(world.snapshot.boss?.telegraphing).toBe(true);
    hit(
      boss.maxHp - Math.ceil(boss.maxHp / 3) - Math.floor(boss.maxHp / 3),
      boss.x,
    );
    expect(world.render().boss?.stage).toBe(3);
    const shots: number[] = [];
    world.loop.on("projectile:spawn", (event) => {
      if (event.owner === "enemy") shots.push(event.x);
    });
    for (let tick = 0; tick < 60 && world.snapshot.boss?.telegraphing; tick++)
      world.stepTicks(1);
    const center = world.snapshot.boss?.x ?? 0;
    expect(shots.filter((x) => x === center)).toHaveLength(7);
    expect(shots).toContain(center + 72);
    expect(shots).not.toContain(center - 72);
  },
);

it.each([5, 10, 15, 20, 25, 30])(
  "keeps every warning visible under sustained plasma fire on wave %i",
  (startWave) => {
    const w = createTestWorld({
      startWave,
      initialLives: 99,
      initialWeaponLevel: 4,
      initialUpgrades: ["plasma-core-1", "plasma-core-2", "plasma-core-3"],
    });
    // Keep the stationary test pilot armed so sustained plasma fire tests all 3 boss stages.
    w.loop.on("player:damaged", () => {
      w.loop.emit({
        type: "loadout:changed",
        weaponLevel: 4,
        upgrades: ["plasma-core-1", "plasma-core-2", "plasma-core-3"],
      });
    });
    const warnings = new Set<number>();
    w.loop.emit({ type: "input:fire" });
    for (let tick = 0; tick < 8000 && w.snapshot.status === "playing"; tick++) {
      w.stepTicks(1);
      const boss = w.snapshot.boss;
      if (boss?.telegraphing && boss.shielded) warnings.add(boss.stage);
    }
    expect([...warnings]).toEqual([1, 2, 3]);
    expect(w.snapshot.status).toBe("destroying");
  },
);

it("stacks five tiers per path and accepts those tiers in v1 data", () => {
  for (const choice of rewardModules) {
    const stats = computePlayerStats(choice.tiers, false);
    const base = computePlayerStats([], false);
    const save = {
      version: 1,
      completedBossWave: 25,
      nextWave: 26,
      upgrades: choice.tiers,
      campaignCompleted: false,
    };
    expect(isValidCheckpoint(save)).toBe(true);
    if (choice.label === "DAMAGE")
      expect(stats.shotDamage).toBe(base.shotDamage + 5);
    if (choice.label === "SHIELD")
      expect(stats.invulnerabilityDurationTicks).toBe(
        base.invulnerabilityDurationTicks + 150,
      );
    if (choice.label === "SPEED")
      expect(stats.moveSpeedPxPerTick).toBeCloseTo(
        base.moveSpeedPxPerTick * 1.75,
      );
  }
});
