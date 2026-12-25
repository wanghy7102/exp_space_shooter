import { describe, expect, it } from "vitest";
import { formationConfig, playerConfig } from "../../src/config";
import {
  bossConfig,
  computePlayerStats,
  getWaveDefinition,
} from "../../src/config/campaign";
import { buildVolley } from "../../src/config/weapons";
import {
  baselineBossLoadout,
  maxBossLoadout,
  runBossFight,
  typicalM13BossLoadouts,
} from "../helpers/bossPilot";
import { createTestWorld } from "../helpers/world";

const bossWaves = [5, 10, 15, 20, 25, 30] as const;

describe("M14 boss endurance, glancing armor, escorts, and phase patterns", () => {
  it("hits Boss 1 (30-45s) and Boss 6 (60-90s) targets with typical M13 loadouts and keeps all phases visible", () => {
    const boss1 = runBossFight(5, typicalM13BossLoadouts[5]!, {
      keepLoadoutOnHit: true,
    });
    expect(boss1.defeated).toBe(true);
    expect(boss1.phasesSeen).toEqual([1, 2, 3]);
    expect(boss1.exposedToDefeatSec).toBeGreaterThanOrEqual(30);
    expect(boss1.exposedToDefeatSec).toBeLessThanOrEqual(45);

    const boss6 = runBossFight(30, typicalM13BossLoadouts[30]!, {
      keepLoadoutOnHit: true,
    });
    expect(boss6.defeated).toBe(true);
    expect(boss6.phasesSeen).toEqual([1, 2, 3]);
    expect(boss6.exposedToDefeatSec).toBeGreaterThanOrEqual(60);
    expect(boss6.exposedToDefeatSec).toBeLessThanOrEqual(90);

    for (const wave of bossWaves) {
      const maxRun = runBossFight(wave, maxBossLoadout, {
        keepLoadoutOnHit: true,
      });
      expect(maxRun.defeated).toBe(true);
      expect(maxRun.phasesSeen).toEqual([1, 2, 3]);
    }
  });

  it("keeps all six bosses finishable with baseline un-upgraded weapons", () => {
    for (const wave of bossWaves) {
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
    const stats = computePlayerStats(["plasma-core-1"], false);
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

    // Drive a glancing spread ray + primary ray on the same tick when segment HP is 2.
    const world = createTestWorld({ startWave: 5 });
    for (let tick = 0; tick < 260; tick++) {
      world.stepTicks(1);
      if (world.snapshot.boss && !world.snapshot.boss.shielded) break;
    }
    const boss = world.snapshot.boss;
    expect(boss).toBeDefined();
    expect(boss?.shielded).toBe(false);
    if (!boss) return;

    // Reduce Stage 1 segment HP down to 2.
    const segmentHp = Math.ceil(boss.maxHp / 3);
    world.loop.emit({
      type: "collision:playerShotHitEnemy",
      projectileId: 1,
      enemyId: boss.id,
      damage: segmentHp - 2,
      x: boss.x,
    });
    const beforeHp = world.render().boss?.hp ?? 0;

    // Spawn glancing piercing spread ray (raw dmg 5) AND primary ray (dmg 2) together.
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
    // Glancing ray takes 1 from hull (leaving segment alive for primary ray to finish it),
    // while applying full raw damage (5) to the left wing cannon.
    expect(after?.hp).toBe(beforeHp - 2);
    expect(after?.leftHp).toBe(Math.max(0, boss.leftHp - 5));
    expect(after?.stage).toBe(2);
  });

  it("enforces sector enemy caps and non-farmable kills for Phase 2 boss escorts", () => {
    const world = createTestWorld({ startWave: 10 });
    world.stepTicks(220);
    const boss = world.snapshot.boss;
    expect(boss).toBeDefined();
    if (!boss) return;

    // Push Twin Striker into Phase 2 (which requests escorts).
    world.loop.emit({
      type: "collision:playerShotHitEnemy",
      projectileId: 1,
      enemyId: boss.id,
      damage: Math.ceil(boss.maxHp / 3),
    });

    const drops: string[] = [];
    world.loop.on("pickup:spawn", ({ kind }) => drops.push(kind));

    // Advance through Phase 2 telegraph to fire the escort request.
    for (let tick = 0; tick < 80 && world.snapshot.boss?.telegraphing; tick++) {
      world.stepTicks(1);
    }
    world.stepTicks(2);
    const escorts = world.snapshot.enemies;
    expect(escorts.length).toBeGreaterThan(0);

    // Fill remaining cap via extra escort requests and verify active count never exceeds cap.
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

    // Kill enough summoned escorts to exceed first-weapon threshold (9) and verify zero drops.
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

    // Confirm escort cleanup on boss defeat.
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
    for (const wave of bossWaves) {
      const def = getWaveDefinition(wave);
      expect(def.boss).not.toBeNull();
      const world = createTestWorld({ startWave: wave });
      world.stepTicks(220);
      const boss = world.snapshot.boss;
      expect(boss).toBeDefined();
      if (!boss) return;

      // Destroy left wing and reach Phase 3.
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

      // Clear initial wave escorts so only boss volleys are captured below.
      for (const enemy of [...world.snapshot.enemies]) {
        world.loop.emit({
          type: "collision:playerShotHitEnemy",
          projectileId: 500 + enemy.id,
          enemyId: enemy.id,
          damage: 99,
        });
      }
      const volleyShots: { x: number[]; bossX: number }[] = [];
      let current: number[] = [];
      world.loop.on("projectile:spawn", (event) => {
        if (event.owner === "enemy") current.push(event.x);
      });

      // Collect first two Phase 3 volleys (spread-7, then signature).
      for (let tick = 0; tick < 300 && volleyShots.length < 2; tick++) {
        current = [];
        world.stepTicks(1);
        if (current.length > 0) {
          volleyShots.push({ x: current, bossX: world.snapshot.boss?.x ?? 0 });
        }
      }

      expect(volleyShots).toHaveLength(2);
      const [first, second] = volleyShots;
      // Volley 0 is spread-7 (7 center shots) + 1 surviving right-wing shot (left wing silenced).
      expect(first?.x).toHaveLength(8);
      expect(first?.x).toContain((first?.bossX ?? 0) + bossConfig.cannonOffset);
      expect(first?.x).not.toContain(
        (first?.bossX ?? 0) - bossConfig.cannonOffset,
      );
      // Volley 1 is the distinct sector-specific signature + surviving right-wing shot.
      expect(second?.x.length).toBeGreaterThanOrEqual(4);
      expect(second?.x).toContain(
        (second?.bossX ?? 0) + bossConfig.cannonOffset,
      );
      expect(second?.x).not.toEqual(first?.x);
    }
  });

  it("preserves fatal-hit priority over Boss 6 defeat with no reward or completion", () => {
    const world = createTestWorld({
      startWave: 30,
      initialLives: 1,
      storage: { getItem: () => null, setItem: () => {} },
    });
    world.stepTicks(240);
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
    expect(world.snapshot.checkpoint?.record).toBeNull();
  });
});
