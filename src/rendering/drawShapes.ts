import type Phaser from "phaser";
import { projectileConfig } from "../config";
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

/**
 * Show damage on regular ships through scorched plating, hull cracks, and
 * intermittent engine smoke/sparks instead of health bars or armor pips.
 */
export function drawEnemyDamage(
  graphics: Phaser.GameObjects.Graphics,
  enemy: EnemySnapshot,
  effectTick: number,
  reducedMotion: boolean,
): void {
  if (enemy.hp >= enemy.maxHp) return;
  const missing = enemy.maxHp - enemy.hp;
  const severity = Math.min(1, missing / Math.max(1, enemy.maxHp));

  // Scorched plating patches and crack lines over the damaged hull.
  graphics.fillStyle(0x140d0f, 0.45 + severity * 0.3);
  graphics.fillCircle(enemy.x - 6, enemy.y - 2, 5 + severity * 3);
  graphics.lineStyle(1.5, 0x2b1512, 0.85);
  graphics.lineBetween(enemy.x - 10, enemy.y - 6, enemy.x + 2, enemy.y + 4);
  if (severity >= 0.5) {
    graphics.fillStyle(0x1b1012, 0.6).fillCircle(enemy.x + 8, enemy.y + 2, 6);
    graphics.lineBetween(enemy.x + 4, enemy.y - 7, enemy.x + 11, enemy.y + 5);
  }

  // Rising smoke puffs and intermittent spark flash (omitted when motion is reduced).
  if (reducedMotion) return;
  const drift = (effectTick + enemy.id * 7) % 18;
  const alpha = Math.max(0.15, (1 - drift / 18) * 0.58);
  graphics.fillStyle(0x4b4e57, alpha);
  graphics.fillCircle(
    enemy.x - 5,
    enemy.y - 10 - drift * 0.65,
    3 + severity * 2.5,
  );
  if (drift < 5) {
    graphics.fillStyle(0xffaa44, 0.85).fillCircle(enemy.x + 5, enemy.y - 3, 2);
  }
}

/** Paint a crisp outlined pickup glow backing inside the exact pickup bounds. */
function drawPickupBackdrop(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  r: number,
  glow: number,
): void {
  g.fillStyle(glow, 0.2).fillCircle(x, y, r * 1.15);
  g.fillStyle(0x071220, 0.88).fillCircle(x, y, r * 0.94);
  g.lineStyle(1.5, glow, 0.9).strokeCircle(x, y, r * 0.94);
}

/** Draw twin plasma guns inside the pickup bounds (green glow). */
function drawTwinGuns(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  r: number,
): void {
  drawPickupBackdrop(g, x, y, r, 0x69ffba);
  g.fillStyle(0x69ffba, 1);
  g.fillRect(x - r * 0.5, y - r * 0.62, r * 0.26, r * 1.05);
  g.fillRect(x + r * 0.24, y - r * 0.62, r * 0.26, r * 1.05);
  g.fillRect(x - r * 0.65, y + r * 0.08, r * 1.3, r * 0.34);
  g.fillStyle(pickupCoreColor, 1);
  g.fillRect(x - r * 0.44, y - r * 0.72, r * 0.14, r * 0.2);
  g.fillRect(x + r * 0.3, y - r * 0.72, r * 0.14, r * 0.2);
}

/** Draw an armored breastplate inside the pickup bounds (blue glow). */
function drawBreastplate(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  r: number,
): void {
  drawPickupBackdrop(g, x, y, r, pickupShieldColor);
  g.fillStyle(pickupShieldColor, 1);
  g.fillPoints(
    [
      { x: x - r * 0.72, y: y - r * 0.48 },
      { x: x - r * 0.32, y: y - r * 0.62 },
      { x: x, y: y - r * 0.36 },
      { x: x + r * 0.32, y: y - r * 0.62 },
      { x: x + r * 0.72, y: y - r * 0.48 },
      { x: x + r * 0.52, y: y + r * 0.24 },
      { x: x + r * 0.28, y: y + r * 0.62 },
      { x: x - r * 0.28, y: y + r * 0.62 },
      { x: x - r * 0.52, y: y + r * 0.24 },
    ],
    true,
  );
  g.lineStyle(1.4, pickupCoreColor, 0.95).lineBetween(
    x,
    y - r * 0.28,
    x,
    y + r * 0.52,
  );
}

/** Draw an electrified reactor core inside the pickup bounds (yellow glow). */
function drawReactorCore(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  r: number,
): void {
  drawPickupBackdrop(g, x, y, r, pickupOverchargeColor);
  g.lineStyle(1.8, pickupOverchargeColor, 1);
  g.lineBetween(x - r * 0.65, y - r * 0.6, x + r * 0.65, y + r * 0.6);
  g.lineBetween(x + r * 0.65, y - r * 0.6, x - r * 0.65, y + r * 0.6);
  g.fillStyle(pickupOverchargeColor, 1).fillCircle(x, y, r * 0.42);
  g.fillStyle(pickupCoreColor, 1).fillCircle(x, y, r * 0.2);
}

/** Draw a three-rocket missile cluster inside the pickup bounds (orange glow). */
function drawMissileCluster(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  r: number,
): void {
  drawPickupBackdrop(g, x, y, r, 0xff994d);
  for (const [dx, dy] of [
    [-0.36, 0.14],
    [0, -0.14],
    [0.36, 0.14],
  ] as const) {
    const rx = x + dx * r;
    const ry = y + dy * r;
    g.fillStyle(0xff994d, 1).fillRect(rx - 1.5, ry - 3, 3, 8);
    g.fillStyle(pickupCoreColor, 1).fillTriangle(
      rx - 2,
      ry - 3,
      rx + 2,
      ry - 3,
      rx,
      ry - 6,
    );
  }
  g.fillStyle(0x7d3512, 1).fillRect(x - r * 0.56, y + r * 0.28, r * 1.12, 3);
}

/** Draw a charged energy sphere with orbital rings inside the pickup bounds (violet glow). */
function drawEnergySphere(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  r: number,
): void {
  drawPickupBackdrop(g, x, y, r, 0xd995ff);
  g.lineStyle(1.4, 0xd995ff, 0.95);
  g.strokeEllipse(x, y, r * 1.45, r * 0.62);
  g.strokeEllipse(x, y, r * 0.62, r * 1.45);
  g.fillStyle(0xb65bff, 1).fillCircle(x, y, r * 0.38);
  g.fillStyle(pickupCoreColor, 1).fillCircle(x, y, r * 0.18);
}

/** Draw the distinct equipment silhouette for each pickup kind within unchanged bounds. */
export function drawPickupShape(
  graphics: Phaser.GameObjects.Graphics,
  { x, y, kind }: PickupSnapshot,
): void {
  const r = pickupConfig.halfWidth;
  if (kind === "weapon") return drawTwinGuns(graphics, x, y, r);
  if (kind === "shield") return drawBreastplate(graphics, x, y, r);
  if (kind === "overcharge") return drawReactorCore(graphics, x, y, r);
  if (kind === "missile") return drawMissileCluster(graphics, x, y, r);
  return drawEnergySphere(graphics, x, y, r);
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
  }
}
