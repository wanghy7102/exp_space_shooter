import { describe, expect, it } from "vitest";
import { formationConfig, playerConfig } from "../../src/config";
import {
  bossConfig,
  computePlayerStats,
  getWaveDefinition,
} from "../../src/config/campaign";
import { bossWaveNumbers } from "../../src/config/sectorBounds";
import { buildVolley } from "../../src/config/weapons";
import {
  baselineBossLoadout,
  maxBossLoadout,
  runBossFight,
  typicalM13BossLoadouts,
} from "../helpers/bossPilot";
import { createTestWorld } from "../helpers/world";

describe("M14/M17 boss endurance, glancing armor, escorts, and phase patterns", () => {
  it("completes all six bosses with typical and max cannon loadouts and keeps all phases visible", () => {
    const boss1 = runBossFight(9, typicalM13BossLoadouts[9]!, {
      keepLoadoutOnHit: true,
    });
    expect(boss1.defeated).toBe(true);
    expect(boss1.phasesSeen).toEqual([1, 2, 3]);

    const boss6 = runBossFight(84, typicalM13BossLoadouts[84]!, {
      keepLoadoutOnHit: true,
      maxTicks: 40_000,
    });
    expect(boss6.defeated).toBe(true);
    expect(boss6.phasesSeen).toEqual([1, 2, 3]);

    for (const wave of bossWaveNumbers) {
      const maxRun = runBossFight(wave, maxBossLoadout, {
        keepLoadoutOnHit: true,
        maxTicks: 40_000,
      });
      expect(maxRun.defeated).toBe(true);
      expect(maxRun.phasesSeen).toEqual([1, 2, 3]);
    }
  });

  it("keeps all six bosses finishable with baseline un-upgraded weapons", () => {
    for (const wave of bossWaveNumbers) {
      const run = runBossFight(wave, baselineBossLoadout, {
        initialLives: 99,
        keepLoadoutOnHit: true,
        maxTicks: 45_000,
      });
      expect(run.defeated).toBe(true);
      expect(run.phasesSeen).toEqual([1, 2, 3]);
    }
  });

  it("keeps twin rails symmetric at level 1 and glances only outer fan rays through CollisionResolver", () => {
    const stats = computePlayerStats(false);
    const twinVolley = buildVolley(
      240,
      560,
      stats,
      1,
      { missile: 0, blast: 0 },
      { missile: 0, blast: 0 },
    );
    expect(twinVolley.every((shot) => !shot.spreadRay)).toBe(true);

    const fanVolley = buildVolley(
      240,
      560,
      stats,
      4,
      { missile: 1, blast: 1 },
      { missile: 0, blast: 0 },
    );
    expect(
      fanVolley
        .filter((s) => s.effect === "missile" || s.effect === "blast")
        .every((s) => !s.spreadRay),
    ).toBe(true);
    expect(fanVolley.filter((s) => s.spreadRay).length).toBe(4);

    const world = createTestWorld({ startWave: 9 });
    for (let tick = 0; tick < 620; tick++) {
      world.stepTicks(1);
      if (world.snapshot.boss && !world.snapshot.boss.shielded) break;
    }
    const boss = world.snapshot.boss;
    expect(boss).toBeDefined();
    expect(boss?.shielded).toBe(false);
    if (!boss) return;

    const segmentHp = Math.ceil(boss.maxHp / 3);
    world.loop.emit({
      type: "collision:playerShotHitEnemy",
      projectileId: 1,
      enemyId: boss.id,
      damage: segmentHp - 2,
      x: boss.x,
    });
    const beforeHp = world.render().boss?.hp ?? 0;

    world.loop.emit({
      type: "projectile:spawn",
      owner: "player",
      x: boss.x - bossConfig.cannonOffset,
      y: boss.y,
      vx: 0,
      vy: 0,
      damage: 5,
      pierce: true,
      spreadRay: true,
    });
    world.loop.emit({
      type: "projectile:spawn",
      owner: "player",
      x: boss.x,
      y: boss.y,
      vx: 0,
      vy: 0,
      damage: 2,
    });
    world.stepTicks(1);
    const after = world.render().boss;
    expect(after?.hp).toBe(beforeHp - 2);
    expect(after?.leftHp).toBe(Math.max(0, boss.leftHp - 5));
    expect(after?.stage).toBe(2);
  });

  it("enforces sector enemy caps and non-farmable kills for Phase 2 boss escorts", () => {
    const world = createTestWorld({ startWave: 20 });
    world.stepTicks(560);
    const boss = world.snapshot.boss;
    expect(boss).toBeDefined();
    if (!boss) return;

    world.loop.emit({
      type: "collision:playerShotHitEnemy",
      projectileId: 1,
      enemyId: boss.id,
      damage: Math.ceil(boss.maxHp / 3),
    });

    const drops: string[] = [];
    world.loop.on("pickup:spawn", ({ kind }) => drops.push(kind));

    world.render();
    for (let tick = 0; tick < 80 && world.snapshot.boss?.telegraphing; tick++) {
      world.stepTicks(1);
    }
    world.stepTicks(2);
    const escorts = world.snapshot.enemies;
    expect(escorts.length).toBeGreaterThan(0);

    const cap = formationConfig.sectorEnemyCaps[2];
    for (let i = 0; i < 10; i++) {
      world.loop.emit({
        type: "boss:escortRequest",
        sector: 2,
        x: boss.x,
        y: boss.y,
        count: 4,
      });
    }
    world.stepTicks(1);
    expect(world.snapshot.enemies.length).toBeLessThanOrEqual(cap);

    let killId = 500;
    for (const enemy of [...world.snapshot.enemies]) {
      world.loop.emit({
        type: "collision:playerShotHitEnemy",
        projectileId: ++killId,
        enemyId: enemy.id,
        damage: 99,
      });
    }
    expect(drops).toEqual([]);

    world.loop.emit({
      type: "boss:escortRequest",
      sector: 2,
      x: boss.x,
      y: boss.y,
      count: 2,
    });
    world.stepTicks(1);
    expect(world.snapshot.enemies.length).toBeGreaterThan(0);
    world.loop.emit({
      type: "collision:playerShotHitEnemy",
      projectileId: 9999,
      enemyId: boss.id,
      damage: boss.maxHp,
    });
    world.stepTicks(1);
    expect(world.snapshot.status).toBe("destroying");
    expect(world.snapshot.enemies).toEqual([]);
    expect(world.snapshot.projectiles).toEqual([]);
  });

  it("alternates spread-7 with each boss's Phase 3 signature pattern and silences destroyed wings", () => {
    for (const wave of bossWaveNumbers) {
      const def = getWaveDefinition(wave);
      expect(def.boss).not.toBeNull();
      const world = createTestWorld({ startWave: wave });
      world.stepTicks(560);
      const boss = world.snapshot.boss;
      expect(boss).toBeDefined();
      if (!boss) return;

      const hit1 = Math.ceil(boss.maxHp / 3);
      world.loop.emit({
        type: "collision:playerShotHitEnemy",
        projectileId: 1,
        enemyId: boss.id,
        damage: hit1,
        x: boss.x - bossConfig.cannonOffset,
      });
      const hit2 = boss.maxHp - hit1 - Math.floor(boss.maxHp / 3);
      world.loop.emit({
        type: "collision:playerShotHitEnemy",
        projectileId: 2,
        enemyId: boss.id,
        damage: hit2,
        x: boss.x,
      });

      const volleyShots: { x: number[]; bossX: number }[] = [];
      let current: number[] = [];
      world.loop.on("projectile:spawn", (event) => {
        if (event.owner === "enemy") current.push(event.x);
      });

      for (let tick = 0; tick < 300 && volleyShots.length < 2; tick++) {
        current = [];
        world.stepTicks(1);
        if (current.length > 0) {
          volleyShots.push({ x: current, bossX: world.snapshot.boss?.x ?? 0 });
        }
      }

      expect(volleyShots).toHaveLength(2);
      const [first, second] = volleyShots;
      expect(first?.x).toHaveLength(8);
      expect(first?.x).toContain((first?.bossX ?? 0) + bossConfig.cannonOffset);
      expect(first?.x).not.toContain(
        (first?.bossX ?? 0) - bossConfig.cannonOffset,
      );
      expect(second?.x.length).toBeGreaterThanOrEqual(4);
      expect(second?.x).toContain(
        (second?.bossX ?? 0) + bossConfig.cannonOffset,
      );
      expect(second?.x).not.toEqual(first?.x);
    }
  });

  it("preserves fatal-hit priority over Boss 6 defeat with no life award or victory", () => {
    const world = createTestWorld({
      startWave: 84,
      initialLives: 1,
      storage: { getItem: () => null, setItem: () => {} },
    });
    const awards: number[] = [];
    world.loop.on("boss:lifeAwarded", ({ waveNumber }) =>
      awards.push(waveNumber),
    );
    world.stepTicks(580);
    const boss = world.snapshot.boss;
    expect(boss).toBeDefined();
    if (!boss) return;

    world.loop.emit({
      type: "collision:playerShotHitEnemy",
      projectileId: 1,
      enemyId: boss.id,
      damage: boss.maxHp,
    });
    world.loop.emit({
      type: "projectile:spawn",
      owner: "enemy",
      x: playerConfig.startX,
      y: playerConfig.startY,
      vx: 0,
      vy: 0,
    });
    world.stepTicks(1);
    expect(world.snapshot.status).toBe("game-over");
    expect(awards).toEqual([]);
  });
});
