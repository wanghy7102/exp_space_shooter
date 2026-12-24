import type Phaser from "phaser";
import type { SatelliteSnapshot } from "../events/types";
import { satelliteConfig } from "../config";

const amber = 0xffbb36;

/** Mark the impact lane with fixed warning chevrons and a draining fuse. */
function drawWarning(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  ticks: number,
): void {
  g.fillStyle(0x100d13, 0.88);
  g.fillCircle(x, y, 19);
  g.lineStyle(2, amber, 1);
  g.strokeTriangle(x, y - 15, x - 15, y + 11, x + 15, y + 11);
  g.fillStyle(amber, 1);
  g.fillRect(x - 2, y - 6, 4, 8);
  g.fillRect(x - 2, y + 5, 4, 3);
  g.fillRect(x - 18, y + 19, (36 * ticks) / satelliteConfig.warningTicks, 2);
  for (const offset of [30, 38]) {
    g.lineBetween(x - 7, y + offset, x, y + offset + 4);
    g.lineBetween(x, y + offset + 4, x + 7, y + offset);
  }
}

/** Paint a damaged orbital relay with split solar panels and a bright unstable core. */
export function drawSatellite(
  g: Phaser.GameObjects.Graphics,
  s: SatelliteSnapshot | undefined,
): void {
  if (!s) return;
  const { x, y, warningTicks } = s;
  if (warningTicks > 0) return drawWarning(g, x, y, warningTicks);
  g.fillStyle(0xff6622, 0.17);
  g.fillCircle(x, y, 23);
  g.fillStyle(0xbcc8d4, 1);
  g.fillRect(x - 24, y - 2, 48, 4);
  for (const side of [-1, 1]) {
    const left = x + side * 17 - 7;
    g.fillStyle(0x182949, 1);
    g.fillRect(left, y - 9, 14, 18);
    g.lineStyle(1, 0x92baff, 1);
    g.strokeRect(left, y - 9, 14, 18);
    g.lineBetween(left + 7, y - 9, left + 7, y + 9);
    for (const dy of [-3, 3]) g.lineBetween(left, y + dy, left + 14, y + dy);
  }
  g.fillStyle(0x241624, 1);
  g.fillRoundedRect(x - 9, y - 14, 18, 28, 4);
  g.lineStyle(2, amber, 1);
  g.strokeRoundedRect(x - 9, y - 14, 18, 28, 4);
  g.fillStyle(0xff5019, 1);
  g.fillCircle(x, y, 7);
  g.fillStyle(0xfff4ac, 1);
  g.fillCircle(x, y, 4);
}
