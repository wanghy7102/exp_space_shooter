import { describe, expect, it } from "vitest";
import {
  HighScoreStorage,
  highScoreStorageKey,
  isValidHighScore,
  type StorageLike,
} from "../../src/storage/HighScoreStorage";
import { resolveStartConfig } from "../../src/scenes/startConfig";
import { createTestWorld, finishBossAftermath } from "../helpers/world";

/** Create an in-memory storage fake with configurable read/write failure modes. */
function makeStorage(initial?: Record<string, string>) {
  const data = new Map<string, string>(Object.entries(initial ?? {}));
  let failGet = false;
  let failSet = false;
  const storage: StorageLike = {
    getItem: (key) => {
      if (failGet) throw new Error("read denied");
      return data.get(key) ?? null;
    },
    setItem: (key, value) => {
      if (failSet) throw new Error("quota exceeded");
      data.set(key, value);
    },
  };
  return {
    storage,
    data,
    setFailGet: (v: boolean) => {
      failGet = v;
    },
    setFailSet: (v: boolean) => {
      failSet = v;
    },
  };
}

describe("M16 uncapped boss lives, ignored legacy saves, and local high scores", () => {
  it("awards exactly one extra life per boss even on duplicate wave:cleared events and allows >3 lives", () => {
    const world = createTestWorld({ startWave: 9, initialLives: 3 });
    const awards: number[] = [];
    world.loop.on("boss:lifeAwarded", ({ waveNumber }) =>
      awards.push(waveNumber),
    );
    world.loop.emit({ type: "wave:cleared", waveNumber: 9, isBossWave: true });
    world.loop.emit({ type: "wave:cleared", waveNumber: 9, isBossWave: true });
    finishBossAftermath(world);
    expect(awards).toEqual([9]);
    expect(world.snapshot.player?.lives).toBe(4);
    expect(world.snapshot.wave?.waveNumber).toBe(10);

    // Losing a life after winning bosses leaves 3 lives and keeps the run active.
    world.loop.emit({ type: "player:hit", source: "enemy" });
    expect(world.render().player?.lives).toBe(3);
    expect(world.snapshot.status).toBe("playing");
  });

  it("cancels a pending boss extra life if the player dies before aftermath completes", () => {
    const world = createTestWorld({ startWave: 9, initialLives: 1 });
    const awards: number[] = [];
    world.loop.on("boss:lifeAwarded", ({ waveNumber }) =>
      awards.push(waveNumber),
    );
    world.loop.emit({ type: "wave:cleared", waveNumber: 9, isBossWave: true });
    world.stepTicks(10);
    world.loop.emit({ type: "player:hit", source: "enemy" });
    world.stepTicks(300);
    expect(world.snapshot.status).toBe("game-over");
    expect(awards).toEqual([]);
  });

  it("validates high scores strictly and ignores invalid or corrupt storage entries", () => {
    for (const valid of [0, 1, 1500, Number.MAX_SAFE_INTEGER]) {
      expect(isValidHighScore(valid)).toBe(true);
    }
    for (const invalid of [
      -1,
      1.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.MAX_SAFE_INTEGER + 1,
      "100",
      null,
      {},
      [],
    ]) {
      expect(isValidHighScore(invalid)).toBe(false);
    }

    for (const raw of [
      "{not json",
      "-50",
      "12.34",
      '"500"',
      '{"score": 500}',
      "null",
    ]) {
      const storage = new HighScoreStorage(
        makeStorage({ [highScoreStorageKey]: raw }).storage,
      );
      expect(storage.load()).toBe(0);
    }
  });

  it("saves strictly higher scores only once per run and retains in-memory best when writes fail", () => {
    const fake = makeStorage();
    const sharedStorage = new HighScoreStorage(fake.storage);

    // First score (1200) -> new record saved.
    const run1 = createTestWorld({
      initialScore: 1200,
      initialHighScore: sharedStorage.load(),
    });
    const unsub1 = sharedStorage.connect(run1.loop);
    let saves = 0;
    run1.loop.on("highScore:save", () => {
      saves += 1;
    });
    run1.loop.emit({ type: "run:ended", outcome: "game-over" });
    run1.loop.emit({ type: "run:ended", outcome: "game-over" });
    unsub1();
    expect(saves).toBe(1);
    expect(run1.render().highScore).toBe(1200);
    expect(run1.snapshot.isNewRecord).toBe(true);
    expect(fake.data.get(highScoreStorageKey)).toBe("1200");

    // Tie (1200) -> preserved without saving or flagging new record.
    const run2 = createTestWorld({
      initialScore: 1200,
      initialHighScore: sharedStorage.load(),
    });
    const unsub2 = sharedStorage.connect(run2.loop);
    let tieSaves = 0;
    run2.loop.on("highScore:save", () => {
      tieSaves += 1;
    });
    run2.loop.emit({ type: "run:ended", outcome: "game-over" });
    unsub2();
    expect(tieSaves).toBe(0);
    expect(run2.render().highScore).toBe(1200);
    expect(run2.snapshot.isNewRecord).toBe(false);

    // Lower score (800) -> preserved.
    const run3 = createTestWorld({
      initialScore: 800,
      initialHighScore: sharedStorage.load(),
    });
    const unsub3 = sharedStorage.connect(run3.loop);
    run3.loop.emit({ type: "run:ended", outcome: "game-over" });
    unsub3();
    expect(run3.render().highScore).toBe(1200);
    expect(run3.snapshot.isNewRecord).toBe(false);

    // Higher score with blocked writes -> retained in memory across next load().
    fake.setFailSet(true);
    const run4 = createTestWorld({
      initialScore: 2500,
      initialHighScore: sharedStorage.load(),
    });
    const unsub4 = sharedStorage.connect(run4.loop);
    run4.loop.emit({ type: "run:ended", outcome: "victory" });
    unsub4();
    expect(run4.render().highScore).toBe(2500);
    expect(run4.snapshot.isNewRecord).toBe(true);
    expect(fake.data.get(highScoreStorageKey)).toBe("1200");
    expect(sharedStorage.load()).toBe(2500);
  });

  it("always starts on title without legacy checkpoint prompts", () => {
    expect(resolveStartConfig(undefined, "")).toEqual({
      startWave: 1,
      initialLives: 3,
      initialScore: 0,
      initialStatus: "title",
    });
    expect(resolveStartConfig("new", "")).toEqual({
      startWave: 1,
      initialLives: 3,
      initialScore: 0,
      initialStatus: "playing",
    });
  });
});
