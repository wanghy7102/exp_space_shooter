import { describe, expect, it } from "vitest";
import { playerConfig } from "../../src/config";
import { scoringConfig } from "../../src/config/campaign";
import {
  canContinueCheckpoint,
  isValidCheckpoint,
} from "../../src/game/CheckpointSystem";
import {
  CheckpointStorage,
  checkpointStorageKey,
  type StorageLike,
} from "../../src/storage/CheckpointStorage";
import { collectReward, createTestWorld } from "../helpers/world";

/** Create an in-memory StorageLike fake with optional read/write failure toggles. */
function createMemoryStorage(initial?: Record<string, string>) {
  const data = new Map<string, string>(Object.entries(initial ?? {}));
  let failGet = false;
  let failSet = false;
  const storage: StorageLike = {
    getItem: (key) => {
      if (failGet) throw new Error("read denied");
      return data.get(key) ?? null;
    },
    setItem: (key, value) => {
      if (failSet) throw new Error("quota exceeded");
      data.set(key, value);
    },
  };
  return {
    storage,
    data,
    setFailGet: (value: boolean) => {
      failGet = value;
    },
    setFailSet: (value: boolean) => {
      failSet = value;
    },
  };
}

describe("M2b scoring, wave bonuses, and boss checkpoints", () => {
  it("scores kills with combo growth, cap, timeout reset, damage reset, and duplicate kill suppression", () => {
    const world = createTestWorld([{ tick: 10_000, kind: "straight", x: 100 }]);

    // Kill 1 (straight, 1x = 100)
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 1,
      kind: "straight",
      x: 100,
      y: 100,
    });
    // Duplicate kill event for enemyId 1 must be ignored.
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 1,
      kind: "straight",
      x: 100,
      y: 100,
    });
    expect(world.render().score?.score).toBe(100);
    expect(world.snapshot.score?.comboMultiplier).toBe(1);

    // Consecutive kills inside 120-tick combo window: 2x, 3x, 4x, 5x, capped at 5x.
    world.stepTicks(10);
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 2,
      kind: "zigzag",
      x: 100,
      y: 100,
    }); // 150 * 2 = 300 (total 400)
    world.stepTicks(10);
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 3,
      kind: "shooter",
      x: 100,
      y: 100,
    }); // 200 * 3 = 600 (total 1000)
    world.stepTicks(10);
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 4,
      kind: "straight",
      x: 100,
      y: 100,
    }); // 100 * 4 = 400 (total 1400)
    world.stepTicks(10);
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 5,
      kind: "straight",
      x: 100,
      y: 100,
    }); // 100 * 5 = 500 (total 1900)
    world.stepTicks(10);
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 6,
      kind: "straight",
      x: 100,
      y: 100,
    }); // 100 * 5 = 500 (total 2400)

    expect(world.render().score?.score).toBe(2400);
    expect(world.snapshot.score?.comboMultiplier).toBe(
      scoringConfig.maxComboMultiplier,
    );

    // Wait past combo window -> multiplier resets to 1x.
    world.stepTicks(scoringConfig.comboWindowTicks);
    expect(world.snapshot.score?.comboMultiplier).toBe(1);

    // Build a 2x combo then break it with damage.
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 7,
      kind: "straight",
      x: 100,
      y: 100,
    }); // +100 -> 2500
    world.stepTicks(5);
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 8,
      kind: "straight",
      x: 100,
      y: 100,
    }); // +200 -> 2700 (combo 2x)
    expect(world.render().score?.comboMultiplier).toBe(2);

    world.loop.emit({ type: "player:hit", source: "enemy" });
    expect(world.render().score?.comboMultiplier).toBe(1);
    expect(world.snapshot.score?.score).toBe(2700);
  });

  it("settles accuracy, survival, and flawless bonuses once and handles zero shots and damage", () => {
    // Case 1: Zero shots fired, undamaged wave -> accuracy 0, survival 300, flawless 500 = 800.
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
    expect(pacifist.snapshot.score?.score).toBe(800);

    // Case 2: 2 shots fired, 1 unique hit (50% accuracy = 250), 1 hit taken (2 lives = 200, flawless = 0).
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
    // Same projectile reported twice should not exceed 50% accuracy.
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
    // Escaped enemy disqualifies Flawless bonus even with zero damage taken.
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

    // Boss hits refresh an active combo window so streaks survive boss encounters.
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

  it("emits score:bonusesSettled, upgrade:granted, checkpoint:save, and checkpoint:saved strictly before wave:start", () => {
    const fake = createMemoryStorage();
    const world = createTestWorld({
      startWave: 5,
      storage: fake.storage,
    });
    const order: string[] = [];
    world.loop.observe((event) => {
      if (
        event.type === "score:bonusesSettled" ||
        event.type === "upgrade:granted" ||
        event.type === "checkpoint:save" ||
        event.type === "checkpoint:saved" ||
        event.type === "wave:start"
      ) {
        order.push(event.type);
      }
    });

    // Advance Wave 5 via real ticks so evaluateOutcome -> finalizeOutcome runs in full.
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

    collectReward(world, 5);
    expect(order).toEqual([
      "score:bonusesSettled",
      "upgrade:granted",
      "checkpoint:save",
      "checkpoint:saved",
      "wave:start",
    ]);

    const raw = fake.data.get(checkpointStorageKey);
    expect(raw).toBeDefined();
    const parsed = JSON.parse(raw ?? "{}");
    expect(parsed).toEqual({
      version: 1,
      completedBossWave: 5,
      nextWave: 6,
      upgrades: ["plasma-core-1"],
      campaignCompleted: false,
    });
  });

  it("preserves prior valid checkpoint on failed write and reports recovery errors on malformed reads", () => {
    const fake = createMemoryStorage();
    const storage = new CheckpointStorage(fake.storage);
    const validSave = {
      version: 1,
      completedBossWave: 5,
      nextWave: 6,
      upgrades: ["plasma-core-1"],
      campaignCompleted: false,
    };
    fake.data.set(checkpointStorageKey, JSON.stringify(validSave));

    const firstLoad = storage.load();
    expect(firstLoad.error).toBeNull();
    expect(firstLoad.checkpoint).toEqual(validSave);

    // Failed write preserves the previously valid save in storage AND snapshot memory.
    const world = createTestWorld({
      startWave: 10,
      initialUpgrades: ["plasma-core-1"],
      storage: fake.storage,
    });
    const errors: string[] = [];
    world.loop.on("checkpoint:error", ({ message }) => errors.push(message));
    fake.setFailSet(true);
    world.loop.emit({ type: "wave:cleared", waveNumber: 10, isBossWave: true });
    collectReward(world, 10);

    expect(errors).toHaveLength(1);
    expect(JSON.parse(fake.data.get(checkpointStorageKey) ?? "{}")).toEqual(
      validSave,
    );
    expect(world.render().checkpoint?.record).toEqual(validSave);
    expect(world.snapshot.checkpoint?.storageError).toContain("preserved");

    // Failed read (getItem throwing) reports recovery error without crashing.
    fake.setFailGet(true);
    const readError = new CheckpointStorage(fake.storage).load();
    expect(readError.checkpoint).toBeNull();
    expect(readError.error).toMatch(/could not read/i);
    fake.setFailGet(false);

    // Reject invalid schema variants explicitly in isValidCheckpoint.
    expect(isValidCheckpoint({ ...validSave, version: 2 })).toBe(false);
    expect(
      isValidCheckpoint({
        ...validSave,
        campaignCompleted: true,
        nextWave: 6,
      }),
    ).toBe(false);
    expect(isValidCheckpoint({ ...validSave, upgrades: [] })).toBe(false);
    expect(
      isValidCheckpoint({
        ...validSave,
        upgrades: ["plasma-core-1", "plasma-core-1"],
      }),
    ).toBe(false);
    expect(isValidCheckpoint({ ...validSave, upgrades: ["unknown-mod"] })).toBe(
      false,
    );

    // Malformed JSON and read errors never crash and offer no unearned checkpoint.
    const badJsonStorage = new CheckpointStorage(
      createMemoryStorage({ [checkpointStorageKey]: "{broken-json" }).storage,
    );
    const badJson = badJsonStorage.load();
    expect(badJson.checkpoint).toBeNull();
    expect(badJson.error).toMatch(/corrupted/i);

    const invalidSchemaStorage = new CheckpointStorage(
      createMemoryStorage({
        [checkpointStorageKey]: JSON.stringify({
          version: 1,
          completedBossWave: 4, // Not a boss wave!
          nextWave: 5,
          upgrades: ["plasma-core-1"],
          campaignCompleted: false,
        }),
      }).storage,
    );
    const invalidSchema = invalidSchemaStorage.load();
    expect(invalidSchema.checkpoint).toBeNull();
    expect(invalidSchema.error).toMatch(/invalid/i);

    const unavailable = new CheckpointStorage(null).load();
    expect(unavailable.checkpoint).toBeNull();
    expect(unavailable.error).toMatch(/unavailable/i);
  });

  it("saves wave 10 checkpoint with both upgrades, restores wave 11 with 3 lives and 0 points, and denies unearned checkpoints before wave 5", () => {
    const fake = createMemoryStorage();
    // Run lost before wave 5 has no checkpoint.
    const earlyWorld = createTestWorld({
      startWave: 4,
      storage: fake.storage,
    });
    earlyWorld.loop.emit({ type: "player:defeated" });
    expect(
      canContinueCheckpoint(earlyWorld.render().checkpoint?.record ?? null),
    ).toBe(false);
    expect(earlyWorld.snapshot.checkpoint?.canContinue).toBe(false);

    // Wave 10 fixture with 1 life, nonzero score, and 1 upgrade.
    const wave10 = createTestWorld({
      startWave: 10,
      initialLives: 1,
      initialScore: 1250,
      initialUpgrades: ["plasma-core-1"],
      storage: fake.storage,
    });
    wave10.loop.emit({
      type: "wave:cleared",
      waveNumber: 10,
      isBossWave: true,
    });

    collectReward(wave10, 10);
    const saved = new CheckpointStorage(fake.storage).load().checkpoint;
    expect(saved).toEqual({
      version: 1,
      completedBossWave: 10,
      nextWave: 11,
      upgrades: ["plasma-core-1", "thruster-boost-1"],
      campaignCompleted: false,
    });

    // Advance into wave 11 after finalizing wave 10 and lose the last life.
    wave10.loop.emit({ type: "finalizeOutcome" });
    wave10.stepTicks(1);
    expect(wave10.snapshot.wave?.waveNumber).toBe(11);
    wave10.loop.emit({ type: "player:hit", source: "enemy" });
    expect(wave10.render().status).toBe("game-over");
    expect(wave10.snapshot.checkpoint?.canContinue).toBe(true);

    // Continuing from the checkpoint creates a fresh world at wave 11 with 3 lives, both upgrades, 0 score, and no temp pickups.
    const reloaded = new CheckpointStorage(fake.storage).load().checkpoint;
    const continued = createTestWorld({
      startWave: reloaded?.nextWave ?? 1,
      initialLives: playerConfig.initialLives,
      initialScore: 0,
      initialUpgrades: reloaded?.upgrades ?? [],
      initialCheckpoint: reloaded,
    });
    expect(continued.snapshot.wave?.waveNumber).toBe(11);
    expect(continued.snapshot.player?.lives).toBe(3);
    expect(continued.snapshot.player?.upgrades).toEqual([
      "plasma-core-1",
      "thruster-boost-1",
    ]);
    expect(continued.snapshot.player?.tempShieldTicks).toBe(0);
    expect(continued.snapshot.player?.tempOverchargeTicks).toBe(0);
    expect(continued.snapshot.score?.score).toBe(0);
  });
});
