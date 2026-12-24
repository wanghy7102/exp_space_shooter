import type Phaser from "phaser";
import {
  viewport,
  formationConfig,
  enemyConfig,
  projectileConfig,
} from "../config";
import { bossConfig, pickupConfig } from "../config/campaign";
import type {
  BossSnapshot,
  EnemySnapshot,
  PickupSnapshot,
  ProjectileSnapshot,
} from "../events/types";

const playerHullColor = 0x72ebd9;
const playerCoreColor = 0xe8fffb;
const overchargeColor = 0xffc940;
const enemyShotOuterColor = 0xff5c7a;
const enemyShotInnerColor = 0xffe066;
const bossTelegraphColor = 0xffdf4d;
const pickupShieldColor = 0x4da6ff;
const pickupOverchargeColor = 0xffc940;
const pickupCoreColor = 0xffffff;
const armorPipColor = 0xffe066;

/** Draw the boss weapon warning on top of the ship art. */
export function drawBossWarning(
  graphics: Phaser.GameObjects.Graphics,
  boss: BossSnapshot,
  reducedMotion: boolean,
): void {
  if (!boss.telegraphing) return;
  const radius = reducedMotion ? 16 : 11 + boss.telegraphProgress * 10;
  graphics.lineStyle(3, bossTelegraphColor, 0.95);
  graphics.strokeCircle(boss.x, boss.y + bossConfig.halfHeight * 0.55, radius);
}

/** Draw tiny pip indicators above multi-HP enemies so damage upgrades are legible. */
export function drawArmorPips(
  graphics: Phaser.GameObjects.Graphics,
  enemy: EnemySnapshot,
): void {
  const pipWidth = 5;
  const gap = 2;
  const totalWidth = enemy.maxHp * pipWidth + (enemy.maxHp - 1) * gap;
  const startX = enemy.x - totalWidth / 2;
  const y = enemy.y - enemyConfig.halfHeight - 6;
  for (let i = 0; i < enemy.maxHp; i++) {
    graphics.fillStyle(armorPipColor, i < enemy.hp ? 0.95 : 0.2);
    graphics.fillRect(startX + i * (pipWidth + gap), y, pipWidth, 3);
  }
}

type PickupPoint = readonly [number, number];

const moduleOutline = [
  [-0.6, -1],
  [0.6, -1],
  [1, -0.55],
  [1, 0.55],
  [0.6, 1],
  [-0.6, 1],
  [-1, 0.55],
  [-1, -0.55],
] as const;
const pickupArt = {
  weapon: {
    accent: 0x69ffba,
    inset: 0x116055,
    outline: moduleOutline,
    glyph: [
      [0, -0.65],
      [0.65, 0],
      [0.28, 0],
      [0.28, 0.55],
      [-0.28, 0.55],
      [-0.28, 0],
      [-0.65, 0],
    ],
  },
  missile: {
    accent: 0xff994d,
    inset: 0x853913,
    outline: moduleOutline,
    glyph: [
      [0, -0.8],
      [0.25, -0.38],
      [0.25, 0],
      [0.54, 0.45],
      [0.54, 0.64],
      [0, 0.38],
      [-0.54, 0.64],
      [-0.54, 0.45],
      [-0.25, 0],
      [-0.25, -0.38],
    ],
  },
  blast: {
    accent: 0xd995ff,
    inset: 0x5e3097,
    outline: moduleOutline,
    glyph: [
      [0, -0.75],
      [0.22, -0.22],
      [0.75, 0],
      [0.22, 0.22],
      [0, 0.75],
      [-0.22, 0.22],
      [-0.75, 0],
      [-0.22, -0.22],
    ],
  },
  shield: {
    accent: pickupShieldColor,
    inset: 0x163e68,
    outline: [
      [0, -1],
      [0.83, -0.55],
      [0.68, 0.46],
      [0, 0.97],
      [-0.68, 0.46],
      [-0.83, -0.55],
    ],
    glyph: [
      [-0.32, -0.21],
      [0, -0.34],
      [0.32, -0.21],
      [0.24, 0.13],
      [0, 0.3],
      [-0.24, 0.13],
    ],
  },
  overcharge: {
    accent: pickupOverchargeColor,
    inset: 0x633b19,
    outline: [
      [-0.46, -0.97],
      [0.46, -0.97],
      [0.84, -0.58],
      [0.84, 0.58],
      [0.46, 0.97],
      [-0.46, 0.97],
      [-0.84, 0.58],
      [-0.84, -0.58],
    ],
    glyph: [
      [0.12, -0.65],
      [-0.42, 0.05],
      [-0.04, 0.05],
      [-0.2, 0.63],
      [0.45, -0.15],
      [0.05, -0.15],
    ],
  },
} as const;

