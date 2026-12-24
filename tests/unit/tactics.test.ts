import { expect, it } from "vitest";
import { createTestWorld } from "../helpers/world";

it("opens the second encounter with a synchronized four-ship row", () => {
  const world = createTestWorld({ startWave: 2 });
  world.stepTicks(70);
  const row = world.snapshot.enemies;
  expect(row.map((e) => e.x)).toEqual([105, 195, 285, 375]);
  expect(new Set(row.map((e) => e.y)).size).toBe(1);
});

it("sweeps diagonal files from both sides and breaks toward a locked lane", () => {
  for (const [wave, arrival, sign] of [
    [2, 200, 1],
    [3, 177, -1],
  ] as const) {
    const w = createTestWorld({ startWave: wave });
    w.stepTicks(arrival + 48);
    const file = w.snapshot.enemies.slice(-3);
    const [first, second, third] = file;
    if (!first || !second || !third) throw Error("Missing diagonal");
    expect((first.x - second.x) * sign).toBe(80);
    expect((second.x - third.x) * sign).toBe(80);
    expect(first.y).toBeGreaterThan(second.y);
    w.stepTicks(39);
    const turn = w.snapshot.enemies.find((e) => e.id === first.id);
    expect(turn?.x).toBe(sign === 1 ? 324 : 156);
    w.loop.emit({ type: "input:move", x: 1, y: 0 });
    w.stepTicks(85);
    expect(w.snapshot.enemies.find((e) => e.id === first.id)?.x).toBeCloseTo(
      240,
    );
    w.stepTicks(80);
    expect(w.snapshot.enemies.some((e) => e.id === first.id)).toBe(false);
  }
});

it("holds a V and screens a firing gunner until its escort breaks away", () => {
  const v = createTestWorld({ startWave: 3 });
  v.stepTicks(100);
  const [lead, a, b, c, d] = v.snapshot.enemies;
  expect(a?.y).toBe(b?.y);
  expect(c?.y).toBe(d?.y);
  expect(lead?.y).toBeGreaterThan(a?.y ?? Infinity);
  expect(a?.y).toBeGreaterThan(c?.y ?? Infinity);
  const w = createTestWorld({ startWave: 4 });
  w.stepTicks(105);
  const gunner = w.snapshot.enemies.find((e) => e.kind === "shooter");
  const escort = w.snapshot.enemies.find(
    (e) => e.x === gunner?.x && e.kind !== "shooter",
  );
  expect(escort?.y).toBeGreaterThan(gunner?.y ?? Infinity);
  expect(w.snapshot.projectiles.some((p) => p.owner === "enemy")).toBe(true);
  w.loop.emit({ type: "input:move", x: 1, y: 0 });
  w.stepTicks(60);
  expect(w.snapshot.enemies.find((e) => e.id === escort?.id)?.x).not.toBe(
    gunner?.x,
  );
});

it("warns for 60 active ticks then detonates once, destroying only nearby fighters", () => {
  const w = createTestWorld({ startWave: 2 });
  let detonations = 0;
  w.loop.on("satellite:destroyed", () => detonations++);
  w.stepTicks(23);
  w.loop.emit({
    type: "projectile:spawn",
    owner: "player",
    x: 195,
    y: 138,
    vx: 0,
    vy: 0,
  });
  w.stepTicks(60);
  expect(detonations).toBe(0);
  w.loop.emit({ type: "run:pause" });
  w.stepTicks(100);
  expect(detonations).toBe(0);
  w.loop.emit({ type: "run:togglePause" });
  w.stepTicks(1);
  expect(detonations).toBe(1);
  expect(w.snapshot.projectiles).toHaveLength(0);
  expect(w.snapshot.enemies.map((e) => e.x)).toEqual([375]);
  expect(w.snapshot.score?.score).toBeGreaterThan(0);
});

it("resolves satellite contact once and lets a simultaneous shot prevent damage", () => {
  for (const shoot of [false, true]) {
    const w = createTestWorld([{ tick: 999, kind: "straight", x: 120 }]);
    w.loop.emit({ type: "satellite:incoming", x: 240 });
    w.stepTicks(233);
    expect(w.snapshot.player?.lives).toBe(3);
    if (shoot)
      w.loop.emit({
        type: "projectile:spawn",
        owner: "player",
        x: 240,
        y: 530,
        vx: 0,
        vy: 0,
      });
    w.stepTicks(30);
    expect(w.snapshot.player?.lives).toBe(shoot ? 3 : 2);
  }
});

it("keeps drops from partially visible ships reachable on either edge", () => {
  for (const side of [-1, 1] as const) {
    const w = createTestWorld([{ tick: 999, kind: "straight", x: 240 }]);
    w.loop.emit({ type: "input:move", x: side, y: 0 });
    w.stepTicks(60);
    w.loop.emit({
      type: "enemy:killed",
      kind: "shooter",
      enemyId: 15,
      x: side < 0 ? -12 : 492,
      y: 550,
      dropPickup: "shield",
    });
    w.stepTicks(1);
    expect(w.snapshot.player?.tempShieldTicks).toBeGreaterThan(0);
  }
});

it("warns of each side entry and clears the cue after the file passes", () => {
  for (const [wave, tick, edge] of [
    [2, 200, "left"],
    [3, 177, "right"],
  ] as const) {
    const w = createTestWorld({ startWave: wave });
    w.stepTicks(tick - 15);
    expect(w.snapshot.wave?.incomingSide).toBe(edge);
    w.stepTicks(60);
    expect(w.snapshot.wave?.incomingSide).toBeUndefined();
  }
});
