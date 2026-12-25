import { enemyConfig, playerConfig, viewport } from "../../src/config";
import { getWaveDefinition } from "../../src/config/campaign";
import type { AxisInput, UpgradeId } from "../../src/events/types";
import { createTestWorld } from "./world";

export interface BossFightMetrics {
  readonly waveNumber: number;
  readonly sector: number;
  readonly maxHp: number;
  readonly exposedToDefeatTicks: number;
  readonly exposedToDefeatSec: number;
  readonly totalFightTicks: number;
  readonly damageTaken: number;
  readonly livesRemaining: number;
  readonly phasesSeen: readonly number[];
  readonly defeated: boolean;
  readonly maxActiveEnemies: number;
}

export interface BossLoadoutProfile {
  readonly label: string;
  readonly weaponLevel: number;
  readonly upgrades: readonly UpgradeId[];
}

/** Typical M13 campaign loadouts entering each boss wave. */
export const typicalM13BossLoadouts: Readonly<
  Record<number, BossLoadoutProfile>
> = {
  5: { label: "typical", weaponLevel: 1, upgrades: [] },
  10: { label: "typical", weaponLevel: 2, upgrades: ["plasma-core-1"] },
  15: {
    label: "typical",
    weaponLevel: 3,
    upgrades: ["plasma-core-1", "thruster-boost-1"],
  },
  20: {
    label: "typical",
    weaponLevel: 4,
    upgrades: ["plasma-core-1", "thruster-boost-1", "plasma-core-2"],
  },
  25: {
    label: "typical",
    weaponLevel: 4,
    upgrades: [
      "plasma-core-1",
      "thruster-boost-1",
      "plasma-core-2",
      "aegis-capacitor",
    ],
  },
  30: {
    label: "typical",
    weaponLevel: 4,
    upgrades: [
      "plasma-core-1",
      "thruster-boost-1",
      "plasma-core-2",
      "aegis-capacitor",
      "plasma-core-3",
    ],
  },
};

/** Max cannon + full damage/utility loadout for verifying phase visibility under burst fire. */
export const maxBossLoadout: BossLoadoutProfile = {
  label: "max",
  weaponLevel: 4,
  upgrades: [
    "plasma-core-1",
    "plasma-core-2",
    "plasma-core-3",
    "plasma-core-4",
    "thruster-boost-1",
    "aegis-capacitor",
  ],
};

/** Baseline un-upgraded loadout for verifying every boss stays finishable. */
export const baselineBossLoadout: BossLoadoutProfile = {
  label: "baseline",
  weaponLevel: 0,
  upgrades: [],
};

interface BulletState {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const lookaheadTicks = 30;
const bulletSafeRadius = 32;
const enemySafeX = playerConfig.hitHalfWidth + enemyConfig.hitHalfWidth + 14;
const enemySafeY = playerConfig.hitHalfHeight + enemyConfig.hitHalfHeight + 24;
const preferredMinY = 520;
const preferredMaxY = 600;

/**
 * Evaluate horizontal and vertical steering candidates across a 30-tick trajectory
 * lookahead against tracked enemy bullets and active escorts.
 */
function chooseSafeMove(
  world: ReturnType<typeof createTestWorld>,
  bullets: readonly BulletState[],
): { readonly x: AxisInput; readonly y: AxisInput } {
  const player = world.snapshot.player;
  if (!player) return { x: 0, y: 0 };
  const targetX =
    world.snapshot.boss?.x ??
    world.snapshot.enemies[0]?.x ??
    viewport.width / 2;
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
          const bx = b.x + b.vx * t;
          const by = b.y + b.vy * t;
          const dist = Math.hypot(px - bx, py - by);
          if (dist < bulletSafeRadius) {
            cost += (10_000 - dist * 120) * weight;
          } else if (dist < bulletSafeRadius * 1.9) {
            cost += (bulletSafeRadius * 1.9 - dist) * 18 * weight;
          }
        }
        for (const e of enemies) {
          const dx = Math.abs(px - e.x);
          const dy = Math.abs(py - (e.y + t * 1.4));
          if (dx < enemySafeX && dy < enemySafeY) {
            cost += 5_000 * weight;
          }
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
      cost += Math.abs(endX - targetX) * 0.8;
      if (endY < preferredMinY) cost += (preferredMinY - endY) * 2.5;
      if (endY > preferredMaxY) cost += (endY - preferredMaxY) * 2.5;
      // Gently break ties toward stationary hold to reduce twitching.
      cost += (Math.abs(ax) + Math.abs(ay)) * 0.5;

      if (cost < bestCost) {
        bestCost = cost;
        best = { x: ax, y: ay };
      }
    }
  }
  return best;
}

