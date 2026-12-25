import {
  formationConfig,
  playerConfig,
  satelliteConfig,
  viewport,
  enemyConfig,
  type EnemySpawnSpec,
} from "../config";
import {
  campaignConfig,
  getWaveDefinition,
  type BossWaveSpec,
  type WaveDefinition,
} from "../config/campaign";
import { clampSectorNumber, getSectorTheme } from "../config/sectorThemes";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events } from "../events/types";
import { isLowerFlank } from "../utils/flightPaths";
import {
  approveFlankEntry,
  buildBossEscortSpecs,
  type DeferredSpawn,
} from "../utils/waveSpawns";

export interface WaveDirectorOptions {
  readonly startWave?: number;
  readonly customWave?: WaveDefinition;
}

/**
 * Spawn scheduled enemies and bosses for the current campaign wave and emit
 * `wave:cleared` strictly once after all spawns and boss objectives resolve.
 */
export class WaveDirector {
  private waveNumber = 1;
  private sector = 1;
  private schedule: readonly EnemySpawnSpec[] = [];
  private bossSpec: BossWaveSpec | null = null;
  private bossSpawned = false;
  private bossDefeated = false;
  private elapsedTicks = 0;
  private nextSpawnIndex = 0;
  private nextEnemyId = 1;
  private playerX: number = playerConfig.startX;
  private playerY: number = playerConfig.startY;
  private readonly deferredSpawns: DeferredSpawn[] = [];
  private readonly activeEnemyIds = new Set<number>();
  private readonly bossEscortIds = new Set<number>();
  private resolvedCount = 0;
  private waveCleared = false;

  /**
   * Create a wave director from either a tick-sorted enemy schedule array (M1
   * unit test shorthand) or campaign wave options.
   */
  constructor(config?: readonly EnemySpawnSpec[] | WaveDirectorOptions) {
    if (Array.isArray(config)) {
      this.loadCustomWave({
        waveNumber: 1,
        sector: 1,
        enemies: config,
        boss: null,
      });
      return;
    }
    const options = config as WaveDirectorOptions | undefined;
    if (options?.customWave) {
      this.loadCustomWave(options.customWave);
      return;
    }
    this.loadWave(options?.startWave ?? 1);
  }

  /** Subscribe to wave transitions, player tracking, spawn, resolution, and render phases. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("wave:start", ({ waveNumber }) => this.loadWave(waveNumber)),
      loop.on("player:position", ({ x, y }) => {
        this.playerX = x;
        this.playerY = y;
      }),
      loop.on("spawn", () => this.spawnDue(loop)),
      loop.on("enemy:killed", ({ enemyId, isBoss }) => {
        if (!isBoss) this.markResolved(enemyId);
      }),
      loop.on("enemy:escaped", ({ enemyId }) => this.markResolved(enemyId)),
      loop.on("boss:escortRequest", (event) =>
        this.spawnBossEscorts(loop, event),
      ),
      loop.on("boss:defeated", () => this.markBossDefeated()),
      loop.on("evaluateOutcome", () => this.checkWaveClear(loop)),
      loop.on("render", () => this.emitSnapshot(loop)),
    ]);
  }

  /** Load a campaign wave definition by wave number and reset per-wave counters. */
  private loadWave(waveNumber: number): void {
    this.loadCustomWave(getWaveDefinition(waveNumber));
  }

  /** Reset wave tracking state for the supplied wave definition. */
  private loadCustomWave(wave: WaveDefinition): void {
    this.waveNumber = wave.waveNumber;
    this.sector = wave.sector;
    this.schedule = wave.enemies;
    this.bossSpec = wave.boss;
    this.bossSpawned = false;
    this.bossDefeated = false;
    this.elapsedTicks = 0;
    this.nextSpawnIndex = 0;
    this.deferredSpawns.length = 0;
    this.activeEnemyIds.clear();
    this.bossEscortIds.clear();
    this.resolvedCount = 0;
    this.waveCleared = false;
  }

  /** Warn alongside the first squadron arrival, once per encounter. */
  private warnOfDebris(loop: EventLoop<Events>): void {
    // Only scheduled squadrons introduce debris. Leave the tutorial and bosses clear.
    const lead = this.schedule[0];
    if (lead?.path && this.elapsedTicks === lead.tick) {
      loop.emit({
        type: "satellite:incoming",
        kind: getSectorTheme(this.sector).hazard,
        x:
          viewport.width / 2 +
          (this.waveNumber % 2 === 0 ? -1 : 1) * satelliteConfig.laneOffset,
      });
    }
  }

  /** Advance the wave tick counter (1-indexed on first spawn) and emit due spawns. */
  private spawnDue(loop: EventLoop<Events>): void {
    this.elapsedTicks += 1;
    this.warnOfDebris(loop);
    this.enqueueDueEntries();
    this.flushDeferredSpawns(loop);
    this.spawnDueBoss(loop);
  }

