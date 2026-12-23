import type Phaser from "phaser";
import { enemyConfig, projectileConfig } from "../config";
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
const straightHullColor = 0xff9f43;
const straightCoreColor = 0xffe5b4;
const zigzagHullColor = 0xd96bff;
const zigzagCoreColor = 0xf6d6ff;
const shooterHullColor = 0xff5c7a;
const shooterCoreColor = 0xffe066;
const enemyShotOuterColor = 0xff5c7a;
const enemyShotInnerColor = 0xffe066;
const bossHullColor = 0xd93b60;
const bossWingColor = 0x9b2244;
const bossCoreColor = 0xffe066;
const bossTelegraphColor = 0xffdf4d;
const pickupShieldColor = 0x4da6ff;
const pickupOverchargeColor = 0xffc940;
const pickupCoreColor = 0xffffff;
const armorPipColor = 0xffe066;

/** Draw a boss warship silhouette with an unmistakable attack telegraph warning. */
export function drawBossShape(
  graphics: Phaser.GameObjects.Graphics,
  boss: BossSnapshot,
): void {
  const hw = bossConfig.halfWidth;
  const hh = bossConfig.halfHeight;

  graphics.fillStyle(bossWingColor, 1);
  graphics.fillRect(boss.x - hw, boss.y - hh * 0.45, hw * 2, hh * 1.1);
  graphics.fillStyle(bossHullColor, 1);
  graphics.fillRect(boss.x - hw * 0.65, boss.y - hh, hw * 1.3, hh * 1.8);
  graphics.fillTriangle(
    boss.x - hw,
    boss.y + hh * 0.4,
    boss.x - hw * 0.65,
    boss.y + hh * 0.4,
    boss.x - hw * 0.82,
    boss.y + hh,
  );
  graphics.fillTriangle(
    boss.x + hw,
    boss.y + hh * 0.4,
    boss.x + hw * 0.65,
    boss.y + hh * 0.4,
    boss.x + hw * 0.82,
    boss.y + hh,
  );

  drawBossPlating(graphics, boss);
  graphics.fillStyle(bossCoreColor, boss.telegraphing ? 1 : 0.75);
  graphics.fillCircle(boss.x, boss.y + 4, boss.telegraphing ? 11 : 7);

  if (boss.telegraphing) {
    const pulse = 1 + boss.telegraphProgress * 10;
    graphics.lineStyle(3, bossTelegraphColor, 0.95);
    graphics.strokeCircle(boss.x, boss.y + hh * 0.55, 10 + pulse);
  }
}

/** Layer armor plating over both wing spars and outline the reactor. */
function drawBossPlating(
  graphics: Phaser.GameObjects.Graphics,
  boss: BossSnapshot,
): void {
  const hw = bossConfig.halfWidth;
  const hh = bossConfig.halfHeight;
  // Layer reinforced hull plating over the two wing spars.
  graphics.fillStyle(0x24364b, 1);
  for (const side of [-1, 1]) {
    const sparsX = boss.x + side * hw * 0.76;
    graphics.fillRect(sparsX - 5, boss.y - hh * 0.34, 10, hh * 0.91);
    graphics.lineStyle(1, 0x87a5bd, 0.85);
    graphics.lineBetween(
      sparsX - 5,
      boss.y - hh * 0.34,
      sparsX + 5,
      boss.y - hh * 0.34,
    );
  }
  graphics.fillStyle(0x291b33, 1);
  graphics.fillCircle(boss.x, boss.y + 4, 13);
}

/** Draw tiny pip indicators above multi-HP enemies so damage upgrades are legible. */
function drawArmorPips(
  graphics: Phaser.GameObjects.Graphics,
  enemy: EnemySnapshot,
  halfHeight: number,
): void {
  const pipWidth = 5;
  const gap = 2;
  const totalWidth = enemy.maxHp * pipWidth + (enemy.maxHp - 1) * gap;
  const startX = enemy.x - totalWidth / 2;
  const y = enemy.y - halfHeight - 6;
  for (let i = 0; i < enemy.maxHp; i++) {
    graphics.fillStyle(armorPipColor, i < enemy.hp ? 0.95 : 0.2);
    graphics.fillRect(startX + i * (pipWidth + gap), y, pipWidth, 3);
  }
}

