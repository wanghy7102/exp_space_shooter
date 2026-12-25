import Phaser from "phaser";
import { getSectorForWave } from "../config/sectorBounds";
import { CombatAudio } from "../audio/CombatAudio";
import { combineUnsubscribes, EventLoop } from "../events/EventLoop";
import type { Events } from "../events/types";
import { connectDomainWorld } from "../game/createDomainWorld";
import { GameSession } from "../game/GameSession";
import { connectNavigation } from "../input/NavigationAdapter";
import { KeyboardAdapter } from "../input/KeyboardAdapter";
import {
  backdropKeyFor,
  backdropUrlFor,
  preloadBackdrops,
} from "../rendering/Backdrops";
import { GameRenderer } from "../rendering/GameRenderer";
import { connectBattleProbe } from "../rendering/BattleProbe";
import { panoramaConfig } from "../rendering/SectorPanorama";
import { preloadShipSprites } from "../rendering/ShipSprites";
import { HighScoreStorage } from "../storage/HighScoreStorage";
import { HudAdapter } from "../ui/HudAdapter";
import {
  resolveStartConfig,
  type SceneStartData,
  type StartConfig,
} from "./startConfig";

/** Wire domain systems and entities into one isolated EventLoop instance. */
function wireDomain(
  loop: EventLoop<Events>,
  start: StartConfig,
  initialHighScore: number,
  storage: HighScoreStorage,
  launch: boolean,
) {
  return connectDomainWorld(loop, {
    startWave: start.startWave,
    initialStatus: start.initialStatus,
    initialLives: start.initialLives,
    initialScore: start.initialScore,
    initialHighScore,
    initialWeaponLevel: start.initialWeaponLevel,
    launch,
    storageConnector: (eventLoop) => storage.connect(eventLoop),
  });
}

/** Attach combat cues when the shared audio control is available. */
function connectCombatAudio(loop: EventLoop<Events>): () => void {
  const button = document.querySelector<HTMLButtonElement>("#sound-toggle");
  return button ? new CombatAudio().connect(loop, button) : () => undefined;
}

/** Limit gameplay URL fixtures to the browser-test development server. */
function fixtureSearch(): string {
  return import.meta.env.DEV && import.meta.env.MODE === "browser-test"
    ? window.location.search
    : "";
}

/** Schedule at most one scene replacement for a fresh restart or title return. */
function createRestart(scene: Phaser.Scenes.ScenePlugin) {
  let restarting = false;
  return (mode: NonNullable<SceneStartData["mode"]>): void => {
    if (restarting) return;
    restarting = true;
    scene.restart({ mode });
  };
}

/** Wire input, audio, navigation, renderer, and HUD adapters for one scene run. */
function wireAdapters(
  loop: EventLoop<Events>,
  scene: Phaser.Scene,
  backdrop: Phaser.GameObjects.Image,
  storage: HighScoreStorage,
  atTitle: boolean,
  restartWith: (mode: NonNullable<SceneStartData["mode"]>) => void,
) {
  return [
    new KeyboardAdapter().connect(
      loop,
      () => restartWith("new"),
      window,
      atTitle,
    ),
    connectCombatAudio(loop),
    connectNavigation(loop),
    new GameRenderer().connect(loop, scene, (y, progress) => {
      backdrop.setY(y);
      if (import.meta.env.DEV && import.meta.env.MODE === "browser-test") {
        scene.game.canvas.dataset.panoramaY = y.toFixed(2);
        scene.game.canvas.dataset.panoramaProgress = progress.toFixed(4);
      }
    }),
    new HudAdapter().connect(loop, {
      finishRun: (score) => {
        const rank = storage.recordScore(score);
        return { rank, scores: storage.loadLeaderboard() };
      },
      onTitle: () => restartWith("title"),
    }),
    loop.on("run:ended", () => {
      // Focus the playfield so end-screen Enter restarts cleanly with zero buttons.
      document.querySelector<HTMLElement>("#playfield")?.focus();
    }),
  ];
}

/**
 * Wire one fresh campaign simulation, local high-score adapter, renderer,
 * keyboard adapter, and HUD per scene start, disposing subscriptions on shutdown.
 */
export class BattleScene extends Phaser.Scene {
  private session?: GameSession;
  // Retain across scene restarts so blocked-storage sessions keep their in-memory best.
  private readonly highScoreStorage = new HighScoreStorage();

  /** Load the sector backdrops and ship artwork before the campaign scene starts. */
  preload(): void {
    preloadShipSprites(this);
    preloadBackdrops(this);
  }

  /** Build a fresh EventLoop world and register cleanup for scene restart/shutdown. */
  create(data?: SceneStartData): void {
    const loop = new EventLoop<Events>();
    this.session = new GameSession(loop);
    const initialHighScore = this.highScoreStorage.load();
    const start = resolveStartConfig(data?.mode, fixtureSearch());
    const restartWith = createRestart(this.scene);

    const initialSector = getSectorForWave(start.startWave);
    const backdrop = this.addBackdrop(initialSector);
    const disconnect = combineUnsubscribes([
      connectBattleProbe(loop, this.game.canvas),
      this.connectBackdrop(loop, backdrop, initialSector),
      wireDomain(
        loop,
        start,
        initialHighScore,
        this.highScoreStorage,
        data?.mode === "new",
      ),
      ...wireAdapters(
        loop,
        this,
        backdrop,
        this.highScoreStorage,
        start.initialStatus === "title",
        restartWith,
      ),
    ]);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, disconnect);
    this.session.frame(0);
    if (start.initialStatus === "playing") {
      document.querySelector<HTMLElement>("#playfield")?.focus();
    }
  }

  /** Present the 720×960 sector backdrop centered horizontally at its lower crop. */
  private addBackdrop(sector: number): Phaser.GameObjects.Image {
    return this.add
      .image(
        panoramaConfig.backdropOffsetX,
        -panoramaConfig.maxScrollPx,
        backdropKeyFor(sector),
      )
      .setOrigin(0)
      .setDisplaySize(
        panoramaConfig.backdropWidth,
        panoramaConfig.backdropHeight,
      );
  }

  /** Swap canvas and outer-margin backdrops immediately when entering a new sector. */
  private connectBackdrop(
    loop: EventLoop<Events>,
    backdrop: Phaser.GameObjects.Image,
    initialSector: number,
  ): () => void {
    let activeSector = initialSector;
    const setMargin = (sector: number) => {
      document.body.style.backgroundImage = `linear-gradient(#02091c88, #02091ccc), url("${backdropUrlFor(sector)}")`;
    };
    setMargin(initialSector);
    const unsub = loop.on("render:wave", ({ wave }) => {
      if (wave.sector === activeSector) return;
      activeSector = wave.sector;
      const key = backdropKeyFor(wave.sector);
      if (this.textures.exists(key)) {
        backdrop
          .setTexture(key)
          .setDisplaySize(
            panoramaConfig.backdropWidth,
            panoramaConfig.backdropHeight,
          );
      }
      setMargin(wave.sector);
    });
    return () => {
      unsub();
      document.body.style.backgroundImage = "";
    };
  }

  /** Pass elapsed frame milliseconds across the fixed-timestep simulation boundary. */
  update(_time: number, delta: number): void {
    this.session?.frame(delta);
  }
}
