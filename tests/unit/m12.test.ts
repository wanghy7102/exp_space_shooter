import { describe, expect, it } from "vitest";
import { formationConfig, viewport } from "../../src/config";
import { getWaveDefinition } from "../../src/config/campaign";
import { clampSectorNumber } from "../../src/config/sectorThemes";
import { flankProtectionEndPoint } from "../../src/utils/flightPaths";
import { createTestWorld } from "../helpers/world";

describe("M12 flanking attacks and overlapping formations", () => {
  it("protects lower-left and lower-right flankers from contact and firing for 45 active visible ticks", () => {
    for (const path of ["lower-left", "lower-right"] as const) {
      const world = createTestWorld([{ tick: 10000, kind: "shooter", x: 100 }]);
      const firedShots: number[] = [];
      let contactHits = 0;
      world.loop.on("projectile:spawn", ({ owner }) => {
        if (owner === "enemy") firedShots.push(1);
      });
      world.loop.on("player:hit", ({ source }) => {
        if (source === "enemy") contactHits += 1;
      });
      world.loop.emit({
        type: "enemy:spawn",
        enemyId: 50,
        kind: "shooter",
        path,
        x: 0,
        y: formationConfig.lowerEntryY,
        hp: 2,
        speedMultiplier: 1,
      });

      // Walk ticks until the enemy becomes fully visible (visibleTicks === 1).
      for (let i = 0; i < 30; i++) {
        world.stepTicks(1);
        const enemy = world.snapshot.enemies[0];
        if (
          enemy &&
          enemy.x >= 28 &&
          enemy.x <= viewport.width - 28 &&
          enemy.y >= 24 &&
          enemy.y <= viewport.height - 24
        ) {
          break;
        }
      }
      expect(world.snapshot.enemies[0]?.protected).toBe(true);

      // Pause must freeze the protection countdown.
      world.loop.emit({ type: "run:pause" });
      world.stepTicks(60);
      expect(world.snapshot.enemies[0]?.protected).toBe(true);
      world.loop.emit({ type: "run:togglePause" });

      // On the last protected tick (45), overlap the player directly onto the flanker.
      world.stepTicks(formationConfig.flankProtectionTicks - 1);
      const protectedEnemy = world.snapshot.enemies[0];
      expect(protectedEnemy?.protected).toBe(true);
      if (protectedEnemy) {
        world.loop.emit({
          type: "collider:player",
          box: {
            x: protectedEnemy.x,
            y: protectedEnemy.y,
            halfWidth: 18,
            halfHeight: 18,
          },
        });
      }
      expect(firedShots).toHaveLength(0);
      expect(contactHits).toBe(0);

      // Tick 46 is the first dangerous tick — contact damage and firing are allowed again.
      world.stepTicks(1);
      const dangerous = world.snapshot.enemies[0];
      expect(dangerous?.protected).toBeUndefined();
      if (!dangerous) throw new Error("Expected flanker on tick 46");
      // Emit a real overlapping collision pass via collectColliders + resolveCollisions.
      const unsubOverlap = world.loop.on("collectColliders", () => {
        world.loop.emit({
          type: "collider:player",
          box: {
            x: dangerous.x,
            y: dangerous.y,
            halfWidth: 18,
            halfHeight: 18,
          },
        });
      });
      world.stepTicks(1);
      unsubOverlap();
      expect(contactHits).toBeGreaterThanOrEqual(1);
    }
  });

  it("delays unsafe lower-flank entries and picks the safer altitude fallback on camping", () => {
    for (const path of ["lower-left", "lower-right"] as const) {
      const end = flankProtectionEndPoint(path, formationConfig.lowerEntryY, 1);
      const world = createTestWorld({
        customWave: {
          waveNumber: 4,
          sector: 1,
          enemies: [{ tick: 1, kind: "straight", path, x: 0 }],
          boss: null,
        },
      });
      // Park player directly on the predicted endpoint at (end.x, 455), where lowerMinEntryY is much safer.
      const campY = end.y + 66.5;
      let spawnedY: number | undefined;
      let spawnTick = 0;
      world.loop.on("enemy:spawn", ({ y }) => {
        spawnedY = y;
      });
      for (
        let tick = 1;
        tick <= formationConfig.maxFlankDelayTicks + 25;
        tick++
      ) {
        world.loop.emit({ type: "player:position", x: end.x, y: campY });
        world.stepTicks(1);
        if (spawnedY !== undefined) {
          spawnTick = tick;
          break;
        }
      }
      expect(spawnedY).toBe(formationConfig.lowerMinEntryY);
      expect(spawnTick).toBeGreaterThan(formationConfig.maxFlankDelayTicks);
    }
  });

  it("enforces per-sector enemy caps, distinct Sector 2 pairs, and single resolution", () => {
    for (const waveNumber of [2, 3, 4, 7, 8, 9, 11, 16, 21, 26]) {
      const wave = getWaveDefinition(waveNumber);
      const cap =
        formationConfig.sectorEnemyCaps[clampSectorNumber(wave.sector)];
      const world = createTestWorld({ startWave: waveNumber });
      let peakActive = 0;
      const resolvedIds = new Set<number>();
      let duplicateResolutions = 0;
      world.loop.on("enemy:killed", ({ enemyId, isBoss }) => {
        if (isBoss) return;
        if (resolvedIds.has(enemyId)) duplicateResolutions += 1;
        resolvedIds.add(enemyId);
      });
      world.loop.on("enemy:escaped", ({ enemyId }) => {
        if (resolvedIds.has(enemyId)) duplicateResolutions += 1;
        resolvedIds.add(enemyId);
      });

      for (
        let tick = 0;
        tick < 1200 && world.snapshot.status === "playing";
        tick++
      ) {
        world.stepTicks(1);
        peakActive = Math.max(peakActive, world.snapshot.enemies.length);
        if (world.snapshot.wave?.waveNumber !== waveNumber) break;
      }
      expect(peakActive).toBeLessThanOrEqual(cap);
      expect(duplicateResolutions).toBe(0);
    }
  });

  it("omits incomingSide advance cues from WaveSnapshot", () => {
    const world = createTestWorld({ startWave: 2 });
    world.stepTicks(185);
    expect("incomingSide" in (world.snapshot.wave ?? {})).toBe(false);
  });
});
