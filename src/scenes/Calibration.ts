import Phaser from "phaser";
import { Marker } from "../entities/Marker";
import { combineUnsubscribes, EventLoop } from "../events/EventLoop";
import type { Events } from "../events/types";
import { GameSession } from "../game/GameSession";
import { scheduleTicks } from "../game/TickScheduler";
import { GameRenderer } from "../rendering/GameRenderer";

export class Calibration extends Phaser.Scene {
  private session?: GameSession;
  /** Create a fresh world per scene start and unsubscribe on shutdown. */
  create() {
    const loop = new EventLoop<Events>();
    this.session = new GameSession(loop);
    const disconnect = combineUnsubscribes([
      scheduleTicks(loop),
      new Marker().connect(loop),
      new GameRenderer().connect(loop, this.add.graphics()),
    ]);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, disconnect);
  }
  /** Pass elapsed milliseconds across the simulation boundary. */
  update(_time: number, delta: number) {
    this.session?.frame(delta);
  }
}
