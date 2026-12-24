import type Phaser from "phaser";
import type { PlayerSnapshot } from "../events/types";
import { playerConfig } from "../config";
const shieldRingRadius = playerConfig.halfWidth + 7;
const tempShieldColor = 0x4da6ff;
const tempShieldRingRadius = playerConfig.halfWidth + 11;
const overchargeColor = 0xffc940;

/** Draw post-hit invulnerability, temporary shield, and overcharge rings. */
export function drawPlayerAuras(
  graphics: Phaser.GameObjects.Graphics,
  player: PlayerSnapshot,
): void {
  if (player.invulnerabilityTicks > 0) {
    graphics.lineStyle(2, 0x72ebd9, 0.9);
    graphics.strokeCircle(player.x, player.y, shieldRingRadius);
  }
  if (player.tempShieldTicks > 0) {
    graphics.lineStyle(2, tempShieldColor, 0.95);
    graphics.strokeCircle(player.x, player.y, tempShieldRingRadius);
  }
  // Wing rails and the central emitter signal active weapons even between volleys.
  if (player.missileTicks > 0) {
    graphics.fillStyle(0xff994d, 1);
    for (const side of [-1, 1])
      graphics.fillRect(player.x + side * 20 - 2, player.y + 3, 4, 12);
  }
  if (player.blastTicks > 0) {
    graphics.lineStyle(2, 0xd995ff, 1);
    graphics.strokeCircle(player.x, player.y - 6, 7);
  }
  if (player.tempOverchargeTicks > 0) {
    graphics.lineStyle(2, overchargeColor, 0.85);
    graphics.strokeCircle(player.x, player.y, playerConfig.halfWidth + 3);
  }
}
