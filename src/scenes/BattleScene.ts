import Phaser from "phaser";
import { EnemyFleet } from "../entities/EnemyFleet";
import { Player } from "../entities/Player";
import { ProjectilePool } from "../entities/ProjectilePool";
import { combineUnsubscribes, EventLoop } from "../events/EventLoop";
import type { Events } from "../events/types";
import { CollisionResolver } from "../game/CollisionResolver";
import { GameSession } from "../game/GameSession";
import { RunState } from "../game/RunState";
import { scheduleTicks } from "../game/TickScheduler";
import { WaveDirector } from "../game/WaveDirector";
import { KeyboardAdapter } from "../input/KeyboardAdapter";
import { GameRenderer } from "../rendering/GameRenderer";
import { HudAdapter } from "../ui/HudAdapter";

/**
 * Wire one fresh M1 Wave 1 simulation, renderer, keyboard adapter, and HUD
 * per scene start, disposing every subscription cleanly on shutdown.
 */
export class BattleScene extends Phaser.Scene {
  private session?: GameSession;

  /** Build a fresh EventLoop world and register cleanup for scene restart/shutdown. */
  create(): void {
    const loop = new EventLoop<Events>();
    this.session = new GameSession(loop);
    let restarting = false;

    const restartRun = (): void => {
      if (restarting) return;
      restarting = true;
      this.scene.restart();
    };

    const disconnect = combineUnsubscribes([
      scheduleTicks(loop),
      new WaveDirector().connect(loop),
      new CollisionResolver().connect(loop),
      new RunState().connect(loop),
      new Player().connect(loop),
      new EnemyFleet().connect(loop),
      new ProjectilePool().connect(loop),
      new KeyboardAdapter().connect(loop, restartRun),
      new GameRenderer().connect(loop, this.add.graphics()),
      new HudAdapter().connect(loop, restartRun),
    ]);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, disconnect);
    this.session.frame(0);
  }

  /** Pass elapsed frame milliseconds across the fixed-timestep simulation boundary. */
  update(_time: number, delta: number): void {
    this.session?.frame(delta);
  }
}
