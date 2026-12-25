import { expect, it } from "vitest";
import { aftermath } from "../../src/config/campaign";
import { bossWaveNumbers } from "../../src/config/sectorBounds";
import { createTestWorld, finishBossAftermath } from "../helpers/world";

it("freezes combo during boss destruction and awards one extra life after the silent beat", () => {
  const w = createTestWorld({
    startWave: 9,
    storage: { getItem: () => null, setItem: () => {} },
  });
  w.stepTicks(540);
  const boss = w.snapshot.boss;
  if (!boss) throw Error("Missing boss");
  w.loop.emit({
    type: "collision:playerShotHitEnemy",
    enemyId: boss.id,
    projectileId: 111,
    damage: boss.hp,
  });
  w.stepTicks(1);
  expect(w.snapshot.status).toBe("destroying");
  expect(w.snapshot.projectiles).toEqual([]);
  expect(w.snapshot.enemies).toEqual([]);
  expect(w.snapshot.player?.lives).toBe(3);
  const combo = w.snapshot.score?.comboTimerTicks;
  expect(combo).toBeGreaterThan(0);

  w.loop.emit({ type: "run:togglePause" });
  w.stepTicks(150);
  expect(w.snapshot.status).toBe("paused");
  w.loop.emit({ type: "run:togglePause" });

  const totalTicks = aftermath.burstTicks + aftermath.quietTicks;
  w.stepTicks(totalTicks - 1);
  expect(w.snapshot.status).toBe("destroying");
  expect(w.snapshot.player?.lives).toBe(3);

  w.stepTicks(1);
  expect(w.snapshot.player?.lives).toBe(4);
  expect(w.snapshot.wave?.waveNumber).toBe(10);
  expect(w.snapshot.status).toBe("playing");
  expect(w.snapshot.score?.comboTimerTicks).toBe(combo);
});

it.each(bossWaveNumbers)(
  "disables the left gun and telegraphs a final fan on boss wave %i",
  (startWave) => {
    const world = createTestWorld({ startWave });
    world.stepTicks(560);
    const boss = world.snapshot.boss;
    if (!boss) throw Error("Missing boss");
    expect(boss.stage).toBe(1);
    const hit = (damage: number, x: number) =>
      world.loop.emit({
        type: "collision:playerShotHitEnemy",
        enemyId: boss.id,
        projectileId: 999,
        damage,
        x,
      });
    hit(Math.ceil(boss.maxHp / 3), boss.x - 72);
    expect(world.render().boss).toMatchObject({
      stage: 2,
      leftHp: 0,
      rightHp: boss.rightHp,
    });
    world.stepTicks(1);
    expect(world.snapshot.boss?.telegraphing).toBe(true);
    hit(
      boss.maxHp - Math.ceil(boss.maxHp / 3) - Math.floor(boss.maxHp / 3),
      boss.x,
    );
    expect(world.render().boss?.stage).toBe(3);
    const shots: number[] = [];
    world.loop.on("projectile:spawn", (event) => {
      if (event.owner === "enemy") shots.push(event.x);
    });
    for (let tick = 0; tick < 60 && world.snapshot.boss?.telegraphing; tick++)
      world.stepTicks(1);
    const center = world.snapshot.boss?.x ?? 0;
    expect(shots.filter((x) => x === center)).toHaveLength(7);
    expect(shots).toContain(center + 72);
    expect(shots).not.toContain(center - 72);
  },
);

it.each(bossWaveNumbers)(
  "keeps every warning visible under sustained plasma fire on wave %i",
  (startWave) => {
    const w = createTestWorld({
      startWave,
      initialLives: 99,
      initialWeaponLevel: 4,
    });
    w.loop.on("player:damaged", () => {
      w.loop.emit({ type: "loadout:changed", weaponLevel: 4 });
    });
    const warnings = new Set<number>();
    w.loop.emit({ type: "input:fire" });
    for (
      let tick = 0;
      tick < 16000 && w.snapshot.status === "playing";
      tick++
    ) {
      w.stepTicks(1);
      const boss = w.snapshot.boss;
      if (boss?.telegraphing && boss.shielded) warnings.add(boss.stage);
    }
    expect([...warnings]).toEqual([1, 2, 3]);
    expect(w.snapshot.status).toBe("destroying");
    finishBossAftermath(w);
    expect(w.snapshot.player?.lives).toBeGreaterThanOrEqual(2);
  },
);
