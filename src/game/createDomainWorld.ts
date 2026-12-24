import { Boss } from "../entities/Boss";
import { EnemyFleet } from "../entities/EnemyFleet";
import { PickupPool } from "../entities/PickupPool";
import { Player } from "../entities/Player";
import { ProjectilePool } from "../entities/ProjectilePool";
import { Satellite } from "../entities/Satellite";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { EnemySpawnSpec } from "../config";
import type {
  CheckpointRecord,
  Events,
  RunStatus,
  UpgradeId,
} from "../events/types";
import type { WaveDefinition } from "../config/campaign";
import { CheckpointSystem } from "./CheckpointSystem";
import { CollisionResolver } from "./CollisionResolver";
import { RunState } from "./RunState";
import { ScoringSystem } from "./ScoringSystem";
import { scheduleTicks } from "./TickScheduler";
import { UpgradeSystem } from "./UpgradeSystem";
import { WaveDirector } from "./WaveDirector";

export interface DomainWorldOptions {
  readonly startWave: number;
  readonly initialStatus: RunStatus;
  readonly initialLives: number;
  readonly initialScore: number;
  readonly initialUpgrades: readonly UpgradeId[];
  readonly initialWeaponLevel?: number;
  readonly initialCheckpoint: CheckpointRecord | null;
  readonly initialStorageError: string | null;
  readonly launch?: boolean;
  readonly schedule?: readonly EnemySpawnSpec[];
  readonly customWave?: WaveDefinition;
  readonly storageConnector?: (loop: EventLoop<Events>) => Unsubscribe;
}

/** Connect simulation entities (player, enemies, bosses, hazards, pickups, projectiles). */
function connectEntities(
  loop: EventLoop<Events>,
  options: DomainWorldOptions,
): Unsubscribe[] {
  return [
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
  ];
}

/**
 * Connect all headless domain systems and entities into one EventLoop instance.
 * Shared by `BattleScene` and `createTestWorld` so execution order stays identical.
 */
export function connectDomainWorld(
  loop: EventLoop<Events>,
  options: DomainWorldOptions,
): Unsubscribe {
  const waveDirector = options.schedule
    ? new WaveDirector(options.schedule)
    : new WaveDirector({
        startWave: options.startWave,
        customWave: options.customWave,
      });

  const systems: Unsubscribe[] = [
    scheduleTicks(
      loop,
      options.initialStatus === "playing",
      Boolean(options.launch),
    ),
    waveDirector.connect(loop),
    new ScoringSystem({
      initialScore: options.initialScore,
      initialLives: options.initialLives,
    }).connect(loop),
    new UpgradeSystem(
      options.initialUpgrades,
      options.initialWeaponLevel,
    ).connect(loop),
    new CheckpointSystem(
      options.initialCheckpoint,
      options.initialStorageError,
    ).connect(loop),
    ...(options.storageConnector ? [options.storageConnector(loop)] : []),
    new CollisionResolver().connect(loop),
    new RunState({
      initialWave: options.startWave,
      initialStatus: options.initialStatus,
    }).connect(loop),
  ];

  return combineUnsubscribes([...systems, ...connectEntities(loop, options)]);
}
