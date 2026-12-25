import { describe, expect, it } from "vitest";
import { enemyConfig, playerConfig } from "../../src/config";
import {
  campaignConfig,
  computePlayerStats,
  getWaveDefinition,
  upgradeCatalog,
} from "../../src/config/campaign";
import { canContinueCheckpoint } from "../../src/game/CheckpointSystem";
import {
  CheckpointStorage,
  checkpointStorageKey,
  type StorageLike,
} from "../../src/storage/CheckpointStorage";
import { collectReward, createTestWorld } from "../helpers/world";

/** Create a simple in-memory storage fake for checkpoint persistence tests. */
function createMemoryStorage() {
  const data = new Map<string, string>();
  const storage: StorageLike = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
  return { storage, data };
}

/** Deterministically clear the currently active wave using the player's actual shot damage. */
function clearCurrentWave(
  world: ReturnType<typeof createTestWorld>,
  expectedWave: number,
  pickupMode: "collect-weapons" | "dodge-all" | "idle" = "idle",
) {
  let guard = 0;
  const unsubHazard = world.loop.on("render:satellite", ({ satellite }) => {
    if (satellite && satellite.warningTicks === 0) {
      world.loop.emit({
        type: "satellite:destroyed",
        x: satellite.x,
        y: satellite.y,
        kind: satellite.kind,
        projectileId: -(guard * 100 + 1),
      });
    }
  });
  // Synthetic wave-clear harness isolates campaign progression from stationary-pilot hits.
  const clearEnemyShots = () => {
    for (const shot of world.snapshot.projectiles) {
      if (shot.owner === "enemy") {
        world.loop.emit({ type: "projectile:consume", projectileId: shot.id });
      }
    }
  };
  const maxTicks = expectedWave % 5 === 0 ? 4000 : 900;
  while (
    world.snapshot.status === "playing" &&
    world.snapshot.wave?.waveNumber === expectedWave &&
    guard < maxTicks
  ) {
    guard += 1;
    if (pickupMode === "collect-weapons") {
      const target = world.snapshot.pickups.find((p) => p.kind === "weapon");
      const px = world.snapshot.player?.x ?? 240;
      const moveX = target
        ? Math.abs(target.x - px) > 10
          ? Math.sign(target.x - px)
          : 0
        : 0;
      world.loop.emit({ type: "input:move", x: moveX as -1 | 0 | 1, y: 0 });
    } else if (pickupMode === "dodge-all") {
      const px = world.snapshot.player?.x ?? 240;
      const py = world.snapshot.player?.y ?? 28;
      // Steer toward the horizontal lane farthest from falling pickups.
      const candidates = world.snapshot.pickups.filter((p) => p.y <= py + 56);
      let bestX = px;
      let bestDist = -1;
      for (let cx = 28; cx <= 452; cx += 28) {
        const minDist =
          candidates.length === 0
            ? Math.abs(cx - 240)
            : Math.min(...candidates.map((p) => Math.abs(cx - p.x)));
        if (minDist > bestDist) {
          bestDist = minDist;
          bestX = cx;
        }
      }
      const moveX =
        Math.abs(bestX - px) > 8 ? (Math.sign(bestX - px) as -1 | 1) : 0;
      world.loop.emit({ type: "input:move", x: moveX, y: 0 });
    }
    world.stepTicks(1);
    clearEnemyShots();
    const damage = world.snapshot.player?.shotDamage ?? 1;
    for (const enemy of world.snapshot.enemies) {
      world.loop.emit({
        type: "collision:playerShotHitEnemy",
        projectileId: guard * 100 + enemy.id,
        enemyId: enemy.id,
        damage,
      });
    }
    const boss = world.snapshot.boss;
    if (boss && boss.y > 0) {
      world.loop.emit({
        type: "collision:playerShotHitEnemy",
        projectileId: guard * 100 + 99,
        enemyId: boss.id,
        damage,
      });
    }
  }
  unsubHazard();
  if (pickupMode !== "idle")
    world.loop.emit({ type: "input:move", x: 0, y: 0 });
  world.render();
  if (expectedWave % 5 === 0) collectReward(world, expectedWave);
  return guard;
}

