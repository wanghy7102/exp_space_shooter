import {
  enemyConfig,
  playerConfig,
  simulationConfig,
  viewport,
} from "../../src/config";
import {
  aftermath,
  campaignConfig,
  getRewardModule,
  upgradeCatalog,
} from "../../src/config/campaign";
import { maxWeaponLevel } from "../../src/config/weapons";
import type {
  AxisInput,
  PickupKind,
  PlayerHitSource,
  SatelliteSnapshot,
  UpgradeId,
} from "../../src/events/types";
import { createTestWorld } from "./world";

export type PilotMode = "standard" | "upgrade-focus" | "camp-corner";

export interface SectorMetrics {
  readonly sector: number;
  activeTicks: number;
  activeSec: number;
  hitsByCause: Record<PlayerHitSource, number>;
  deaths: number;
  autoWeaponDrops: number;
  autoSpecialDrops: number;
  scriptedDrops: number;
  dropsPerMin: number;
  peakEnemies: number;
  bossExposedTick: number | null;
  bossDurationSec: number | null;
  weaponLevelEnd: number;
  maxWeaponLevelReached: number;
  ticksAtMaxWeapon: number;
}

export interface CampaignRunSummary {
  readonly label: string;
  readonly startWave: number;
  readonly endWave: number;
  readonly mode: PilotMode;
  readonly completed: boolean;
  readonly finalStatus: string;
  readonly totalActiveSec: number;
  readonly totalDeaths: number;
  readonly totalAutoDrops: number;
  readonly overallDropsPerMin: number;
  readonly pctTimeAtMaxWeapon: number;
  readonly sectors: SectorMetrics[];
}

