import { expect, it } from "vitest";
import { createTestWorld } from "../helpers/world";

it("freezes enemies, shield and pickup timers and discards queued shots", () => {
  const world = createTestWorld();
  world.stepTicks(40);
  world.loop.emit({ type: "player:hit", source: "enemy-projectile" });
  world.loop.emit({
    type: "pickup:collected",
    pickupId: 1,
    kind: "overcharge",
    durationTicks: 120,
  });
  world.loop.emit({ type: "input:move", x: 1, y: 0 });
  world.loop.emit({ type: "input:fire" });
  world.loop.emit({ type: "run:pause" });
  const before = world.render();
  const player = before.player;
  const enemies = before.enemies;
  expect(player?.invulnerabilityTicks).toBeGreaterThan(0);
  expect(player?.tempOverchargeTicks).toBeGreaterThan(0);
  expect(before.status).toBe("paused");

  world.stepTicks(240);
  expect(world.snapshot.player).toEqual(player);
  expect(world.snapshot.enemies).toEqual(enemies);
  expect(world.snapshot.projectiles).toEqual([]);

  world.loop.emit({ type: "run:togglePause" });
  world.stepTicks(1);
  expect(world.snapshot.status).toBe("playing");
  expect(world.snapshot.player?.x).toBe(player?.x);
  expect(world.snapshot.projectiles).toEqual([]);
  expect(world.snapshot.player?.tempOverchargeTicks).toBe(
    (player?.tempOverchargeTicks ?? 0) - 1,
  );
});
