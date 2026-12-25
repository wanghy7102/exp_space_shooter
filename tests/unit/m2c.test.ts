import { describe, expect, it } from "vitest";
import { enemyConfig, playerConfig } from "../../src/config";
import { campaignConfig, getWaveDefinition } from "../../src/config/campaign";
import { highScoreStorageKey } from "../../src/storage/HighScoreStorage";
import { createTestWorld, finishBossAftermath } from "../helpers/world";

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
  if (expectedWave % 5 === 0) finishBossAftermath(world);
  return guard;
}

describe("M2c/M16 30-wave campaign, uncapped extra lives, high score, and victory", () => {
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

  it("completes all 30 waves without damage, awards lives 4 through 9, saves high score, and blocks wave 31", () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value);
      },
    };
    const world = createTestWorld({ startWave: 1, storage });
    const startedWaves: number[] = [1];
    world.loop.on("wave:start", ({ waveNumber }) =>
      startedWaves.push(waveNumber),
    );
    const livesAfterBoss: number[] = [];
    world.loop.on("player:livesChanged", ({ lives, awarded }) => {
      if (awarded) livesAfterBoss.push(lives);
    });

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
    expect(livesAfterBoss).toEqual([4, 5, 6, 7, 8, 9]);
    expect(world.snapshot.player?.lives).toBe(9);
    expect(world.snapshot.isNewRecord).toBe(true);
    expect(world.snapshot.highScore).toBe(world.snapshot.score?.score);
    expect(Number(data.get(highScoreStorageKey))).toBe(
      world.snapshot.score?.score,
    );

    world.render();
    expect(world.snapshot.wave?.waveNumber).toBe(30);
    expect(world.snapshot.status).toBe("victory");
  });

  it("prioritizes fatal damage over simultaneous Wave 30 boss defeat without awarding an extra life", () => {
    const world = createTestWorld({
      startWave: 30,
      initialLives: 1,
    });
    const awards: number[] = [];
    world.loop.on("boss:lifeAwarded", ({ waveNumber }) =>
      awards.push(waveNumber),
    );
    let defeats = 0;
    world.loop.on("boss:defeated", () => {
      defeats++;
    });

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
    expect(awards).toEqual([]);
  });
});
