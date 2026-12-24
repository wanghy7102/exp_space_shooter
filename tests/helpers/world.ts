import type { EnemySpawnSpec } from "../../src/config";
import type { UpgradeId, WaveDefinition } from "../../src/config/campaign";
import {
  combineUnsubscribes,
  EventLoop,
  type Unsubscribe,
} from "../../src/events/EventLoop";
import type {
  BossSnapshot,
  CheckpointRecord,
  CheckpointSnapshot,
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
  CheckpointStorage,
  type StorageLike,
} from "../../src/storage/CheckpointStorage";

export interface WorldSnapshot {
  player: PlayerSnapshot | undefined;
  enemies: readonly EnemySnapshot[];
  boss: BossSnapshot | undefined;
  pickups: readonly PickupSnapshot[];
  projectiles: readonly ProjectileSnapshot[];
  wave: WaveSnapshot | undefined;
  score: ScoreSnapshot | undefined;
  checkpoint: CheckpointSnapshot | undefined;
  status: RunStatus;
}

export interface TestWorldOptions {
  readonly schedule?: readonly EnemySpawnSpec[];
  readonly startWave?: number;
  readonly customWave?: WaveDefinition;
  readonly initialLives?: number;
  readonly initialScore?: number;
  readonly initialWeaponLevel?: number;
  readonly initialUpgrades?: readonly UpgradeId[];
  readonly initialCheckpoint?: CheckpointRecord | null;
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
    checkpoint: undefined,
    status: "playing",
  };

  const storage =
    options.storage !== undefined
      ? new CheckpointStorage(options.storage)
      : undefined;
  const loadResult = storage ? storage.load() : undefined;
  const seedCheckpoint =
    options.initialCheckpoint !== undefined
      ? options.initialCheckpoint
      : (loadResult?.checkpoint ?? null);

  const subscriptions: Unsubscribe[] = [
    connectDomainWorld(loop, {
      startWave,
      initialStatus: "playing",
      initialLives: options.initialLives ?? 3,
      initialScore: options.initialScore ?? 0,
      initialUpgrades: options.initialUpgrades ?? [],
      initialWeaponLevel: options.initialWeaponLevel,
      initialCheckpoint: seedCheckpoint,
      initialStorageError: loadResult?.error ?? null,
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
    loop.on("render:checkpoint", ({ checkpoint }) => {
      snapshot.checkpoint = checkpoint;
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

/** Fly into the original campaign's corresponding module after the quiet interval. */
export function collectReward(
  world: ReturnType<typeof createTestWorld>,
  wave: number,
) {
  world.stepTicks(120);
  if (wave === 30) return;
  if (world.snapshot.status !== "choosing")
    throw Error("Missing reward selection");
  const direction = wave === 10 ? 1 : wave === 20 ? 0 : -1;
  world.loop.emit({ type: "input:move", x: direction, y: 0 });
  const start = world.snapshot.player?.x ?? 240;
  for (
    let i = 0;
    direction &&
    i < 40 &&
    Math.abs((world.snapshot.player?.x ?? start) - start) < 142;
    i++
  )
    world.stepTicks(1);
  world.loop.emit({ type: "input:move", x: 0, y: -1 });
  for (let i = 0; i < 60 && world.snapshot.status === "choosing"; i++)
    world.stepTicks(1);
}