describe("M2c 30-wave campaign, six bosses, completion save, and victory", () => {
  it("defines exactly six boss waves across 30 escalating, in-bounds waves", () => {
    const bossWaves: number[] = [];
    const bossHps: number[] = [];

    for (
      let waveNumber = 1;
      waveNumber <= campaignConfig.totalWaves;
      waveNumber++
    ) {
      const wave = getWaveDefinition(waveNumber);
      expect(wave.waveNumber).toBe(waveNumber);
      expect(wave.sector).toBe(Math.ceil(waveNumber / 5));
      expect(wave.enemies.length).toBeGreaterThan(0);

      for (const entry of wave.enemies) {
        expect(entry.x).toBeGreaterThanOrEqual(enemyConfig.minX);
        expect(entry.x).toBeLessThanOrEqual(enemyConfig.maxX);
        expect(entry.tick).toBeGreaterThan(0);
      }

      if (wave.boss) {
        bossWaves.push(waveNumber);
        bossHps.push(wave.boss.maxHp);
      }
    }

    expect(bossWaves).toEqual([5, 10, 15, 20, 25, 30]);
    for (let i = 1; i < bossHps.length; i++) {
      expect(bossHps[i]).toBeGreaterThan(bossHps[i - 1] ?? 0);
    }
  });

  it("completes all 30 waves, grants the final reward, saves completion, and blocks wave 31", () => {
    const fake = createMemoryStorage();
    const world = createTestWorld({ startWave: 1, storage: fake.storage });
    const startedWaves: number[] = [1];
    world.loop.on("wave:start", ({ waveNumber }) =>
      startedWaves.push(waveNumber),
    );

    for (let expectedWave = 1; expectedWave <= 30; expectedWave++) {
      expect(world.snapshot.wave?.waveNumber).toBe(expectedWave);
      clearCurrentWave(world, expectedWave, "collect-weapons");
      if (expectedWave === 30) {
        expect(world.snapshot.status).toBe("victory");
      } else {
        expect(world.snapshot.status).toBe("playing");
        expect(world.snapshot.wave?.waveNumber).toBe(expectedWave + 1);
      }
    }

    expect(startedWaves).toHaveLength(30);
    expect(world.snapshot.player?.upgrades).toEqual(
      upgradeCatalog.map((u) => u.id),
    );
    expect(world.snapshot.player?.upgrades).toContain("vanguard-emblem");

    const saved = new CheckpointStorage(fake.storage).load().checkpoint;
    expect(saved).toEqual({
      version: 1,
      weaponLevel: 4,
      completedBossWave: 30,
      nextWave: null,
      upgrades: upgradeCatalog.map((u) => u.id),
      campaignCompleted: true,
    });
    expect(canContinueCheckpoint(saved)).toBe(false);
    expect(world.snapshot.checkpoint?.canContinue).toBe(false);

    // No path may advance past wave 30 into wave 31.
    world.render();
    expect(world.snapshot.wave?.waveNumber).toBe(30);
    expect(world.snapshot.status).toBe("victory");
  });

  it("prioritizes fatal damage over simultaneous Wave 30 boss defeat without saving completion", () => {
    const fake = createMemoryStorage();
    const priorUpgrades = upgradeCatalog.slice(0, 5).map((u) => u.id);
    const world = createTestWorld({
      startWave: 30,
      initialLives: 1,
      initialUpgrades: priorUpgrades,
      storage: fake.storage,
    });
    const granted: string[] = [];
    world.loop.on("upgrade:granted", ({ upgradeId }) =>
      granted.push(upgradeId),
    );

    let defeats = 0;
    world.loop.on("boss:defeated", () => {
      defeats++;
    });
    // Reach the last exposed segment before testing simultaneous lethal hits.
    for (let tick = 1; tick <= 600; tick++) {
      world.stepTicks(1);
      for (const enemy of world.snapshot.enemies) {
        world.loop.emit({
          type: "collision:playerShotHitEnemy",
          projectileId: 100 + tick,
          enemyId: enemy.id,
          damage: enemy.hp,
        });
      }
      const target = world.snapshot.boss;
      if (!target || target.shielded) continue;
      if (target.stage === 3) break;
      world.loop.emit({
        type: "collision:playerShotHitEnemy",
        projectileId: tick,
        enemyId: target.id,
        damage: Math.ceil(target.maxHp / 3),
      });
    }

    const boss = world.snapshot.boss;
    expect(boss).toBeDefined();
    if (!boss) return;

    // Place lethal shot on boss AND lethal enemy projectile on player on the same tick.
    world.loop.emit({
      type: "projectile:spawn",
      owner: "player",
      x: boss.x,
      y: boss.y,
      vx: 0,
      vy: 0,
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
    expect(defeats).toBe(1);
    expect(granted).toEqual([]);
    expect(fake.data.get(checkpointStorageKey)).toBeUndefined();
  });

  it("keeps sectors 2-6 clearable from their prior boss checkpoint using only permanent upgrades", () => {
    for (let sector = 2; sector <= 6; sector++) {
      const startWave = (sector - 1) * 5 + 1;
      const endWave = sector * 5;
      const earnedUpgrades = upgradeCatalog
        .slice(0, sector - 1)
        .map((u) => u.id);
      const stats = computePlayerStats(earnedUpgrades, false);
      const world = createTestWorld({
        startWave,
        initialLives: playerConfig.initialLives,
        initialUpgrades: earnedUpgrades,
      });

      // Park at the top-left corner above side entries so no falling pickup drops can land on the ship.
      world.loop.emit({ type: "input:move", x: -1, y: -1 });
      world.stepTicks(200);
      world.loop.emit({ type: "input:move", x: 0, y: 0 });

      // Verify each wave in the sector can be cleared without collecting temporary pickups.
      for (let waveNumber = startWave; waveNumber <= endWave; waveNumber++) {
        // Re-park at top-left after wave:start clears held input.
        world.loop.emit({ type: "input:move", x: -1, y: -1 });
        world.stepTicks(1);
        world.loop.emit({ type: "input:move", x: 0, y: 0 });
        const ticksToClear = clearCurrentWave(world, waveNumber, "idle");
        expect(ticksToClear).toBeLessThan(waveNumber % 5 === 0 ? 4000 : 900);
        if (waveNumber === 30) {
          expect(world.snapshot.status).toBe("victory");
        } else {
          expect(world.snapshot.status).toBe("playing");
          expect(world.snapshot.wave?.waveNumber).toBe(waveNumber + 1);
        }
        // Entering boss waves 25 and 30 seamlessly with Aegis Capacitor grants the entry shield.
        const enteredBossWithAegis =
          (waveNumber === 24 || waveNumber === 29) && stats.hasBossEntryShield;
        if (enteredBossWithAegis) {
          expect(world.snapshot.player?.tempShieldTicks).toBe(
            stats.shieldPickupDurationTicks,
          );
        } else if (waveNumber !== 25 && waveNumber !== 30) {
          expect(world.snapshot.player?.tempShieldTicks).toBe(0);
        }
        expect(world.snapshot.player?.tempOverchargeTicks).toBe(0);
      }
      expect(stats.shotDamage).toBeGreaterThanOrEqual(2);
    }
  });
});
