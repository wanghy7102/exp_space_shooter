import { describe, expect, it } from "vitest";
import { enemyConfig, playerConfig } from "../../src/config";
import { campaignConfig, getWaveDefinition } from "../../src/config/campaign";
import {
  bossWaveNumbers,
  getSectorForWave,
  isBossWaveNumber,
  totalCampaignWaves,
} from "../../src/config/sectorBounds";
import { highScoreStorageKey } from "../../src/storage/HighScoreStorage";
import { createTestWorld, finishBossAftermath } from "../helpers/world";

/** Deterministically clear the currently active wave using the player's actual shot damage. */
function clearCurrentWave(
  world: ReturnType<typeof createTestWorld>,
  expectedWave: number,
  pickupMode: "collect-weapons" | "idle" = "idle",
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
  const isBoss = isBossWaveNumber(expectedWave);
  const maxTicks = isBoss ? 4000 : 1800;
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
    if (boss && !boss.shielded) {
      world.loop.emit({
        type: "collision:playerShotHitEnemy",
        projectileId: guard * 100 + 99,
        enemyId: boss.id,
        damage: boss.maxHp,
      });
    }
  }
  unsubHazard();
  if (pickupMode !== "idle")
    world.loop.emit({ type: "input:move", x: 0, y: 0 });
  world.render();
  if (isBoss) finishBossAftermath(world);
  return guard;
}

describe("M2c/M16/M17 84-wave campaign, uncapped extra lives, high score, and victory", () => {
  it("defines 78 regular encounters and 6 clean boss waves across 84 waves", () => {
    const bossWaves: number[] = [];
    const bossHps: number[] = [];
    let regularCount = 0;

    for (
      let waveNumber = 1;
      waveNumber <= campaignConfig.totalWaves;
      waveNumber++
    ) {
      const wave = getWaveDefinition(waveNumber);
      expect(wave.waveNumber).toBe(waveNumber);
      expect(wave.sector).toBe(getSectorForWave(waveNumber));
      if (wave.boss) {
        expect(wave.enemies).toEqual([]);
        bossWaves.push(waveNumber);
        bossHps.push(wave.boss.maxHp);
      } else {
        regularCount += 1;
        expect(wave.enemies.length).toBeGreaterThan(0);
      }

      for (const entry of wave.enemies) {
        expect(entry.x).toBeGreaterThanOrEqual(enemyConfig.minX);
        expect(entry.x).toBeLessThanOrEqual(enemyConfig.maxX);
        expect(entry.tick).toBeGreaterThan(0);
      }
    }

    expect(totalCampaignWaves).toBe(84);
    expect(regularCount).toBe(78);
    expect(bossWaves).toEqual([...bossWaveNumbers]);
    for (let i = 1; i < bossHps.length; i++) {
      expect(bossHps[i]).toBeGreaterThan(bossHps[i - 1] ?? 0);
    }
  });

  it("completes all 84 waves without damage, awards lives 4 through 9, saves high score, and blocks wave 85", () => {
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

    for (let expectedWave = 1; expectedWave <= 84; expectedWave++) {
      expect(world.snapshot.wave?.waveNumber).toBe(expectedWave);
      clearCurrentWave(world, expectedWave, "collect-weapons");
      if (expectedWave === 84) {
        expect(world.snapshot.status).toBe("victory");
      } else {
        expect(world.snapshot.status).toBe("playing");
        expect(world.snapshot.wave?.waveNumber).toBe(expectedWave + 1);
      }
    }

    expect(startedWaves).toHaveLength(84);
    expect(livesAfterBoss).toEqual([4, 5, 6, 7, 8, 9]);
    expect(world.snapshot.player?.lives).toBe(9);
    expect(world.snapshot.isNewRecord).toBe(true);
    expect(world.snapshot.highScore).toBe(world.snapshot.score?.score);
    expect(Number(data.get(highScoreStorageKey))).toBe(
      world.snapshot.score?.score,
    );

    world.render();
    expect(world.snapshot.wave?.waveNumber).toBe(84);
    expect(world.snapshot.status).toBe("victory");
  });

  it("prioritizes fatal damage over simultaneous Wave 84 boss defeat without awarding an extra life", () => {
    const world = createTestWorld({
      startWave: 84,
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

    const clearShots = () => {
      for (const shot of world.snapshot.projectiles) {
        if (shot.owner === "enemy") {
          world.loop.emit({
            type: "projectile:consume",
            projectileId: shot.id,
          });
        }
      }
    };
    for (let tick = 1; tick <= 800; tick++) {
      world.stepTicks(1);
      clearShots();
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

    // Wait for Phase 3 arrival shield to drop before testing simultaneous lethal hits.
    for (let wait = 0; wait < 60 && world.snapshot.boss?.shielded; wait++) {
      world.stepTicks(1);
      clearShots();
    }
    expect(world.snapshot.boss?.shielded).toBe(false);
    expect(world.snapshot.player?.lives).toBe(1);

    world.loop.emit({
      type: "projectile:spawn",
      owner: "player",
      x: world.snapshot.boss?.x ?? boss.x,
      y: world.snapshot.boss?.y ?? boss.y,
      vx: 0,
      vy: 0,
      damage: boss.maxHp,
      pierce: true,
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