interface BulletTrack {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const lookaheadTicks = 28;
const bulletSafeRadius = 32;
const enemySafeX = playerConfig.hitHalfWidth + enemyConfig.hitHalfWidth + 12;
const enemySafeY = playerConfig.hitHalfHeight + enemyConfig.hitHalfHeight + 22;
const preferredMinY = 500;
const preferredMaxY = 595;

/** Initialize empty per-sector metrics record. */
function makeSectorMetrics(sector: number): SectorMetrics {
  return {
    sector,
    activeTicks: 0,
    activeSec: 0,
    hitsByCause: { enemy: 0, "enemy-projectile": 0, satellite: 0 },
    deaths: 0,
    autoWeaponDrops: 0,
    autoSpecialDrops: 0,
    scriptedDrops: 0,
    dropsPerMin: 0,
    peakEnemies: 0,
    bossExposedTick: null,
    bossDurationSec: null,
    weaponLevelEnd: 0,
    maxWeaponLevelReached: 0,
    ticksAtMaxWeapon: 0,
  };
}

/** Pick desired horizontal target: pickup (if safe & upgrade-focus), boss, or nearest threat. */
function chooseTarget(
  world: ReturnType<typeof createTestWorld>,
  mode: PilotMode,
  sat: SatelliteSnapshot | undefined,
): { readonly x: number; readonly y: number } {
  if (mode === "upgrade-focus") {
    const pickup = world.snapshot.pickups.find(
      (p) => p.y > 120 && p.y < playerConfig.maxY - 20,
    );
    if (pickup)
      return {
        x: pickup.x,
        y: Math.min(preferredMaxY, Math.max(preferredMinY, pickup.y)),
      };
  }
  const boss = world.snapshot.boss;
  if (boss) return { x: boss.x, y: 560 };
  if (sat && sat.warningTicks === 0 && sat.y < 380) {
    return { x: sat.x, y: 560 };
  }
  const nearestEnemy = world.snapshot.enemies
    .slice()
    .sort((a, b) => b.y - a.y)[0];
  if (nearestEnemy) return { x: nearestEnemy.x, y: 560 };
  return { x: viewport.width / 2, y: 560 };
}

/** Score 9 steering candidates over a 28-tick lookahead to dodge real bullets/enemies/hazards. */
function steerPilot(
  world: ReturnType<typeof createTestWorld>,
  bullets: readonly BulletTrack[],
  mode: PilotMode,
  sat: SatelliteSnapshot | undefined,
): { readonly x: AxisInput; readonly y: AxisInput } {
  const player = world.snapshot.player;
  if (!player) return { x: 0, y: 0 };
  if (mode === "camp-corner") {
    const moveX: AxisInput = player.x > playerConfig.minX + 4 ? -1 : 0;
    const moveY: AxisInput = player.y < playerConfig.maxY - 4 ? 1 : 0;
    return { x: moveX, y: moveY };
  }

  const target = chooseTarget(world, mode, sat);
  const speed = playerConfig.speedPxPerTick;
  const enemies = world.snapshot.enemies;
  let best: { x: AxisInput; y: AxisInput } = { x: 0, y: 0 };
  let bestCost = Number.POSITIVE_INFINITY;

  for (const ax of [-1, 0, 1] as const) {
    for (const ay of [-1, 0, 1] as const) {
      const scale = ax !== 0 && ay !== 0 ? Math.SQRT1_2 : 1;
      const vx = ax * speed * scale;
      const vy = ay * speed * scale;
      let cost = 0;

      for (let t = 1; t <= lookaheadTicks; t += 2) {
        const px = Math.min(
          playerConfig.maxX,
          Math.max(playerConfig.minX, player.x + vx * t),
        );
        const py = Math.min(
          playerConfig.maxY,
          Math.max(playerConfig.minY, player.y + vy * t),
        );
        const weight = 1 + (lookaheadTicks - t) * 0.08;
        for (const b of bullets) {
          const dist = Math.hypot(px - (b.x + b.vx * t), py - (b.y + b.vy * t));
          if (dist < bulletSafeRadius) {
            cost += (10_000 - dist * 120) * weight;
          } else if (dist < bulletSafeRadius * 1.8) {
            cost += (bulletSafeRadius * 1.8 - dist) * 16 * weight;
          }
        }
        for (const e of enemies) {
          if (e.protected) continue;
          const dx = Math.abs(px - e.x);
          const dy = Math.abs(py - (e.y + t * 1.8));
          if (dx < enemySafeX && dy < enemySafeY) {
            cost += 5_500 * weight;
          }
        }
        if (sat && sat.warningTicks === 0) {
          const dist = Math.hypot(px - sat.x, py - (sat.y + t * 2.2));
          if (dist < 62) cost += 4_000 * weight;
        }
      }

      const endX = Math.min(
        playerConfig.maxX,
        Math.max(playerConfig.minX, player.x + vx * lookaheadTicks),
      );
      const endY = Math.min(
        playerConfig.maxY,
        Math.max(playerConfig.minY, player.y + vy * lookaheadTicks),
      );
      const targetWeight = mode === "upgrade-focus" ? 1.5 : 0.85;
      cost += Math.abs(endX - target.x) * targetWeight;
      if (endY < preferredMinY) cost += (preferredMinY - endY) * 2.5;
      if (endY > preferredMaxY) cost += (endY - preferredMaxY) * 2.5;
      cost += (Math.abs(ax) + Math.abs(ay)) * 0.4;

      if (cost < bestCost) {
        bestCost = cost;
        best = { x: ax, y: ay };
      }
    }
  }
  return best;
}

/** Drive the ship into an available permanent reward module during boss aftermath. */
function steerRewardChoice(
  world: ReturnType<typeof createTestWorld>,
  waveNumber: number,
): void {
  const player = world.snapshot.player;
  if (!player) return;
  const track =
    waveNumber === 10 ? "speed" : waveNumber === 20 ? "shield" : "damage";
  const targetX = getRewardModule(track).x;
  const targetY = aftermath.moduleY;
  const moveX: AxisInput =
    Math.abs(player.x - targetX) > 10 ? (player.x < targetX ? 1 : -1) : 0;
  const moveY: AxisInput =
    Math.abs(player.y - targetY) > 10 ? (player.y > targetY ? -1 : 1) : 0;
  world.loop.emit({ type: "input:move", x: moveX, y: moveY });
}

/** Run an unaccelerated campaign slice and return full per-sector balance telemetry. */
export function runCampaignMeasurement(options: {
  label: string;
  startWave?: number;
  endWave?: number;
  mode: PilotMode;
  initialWeaponLevel?: number;
  initialUpgrades?: readonly UpgradeId[];
  initialLives?: number;
  deliberateHitsAtWaves?: readonly number[];
  maxTicksPerSector?: number;
}): CampaignRunSummary {
  const startWave = options.startWave ?? 1;
  const endWave = options.endWave ?? campaignConfig.totalWaves;
  const maxTicks =
    (options.maxTicksPerSector ?? 14_000) *
    (Math.ceil(endWave / 5) - Math.ceil(startWave / 5) + 1);
  const world = createTestWorld({
    startWave,
    initialWeaponLevel: options.initialWeaponLevel ?? 0,
    initialUpgrades: options.initialUpgrades ?? [],
    initialLives: options.initialLives ?? 30,
  });

  const sectorMap = new Map<number, SectorMetrics>();
  const getSector = (wave: number) => {
    const sector = Math.ceil(wave / 5);
    let m = sectorMap.get(sector);
    if (!m) {
      m = makeSectorMetrics(sector);
      sectorMap.set(sector, m);
    }
    return m;
  };

  let bullets: BulletTrack[] = [];
  let activeSatellite: SatelliteSnapshot | undefined;
  const forcedHitWaves = new Set(options.deliberateHitsAtWaves ?? []);
  const pendingHitSources: PlayerHitSource[] = [];
  let currentWave = startWave;

  world.loop.on("render:satellite", ({ satellite }) => {
    activeSatellite = satellite;
  });

  world.loop.on("projectile:spawn", (event) => {
    if (event.owner === "enemy") {
      bullets.push({ x: event.x, y: event.y, vx: event.vx, vy: event.vy });
    }
  });
  world.loop.on("wave:start", ({ waveNumber }) => {
    currentWave = waveNumber;
    bullets = [];
  });
  world.loop.on("player:hit", ({ source }) => {
    pendingHitSources.push(source);
  });
  world.loop.on("player:damaged", () => {
    const source = pendingHitSources.shift() ?? "enemy-projectile";
    const m = getSector(currentWave);
    m.hitsByCause[source] += 1;
    m.deaths += 1;
  });
  world.loop.on("pickup:spawn", ({ kind }: { kind: PickupKind }) => {
    const m = getSector(currentWave);
    if (kind === "weapon") m.autoWeaponDrops += 1;
    else if (kind === "missile" || kind === "blast") m.autoSpecialDrops += 1;
  });
  world.loop.on("enemy:killed", ({ dropPickup }) => {
    if (dropPickup) getSector(currentWave).scriptedDrops += 1;
  });
  world.loop.on("boss:defeated", ({ waveNumber }) => {
    const m = getSector(waveNumber);
    if (m.bossExposedTick !== null) {
      m.bossDurationSec = Number(
        ((m.activeTicks - m.bossExposedTick) / 60).toFixed(2),
      );
    }
  });

  world.loop.emit({ type: "input:fire" });
  let tick = 0;
  for (; tick < maxTicks; tick++) {
    const status = world.snapshot.status;
    if (status === "victory" || status === "game-over") break;
    currentWave = world.snapshot.wave?.waveNumber ?? currentWave;
    if (currentWave > endWave) break;

    if (forcedHitWaves.delete(currentWave)) {
      world.loop.emit({ type: "player:hit", source: "enemy-projectile" });
    }

    if (status === "choosing") {
      steerRewardChoice(world, currentWave);
      world.stepTicks(1);
      world.loop.emit({ type: "input:fire" });
      continue;
    }
    if (status === "destroying") {
      world.stepTicks(1);
      continue;
    }

    const m = getSector(currentWave);
    const move = steerPilot(world, bullets, options.mode, activeSatellite);
    world.loop.emit({ type: "input:move", x: move.x, y: move.y });
    world.stepTicks(1);
    pendingHitSources.length = 0;
    bullets = bullets
      .map((b) => ({ ...b, x: b.x + b.vx, y: b.y + b.vy }))
      .filter(
        (b) =>
          b.x >= -10 &&
          b.x <= viewport.width + 10 &&
          b.y >= -10 &&
          b.y <= viewport.height + 10,
      );

    m.activeTicks += 1;
    m.peakEnemies = Math.max(m.peakEnemies, world.snapshot.enemies.length);
    const wl = world.snapshot.player?.weaponLevel ?? 0;
    m.weaponLevelEnd = wl;
    m.maxWeaponLevelReached = Math.max(m.maxWeaponLevelReached, wl);
    if (wl === maxWeaponLevel) m.ticksAtMaxWeapon += 1;
    const boss = world.snapshot.boss;
    if (boss && !boss.shielded && m.bossExposedTick === null) {
      m.bossExposedTick = m.activeTicks;
    }
  }

  const tps = simulationConfig.ticksPerSecond;
  const ticksPerMinute = tps * 60;
  const sectors = [...sectorMap.values()]
    .sort((a, b) => a.sector - b.sector)
    .map((m) => {
      m.activeSec = Number((m.activeTicks / tps).toFixed(2));
      const minutes = m.activeTicks / ticksPerMinute;
      const totalDrops =
        m.autoWeaponDrops + m.autoSpecialDrops + m.scriptedDrops;
      m.dropsPerMin =
        minutes > 0 ? Number((totalDrops / minutes).toFixed(2)) : 0;
      return m;
    });

  const totalActiveTicks = sectors.reduce((sum, m) => sum + m.activeTicks, 0);
  const totalAutoDrops = sectors.reduce(
    (sum, m) => sum + m.autoWeaponDrops + m.autoSpecialDrops,
    0,
  );
  const totalMaxTicks = sectors.reduce((sum, m) => sum + m.ticksAtMaxWeapon, 0);
  const totalMinutes = totalActiveTicks / ticksPerMinute;
  const reachedEnd =
    world.snapshot.status === "victory" || currentWave > endWave;

  return {
    label: options.label,
    startWave,
    endWave,
    mode: options.mode,
    completed: reachedEnd,
    finalStatus: world.snapshot.status,
    totalActiveSec: Number((totalActiveTicks / 60).toFixed(2)),
    totalDeaths: sectors.reduce((sum, m) => sum + m.deaths, 0),
    totalAutoDrops,
    overallDropsPerMin:
      totalMinutes > 0 ? Number((totalAutoDrops / totalMinutes).toFixed(2)) : 0,
    pctTimeAtMaxWeapon:
      totalActiveTicks > 0
        ? Number(((totalMaxTicks / totalActiveTicks) * 100).toFixed(1))
        : 0,
    sectors,
  };
}

/** Return the permanent upgrade slice earned before entering `sector` (2..6). */
export function checkpointUpgradesForSector(sector: number): UpgradeId[] {
  return upgradeCatalog.slice(0, Math.max(0, sector - 1)).map((u) => u.id);
}
