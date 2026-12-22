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
  EnemySnapshot,
  Events,
  PickupSnapshot,
  PlayerSnapshot,
  ProjectileSnapshot,
  RunStatus,
  WaveSnapshot,
} from "../../src/events/types";
import { CollisionResolver } from "../../src/game/CollisionResolver";
import { GameSession } from "../../src/game/GameSession";
import { RunState } from "../../src/game/RunState";
import { scheduleTicks } from "../../src/game/TickScheduler";
import { UpgradeSystem } from "../../src/game/UpgradeSystem";
import { WaveDirector } from "../../src/game/WaveDirector";

export interface WorldSnapshot {
  player: PlayerSnapshot | undefined;
  enemies: readonly EnemySnapshot[];
  boss: BossSnapshot | undefined;
  pickups: readonly PickupSnapshot[];
  projectiles: readonly ProjectileSnapshot[];
  wave: WaveSnapshot | undefined;
  status: RunStatus;
}

export interface TestWorldOptions {
  readonly schedule?: readonly EnemySpawnSpec[];
  readonly startWave?: number;
  readonly customWave?: WaveDefinition;
  readonly initialLives?: number;
  readonly initialUpgrades?: readonly UpgradeId[];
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
    status: "playing",
  };

  const waveDirector = options.schedule
    ? new WaveDirector(options.schedule)
    : new WaveDirector({
        startWave: options.startWave,
        customWave: options.customWave,
      });

  const disconnect = combineUnsubscribes([
    scheduleTicks(loop),
    waveDirector.connect(loop),
    new UpgradeSystem(options.initialUpgrades).connect(loop),
    new CollisionResolver().connect(loop),
    new RunState({ initialWave: startWave }).connect(loop),
    new Player({
      initialLives: options.initialLives,
      initialUpgrades: options.initialUpgrades,
    }).connect(loop),
    new EnemyFleet().connect(loop),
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
    loop.on("render:run", ({ status }) => {
      snapshot.status = status;
    }),
  ]);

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