/** Draw one enemy silhouette matching its movement and attack archetype. */
export function drawEnemyShape(
  graphics: Phaser.GameObjects.Graphics,
  enemy: EnemySnapshot,
): void {
  const hw = enemyConfig.halfWidth;
  const hh = enemyConfig.halfHeight;

  if (enemy.kind === "straight") {
    graphics.fillStyle(straightHullColor, 1);
    graphics.fillTriangle(
      enemy.x - hw,
      enemy.y - hh,
      enemy.x + hw,
      enemy.y - hh,
      enemy.x,
      enemy.y + hh,
    );
    graphics.fillStyle(straightCoreColor, 1);
    graphics.fillRect(enemy.x - 4, enemy.y - 6, 8, 8);
  } else if (enemy.kind === "zigzag") {
    drawZigzagHull(graphics, enemy.x, enemy.y, hw, hh);
  } else {
    graphics.fillStyle(shooterHullColor, 1);
    graphics.fillRect(enemy.x - hw, enemy.y - hh * 0.7, hw * 2, hh * 1.15);
    graphics.fillRect(enemy.x - hw, enemy.y + hh * 0.15, 7, hh * 0.85);
    graphics.fillRect(enemy.x + hw - 7, enemy.y + hh * 0.15, 7, hh * 0.85);
    graphics.fillStyle(shooterCoreColor, 1);
    graphics.fillCircle(enemy.x, enemy.y - 1, 5);
  }

  graphics.lineStyle(1, 0x293b52, 0.9);
  for (const side of [-1, 1]) {
    const panelX = enemy.x + side * hw * 0.38;
    graphics.lineBetween(
      panelX,
      enemy.y - hh * 0.48,
      panelX + side * 2,
      enemy.y + hh * 0.12,
    );
  }
  if (enemy.maxHp > 1) drawArmorPips(graphics, enemy, hh);
}

/** Draw the diamond silhouette for zigzagging enemies. */
function drawZigzagHull(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  hw: number,
  hh: number,
): void {
  graphics.fillStyle(zigzagHullColor, 1);
  graphics.beginPath();
  graphics.moveTo(x, y - hh);
  graphics.lineTo(x + hw, y);
  graphics.lineTo(x, y + hh);
  graphics.lineTo(x - hw, y);
  graphics.closePath();
  graphics.fillPath();
  graphics.fillStyle(zigzagCoreColor, 1);
  graphics.fillCircle(x, y, 4);
}

/** Draw high-contrast falling temporary power-up capsules (non-cyan palette). */
export function drawPickupShape(
  graphics: Phaser.GameObjects.Graphics,
  pickup: PickupSnapshot,
): void {
  const r = pickupConfig.halfWidth;
  const color =
    pickup.kind === "shield" ? pickupShieldColor : pickupOverchargeColor;
  graphics.fillStyle(color, 0.95);
  graphics.fillCircle(pickup.x, pickup.y, r);
  graphics.fillStyle(pickupCoreColor, 0.95);
  if (pickup.kind === "shield") {
    graphics.lineStyle(2, pickupCoreColor, 0.95);
    graphics.strokeCircle(pickup.x, pickup.y, r * 0.55);
    return;
  }
  graphics.fillTriangle(
    pickup.x,
    pickup.y - r * 0.6,
    pickup.x - r * 0.5,
    pickup.y + r * 0.45,
    pickup.x + r * 0.5,
    pickup.y + r * 0.45,
  );
}

/** Draw high-contrast player bolts (preserving cyan hull color) and enemy orbs. */
export function drawProjectileShape(
  graphics: Phaser.GameObjects.Graphics,
  shot: ProjectileSnapshot,
): void {
  if (shot.owner === "player") {
    const hh = projectileConfig.player.halfHeight;
    const hw = shot.halfWidth;
    graphics.fillStyle(playerHullColor, 1);
    graphics.fillRect(shot.x - hw, shot.y - hh, hw * 2, hh * 2);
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
