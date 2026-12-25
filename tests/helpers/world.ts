import type { EnemySpawnSpec } from "../../src/config";
import type { WaveDefinition } from "../../src/config/campaign";
import {
  combineUnsubscribes,
  EventLoop,
  type Unsubscribe,
} from "../../src/events/EventLoop";
import type {
  BossSnapshot,
  EnemySnapshot,
  Events,
  PickupSnapshot,
  PlayerSnapshot,
  ProjectileSnapshot,
  RunStatus,
  ScoreSnapshot,
  WaveSnapshot,
} from "../../src/events/types";
import { connectDomainWorld } from "../../src/game/createDomainWorld";
import { GameSession } from "../../src/game/GameSession";
import {
  HighScoreStorage,
  type StorageLike,
} from "../../src/storage/HighScoreStorage";

export interface WorldSnapshot {
  player: PlayerSnapshot | undefined;
  enemies: readonly EnemySnapshot[];
  boss: BossSnapshot | undefined;
  pickups: readonly PickupSnapshot[];
  projectiles: readonly ProjectileSnapshot[];
  wave: WaveSnapshot | undefined;
  score: ScoreSnapshot | undefined;
  highScore: number;
  isNewRecord: boolean;
  status: RunStatus;
}

export interface TestWorldOptions {
  readonly schedule?: readonly EnemySpawnSpec[];
  readonly startWave?: number;
  readonly customWave?: WaveDefinition;
  readonly initialLives?: number;
  readonly initialScore?: number;
  readonly initialHighScore?: number;
  readonly initialWeaponLevel?: number;
  readonly storage?: StorageLike | null;
}

export interface TestWorld {
  readonly loop: EventLoop<Events>;
  readonly session: GameSession;
  readonly snapshot: WorldSnapshot;
  readonly disconnect: Unsubscribe;
  stepTicks(count: number): void;
  render(): WorldSnapshot;
}

/** Build a headless simulation world wired identically to BattleScene. */
export function createTestWorld(
  config?: readonly EnemySpawnSpec[] | TestWorldOptions,
): TestWorld {
  const options: TestWorldOptions = Array.isArray(config)
    ? { schedule: config }
    : ((config as TestWorldOptions | undefined) ?? {});
  const startWave = options.customWave?.waveNumber ?? options.startWave ?? 1;
  const loop = new EventLoop<Events>();
  const session = new GameSession(loop);
  const snapshot: WorldSnapshot = {
    player: undefined,
    enemies: [],
    boss: undefined,
    pickups: [],
    projectiles: [],
    wave: undefined,
    score: undefined,
    highScore: 0,
    isNewRecord: false,
    status: "playing",
  };

  const storage =
    options.storage !== undefined
      ? new HighScoreStorage(options.storage)
      : undefined;
  const initialHighScore = options.initialHighScore ?? storage?.load() ?? 0;
  snapshot.highScore = initialHighScore;

  const subscriptions: Unsubscribe[] = [
    connectDomainWorld(loop, {
      startWave,
      initialStatus: "playing",
      initialLives: options.initialLives ?? 3,
      initialScore: options.initialScore ?? 0,
      initialHighScore,
      initialWeaponLevel: options.initialWeaponLevel,
      schedule: options.schedule,
      customWave: options.customWave,
      storageConnector: storage
        ? (eventLoop) => storage.connect(eventLoop)
        : undefined,
    }),
    loop.on("render:player", ({ player }) => {
      snapshot.player = player;
    }),
    loop.on("render:enemies", ({ enemies }) => {
      snapshot.enemies = enemies;
    }),
    loop.on("render:boss", ({ boss }) => {
      snapshot.boss = boss;
    }),
    loop.on("render:pickups", ({ pickups }) => {
      snapshot.pickups = pickups;
    }),
    loop.on("render:projectiles", ({ projectiles }) => {
      snapshot.projectiles = projectiles;
    }),
    loop.on("render:wave", ({ wave }) => {
      snapshot.wave = wave;
    }),
    loop.on("render:score", ({ score }) => {
      snapshot.score = score;
    }),
    loop.on("render:highScore", ({ highScore, isNewRecord }) => {
      snapshot.highScore = highScore;
      snapshot.isNewRecord = isNewRecord;
    }),
    loop.on("render:run", ({ status }) => {
      snapshot.status = status;
    }),
  ];

  const disconnect = combineUnsubscribes(subscriptions);
  const render = (): WorldSnapshot => {
    loop.emitPhases({ type: "render" }, { type: "present" });
    return snapshot;
  };
  const stepTicks = (count: number): void => {
    for (let i = 0; i < count; i++) {
      loop.emit({ type: "advance" });
    }
    render();
  };

  render();
  return { loop, session, snapshot, disconnect, stepTicks, render };
}

/** Step through the boss destruction sequence until automatic life award completes. */
export function finishBossAftermath(
  world: ReturnType<typeof createTestWorld>,
  maxTicks = 240,
): void {
  world.render();
  for (let i = 0; i < maxTicks && world.snapshot.status === "destroying"; i++) {
    world.stepTicks(1);
  }
}