/**
 * Fight one boss wave end-to-end using only real keyboard-equivalent inputs.
 * Measures duration strictly from first exposure (`!boss.shielded`) to defeat.
 */
export function runBossFight(
  waveNumber: number,
  loadout: BossLoadoutProfile,
  options: {
    maxTicks?: number;
    initialLives?: number;
    hpOverride?: number;
    keepLoadoutOnHit?: boolean;
  } = {},
): BossFightMetrics {
  const maxTicks = options.maxTicks ?? 24_000;
  const def = getWaveDefinition(waveNumber);
  const customWave =
    options.hpOverride !== undefined && def.boss
      ? { ...def, boss: { ...def.boss, maxHp: options.hpOverride } }
      : def;
  const world = createTestWorld({
    customWave,
    initialWeaponLevel: loadout.weaponLevel,
    initialUpgrades: loadout.upgrades,
    initialLives: options.initialLives ?? 20,
  });

  const phases = new Set<number>();
  let firstExposedTick: number | null = null;
  let defeatedTick: number | null = null;
  let damageTaken = 0;
  let maxActiveEnemies = 0;
  let maxHp = customWave.boss?.maxHp ?? 0;
  let sector = customWave.sector;

  world.loop.on("player:damaged", () => {
    damageTaken += 1;
    if (options.keepLoadoutOnHit) {
      world.loop.emit({
        type: "loadout:changed",
        weaponLevel: loadout.weaponLevel,
        upgrades: loadout.upgrades,
      });
    }
  });
  world.loop.on("boss:defeated", () => {
    defeatedTick = tick;
  });

  // Rebuild velocity-equipped active bullet list each tick from spawned records.
  let activeBullets: BulletState[] = [];
  world.loop.on("projectile:spawn", (event) => {
    if (event.owner === "enemy") {
      activeBullets.push({
        x: event.x,
        y: event.y,
        vx: event.vx,
        vy: event.vy,
      });
    }
  });

  world.loop.emit({ type: "input:fire" });
  let tick = 0;
  for (; tick < maxTicks && world.snapshot.status === "playing"; tick++) {
    const move = chooseSafeMove(world, activeBullets);
    world.loop.emit({ type: "input:move", x: move.x, y: move.y });
    world.stepTicks(1);
    activeBullets = activeBullets
      .map((b) => ({ ...b, x: b.x + b.vx, y: b.y + b.vy }))
      .filter(
        (b) =>
          b.x >= -10 &&
          b.x <= viewport.width + 10 &&
          b.y >= -10 &&
          b.y <= viewport.height + 10,
      );
    maxActiveEnemies = Math.max(
      maxActiveEnemies,
      world.snapshot.enemies.length,
    );
    const boss = world.snapshot.boss;
    if (boss) {
      maxHp = boss.maxHp;
      sector = boss.sector;
      phases.add(boss.stage);
      if (!boss.shielded && firstExposedTick === null) {
        firstExposedTick = tick;
      }
    }
    if (defeatedTick !== null) break;
  }

  const exposedTicks =
    firstExposedTick !== null && defeatedTick !== null
      ? defeatedTick - firstExposedTick
      : tick;

  return {
    waveNumber,
    sector,
    maxHp,
    exposedToDefeatTicks: exposedTicks,
    exposedToDefeatSec: Number((exposedTicks / 60).toFixed(2)),
    totalFightTicks: tick,
    damageTaken,
    livesRemaining: world.snapshot.player?.lives ?? 0,
    phasesSeen: [...phases].sort((a, b) => a - b),
    defeated: defeatedTick !== null,
    maxActiveEnemies,
  };
}