  /** Move all schedule entries due on this tick into the capped/safety-checked queue. */
  private enqueueDueEntries(): void {
    let entry = this.schedule[this.nextSpawnIndex];
    while (entry && entry.tick <= this.elapsedTicks) {
      this.nextSpawnIndex += 1;
      const entryY = isLowerFlank(entry.path)
        ? formationConfig.lowerEntryY
        : enemyConfig.spawnY;
      this.deferredSpawns.push({
        entry,
        readyTick: entry.tick,
        delayCount: 0,
        entryY,
      });
      entry = this.schedule[this.nextSpawnIndex];
    }
  }

  /** Emit ready spawns while honoring the per-sector enemy cap and lower-flank safety. */
  private flushDeferredSpawns(loop: EventLoop<Events>): void {
    const cap = formationConfig.sectorEnemyCaps[clampSectorNumber(this.sector)];
    let index = 0;
    while (index < this.deferredSpawns.length) {
      if (this.activeEnemyIds.size >= cap) break;
      const item = this.deferredSpawns[index];
      if (!item || item.readyTick > this.elapsedTicks) {
        index += 1;
        continue;
      }
      if (
        !approveFlankEntry(item, this.elapsedTicks, this.playerX, this.playerY)
      ) {
        index += 1;
        continue;
      }
      this.deferredSpawns.splice(index, 1);
      this.emitEnemySpawn(loop, item.entry, item.entryY);
    }
  }

  /** Spawn boss-requested Phase 2 escorts within the sector cap and flagged non-farmable. */
  private spawnBossEscorts(
    loop: EventLoop<Events>,
    { count }: Events["boss:escortRequest"],
  ): void {
    if (!this.bossSpec || this.bossDefeated) return;
    const cap = formationConfig.sectorEnemyCaps[clampSectorNumber(this.sector)];
    const slots = Math.min(count, Math.max(0, cap - this.activeEnemyIds.size));
    for (const spec of buildBossEscortSpecs(this.sector, slots)) {
      const id = this.emitEnemySpawn(loop, spec, formationConfig.entryHeight);
      this.bossEscortIds.add(id);
    }
  }

  /** Register an enemy ID, emit its spawn event, and return the allocated ID. */
  private emitEnemySpawn(
    loop: EventLoop<Events>,
    entry: EnemySpawnSpec,
    entryY: number,
  ): number {
    const enemyId = this.allocateEnemyId();
    this.activeEnemyIds.add(enemyId);
    loop.emit({
      type: "enemy:spawn",
      enemyId,
      kind: entry.kind,
      path: entry.path,
      x: entry.x,
      y: entryY,
      hp: entry.hp,
      speedMultiplier: entry.speedMultiplier,
      dropPickup: entry.dropPickup,
      noUpgradeDrop: entry.noUpgradeDrop,
    });
    return enemyId;
  }

  /** Emit the wave boss once its scheduled spawn tick arrives. */
  private spawnDueBoss(loop: EventLoop<Events>): void {
    if (
      !this.bossSpec ||
      this.bossSpawned ||
      this.bossSpec.spawnTick > this.elapsedTicks
    ) {
      return;
    }
    this.bossSpawned = true;
    loop.emit({
      type: "boss:spawn",
      bossId: this.allocateEnemyId(),
      waveNumber: this.waveNumber,
      spec: this.bossSpec,
    });
  }

  /** Allocate a monotonic ID shared across regular enemies and bosses. */
  private allocateEnemyId(): number {
    const id = this.nextEnemyId;
    this.nextEnemyId += 1;
    return id;
  }

  /** Record a unique enemy resolution so duplicate events never double-count. */
  private markResolved(enemyId: number): void {
    const isBossEscort = this.bossEscortIds.delete(enemyId);
    if (this.activeEnemyIds.delete(enemyId) && !isBossEscort) {
      this.resolvedCount += 1;
    }
  }

  /** Record boss defeat once per wave. */
  private markBossDefeated(): void {
    if (!this.bossSpec || this.bossDefeated) return;
    this.bossDefeated = true;
    // Surviving escorts retreat without kill points or drops.
    this.activeEnemyIds.clear();
    this.bossEscortIds.clear();
    this.deferredSpawns.length = 0;
    this.nextSpawnIndex = this.schedule.length;
    this.resolvedCount = this.schedule.length + 1;
  }

  /** Emit `wave:cleared` strictly once after all enemies and any boss resolve. */
  private checkWaveClear(loop: EventLoop<Events>): void {
    if (this.waveCleared) return;
    if (this.nextSpawnIndex < this.schedule.length) return;
    if (this.deferredSpawns.length > 0) return;
    if (this.activeEnemyIds.size > 0) return;
    if (this.bossSpec && !this.bossDefeated) return;
    this.waveCleared = true;
    loop.emit({
      type: "wave:cleared",
      waveNumber: this.waveNumber,
      isBossWave: this.bossSpec !== null,
    });
  }

  /** Publish current wave progress metadata for HUD rendering. */
  private emitSnapshot(loop: EventLoop<Events>): void {
    const totalEnemies = this.schedule.length + (this.bossSpec ? 1 : 0);
    loop.emit({
      type: "render:wave",
      wave: {
        waveNumber: this.waveNumber,
        sector: this.sector,
        totalWaves: campaignConfig.totalWaves,
        isBossWave: this.bossSpec !== null,
        totalEnemies,
        remainingEnemies: Math.max(0, totalEnemies - this.resolvedCount),
      },
    });
  }
}
