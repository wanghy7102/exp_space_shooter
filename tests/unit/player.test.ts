import { describe, expect, it } from "vitest";
import { playerConfig, projectileConfig } from "../../src/config";
import { createTestWorld } from "../helpers/world";

const idleWave = [{ tick: 10_000, kind: "straight" as const, x: 0 }];

describe("Player movement, firing, and damage", () => {
  it("moves across the full field and clamps at all four edges", () => {
    const world = createTestWorld(idleWave);
    const moveAndMeasure = (x: -1 | 0 | 1, y: -1 | 0 | 1, ticks: number) => {
      world.loop.emit({ type: "input:move", x, y });
      world.stepTicks(ticks);
      return world.snapshot.player;
    };

    expect(moveAndMeasure(-1, 0, 200)?.x).toBe(playerConfig.minX);
    expect(moveAndMeasure(1, 0, 200)?.x).toBe(playerConfig.maxX);
    expect(moveAndMeasure(0, -1, 300)?.y).toBe(playerConfig.minY);
    expect(moveAndMeasure(0, 1, 300)?.y).toBe(playerConfig.maxY);
  });

  it("keeps the repeat interval across seamless transitions and stops on release", () => {
    const world = createTestWorld(idleWave);
    const shots: number[] = [];
    world.loop.on("projectile:spawn", ({ owner, x }) => {
      if (owner === "player") shots.push(x);
    });
    world.loop.emit({ type: "input:fire" });
    world.stepTicks(5);
    world.loop.emit({ type: "wave:start", waveNumber: 2, seamless: true });
    world.stepTicks(5);
    expect(shots).toEqual([playerConfig.startX]);
    world.stepTicks(1);
    expect(shots).toEqual([playerConfig.startX, playerConfig.startX]);
    world.loop.emit({ type: "input:releaseFire" });
    world.stepTicks(20);
    expect(shots).toHaveLength(2);
  });

  it("normalizes diagonal movement speed", () => {
    const world = createTestWorld(idleWave);
    world.loop.emit({ type: "input:move", x: 1, y: -1 });
    world.stepTicks(1);
    const delta = playerConfig.speedPxPerTick * Math.SQRT1_2;
    expect(world.snapshot.player?.x).toBeCloseTo(
      playerConfig.startX + delta,
      6,
    );
    expect(world.snapshot.player?.y).toBeCloseTo(
      playerConfig.startY - delta,
      6,
    );
  });

  it("fires straight up with constant x even while strafing sideways", () => {
    const world = createTestWorld(idleWave);
    world.loop.emit({ type: "input:fire" });
    world.loop.emit({ type: "input:move", x: 1, y: 0 });
    world.stepTicks(1);

    const shot = world.snapshot.projectiles[0];
    expect(shot).toBeDefined();
    const initialShotX = shot?.x;
    const initialShotY = shot?.y;
    expect(initialShotX).toBe(
      playerConfig.startX + playerConfig.speedPxPerTick,
    );

    for (let i = 0; i < 10; i++) {
      world.stepTicks(1);
      const current = world.snapshot.projectiles[0];
      expect(current?.x).toBe(initialShotX);
      expect(current?.y).toBe(
        (initialShotY ?? 0) - projectileConfig.player.speedPxPerTick * (i + 1),
      );
    }

    expect(world.snapshot.player?.x).toBeGreaterThan(initialShotX ?? 0);
  });

  it("grants exact invulnerability ticks after overlapping hits and ends on the third hit", () => {
    const world = createTestWorld([
      { tick: 1000, kind: "straight", x: playerConfig.startX },
    ]);
    const damaged: { livesRemaining: number; invulnerabilityTicks: number }[] =
      [];
    world.loop.on(
      "player:damaged",
      ({ livesRemaining, invulnerabilityTicks }) =>
        damaged.push({ livesRemaining, invulnerabilityTicks }),
    );

    // Two overlapping hazards on the same tick cost only one life.
    world.loop.emit({ type: "player:hit", source: "enemy" });
    world.loop.emit({ type: "player:hit", source: "enemy-projectile" });
    expect(damaged).toEqual([
      {
        livesRemaining: 2,
        invulnerabilityTicks: playerConfig.invulnerabilityDurationTicks,
      },
    ]);

    // Advance 89 ticks: tick T+89 is the last protected tick (remaining = 1 -> 0 happens next tick).
    world.stepTicks(playerConfig.invulnerabilityDurationTicks - 1);
    expect(world.render().player?.invulnerabilityTicks).toBe(1);
    world.loop.emit({ type: "player:hit", source: "enemy" });
    expect(world.render().player?.lives).toBe(2);

    // Tick T+90 is the first vulnerable tick (decrements to 0 before collision resolution).
    world.stepTicks(1);
    expect(world.render().player?.invulnerabilityTicks).toBe(0);
    world.loop.emit({ type: "player:hit", source: "enemy" });
    expect(world.render().player?.lives).toBe(1);

    // Wait out the second shield and take the fatal third hit.
    world.stepTicks(playerConfig.invulnerabilityDurationTicks);
    world.loop.emit({ type: "player:hit", source: "enemy-projectile" });

    expect(world.render().player?.lives).toBe(0);
    expect(world.snapshot.status).toBe("game-over");
    expect(damaged).toHaveLength(3);
  });
});
