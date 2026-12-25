import { describe, expect, it } from "vitest";
import { aftermath } from "../../src/config/campaign";
import {
  bossWaveNumbers,
  getSectorBounds,
  sectorBounds,
  totalCampaignWaves,
} from "../../src/config/sectorBounds";
import {
  bossStagingTiming,
  getDetonationOrder,
} from "../../src/utils/bossStaging";
import { createTestWorld, finishBossAftermath } from "../helpers/world";

describe("M17 84-wave boundaries, boss arrival staging, and chained destruction", () => {
  it("derives exact cumulative 84-wave sector boundaries from regular encounter counts", () => {
    expect(sectorBounds.map((b) => b.regularCount)).toEqual([
      8, 10, 12, 14, 16, 18,
    ]);
    expect(bossWaveNumbers).toEqual([9, 20, 33, 48, 65, 84]);
    expect(totalCampaignWaves).toBe(84);
    expect(getSectorBounds(6).targetMinutes).toBe(8);
  });

  it("stages clearing-drops -> empty-sky -> rumble -> shadow -> approach -> combat and freezes timers", () => {
    const world = createTestWorld({ startWave: 9 });
    const seenPhases: string[] = [];
    world.loop.on("boss:staging", ({ phase }) => {
      if (seenPhases[seenPhases.length - 1] !== phase) seenPhases.push(phase);
    });

    // Collect an overcharge pickup + start a combo before staging begins.
    world.loop.emit({
      type: "pickup:spawn",
      kind: "overcharge",
      x: 240,
      y: 560,
    });
    world.loop.emit({
      type: "enemy:killed",
      enemyId: 999,
      kind: "straight",
      x: 240,
      y: 200,
    });
    world.stepTicks(1);
    const initialOvercharge = world.snapshot.player?.tempOverchargeTicks ?? 0;
    const initialCombo = world.snapshot.score?.comboTimerTicks ?? 0;
    expect(initialOvercharge).toBeGreaterThan(0);
    expect(initialCombo).toBeGreaterThan(0);

    // Pause during empty-sky and confirm staging does not advance.
    world.loop.emit({ type: "run:pause" });
    world.stepTicks(200);
    expect(world.snapshot.status).toBe("paused");
    expect(world.snapshot.boss).toBeUndefined();
    world.loop.emit({ type: "run:togglePause" });

    // Advance through 0..6s (no boss spawned, no collider, timers frozen).
    world.stepTicks(
      bossStagingTiming.emptySkyTicks +
        bossStagingTiming.rumbleTicks +
        bossStagingTiming.shadowTicks -
        2,
    );
    expect(world.snapshot.boss).toBeUndefined();
    expect(world.snapshot.player?.tempOverchargeTicks).toBe(initialOvercharge);
    expect(world.snapshot.score?.comboTimerTicks).toBe(initialCombo);

    // Step into approach (6–8s): boss spawns shielded with zero contact collider.
    let bossColliders = 0;
    world.loop.on("collider:enemy", ({ isBoss }) => {
      if (isBoss) bossColliders += 1;
    });
    world.stepTicks(10);
    expect(world.snapshot.boss).toBeDefined();
    expect(world.snapshot.boss?.entering).toBe(true);
    expect(world.snapshot.boss?.shielded).toBe(true);
    expect(bossColliders).toBe(0);

    // Advance past 8s into combat telegraph.
    world.stepTicks(bossStagingTiming.approachTicks);
    expect(seenPhases).toEqual([
      "empty-sky",
      "rumble",
      "shadow",
      "approach",
      "combat",
    ]);
    expect(world.snapshot.boss?.telegraphing).toBe(true);
  });

  it("emits sector-varied chained destruction beats and one final blast before silent beat & extra life", () => {
    const orders = [1, 2, 3, 4, 5, 6].map((s) =>
      getDetonationOrder(s).join(","),
    );
    expect(new Set(orders).size).toBe(6);

    const world = createTestWorld({ startWave: 9 });
    const beats: { kind: string; nodeIndex: number }[] = [];
    world.loop.on("boss:destructionBeat", ({ kind, nodeIndex }) => {
      beats.push({ kind, nodeIndex });
    });

    world.stepTicks(540);
    const boss = world.snapshot.boss;
    if (!boss) throw new Error("Missing boss");
    world.loop.emit({
      type: "collision:playerShotHitEnemy",
      projectileId: 1,
      enemyId: boss.id,
      damage: boss.maxHp,
    });
    world.stepTicks(1);
    expect(world.snapshot.status).toBe("destroying");

    finishBossAftermath(world);
    const impacts = beats.filter((b) => b.kind === "impact");
    const finals = beats.filter((b) => b.kind === "final-blast");
    expect(impacts).toHaveLength(4);
    expect(finals).toHaveLength(1);
    expect(aftermath.chainTicks + aftermath.rumbleDecayTicks).toBe(
      aftermath.burstTicks,
    );
    expect(world.snapshot.player?.lives).toBe(4);
    expect(world.snapshot.wave?.waveNumber).toBe(10);
  });
});
