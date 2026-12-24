import { Satellite } from "../../src/entities/Satellite";
import type { EnemySpawnSpec } from "../../src/config";
import type { UpgradeId, WaveDefinition } from "../../src/config/campaign";
import { Boss } from "../../src/entities/Boss";
import { EnemyFleet } from "../../src/entities/EnemyFleet";
import { PickupPool } from "../../src/entities/PickupPool";
import { Player } from "../../src/entities/Player";
import { ProjectilePool } from "../../src/entities/ProjectilePool";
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
import { CheckpointSystem } from "../../src/game/CheckpointSystem";
import { CollisionResolver } from "../../src/game/CollisionResolver";
import { GameSession } from "../../src/game/GameSession";
import { RunState } from "../../src/game/RunState";
import { ScoringSystem } from "../../src/game/ScoringSystem";
import { scheduleTicks } from "../../src/game/TickScheduler";
import { UpgradeSystem } from "../../src/game/UpgradeSystem";
import { WaveDirector } from "../../src/game/WaveDirector";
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

  const waveDirector = options.schedule
    ? new WaveDirector(options.schedule)
    : new WaveDirector({
        startWave: options.startWave,
        customWave: options.customWave,
      });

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
    scheduleTicks(loop),
    waveDirector.connect(loop),
    new ScoringSystem({
      initialScore: options.initialScore,
      initialLives: options.initialLives,
    }).connect(loop),
    new UpgradeSystem(
      options.initialUpgrades,
      options.initialWeaponLevel,
    ).connect(loop),
    new CheckpointSystem(seedCheckpoint, loadResult?.error ?? null).connect(
      loop,
    ),
    new CollisionResolver().connect(loop),
    new RunState({ initialWave: startWave }).connect(loop),
    new Player({
      initialLives: options.initialLives,
      initialUpgrades: options.initialUpgrades,
      initialWeaponLevel: options.initialWeaponLevel,
    }).connect(loop),
    new EnemyFleet().connect(loop),
    new Satellite().connect(loop),
    new Boss().connect(loop),
    new PickupPool().connect(loop),
    new ProjectilePool().connect(loop),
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
  if (storage) subscriptions.push(storage.connect(loop));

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
