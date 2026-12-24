import type Phaser from "phaser";
import type { SatelliteSnapshot } from "../events/types";
import { getHazardSpec } from "../config/hazards";

const armorPipColor = 0xffe066;

/** Mark the impact lane with fixed warning chevrons and a draining fuse. */
function drawWarning(
  g: Phaser.GameObjects.Graphics,
  s: SatelliteSnapshot,
): void {
  const { x, y, warningTicks, kind } = s;
  const spec = getHazardSpec(kind);
  const accent = spec.accentColor;
  g.fillStyle(0x100d13, 0.88);
  g.fillCircle(x, y, 19);
  g.lineStyle(2, accent, 1);
  g.strokeTriangle(x, y - 15, x - 15, y + 11, x + 15, y + 11);
  g.fillStyle(accent, 1);
  g.fillRect(x - 2, y - 6, 4, 8);
  g.fillRect(x - 2, y + 5, 4, 3);
  g.fillRect(x - 18, y + 19, (36 * warningTicks) / spec.warningTicks, 2);
  for (const offset of [30, 38]) {
    g.lineBetween(x - 7, y + offset, x, y + offset + 4);
    g.lineBetween(x, y + offset + 4, x + 7, y + offset);
  }
}

/** Paint tiny armor pips above multi-HP hazards so durability is readable. */
function drawHazardPips(
  g: Phaser.GameObjects.Graphics,
  s: SatelliteSnapshot,
  halfHeight: number,
): void {
  if (s.maxHp <= 1) return;
  const pipWidth = 6;
  const gap = 3;
  const totalWidth = s.maxHp * pipWidth + (s.maxHp - 1) * gap;
  const startX = s.x - totalWidth / 2;
  const y = s.y - halfHeight - 7;
  for (let i = 0; i < s.maxHp; i++) {
    g.fillStyle(armorPipColor, i < s.hp ? 0.95 : 0.22);
    g.fillRect(startX + i * (pipWidth + gap), y, pipWidth, 3);
  }
}

/** Paint the Sector 1 orbital relay (preserves M8 pixel markers identically). */
function drawOrbitalSatellite(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  coreColor: number,
  accentColor: number,
): void {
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
  g.lineStyle(2, accentColor, 1);
  g.strokeRoundedRect(x - 9, y - 14, 18, 28, 4);
  g.fillStyle(coreColor, 1);
  g.fillCircle(x, y, 7);
  g.fillStyle(0xfff4ac, 1);
  g.fillCircle(x, y, 4);
}

/** Paint a crystalline radial cryo-mine (Sector 2). */
function drawCryoMine(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  coreColor: number,
  accentColor: number,
): void {
  g.fillStyle(coreColor, 0.18);
  g.fillCircle(x, y, 24);
  g.lineStyle(2, accentColor, 0.95);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    g.lineBetween(
      x + Math.cos(a) * 11,
      y + Math.sin(a) * 11,
      x + Math.cos(a) * 20,
      y + Math.sin(a) * 20,
    );
  }
  g.fillStyle(0x0c2436, 1);
  g.fillCircle(x, y, 13);
  g.lineStyle(2, accentColor, 1);
  g.strokeCircle(x, y, 13);
  g.fillStyle(coreColor, 1);
  g.fillCircle(x, y, 7);
  g.fillStyle(0xe8fbff, 1);
  g.fillCircle(x, y, 3.5);
}

/** Paint a swaying bronze-amber arc beacon pylon (Sector 3). */
function drawArcBeacon(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  coreColor: number,
  accentColor: number,
): void {
  g.fillStyle(accentColor, 0.16);
  g.fillCircle(x, y, 24);
  g.fillStyle(0x2a1c12, 1);
  g.fillPoints(
    [
      { x, y: y - 22 },
      { x: x + 16, y },
      { x, y: y + 22 },
      { x: x - 16, y },
    ],
    true,
  );
  g.lineStyle(2, accentColor, 1);
  g.strokePoints(
    [
      { x, y: y - 22 },
      { x: x + 16, y },
      { x, y: y + 22 },
      { x: x - 16, y },
    ],
    true,
  );
  g.fillStyle(coreColor, 1);
  g.fillCircle(x, y, 7);
  g.fillStyle(0xfff6d1, 1);
  g.fillCircle(x, y, 3.5);
}

