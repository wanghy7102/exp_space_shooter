import type Phaser from "phaser";
import { projectileConfig } from "../config";
import { bossConfig } from "../config/campaign";
import type {
  BossSnapshot,
  EnemySnapshot,
  ProjectileSnapshot,
} from "../events/types";

const playerHullColor = 0x72ebd9;
const playerCoreColor = 0xe8fffb;
const overchargeColor = 0xffc940;
const enemyShotOuterColor = 0xff5c7a;
const enemyShotInnerColor = 0xffe066;
const bossTelegraphColor = 0xffdf4d;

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
