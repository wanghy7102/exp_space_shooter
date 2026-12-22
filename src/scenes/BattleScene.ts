import Phaser from "phaser";
import { playerConfig } from "../config";
import {
  campaignConfig,
  upgradeCatalog,
  type UpgradeId,
} from "../config/campaign";
import { Boss } from "../entities/Boss";
import { EnemyFleet } from "../entities/EnemyFleet";
import { PickupPool } from "../entities/PickupPool";
import { Player } from "../entities/Player";
import { ProjectilePool } from "../entities/ProjectilePool";
import { combineUnsubscribes, EventLoop } from "../events/EventLoop";
import type { Events } from "../events/types";
import { CollisionResolver } from "../game/CollisionResolver";
import { GameSession } from "../game/GameSession";
import { RunState } from "../game/RunState";
import { scheduleTicks } from "../game/TickScheduler";
import { UpgradeSystem } from "../game/UpgradeSystem";
import { WaveDirector } from "../game/WaveDirector";
import { KeyboardAdapter } from "../input/KeyboardAdapter";
import { GameRenderer } from "../rendering/GameRenderer";
import { HudAdapter } from "../ui/HudAdapter";

interface FixtureParams {
  readonly startWave: number;
  readonly initialLives: number;
  readonly initialUpgrades: readonly UpgradeId[];
}

/** Parse optional URL query fixture parameters for deterministic browser testing. */
function readFixtureParams(): FixtureParams {
  const params = new URLSearchParams(window.location.search);
  const rawWave = Number(params.get("wave"));
  const startWave =
    Number.isInteger(rawWave) &&
    rawWave >= 1 &&
    rawWave <= campaignConfig.totalWaves
      ? rawWave
      : 1;
  const rawLives = Number(params.get("lives"));
  const initialLives =
    Number.isInteger(rawLives) && rawLives >= 1 && rawLives <= 3
      ? rawLives
      : playerConfig.initialLives;
  const rawUpgrades = Number(params.get("upgrades"));
  const upgradeCount =
    Number.isInteger(rawUpgrades) && rawUpgrades > 0
      ? Math.min(rawUpgrades, upgradeCatalog.length)
      : 0;
  return {
    startWave,
    initialLives,
    initialUpgrades: upgradeCatalog.slice(0, upgradeCount).map((u) => u.id),
  };
}

/**
 * Wire one fresh campaign simulation, renderer, keyboard adapter, and HUD per
 * scene start, disposing every subscription cleanly on shutdown.
 */
export class BattleScene extends Phaser.Scene {
  private session?: GameSession;

  /** Build a fresh EventLoop world and register cleanup for scene restart/shutdown. */
  create(): void {
    const loop = new EventLoop<Events>();
    this.session = new GameSession(loop);
    const fixture = readFixtureParams();
    let restarting = false;

    const restartRun = (): void => {
      if (restarting) return;
      restarting = true;
      this.scene.restart();
    };
    const nextWave = (): void => {
      loop.emit({ type: "campaign:nextWave" });
    };

    const disconnect = combineUnsubscribes([
      scheduleTicks(loop),
      new WaveDirector({ startWave: fixture.startWave }).connect(loop),
      new UpgradeSystem(fixture.initialUpgrades).connect(loop),
      new CollisionResolver().connect(loop),
      new RunState({ initialWave: fixture.startWave }).connect(loop),
      new Player({
        initialLives: fixture.initialLives,
        initialUpgrades: fixture.initialUpgrades,
      }).connect(loop),
      new EnemyFleet().connect(loop),
      new Boss().connect(loop),
      new PickupPool().connect(loop),
      new ProjectilePool().connect(loop),
      new KeyboardAdapter().connect(loop, restartRun),
      new GameRenderer().connect(loop, this.add.graphics()),
      new HudAdapter().connect(loop, {
        onRetry: restartRun,
        onNextWave: nextWave,
      }),
    ]);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, disconnect);
    this.session.frame(0);
  }

  /** Pass elapsed frame milliseconds across the fixed-timestep simulation boundary. */
  update(_time: number, delta: number): void {
    this.session?.frame(delta);
  }
}
