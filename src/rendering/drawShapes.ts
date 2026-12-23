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
