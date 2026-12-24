import { describe, expect, it } from "vitest";
import { playerConfig } from "../../src/config";
import { createTestWorld } from "../helpers/world";

interface ScriptedAction {
  readonly frameIndex: number;
  readonly run: (world: ReturnType<typeof createTestWorld>) => void;
}

/** Replay a deterministic script across arbitrary frame delta chunks summing to 100 ms blocks. */
function runScenario(
  chunkPattern: readonly number[],
  totalBlocks: number,
  actions: readonly ScriptedAction[],
) {
  const world = createTestWorld();
  let killedCount = 0;
  let escapedCount = 0;
  let firedCount = 0;
  world.loop.on("enemy:killed", () => {
    killedCount += 1;
  });
  world.loop.on("enemy:escaped", () => {
    escapedCount += 1;
  });
  world.loop.on("projectile:spawn", ({ owner }) => {
    if (owner === "player") firedCount += 1;
  });

  for (let block = 0; block < totalBlocks; block++) {
    for (const action of actions) {
      if (action.frameIndex === block) action.run(world);
    }
    for (const delta of chunkPattern) {
      world.session.frame(delta);
    }
  }

  return {
    status: world.snapshot.status,
    wave: world.snapshot.wave?.waveNumber,
    lives: world.snapshot.player?.lives,
    x: world.snapshot.player?.x,
    y: world.snapshot.player?.y,
    remaining: world.snapshot.wave?.remainingEnemies,
    killedCount,
    escapedCount,
    firedCount,
  };
}

describe("Frame partition determinism", () => {
  it("produces identical seamless Wave 2 outcomes across frame partitions", () => {
    // Dodge straight enemies then return and sweep left/right while avoiding aimed shots.
    const actions: ScriptedAction[] = [
      {
        frameIndex: 1,
        run: (w) => w.loop.emit({ type: "input:move", x: 1, y: 0 }),
      },
      {
        frameIndex: 12,
        run: (w) => w.loop.emit({ type: "input:move", x: -1, y: 0 }),
      },
      {
        frameIndex: 35,
        run: (w) => w.loop.emit({ type: "input:move", x: 1, y: 0 }),
      },
      {
        frameIndex: 55,
        run: (w) => w.loop.emit({ type: "input:move", x: -1, y: 0 }),
      },
      {
        frameIndex: 75,
        run: (w) => w.loop.emit({ type: "input:move", x: 1, y: 0 }),
      },
      {
        frameIndex: 95,
        run: (w) => w.loop.emit({ type: "input:move", x: 0, y: 0 }),
      },
      {
        frameIndex: 6,
        run: (w) => w.loop.emit({ type: "input:fire" }),
      },
    ];

    const coarse = runScenario([100], 130, actions);
    const sixtyHz = runScenario(Array<number>(6).fill(100 / 6), 130, actions);
    const uneven = runScenario([15, 35, 50], 130, actions);

    expect(coarse.status).toBe("playing");
    expect(coarse.wave).toBe(2);
    expect(sixtyHz).toEqual(coarse);
    expect(uneven).toEqual(coarse);
  });

  it("produces identical Game Over outcomes across frame partitions", () => {
    const actions: ScriptedAction[] = [
      {
        frameIndex: 1,
        run: (w) => w.loop.emit({ type: "player:hit", source: "enemy" }),
      },
      {
        frameIndex: 16,
        run: (w) => w.loop.emit({ type: "player:hit", source: "enemy" }),
      },
      {
        frameIndex: 31,
        run: (w) =>
          w.loop.emit({ type: "player:hit", source: "enemy-projectile" }),
      },
    ];

    const coarse = runScenario([100], 40, actions);
    const sixtyHz = runScenario(Array<number>(6).fill(100 / 6), 40, actions);
    const uneven = runScenario([15, 35, 50], 40, actions);

    expect(coarse.status).toBe("game-over");
    expect(coarse.lives).toBe(0);
    expect(sixtyHz).toEqual(coarse);
    expect(uneven).toEqual(coarse);
    expect(playerConfig.initialLives).toBe(3);
  });

  it("produces identical M2 multi-wave boss, pickup, score, and checkpoint outcomes across frame partitions", () => {
    const runM2 = (chunkPattern: readonly number[]) => {
      const store = new Map<string, string>();
      const world = createTestWorld({
        startWave: 5,
        storage: {
          getItem: (k) => store.get(k) ?? null,
          setItem: (k, v) => {
            store.set(k, v);
          },
        },
      });
      for (let block = 0; block < 60; block++) {
        if (block === 44) world.loop.emit({ type: "input:move", x: -1, y: 0 });
        if (block === 50) world.loop.emit({ type: "input:move", x: 0, y: -1 });
        if (block === 4) {
          world.loop.emit({
            type: "pickup:spawn",
            kind: "overcharge",
            x: playerConfig.startX,
            y: playerConfig.startY,
          });
        }
        if (block === 22) {
          const boss = world.snapshot.boss;
          if (boss) {
            world.loop.emit({
              type: "collision:playerShotHitEnemy",
              projectileId: 777,
              enemyId: boss.id,
              damage: boss.maxHp,
            });
          }
        }
        for (const enemy of world.snapshot.enemies) {
          world.loop.emit({
            type: "collision:playerShotHitEnemy",
            projectileId: 1000 + block * 10 + enemy.id,
            enemyId: enemy.id,
            damage: enemy.hp,
          });
        }
        for (const delta of chunkPattern) {
          world.session.frame(delta);
        }
      }
      return {
        status: world.snapshot.status,
        wave: world.snapshot.wave?.waveNumber,
        score: world.snapshot.score?.score,
        upgrades: world.snapshot.player?.upgrades,
        overchargeTicks: world.snapshot.player?.tempOverchargeTicks,
        checkpoint: world.snapshot.checkpoint?.record,
      };
    };

    const coarse = runM2([100]);
    const sixtyHz = runM2(Array<number>(6).fill(100 / 6));
    const uneven = runM2([15, 35, 50]);

    expect(sixtyHz).toEqual(coarse);
    expect(uneven).toEqual(coarse);
    expect(coarse.status).toBe("playing");
    expect(coarse.wave).toBe(6);
    expect(coarse.checkpoint?.completedBossWave).toBe(5);
    expect(coarse.upgrades).toEqual(["plasma-core-1"]);
  });
});
