import { describe, expect, it } from "vitest";
import {
  HighScoreStorage,
  highScoreStorageKey,
  leaderboardStorageKey,
  type StorageLike,
} from "../../src/storage/HighScoreStorage";

/** Share a fake browser store between fresh application instances. */
function backend(initial: Record<string, string> = {}): StorageLike {
  const records = new Map(Object.entries(initial));
  return {
    getItem: (key) => records.get(key) ?? null,
    setItem: (key, value) => {
      records.set(key, value);
    },
  };
}

describe("local top ten", () => {
  it("migrates the historical best, preserves genuine ties and returns the new rank", () => {
    const db = backend({ [highScoreStorageKey]: "125" });
    const game = new HighScoreStorage(db);
    expect(game.loadLeaderboard()).toEqual([125]);
    expect(game.recordScore(125)).toBe(2);
    expect(game.recordScore(170)).toBe(1);
    expect(game.recordScore(140)).toBe(2);
    const restarted = new HighScoreStorage(db);
    expect(restarted.load()).toBe(170);
    expect(restarted.loadLeaderboard()).toEqual([170, 140, 125, 125]);
  });
  it("keeps the highest ten finished runs and excludes a tie at the cutoff", () => {
    const db = backend();
    const game = new HighScoreStorage(db);
    for (let score = 0; score < 12; score++)
      expect(game.recordScore(score)).toBe(1);
    expect(game.recordScore(2)).toBeNull();
    expect(game.recordScore(1)).toBeNull();
    expect(new HighScoreStorage(db).loadLeaderboard()).toEqual([
      11, 10, 9, 8, 7, 6, 5, 4, 3, 2,
    ]);
  });
  it("validates reads and ignores invalid new scores", () => {
    const game = new HighScoreStorage(
      backend({ [leaderboardStorageKey]: '[1,null,12,2.5,"51",-1,0,{}]' }),
    );
    expect(game.load()).toBe(12);
    for (const invalid of [-1, NaN, Infinity, 1.5, Number.MAX_SAFE_INTEGER + 1])
      expect(game.recordScore(invalid)).toBeNull();
    expect(game.loadLeaderboard()).toEqual([12, 1, 0]);
    for (const raw of ["{", "{}", "null"]) {
      expect(
        new HighScoreStorage(
          backend({ [leaderboardStorageKey]: raw }),
        ).loadLeaderboard(),
      ).toEqual([]);
    }
  });
  it("retains the session board despite denied reads and writes", () => {
    const denied = () => {
      throw new Error("denied");
    };
    const game = new HighScoreStorage({ getItem: denied, setItem: denied });
    game.recordScore(50);
    game.recordScore(80);
    expect(game.load()).toBe(80);
    expect(game.loadLeaderboard()).toEqual([80, 50]);
  });
});

it("retains newer scores from another open tab", () => {
  const db = backend();
  const first = new HighScoreStorage(db),
    second = new HighScoreStorage(db);
  second.load();
  first.recordScore(610);
  second.recordScore(300);
  expect(second.loadLeaderboard()).toEqual([610, 300]);
});
