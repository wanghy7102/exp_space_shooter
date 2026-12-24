import { describe, expect, it } from "vitest";
import { playerConfig, projectileConfig } from "../../src/config";
import {
  bossConfig,
  getWaveDefinition,
  pickupConfig,
} from "../../src/config/campaign";
import { EventLoop } from "../../src/events/EventLoop";
import type { Events } from "../../src/events/types";
import { KeyboardAdapter } from "../../src/input/KeyboardAdapter";
import { createTestWorld } from "../helpers/world";

/** Helper to fire a lethal-damage shot directly at the active boss. */
function hitBoss(world: ReturnType<typeof createTestWorld>, damage = 1) {
  const boss = world.snapshot.boss;
  if (!boss) return false;
  world.loop.emit({
    type: "projectile:spawn",
    owner: "player",
    x: boss.x,
    y: boss.y,
    vx: 0,
    vy: 0,
    damage,
  });
  return true;
}

describe("M2a waves 1-6, pickups, first boss, and upgrades", () => {
  it("does not clear a wave during a spawn gap and advances seamlessly only once", () => {
    const world = createTestWorld({ startWave: 2 });
    const cleared: number[] = [];
    const started: number[] = [];
    world.loop.on("wave:cleared", ({ waveNumber }) => cleared.push(waveNumber));
    world.loop.on("wave:start", ({ waveNumber }) => started.push(waveNumber));

    // Wave 2 has an intentional gap between tick 110 and tick 200.
    // Kill the first three spawns right away, then step into the empty gap at tick 160.
    for (let tick = 1; tick <= 160; tick++) {
      world.stepTicks(1);
      for (const enemy of world.snapshot.enemies) {
        world.loop.emit({
          type: "collision:playerShotHitEnemy",
          projectileId: 1000 + tick,
          enemyId: enemy.id,
          damage: enemy.hp,
        });
      }
    }
    expect(world.snapshot.enemies).toHaveLength(0);
    expect(world.snapshot.status).toBe("playing");
    expect(cleared).toEqual([]);

    // Finish remaining spawns in wave 2 -> seamlessly advances straight to wave 3.
    for (let tick = 161; tick <= 420; tick++) {
      world.stepTicks(1);
      for (const enemy of world.snapshot.enemies) {
        world.loop.emit({
          type: "collision:playerShotHitEnemy",
          projectileId: 2000 + tick,
          enemyId: enemy.id,
          damage: enemy.hp,
        });
      }
      if (world.snapshot.wave?.waveNumber === 3) break;
    }

    expect(world.snapshot.status).toBe("playing");
    expect(cleared).toEqual([2]);
    // Extra campaign:nextWave calls during active play must be ignored.
    world.loop.emit({ type: "campaign:nextWave" });
    world.loop.emit({ type: "campaign:nextWave" });
    world.render();
    expect(started).toEqual([3]);
    expect(world.snapshot.wave?.waveNumber).toBe(3);
    expect(world.snapshot.status).toBe("playing");
  });

  it("handles pickup collection, shield absorption, missed pickups, refresh, and cross-wave expiry", () => {
    const world = createTestWorld([{ tick: 10_000, kind: "straight", x: 100 }]);
    const collected: string[] = [];
    const missed: string[] = [];
    const expired: string[] = [];
    const absorbed: string[] = [];
    world.loop.on("pickup:collected", ({ kind }) => collected.push(kind));
    world.loop.on("pickup:missed", ({ kind }) => missed.push(kind));
    world.loop.on("pickup:expired", ({ kind }) => expired.push(kind));
    world.loop.on("player:shieldAbsorbed", ({ source }) =>
      absorbed.push(source),
    );

    // Spawn a shield right on the player and collect it.
    world.loop.emit({
      type: "pickup:spawn",
      kind: "shield",
      x: playerConfig.startX,
      y: playerConfig.startY,
    });
    world.stepTicks(1);
    expect(collected).toEqual(["shield"]);
    // Collection resolves after `move`, so the full duration remains until the next tick.
    expect(world.snapshot.player?.tempShieldTicks).toBe(
      pickupConfig.shieldDurationTicks,
    );

    // Refresh shield duration with a second shield pickup after stepping 100 ticks.
    world.stepTicks(100);
    world.loop.emit({
      type: "pickup:spawn",
      kind: "shield",
      x: playerConfig.startX,
      y: playerConfig.startY,
    });
    world.stepTicks(1);
    expect(world.snapshot.player?.tempShieldTicks).toBe(
      pickupConfig.shieldDurationTicks,
    );

    // Taking a hit consumes the temporary shield without losing a life.
    world.loop.emit({ type: "player:hit", source: "enemy-projectile" });
    expect(absorbed).toEqual(["enemy-projectile"]);
    expect(expired).toEqual(["shield"]);
    expect(world.render().player?.lives).toBe(3);

    // Spawn an overcharge pickup off-lane so it falls past the bottom and is missed.
    world.loop.emit({
      type: "pickup:spawn",
      kind: "overcharge",
      x: 40,
      y: playerConfig.maxY + 20,
    });
    world.stepTicks(60);
    expect(missed).toEqual(["overcharge"]);

    // Verify temporary overcharge persists across wave boundary and then expires cleanly.
    const crossWaveWorld = createTestWorld({
      customWave: {
        waveNumber: 1,
        sector: 1,
        enemies: [{ tick: 1, kind: "straight", x: playerConfig.startX }],
        boss: null,
      },
    });
    const crossExpired: string[] = [];
    crossWaveWorld.loop.on("pickup:expired", ({ kind }) =>
      crossExpired.push(kind),
    );
    crossWaveWorld.loop.emit({
      type: "pickup:spawn",
      kind: "overcharge",
      x: playerConfig.startX,
      y: playerConfig.startY,
    });
    crossWaveWorld.stepTicks(1);
    expect(crossWaveWorld.snapshot.player?.shotDamage).toBe(2);

    // Clear wave 1 while overcharge is active -> seamlessly enters wave 2 with overcharge intact.
    const enemy = crossWaveWorld.snapshot.enemies[0];
    expect(enemy).toBeDefined();
    if (!enemy) return;
    crossWaveWorld.loop.emit({
      type: "collision:playerShotHitEnemy",
      projectileId: 500,
      enemyId: enemy.id,
      damage: 2,
    });
    crossWaveWorld.stepTicks(1);
    expect(crossWaveWorld.snapshot.status).toBe("playing");
    expect(crossWaveWorld.snapshot.wave?.waveNumber).toBe(2);
    expect(crossWaveWorld.snapshot.player?.tempOverchargeTicks).toBeGreaterThan(
      0,
    );
    expect(crossWaveWorld.snapshot.player?.shotDamage).toBe(2);

    // Expire overcharge while upgraded or normal.
    crossWaveWorld.stepTicks(pickupConfig.overchargeDurationTicks);
    expect(crossExpired).toEqual(["overcharge"]);
    expect(crossWaveWorld.snapshot.player?.shotDamage).toBe(1);
  });

  it("telegraphs Boss 1 attacks, blocks duplicate lethal hits, upgrades damage in Wave 6, and expires pickups while upgraded", () => {
    const world = createTestWorld({ startWave: 5 });
    const bossDefeats: number[] = [];
    const upgradesGranted: string[] = [];
    const pickupExpired: string[] = [];
    world.loop.on("boss:defeated", ({ bossId }) => bossDefeats.push(bossId));
    world.loop.on("upgrade:granted", ({ upgradeId }) =>
      upgradesGranted.push(upgradeId),
    );
    world.loop.on("pickup:expired", ({ kind }) => pickupExpired.push(kind));

    // Step until escort enemies spawn and clear them, let boss enter and telegraph.
    let sawTelegraph = false;
    let sawBossShots = false;
    world.loop.on("projectile:spawn", ({ owner }) => {
      if (owner === "enemy") sawBossShots = true;
    });

    for (let tick = 1; tick <= 320; tick++) {
      world.stepTicks(1);
      for (const enemy of world.snapshot.enemies) {
        world.loop.emit({
          type: "collision:playerShotHitEnemy",
          projectileId: 100 + tick,
          enemyId: enemy.id,
          damage: enemy.hp,
        });
      }
      if (world.snapshot.boss?.telegraphing) {
        sawTelegraph = true;
      }
      if (sawTelegraph && sawBossShots) break;
    }

    expect(sawTelegraph).toBe(true);
    expect(sawBossShots).toBe(true);
    const boss = world.snapshot.boss;
    expect(boss).toBeDefined();
    expect(boss?.name).toBe("Iron Sentinel");
    expect(boss?.hp).toBe(boss?.maxHp);
    expect(boss?.y).toBeGreaterThanOrEqual(bossConfig.patrolY);

    // Send two lethal hits on the same tick -> strictly one boss defeat and one upgrade.
    const bossId = boss?.id ?? 0;
    hitBoss(world, boss?.maxHp ?? 10);
    world.loop.emit({
      type: "collision:playerShotHitEnemy",
      projectileId: 9991,
      enemyId: bossId,
      damage: 10,
    });
    world.loop.emit({
      type: "collision:playerShotHitEnemy",
      projectileId: 9992,
      enemyId: bossId,
      damage: 10,
    });
    world.stepTicks(1);

    expect(bossDefeats).toHaveLength(1);
    expect(upgradesGranted).toEqual(["plasma-core-1"]);
    expect(world.snapshot.status).toBe("wave-clear");
    expect(world.snapshot.player?.upgrades).toEqual(["plasma-core-1"]);
    expect(world.snapshot.player?.shotDamage).toBe(2);

    // Advance to wave 6: armored enemies have 2 HP, so plasma-core-1 destroys them in 1 shot.
    world.loop.emit({ type: "campaign:nextWave" });
    world.stepTicks(35);
    expect(world.snapshot.wave?.waveNumber).toBe(6);
    const wave6Def = getWaveDefinition(6);
    expect(wave6Def.enemies[0]?.hp).toBe(2);
    const armored = world.snapshot.enemies[0];
    expect(armored?.hp).toBe(2);
    expect(armored?.maxHp).toBe(2);

    // Collect overcharge while upgraded (damage becomes 3), then let it expire back to permanent damage 2.
    world.loop.emit({
      type: "pickup:spawn",
      kind: "overcharge",
      x: playerConfig.startX,
      y: playerConfig.startY,
    });
    world.stepTicks(1);
    expect(world.snapshot.player?.shotDamage).toBe(3);

    // Isolate timer expiry from the weapon reset that now occurs on life loss.
    // Clear the two aimed shooters on entry and steer outside the contact lanes.
    world.loop.emit({ type: "input:move", x: -1, y: 0 });
    for (let tick = 0; tick < pickupConfig.overchargeDurationTicks; tick++) {
      world.stepTicks(1);
      for (const enemy of world.snapshot.enemies) {
        if (enemy.kind === "shooter")
          world.loop.emit({
            type: "collision:playerShotHitEnemy",
            projectileId: 1000 + enemy.id,
            enemyId: enemy.id,
            damage: enemy.hp,
          });
      }
    }
    expect(world.snapshot.player?.lives).toBe(3);
    expect(pickupExpired).toEqual(["overcharge"]);
    expect(world.snapshot.player?.shotDamage).toBe(2);
    expect(world.snapshot.player?.upgrades).toEqual(["plasma-core-1"]);

    // Verify upgraded shot still destroys a 2-HP enemy in a single collision.
    const target = world.snapshot.enemies[0];
    if (target) {
      const beforeId = target.id;
      world.loop.emit({
        type: "projectile:spawn",
        owner: "player",
        x: target.x,
        y: target.y,
        vx: 0,
        vy: 0,
        damage: world.snapshot.player?.shotDamage ?? 2,
      });
      world.stepTicks(1);
      expect(
        world.snapshot.enemies.some((enemy) => enemy.id === beforeId),
      ).toBe(false);
    }
  });

  it("repeats upgraded fire on fixed ticks until keyup", () => {
    const world = createTestWorld({
      startWave: 6,
      initialUpgrades: ["plasma-core-1", "thruster-boost-1", "plasma-core-2"],
    });
    const fakeTarget = new EventTarget();
    const stopKb = new KeyboardAdapter().connect(
      world.loop,
      () => undefined,
      fakeTarget as unknown as Window,
    );

    let firedShots = 0;
    world.loop.on("projectile:spawn", ({ owner, vx, damage }) => {
      if (owner === "player") {
        firedShots += 1;
        expect(vx).toBe(0);
        expect(damage).toBe(3);
      }
    });

    const press = (code: string, type: "keydown" | "keyup", repeat = false) => {
      const event = Object.assign(new Event(type), {
        code,
        repeat,
        preventDefault: () => undefined,
      });
      fakeTarget.dispatchEvent(event);
    };

    press("Space", "keydown", false);
    press("Space", "keydown", true);
    press("Space", "keydown", true);
    world.stepTicks(30);
    expect(firedShots).toBe(3);

    press("Space", "keyup");
    press("Space", "keydown", false);
    world.stepTicks(5);
    expect(firedShots).toBe(4);
    press("Space", "keyup");
    world.stepTicks(20);
    expect(firedShots).toBe(4);
    expect(projectileConfig.player.speedPxPerTick).toBe(9);
    stopKb();
  });

  it("schedules waves 1 through 5 with a single boss on wave 5", () => {
    for (let wave = 1; wave <= 4; wave++) {
      const def = getWaveDefinition(wave);
      expect(def.boss).toBeNull();
      expect(def.enemies.length).toBeGreaterThanOrEqual(6);
    }
    const wave5 = getWaveDefinition(5);
    expect(wave5.boss).not.toBeNull();
    expect(wave5.boss?.name).toBe("Iron Sentinel");
    expect(new EventLoop<Events>()).toBeDefined();
  });

  it("carries excess piercing damage through destroyed enemies with strictly one projectile", () => {
    const world = createTestWorld({
      startWave: 15,
      initialUpgrades: ["plasma-core-1", "thruster-boost-1", "plasma-core-2"],
      customWave: {
        waveNumber: 15,
        sector: 3,
        enemies: [
          { tick: 1, kind: "straight", x: playerConfig.startX, hp: 1 },
          { tick: 1, kind: "straight", x: playerConfig.startX, hp: 2 },
        ],
        boss: null,
      },
    });
    let spawnedPlayerShots = 0;
    const killedIds: number[] = [];
    world.loop.on("projectile:spawn", ({ owner }) => {
      if (owner === "player") spawnedPlayerShots += 1;
    });
    world.loop.on("enemy:killed", ({ enemyId }) => killedIds.push(enemyId));

    world.stepTicks(20);
    const [front, back] = world.snapshot.enemies;
    expect(front).toBeDefined();
    expect(back).toBeDefined();
    if (!front || !back) return;

    // One 3-damage piercing shot destroys a 1-HP front target and carries 2 damage into the 2-HP target behind it.
    world.loop.emit({
      type: "projectile:spawn",
      owner: "player",
      x: front.x,
      y: front.y,
      vx: 0,
      vy: 0,
      damage: 3,
      pierce: true,
    });
    world.stepTicks(1);

    expect(spawnedPlayerShots).toBe(1);
    expect(killedIds).toEqual([front.id, back.id]);
    expect(world.snapshot.enemies).toHaveLength(0);
    expect(world.snapshot.projectiles).toHaveLength(0);
  });

  it("grants a temporary shield on boss-wave entry when aegis-capacitor is owned", () => {
    const world = createTestWorld({
      startWave: 24,
      initialUpgrades: [
        "plasma-core-1",
        "thruster-boost-1",
        "plasma-core-2",
        "aegis-capacitor",
      ],
    });
    expect(world.render().player?.tempShieldTicks).toBe(0);
    world.loop.emit({ type: "wave:start", waveNumber: 25, seamless: true });
    expect(world.render().player?.tempShieldTicks).toBe(
      pickupConfig.shieldDurationTicks + 120,
    );
  });

  it("persists piercing shot remaining damage across separate ticks", () => {
    const world = createTestWorld({
      startWave: 15,
      initialUpgrades: ["plasma-core-1", "thruster-boost-1", "plasma-core-2"],
      customWave: {
        waveNumber: 15,
        sector: 3,
        enemies: [
          { tick: 1, kind: "straight", x: playerConfig.startX, hp: 1 },
          { tick: 25, kind: "straight", x: playerConfig.startX, hp: 2 },
        ],
        boss: null,
      },
    });
    const hitDamages: number[] = [];
    world.loop.on("collision:playerShotHitEnemy", ({ damage }) =>
      hitDamages.push(damage),
    );

    world.stepTicks(30);
    const front = world.snapshot.enemies.find((e) => e.hp === 1);
    const back = world.snapshot.enemies.find((e) => e.hp === 2);
    expect(front).toBeDefined();
    expect(back).toBeDefined();
    if (!front || !back) return;

    // Aim one moving 3-damage piercing shot upward so it hits front first and back on a later tick.
    const speed = projectileConfig.player.speedPxPerTick;
    world.loop.emit({
      type: "projectile:spawn",
      owner: "player",
      x: front.x,
      y: front.y + speed,
      vx: 0,
      vy: -speed,
      damage: 3,
      pierce: true,
    });

    world.stepTicks(1);
    expect(hitDamages).toEqual([1]);
    expect(world.snapshot.enemies).toHaveLength(1);
    expect(world.snapshot.projectiles[0]?.damage).toBe(2);

    world.stepTicks(15);
    expect(hitDamages).toEqual([1, 2]);
    expect(world.snapshot.enemies).toHaveLength(0);
  });
});
