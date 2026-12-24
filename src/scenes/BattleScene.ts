import { Satellite } from "../entities/Satellite";
import Phaser from "phaser";
import { viewport } from "../config";
import { CombatAudio } from "../audio/CombatAudio";
import { Boss } from "../entities/Boss";
import { EnemyFleet } from "../entities/EnemyFleet";
import { PickupPool } from "../entities/PickupPool";
import { Player } from "../entities/Player";
import { ProjectilePool } from "../entities/ProjectilePool";
import { combineUnsubscribes, EventLoop } from "../events/EventLoop";
import type { Events } from "../events/types";
import { CheckpointSystem } from "../game/CheckpointSystem";
import { CollisionResolver } from "../game/CollisionResolver";
import { GameSession } from "../game/GameSession";
import { RunState } from "../game/RunState";
import { ScoringSystem } from "../game/ScoringSystem";
import { scheduleTicks } from "../game/TickScheduler";
import { UpgradeSystem } from "../game/UpgradeSystem";
import { WaveDirector } from "../game/WaveDirector";
import { connectNavigation } from "../input/NavigationAdapter";
import { KeyboardAdapter } from "../input/KeyboardAdapter";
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
) {
  return [
    scheduleTicks(loop, start.initialStatus === "playing"),
    new WaveDirector({ startWave: start.startWave }).connect(loop),
    new ScoringSystem({
      initialScore: start.initialScore,
      initialLives: start.initialLives,
    }).connect(loop),
    new UpgradeSystem(start.initialUpgrades, start.initialWeaponLevel).connect(
      loop,
    ),
    new CheckpointSystem(loadResult.checkpoint, loadResult.error).connect(loop),
    storage.connect(loop),
    new CollisionResolver().connect(loop),
    new RunState({
      initialWave: start.startWave,
      initialStatus: start.initialStatus,
    }).connect(loop),
    new Player({
      initialLives: start.initialLives,
      initialUpgrades: start.initialUpgrades,
      initialWeaponLevel: start.initialWeaponLevel,
    }).connect(loop),
    new EnemyFleet().connect(loop),
    new Satellite().connect(loop),
    new Boss().connect(loop),
    new PickupPool().connect(loop),
    new ProjectilePool().connect(loop),
  ];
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
    latestStatus === "wave-clear" ||
    (latestWave > 1 && latestStatus === "playing");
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
      onNextWave: () => loop.emit({ type: "campaign:nextWave" }),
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

  /** Load the backdrop and ship artwork before the campaign scene starts. */
  preload(): void {
    preloadShipSprites(this);
    this.load.image(
      "deep-space",
      new URL("../rendering/deep-space.jpg", import.meta.url).href,
    );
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

    this.addBackdrop();
    const disconnect = combineUnsubscribes([
      connectBattleProbe(loop, this.game.canvas),
      ...wireDomain(loop, start, loadResult, storage),
      resetState.unsub,
      ...wireAdapters(loop, this, start, restartWith),
    ]);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, disconnect);
    this.session.frame(0);
    if (start.initialStatus === "playing") {
      document.querySelector<HTMLElement>("#playfield")?.focus();
    }
  }

  /** Scale the static art to the logical playfield. */
  private addBackdrop(): void {
    this.add
      .image(0, 0, "deep-space")
      .setOrigin(0)
      .setDisplaySize(viewport.width, viewport.height);
  }

  /** Pass elapsed frame milliseconds across the fixed-timestep simulation boundary. */
  update(_time: number, delta: number): void {
    this.session?.frame(delta);
  }
}