/** Draw an armored shield module or charged power cell with a readable glyph. */
export function drawPickupShape(
  graphics: Phaser.GameObjects.Graphics,
  { x, y, kind }: PickupSnapshot,
): void {
  const r = pickupConfig.halfWidth;
  const art = pickupArt[kind];
  graphics.fillStyle(art.accent, 0.2);
  graphics.fillCircle(x, y, r * 1.12);
  drawPickupPolygon(graphics, x, y, r, art.outline, 0x071522, art.accent);
  drawPickupPolygon(graphics, x, y, r * 0.72, art.outline, art.inset);
  drawPickupPolygon(graphics, x, y, r, art.glyph, pickupCoreColor);
}

/** Paint a closed, normalized pickup silhouette at its hitbox-relative scale. */
function drawPickupPolygon(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  radius: number,
  outline: readonly PickupPoint[],
  fill: number,
  stroke?: number,
): void {
  const points = outline.map(([dx, dy]) => ({
    x: x + dx * radius,
    y: y + dy * radius,
  }));
  graphics.fillStyle(fill, 1);
  graphics.fillPoints(points, true);
  if (stroke !== undefined) {
    graphics.lineStyle(1.3, stroke, 1);
    graphics.strokePoints(points, true);
  }
}

/** Draw high-contrast player bolts (preserving cyan hull color) and enemy orbs. */
export function drawProjectileShape(
  graphics: Phaser.GameObjects.Graphics,
  shot: ProjectileSnapshot,
): void {
  if (shot.effect === "missile" || shot.effect === "blast")
    return drawSpecial(graphics, shot);
  if (shot.owner === "player") {
    const hh = projectileConfig.player.halfHeight;
    const hw = shot.halfWidth;
    graphics.fillStyle(
      shot.effect === "plasma" ? 0x44caff : playerHullColor,
      1,
    );
    graphics.fillRect(shot.x - hw, shot.y - hh, hw * 2, hh * 2);
    if (shot.pierce) {
      // Spearhead nose signals armor-piercing rounds without masking the cyan outer color.
      graphics.fillTriangle(
        shot.x - hw - 1,
        shot.y - hh + 4,
        shot.x + hw + 1,
        shot.y - hh + 4,
        shot.x,
        shot.y - hh - 5,
      );
    }
    graphics.fillStyle(shot.damage > 1 ? overchargeColor : playerCoreColor, 1);
    graphics.fillRect(shot.x - 1, shot.y - hh + 2, 2, hh * 2 - 4);
    return;
  }

  const radius = projectileConfig.enemy.halfWidth;
  graphics.fillStyle(enemyShotOuterColor, 1);
  graphics.fillCircle(shot.x, shot.y, radius);
  graphics.fillStyle(enemyShotInnerColor, 1);
  graphics.fillCircle(shot.x, shot.y, radius * 0.5);
}

/** Draw wing-launched rockets and the wide piercing energy pulse. */
function drawSpecial(
  graphics: Phaser.GameObjects.Graphics,
  shot: ProjectileSnapshot,
): void {
  if (shot.effect === "missile") {
    graphics.fillStyle(0xff9845, 1);
    graphics.fillTriangle(
      shot.x - 4,
      shot.y + 3,
      shot.x + 4,
      shot.y + 3,
      shot.x,
      shot.y + 16,
    );
    graphics.fillStyle(0xfff5db, 1);
    graphics.fillTriangle(
      shot.x - 4,
      shot.y + 6,
      shot.x + 4,
      shot.y + 6,
      shot.x,
      shot.y - 8,
    );
    return;
  }
  if (shot.effect === "blast") {
    graphics.fillStyle(0xb65bff, 0.38);
    graphics.fillEllipse(shot.x, shot.y, shot.halfWidth * 2, 16);
    graphics.lineStyle(2, 0xe0a6ff, 1);
    graphics.strokeEllipse(shot.x, shot.y, shot.halfWidth * 2, 14);
    graphics.fillStyle(0xffeeff, 1);
    graphics.fillEllipse(shot.x, shot.y, shot.halfWidth * 1.7, 4);
    return;
  }
}

/** Point inward from the threatened edge without relying on flashes or motion. */
export function drawSideWarning(
  g: Phaser.GameObjects.Graphics,
  side: "left" | "right" | undefined,
): void {
  if (!side) return;
  const sign = side === "left" ? 1 : -1;
  const edge = side === "left" ? 0 : viewport.width;
  const y = formationConfig.entryHeight;
  g.lineStyle(3, 0xffbb36, 1);
  for (const distance of [6, 15]) {
    const x = edge + distance * sign;
    g.lineBetween(x, y - 8, x + 6 * sign, y);
    g.lineBetween(x, y + 8, x + 6 * sign, y);
  }
}
