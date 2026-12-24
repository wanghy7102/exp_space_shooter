import { describe, expect, it } from "vitest";
import { enemyConfig, playerConfig, waveOneSchedule } from "../../src/config";
import type { EnemyKind } from "../../src/events/types";
import { createTestWorld } from "../helpers/world";

describe("Wave 1 enemy types and lifecycle", () => {
  it("spawns all six Wave 1 enemies (two of each kind) spaced 60 ticks apart", () => {
    const world = createTestWorld();
    const spawned: { kind: EnemyKind; x: number }[] = [];
    world.loop.on("enemy:spawn", ({ kind, x }) => spawned.push({ kind, x }));

    world.stepTicks(350);

    expect(spawned).toEqual(
      waveOneSchedule.map(({ kind, x }) => ({ kind, x })),
    );
    expect(spawned.filter((e) => e.kind === "straight")).toHaveLength(2);
    expect(spawned.filter((e) => e.kind === "zigzag")).toHaveLength(2);
    expect(spawned.filter((e) => e.kind === "shooter")).toHaveLength(2);
  });

  it("moves straight enemies vertically and zigzag enemies horizontally within bounds", () => {
    const world = createTestWorld([
      { tick: 1, kind: "straight", x: 100 },
      { tick: 1, kind: "zigzag", x: 240 },
    ]);

    world.stepTicks(1);
    const straightStart = world.snapshot.enemies.find(
      (e) => e.kind === "straight",
    );
    const zigzagStart = world.snapshot.enemies.find((e) => e.kind === "zigzag");

    world.stepTicks(30);
    const straightLater = world.snapshot.enemies.find(
      (e) => e.kind === "straight",
    );
    const zigzagLater = world.snapshot.enemies.find((e) => e.kind === "zigzag");

    expect(straightLater?.x).toBe(straightStart?.x);
    expect(straightLater?.y).toBeGreaterThan(straightStart?.y ?? 0);
    expect(zigzagLater?.x).not.toBe(zigzagStart?.x);
    expect(zigzagLater?.x).toBeGreaterThanOrEqual(enemyConfig.minX);
    expect(zigzagLater?.x).toBeLessThanOrEqual(enemyConfig.maxX);
    expect(zigzagLater?.y).toBeGreaterThan(zigzagStart?.y ?? 0);
  });

  it("has shooter enemies fire projectiles aimed toward the player position", () => {
    const world = createTestWorld([{ tick: 1, kind: "shooter", x: 100 }]);
    const shots: { vx: number; vy: number }[] = [];
    world.loop.on("projectile:spawn", ({ owner, vx, vy }) => {
      if (owner === "enemy") shots.push({ vx, vy });
    });

    // Move player to the right edge so the aimed vector has a strong positive x component.
    world.loop.emit({ type: "input:move", x: 1, y: 0 });
    world.stepTicks(enemyConfig.shooterFirstFireDelayTicks + 1);

    expect(shots).toHaveLength(1);
    expect(shots[0]?.vx).toBeGreaterThan(0);
    expect(shots[0]?.vy).toBeGreaterThan(0);
    expect(playerConfig.maxX).toBeGreaterThan(100);
  });

  it("leaves enemies intact on a missed shot and removes escaped enemies offscreen", () => {
    const world = createTestWorld([{ tick: 1, kind: "straight", x: 80 }]);
    const killed: number[] = [];
    const escaped: number[] = [];
    world.loop.on("enemy:killed", ({ enemyId }) => killed.push(enemyId));
    world.loop.on("enemy:escaped", ({ enemyId }) => escaped.push(enemyId));

    // Player starts at x=240 while enemy is at x=80 -> straight-up shot misses.
    world.loop.emit({ type: "input:fire" });
    world.loop.emit({ type: "input:releaseFire" });
    world.stepTicks(100);
    expect(killed).toHaveLength(0);
    expect(world.snapshot.projectiles).toHaveLength(0);
    expect(world.snapshot.enemies).toHaveLength(1);

    world.stepTicks(250);
    expect(escaped).toHaveLength(1);
    expect(killed).toHaveLength(0);
    expect(world.snapshot.enemies.some((e) => e.id === escaped[0])).toBe(false);
    expect(world.snapshot.status).toBe("playing");
    expect(world.snapshot.wave?.waveNumber).toBe(2);
  });

  it("clamps zigzag movement within horizontal bounds and stops shooter fire past max Y", () => {
    const world = createTestWorld([
      { tick: 1, kind: "zigzag", x: enemyConfig.minX + 4 },
      { tick: 1, kind: "shooter", x: playerConfig.startX },
    ]);
    let enemyShots = 0;
    world.loop.on("projectile:spawn", ({ owner }) => {
      if (owner === "enemy") enemyShots += 1;
    });

    for (let tick = 0; tick < 360; tick++) {
      world.stepTicks(1);
      const zigzag = world.snapshot.enemies.find((e) => e.kind === "zigzag");
      if (zigzag) {
        expect(zigzag.x).toBeGreaterThanOrEqual(enemyConfig.minX);
        expect(zigzag.x).toBeLessThanOrEqual(enemyConfig.maxX);
      }
      const shooter = world.snapshot.enemies.find((e) => e.kind === "shooter");
      if (shooter && shooter.y >= enemyConfig.shooterMaxFireY) {
        const shotsAtThreshold = enemyShots;
        world.stepTicks(enemyConfig.shooterFireIntervalTicks + 2);
        expect(enemyShots).toBe(shotsAtThreshold);
        break;
      }
    }
  });
});