/** Paint a twin-tank armored volatile fuel barge (Sector 4). */
function drawFuelBarge(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  coreColor: number,
  accentColor: number,
): void {
  g.fillStyle(coreColor, 0.18);
  g.fillCircle(x, y, 26);
  g.fillStyle(0x2b2429, 1);
  g.fillRoundedRect(x - 24, y - 16, 48, 32, 6);
  g.lineStyle(2, accentColor, 1);
  g.strokeRoundedRect(x - 24, y - 16, 48, 32, 6);
  for (const side of [-1, 1]) {
    g.fillStyle(coreColor, 1);
    g.fillRoundedRect(x + side * 12 - 7, y - 10, 14, 20, 4);
    g.fillStyle(0xffe0b2, 0.9);
    g.fillRect(x + side * 12 - 3, y - 6, 6, 12);
  }
  g.fillStyle(0x141016, 1);
  g.fillRect(x - 3, y - 16, 6, 32);
}

/** Paint a volatile violet rift-core anomaly (Sector 5). */
function drawRiftCore(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  coreColor: number,
  accentColor: number,
): void {
  g.fillStyle(coreColor, 0.22);
  g.fillCircle(x, y, 25);
  g.lineStyle(2, accentColor, 0.95);
  g.strokeEllipse(x, y, 38, 18);
  g.strokeEllipse(x, y, 18, 38);
  g.fillStyle(0x1d0f2b, 1);
  g.fillCircle(x, y, 11);
  g.fillStyle(coreColor, 1);
  g.fillCircle(x, y, 7);
  g.fillStyle(0xf6e6ff, 1);
  g.fillCircle(x, y, 3.5);
}

/** Paint an armored coronal solar relay (Sector 6). */
function drawSolarRelay(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  coreColor: number,
  accentColor: number,
): void {
  g.fillStyle(coreColor, 0.2);
  g.fillCircle(x, y, 26);
  g.fillStyle(0x281214, 1);
  g.fillRect(x - 24, y - 8, 48, 16);
  g.lineStyle(2, accentColor, 1);
  g.strokeRect(x - 24, y - 8, 48, 16);
  g.fillStyle(0x170d10, 1);
  g.fillCircle(x, y, 14);
  g.lineStyle(2, coreColor, 1);
  g.strokeCircle(x, y, 14);
  g.fillStyle(accentColor, 1);
  g.fillCircle(x, y, 8);
  g.fillStyle(0xfffbe0, 1);
  g.fillCircle(x, y, 4.5);
}

type HazardDrawer = (
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  coreColor: number,
  accentColor: number,
) => void;

const hazardDrawers: Readonly<Record<SatelliteSnapshot["kind"], HazardDrawer>> =
  {
    satellite: drawOrbitalSatellite,
    "cryo-mine": drawCryoMine,
    "arc-beacon": drawArcBeacon,
    "fuel-barge": drawFuelBarge,
    "rift-core": drawRiftCore,
    "solar-relay": drawSolarRelay,
  };

/** Paint the active sector's telegraphed interactive hazard and any armor pips. */
export function drawSatellite(
  g: Phaser.GameObjects.Graphics,
  s: SatelliteSnapshot | undefined,
): void {
  if (!s) return;
  if (s.warningTicks > 0) return drawWarning(g, s);
  const spec = getHazardSpec(s.kind);
  hazardDrawers[s.kind](g, s.x, s.y, spec.coreColor, spec.accentColor);
  drawHazardPips(g, s, spec.halfHeight);
}
