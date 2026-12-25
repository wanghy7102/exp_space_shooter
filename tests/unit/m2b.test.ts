import { describe, expect, it } from "vitest";
import { scoringConfig } from "../../src/config/campaign";
import { createTestWorld, finishBossAftermath } from "../helpers/world";

describe("M2b scoring, wave bonuses, and boss life award order", () => {
  it("scores kills with combo growth, cap, timeout reset, damage reset, and duplicate kill suppression", () => {
    const world = createTestWorld([{ tick: 10_000, kind: "straight", x: 100 }]);

    world.loop.emit({
      type: "enemy:killed",
      enemyId: 1,
      kind: "straight",
      x: 100,
      y: 100,
    });
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 1,
      kind: "straight",
      x: 100,
      y: 100,
    });
    expect(world.render().score?.score).toBe(100);
    expect(world.snapshot.score?.comboMultiplier).toBe(1);

    world.stepTicks(10);
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 2,
      kind: "zigzag",
      x: 100,
      y: 100,
    });
    world.stepTicks(10);
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 3,
      kind: "shooter",
      x: 100,
      y: 100,
    });
    world.stepTicks(10);
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 4,
      kind: "straight",
      x: 100,
      y: 100,
    });
    world.stepTicks(10);
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 5,
      kind: "straight",
      x: 100,
      y: 100,
    });
    world.stepTicks(10);
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 6,
      kind: "straight",
      x: 100,
      y: 100,
    });

    expect(world.render().score?.score).toBe(2400);
    expect(world.snapshot.score?.comboMultiplier).toBe(
      scoringConfig.maxComboMultiplier,
    );

    world.stepTicks(scoringConfig.comboWindowTicks);
    expect(world.snapshot.score?.comboMultiplier).toBe(1);

    world.loop.emit({
      type: "enemy:killed",
      enemyId: 7,
      kind: "straight",
      x: 100,
      y: 100,
    });
    world.stepTicks(5);
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 8,
      kind: "straight",
      x: 100,
      y: 100,
    });
    expect(world.render().score?.comboMultiplier).toBe(2);

    world.loop.emit({ type: "player:hit", source: "enemy" });
    expect(world.render().score?.comboMultiplier).toBe(1);
    expect(world.snapshot.score?.score).toBe(2700);
  });

  it("settles accuracy, survival, and flawless bonuses once and handles zero shots and damage", () => {
    const pacifist = createTestWorld([{ tick: 1, kind: "straight", x: 100 }]);
    const settled: number[] = [];
    pacifist.loop.on("score:bonusesSettled", ({ breakdown }) =>
      settled.push(breakdown.totalBonus),
    );
    pacifist.loop.emit({
      type: "wave:cleared",
      waveNumber: 1,
      isBossWave: false,
    });
    pacifist.loop.emit({
      type: "wave:cleared",
      waveNumber: 1,
      isBossWave: false,
    });
    expect(settled).toEqual([800]);
    expect(pacifist.render().score?.lastBonuses).toEqual({
      waveNumber: 1,
      accuracyRatio: 0,
      accuracyBonus: 0,
      survivalBonus: 300,
      flawlessBonus: 500,
      totalBonus: 800,
      escapedCount: 0,
    });

    const damaged = createTestWorld([
      { tick: 10_000, kind: "straight", x: 100 },
    ]);
    damaged.loop.emit({
      type: "projectile:spawn",
      owner: "player",
      x: 100,
      y: 100,
      vx: 0,
      vy: -9,
    });
    damaged.loop.emit({
      type: "projectile:spawn",
      owner: "player",
      x: 200,
      y: 100,
      vx: 0,
      vy: -9,
    });
    damaged.loop.emit({
      type: "collision:playerShotHitEnemy",
      projectileId: 1,
      enemyId: 10,
      damage: 1,
    });
    damaged.loop.emit({
      type: "collision:playerShotHitEnemy",
      projectileId: 1,
      enemyId: 10,
      damage: 1,
    });
    damaged.loop.emit({ type: "player:hit", source: "enemy-projectile" });
    damaged.loop.emit({
      type: "wave:cleared",
      waveNumber: 1,
      isBossWave: false,
    });

    expect(damaged.render().score?.lastBonuses).toEqual({
      waveNumber: 1,
      accuracyRatio: 0.5,
      accuracyBonus: 250,
      survivalBonus: 200,
      flawlessBonus: 0,
      totalBonus: 450,
      escapedCount: 0,
    });
  });

  it("refreshes combo timer on boss hits and disqualifies Flawless when enemies escape", () => {
    const leaky = createTestWorld([{ tick: 10_000, kind: "straight", x: 100 }]);
    leaky.loop.emit({ type: "enemy:escaped", enemyId: 501, kind: "straight" });
    leaky.loop.emit({ type: "wave:cleared", waveNumber: 1, isBossWave: false });
    expect(leaky.render().score?.lastBonuses).toEqual({
      waveNumber: 1,
      accuracyRatio: 0,
      accuracyBonus: 0,
      survivalBonus: 300,
      flawlessBonus: 0,
      totalBonus: 300,
      escapedCount: 1,
    });

    const bossFight = createTestWorld([
      { tick: 10_000, kind: "straight", x: 100 },
    ]);
    bossFight.loop.emit({
      type: "enemy:killed",
      enemyId: 1,
      kind: "straight",
      x: 100,
      y: 100,
    });
    bossFight.stepTicks(1);
    bossFight.loop.emit({
      type: "enemy:killed",
      enemyId: 2,
      kind: "straight",
      x: 100,
      y: 100,
    });
    expect(bossFight.render().score?.comboMultiplier).toBe(2);

    bossFight.loop.emit({
      type: "boss:spawn",
      bossId: 900,
      waveNumber: 5,
      spec: {
        sector: 1,
        name: "Iron Sentinel",
        maxHp: 10,
        spawnTick: 90,
        patrolSpeedPxPerTick: 1.8,
        attackCooldownTicks: 75,
        telegraphTicks: 45,
        shotSpeedPxPerTick: 3.1,
        patterns: ["spread-3"],
        phase2Action: "sweep",
        phase3Signature: "split-twin",
        verticalBobAmplitudePx: 0,
      },
    });
    bossFight.stepTicks(scoringConfig.comboWindowTicks - 10);
    expect(bossFight.render().score?.comboTimerTicks).toBe(10);

    bossFight.loop.emit({
      type: "collision:playerShotHitEnemy",
      projectileId: 700,
      enemyId: 900,
      damage: 1,
    });
    expect(bossFight.render().score?.comboTimerTicks).toBe(
      scoringConfig.comboWindowTicks,
    );
    expect(bossFight.snapshot.score?.comboMultiplier).toBe(2);
  });

  it("emits score:bonusesSettled, boss:lifeAwarded, player:livesChanged strictly before wave:start", () => {
    const world = createTestWorld({ startWave: 5 });
    const order: string[] = [];
    world.loop.observe((event) => {
      if (
        event.type === "score:bonusesSettled" ||
        event.type === "boss:lifeAwarded" ||
        event.type === "player:livesChanged" ||
        event.type === "wave:start"
      ) {
        order.push(event.type);
      }
    });

    for (let tick = 1; tick <= 220; tick++) {
      world.stepTicks(1);
      for (const enemy of world.snapshot.enemies) {
        world.loop.emit({
          type: "collision:playerShotHitEnemy",
          projectileId: 100 + tick,
          enemyId: enemy.id,
          damage: enemy.hp,
        });
      }
      const boss = world.snapshot.boss;
      if (boss && boss.y > 0) {
        world.loop.emit({
          type: "collision:playerShotHitEnemy",
          projectileId: 900 + tick,
          enemyId: boss.id,
          damage: boss.maxHp,
        });
      }
      if (world.snapshot.status === "destroying") break;
    }

    finishBossAftermath(world);
    expect(order).toEqual([
      "score:bonusesSettled",
      "boss:lifeAwarded",
      "player:livesChanged",
      "wave:start",
    ]);
    expect(world.snapshot.player?.lives).toBe(4);
    expect(world.snapshot.wave?.waveNumber).toBe(6);
  });
});
