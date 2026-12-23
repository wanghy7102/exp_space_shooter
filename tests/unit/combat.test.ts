import { describe, expect, it } from "vitest";
import { playerConfig, projectileConfig } from "../../src/config";
import { createTestWorld } from "../helpers/world";

describe("Combat resolution, wave clear, priority, and teardown", () => {
  it("emits exactly one kill when two player shots hit the same enemy on the same tick", () => {
    const world = createTestWorld([
      { tick: 1, kind: "straight", x: playerConfig.startX },
    ]);
    const killed: number[] = [];
    world.loop.on("enemy:killed", ({ enemyId }) => killed.push(enemyId));

    // Let enemy descend into firing range.
    world.stepTicks(60);
    const enemy = world.snapshot.enemies[0];
    expect(enemy).toBeDefined();
    if (!enemy) return;

    // Spawn two overlapping player shots right on the enemy position.
    const shotY = enemy.y + projectileConfig.player.speedPxPerTick;
    world.loop.emit({
      type: "projectile:spawn",
      owner: "player",
      x: enemy.x,
      y: shotY,
      vx: 0,
      vy: -projectileConfig.player.speedPxPerTick,
    });
    world.loop.emit({
      type: "projectile:spawn",
      owner: "player",
      x: enemy.x,
      y: shotY,
      vx: 0,
      vy: -projectileConfig.player.speedPxPerTick,
    });

    world.stepTicks(1);
    expect(killed).toHaveLength(1);

    // Duplicate collision event must not trigger a second kill.
    world.loop.emit({
      type: "collision:playerShotHitEnemy",
      projectileId: 999,
      enemyId: enemy.id,
      damage: 1,
    });
    expect(killed).toHaveLength(1);
    expect(world.snapshot.status).toBe("playing");
    expect(world.snapshot.wave?.waveNumber).toBe(2);
  });

  it("prioritizes fatal player hit over simultaneous wave clear on the same tick", () => {
    const world = createTestWorld([
      { tick: 1, kind: "straight", x: playerConfig.startX },
    ]);

    // Reduce player to 1 vulnerable life.
    world.loop.emit({ type: "player:hit", source: "enemy" });
    world.stepTicks(playerConfig.invulnerabilityDurationTicks);
    world.loop.emit({ type: "player:hit", source: "enemy" });
    world.stepTicks(playerConfig.invulnerabilityDurationTicks);
    expect(world.render().player?.lives).toBe(1);
    expect(world.render().player?.invulnerabilityTicks).toBe(0);

    const enemy = world.snapshot.enemies[0];
    expect(enemy).toBeDefined();
    if (!enemy) return;

    // Place a player shot to kill the final enemy AND an enemy shot to hit the player on the same tick.
    world.loop.emit({
      type: "projectile:spawn",
      owner: "player",
      x: enemy.x,
      y: enemy.y + projectileConfig.player.speedPxPerTick,
      vx: 0,
      vy: -projectileConfig.player.speedPxPerTick,
    });
    world.loop.emit({
      type: "projectile:spawn",
      owner: "enemy",
      x: playerConfig.startX,
      y: playerConfig.startY,
      vx: 0,
      vy: 0,
    });

    const outcomes: string[] = [];
    world.loop.on("run:ended", ({ outcome }) => outcomes.push(outcome));

    world.stepTicks(1);
    expect(world.snapshot.status).toBe("game-over");
    expect(outcomes).toEqual(["game-over"]);
  });

  it("advances seamlessly to wave 2 on wave 1 clear and isolates state across restarts", () => {
    const firstWorld = createTestWorld([
      { tick: 1, kind: "straight", x: playerConfig.startX },
    ]);
    const kills: number[] = [];
    const cleared: number[] = [];
    firstWorld.loop.on("enemy:killed", ({ enemyId }) => kills.push(enemyId));
    firstWorld.loop.on("wave:cleared", ({ waveNumber }) =>
      cleared.push(waveNumber),
    );

    firstWorld.loop.emit({ type: "input:fire" });
    firstWorld.stepTicks(120);
    expect(kills).toHaveLength(1);
    expect(cleared).toEqual([1]);
    expect(firstWorld.snapshot.status).toBe("playing");
    expect(firstWorld.snapshot.wave?.waveNumber).toBe(2);

    // Tear down first world and verify inputs produce no effects on it.
    firstWorld.disconnect();
    const secondWorld = createTestWorld([
      { tick: 1, kind: "straight", x: playerConfig.startX },
    ]);
    let spawnedShots = 0;
    secondWorld.loop.on("projectile:spawn", () => {
      spawnedShots += 1;
    });
    firstWorld.loop.emit({ type: "input:fire" });
    firstWorld.stepTicks(10);
    secondWorld.loop.emit({ type: "input:fire" });
    secondWorld.stepTicks(1);
    expect(spawnedShots).toBe(1);
    secondWorld.disconnect();
  });

  it("prevents a destroyed enemy from ramming the player on the same tick", () => {
    const world = createTestWorld([
      { tick: 1, kind: "straight", x: playerConfig.startX },
    ]);
    // Advance until enemy overlaps the player's collider.
    world.loop.emit({ type: "input:move", x: 0, y: -1 });
    world.stepTicks(60);
    world.loop.emit({ type: "input:move", x: 0, y: 0 });
    const enemy = world.snapshot.enemies[0];
    const player = world.snapshot.player;
    expect(enemy).toBeDefined();
    expect(player).toBeDefined();
    if (!enemy || !player) return;

    // Position the player right on the enemy's next y and spawn a killing shot at the same spot.
    world.loop.emit({
      type: "projectile:spawn",
      owner: "player",
      x: enemy.x,
      y: enemy.y + projectileConfig.player.speedPxPerTick,
      vx: 0,
      vy: -projectileConfig.player.speedPxPerTick,
    });
    const livesBefore = player.lives;
    world.stepTicks(1);
    expect(world.snapshot.player?.lives).toBe(livesBefore);
    expect(world.snapshot.status).toBe("playing");
    expect(world.snapshot.wave?.waveNumber).toBe(2);
  });
});
