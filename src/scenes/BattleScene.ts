import Phaser from "phaser";
import { viewport } from "../config";
import { campaignConfig } from "../config/campaign";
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
import { preloadShipSprites } from "../rendering/ShipSprites";
import {
  CheckpointStorage,
  type CheckpointLoadResult,
} from "../storage/CheckpointStorage";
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
  loadResult: CheckpointLoadResult,
  storage: CheckpointStorage,
  launch: boolean,
) {
  return connectDomainWorld(loop, {
    startWave: start.startWave,
    initialStatus: start.initialStatus,
    initialLives: start.initialLives,
    initialScore: start.initialScore,
    initialUpgrades: start.initialUpgrades,
    initialWeaponLevel: start.initialWeaponLevel,
    initialCheckpoint: loadResult.checkpoint,
    initialStorageError: loadResult.error,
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

/** Confirm before resetting a multi-wave run or replacing an unfinished checkpoint. */
function confirmNewCampaign(
  storage: CheckpointStorage,
  confirmWaveReset: boolean,
): boolean {
  const checkpoint = storage.load().checkpoint;
  if (checkpoint && !checkpoint.campaignCompleted) {
    return window.confirm(
      "Start a new campaign? Defeating its first boss will replace your saved checkpoint.",
    );
  }
  if (confirmWaveReset) {
    return window.confirm(
      "Restart the campaign? Your current run progress and score will be lost.",
    );
  }
  return true;
}

/** Schedule at most one scene replacement and protect active runs and unfinished saves. */
function createRestart(
  scene: Phaser.Scenes.ScenePlugin,
  storage: CheckpointStorage,
  shouldConfirmWaveReset: () => boolean,
) {
  let restarting = false;
  return (mode: NonNullable<SceneStartData["mode"]>): void => {
    if (
      restarting ||
      (mode === "new" && !confirmNewCampaign(storage, shouldConfirmWaveReset()))
    ) {
      return;
    }
    restarting = true;
    scene.restart({ mode });
  };
}

/** Track current wave and status so Restart Wave 1 confirms on multi-wave runs. */
function trackWaveResetState(loop: EventLoop<Events>, start: StartConfig) {
  let latestWave = start.startWave;
  let latestStatus = start.initialStatus;
  const unsub = combineUnsubscribes([
    loop.on("render:wave", ({ wave }) => {
      latestWave = wave.waveNumber;
    }),
    loop.on("render:run", ({ status }) => {
      latestStatus = status;
    }),
  ]);
  const shouldConfirmWaveReset = (): boolean =>
    latestWave > 1 && latestStatus === "playing";
  return { unsub, shouldConfirmWaveReset };
}

/** Wire input, audio, navigation, renderer, and HUD adapters for one scene run. */
function wireAdapters(
  loop: EventLoop<Events>,
  scene: Phaser.Scene,
  start: StartConfig,
  restartWith: (mode: NonNullable<SceneStartData["mode"]>) => void,
) {
  return [
    new KeyboardAdapter().connect(
      loop,
      () => restartWith("new"),
      window,
      start.initialStatus !== "playing",
    ),
    connectCombatAudio(loop),
    connectNavigation(loop),
    new GameRenderer().connect(loop, scene),
    new HudAdapter().connect(loop, {
      onRetry: () => restartWith("new"),
      onContinue: () => restartWith("continue"),
      onTitle: () => restartWith("title"),
    }),
  ];
}

/**
 * Wire one fresh campaign simulation, storage adapter, renderer, keyboard
 * adapter, and HUD per scene start, disposing every subscription on shutdown.
 */
export class BattleScene extends Phaser.Scene {
  private session?: GameSession;

  /** Load the sector backdrops and ship artwork before the campaign scene starts. */
  preload(): void {
    preloadShipSprites(this);
    preloadBackdrops(this);
  }

  /** Build a fresh EventLoop world and register cleanup for scene restart/shutdown. */
  create(data?: SceneStartData): void {
    const loop = new EventLoop<Events>();
    this.session = new GameSession(loop);
    const storage = new CheckpointStorage();
    const loadResult = storage.load();
    const start = resolveStartConfig(
      data?.mode,
      loadResult.checkpoint,
      fixtureSearch(),
    );
    const resetState = trackWaveResetState(loop, start);
    const restartWith = createRestart(
      this.scene,
      storage,
      resetState.shouldConfirmWaveReset,
    );

    const initialSector = Math.ceil(
      start.startWave / campaignConfig.bossInterval,
    );
    const backdrop = this.addBackdrop(initialSector);
    const disconnect = combineUnsubscribes([
      connectBattleProbe(loop, this.game.canvas),
      this.connectBackdrop(loop, backdrop, initialSector),
      wireDomain(loop, start, loadResult, storage, data?.mode === "new"),
      resetState.unsub,
      ...wireAdapters(loop, this, start, restartWith),
    ]);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, disconnect);
    this.session.frame(0);
    if (start.initialStatus === "playing") {
      document.querySelector<HTMLElement>("#playfield")?.focus();
    }
  }

  /** Scale the active sector art to the logical playfield. */
  private addBackdrop(sector: number): Phaser.GameObjects.Image {
    return this.add
      .image(0, 0, backdropKeyFor(sector))
      .setOrigin(0)
      .setDisplaySize(viewport.width, viewport.height);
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
          .setDisplaySize(viewport.width, viewport.height);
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
