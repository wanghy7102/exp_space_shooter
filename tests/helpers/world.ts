import type { EnemySpawnSpec } from "../../src/config";
import { EnemyFleet } from "../../src/entities/EnemyFleet";
import { Player } from "../../src/entities/Player";
import { ProjectilePool } from "../../src/entities/ProjectilePool";
import {
  combineUnsubscribes,
  EventLoop,
  type Unsubscribe,
} from "../../src/events/EventLoop";
import type {
  EnemySnapshot,
  Events,
  PlayerSnapshot,
  ProjectileSnapshot,
  RunStatus,
  WaveSnapshot,
} from "../../src/events/types";
import { CollisionResolver } from "../../src/game/CollisionResolver";
import { GameSession } from "../../src/game/GameSession";
import { RunState } from "../../src/game/RunState";
import { scheduleTicks } from "../../src/game/TickScheduler";
import { WaveDirector } from "../../src/game/WaveDirector";

export interface WorldSnapshot {
  player: PlayerSnapshot | undefined;
  enemies: readonly EnemySnapshot[];
  projectiles: readonly ProjectileSnapshot[];
  wave: WaveSnapshot | undefined;
  status: RunStatus;
}

export interface TestWorld {
  readonly loop: EventLoop<Events>;
  readonly session: GameSession;
  readonly snapshot: WorldSnapshot;
  readonly disconnect: Unsubscribe;
  stepTicks(count: number): void;
  render(): WorldSnapshot;
}

/** Build a headless M1 simulation world wired exactly like BattleScene. */
export function createTestWorld(
  schedule?: readonly EnemySpawnSpec[],
): TestWorld {
  const loop = new EventLoop<Events>();
  const session = new GameSession(loop);
  const snapshot: WorldSnapshot = {
    player: undefined,
    enemies: [],
    projectiles: [],
    wave: undefined,
    status: "playing",
  };

  const disconnect = combineUnsubscribes([
    scheduleTicks(loop),
    new WaveDirector(schedule).connect(loop),
    new CollisionResolver().connect(loop),
    new RunState().connect(loop),
    new Player().connect(loop),
    new EnemyFleet().connect(loop),
    new ProjectilePool().connect(loop),
    loop.on("render:player", ({ player }) => {
      snapshot.player = player;
    }),
    loop.on("render:enemies", ({ enemies }) => {
      snapshot.enemies = enemies;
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
