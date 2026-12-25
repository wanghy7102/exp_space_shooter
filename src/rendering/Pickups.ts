import type Phaser from "phaser";
import { viewport, type PickupKind } from "../config";
import type { PickupSnapshot } from "../events/types";

type Graphics = Phaser.GameObjects.Graphics;
// Artwork coordinates use a 40-unit badge. Collection still uses the 20-unit core.
const radius = 20;
const white = 0xf5ffff;
const ink = 0x041121;

const badges = {
  weapon: { color: 0x56ffac, label: "GUN +", draw: cannons },
  shield: { color: 0x63caff, label: "SHIELD", draw: shield },
  overcharge: { color: 0xffdf47, label: "+1 DMG", draw: lightning },
  missile: { color: 0xff9348, label: "MISSILES", draw: missiles },
  blast: { color: 0xe294ff, label: "BLAST", draw: blast },
} satisfies Record<
  PickupKind,
  { color: number; label: string; draw: (g: Graphics, color: number) => void }
>;

/** Paint a bright medallion under projectiles so shots remain visible across it. */
export function drawPickupShape(
  g: Graphics,
  { kind, x, y }: PickupSnapshot,
): void {
  const { color, draw } = badges[kind];
  g.save().translateCanvas(x, y);
  for (const extra of [9, 6, 3]) {
    g.fillStyle(color, 0.09).fillCircle(0, 0, radius + extra);
  }
  g.fillStyle(ink, 1).fillCircle(0, 0, radius + 1);
  g.lineStyle(2, color, 1).strokeCircle(0, 0, radius - 1);
  g.fillStyle(color, 0.14).fillCircle(0, 0, radius - 4);
  draw(g, color);
  g.restore();
}

/** Twin vented barrels with a bright upgrade cross on the breech. */
function cannons(g: Graphics, color: number): void {
  for (const x of [-7, 7]) {
    g.fillStyle(color, 1).fillRoundedRect(x - 3, -11, 6, 18, 1);
    g.fillStyle(white, 1).fillRect(x - 4, -11, 8, 4);
    g.fillRect(x - 2, -6, 2, 9);
  }
  g.fillStyle(ink, 1).fillCircle(0, 6, 9);
  g.fillStyle(color, 1).fillRect(-2, -1, 4, 14).fillRect(-7, 4, 14, 4);
}

/** Divide the broad shield face into lit and shadowed armor plates. */
function shield(g: Graphics, color: number): void {
  g.fillStyle(white, 1).fillPoints(
    [
      { x: 0, y: -14 },
      { x: 12, y: -10 },
      { x: 11, y: 3 },
      { x: 7, y: 10 },
      { x: 0, y: 15 },
      { x: -7, y: 10 },
      { x: -11, y: 3 },
      { x: -12, y: -10 },
    ],
    true,
  );
  for (const side of [-1, 1]) {
    g.fillStyle(side < 0 ? color : 0x1777db, 1).fillPoints(
      [
        { x: 0, y: -10 },
        { x: side * 9, y: -7 },
        { x: side * 8, y: 2 },
        { x: side * 5, y: 7 },
        { x: 0, y: 11 },
      ],
      true,
    );
  }
}

/** Break the reactor ring with an oversized lightning bolt. */
function lightning(g: Graphics, color: number): void {
  g.lineStyle(2, color, 0.56).strokeCircle(0, 0, 11);
  g.fillStyle(color, 1).fillPoints(
    [
      { x: 1, y: -15 },
      { x: 10, y: -15 },
      { x: 2, y: -3 },
      { x: 11, y: -3 },
      { x: -7, y: 16 },
      { x: -2, y: 3 },
      { x: -11, y: 3 },
    ],
    true,
  );
  g.fillStyle(white, 1).fillTriangle(2, -14, 6, -14, -7, 0);
}

/** Stagger three pointed missiles with swept fins and visible exhaust. */
function missiles(g: Graphics, color: number): void {
  for (const x of [-10, 10, 0]) {
    const y = x === 0 ? -8 : -2;
    g.fillStyle(color, 1).fillTriangle(x - 4, y + 9, x, y + 2, x + 4, y + 9);
    g.fillTriangle(x - 3, y, x, y - 7, x + 3, y);
    g.fillTriangle(x - 2, y + 10, x, y + 16, x + 2, y + 10);
    g.fillStyle(white, 1).fillRect(x - 2.5, y, 5, 8);
  }
}

/** Match the blast projectile's wide horizontal wave around a radiant core. */
function blast(g: Graphics, color: number): void {
  g.lineStyle(2, color, 1).strokeEllipse(0, 0, 31, 11);
  g.fillStyle(color, 1).fillCircle(0, 0, 9);
  g.fillStyle(white, 1).fillTriangle(-4, 0, 0, -15, 4, 0);
  g.fillTriangle(-4, 0, 0, 15, 4, 0);
  g.fillTriangle(0, -4, -15, 0, 0, 4).fillTriangle(0, -4, 15, 0, 0, 4);
  g.fillCircle(0, 0, 5);
}

/** Reuse scene-owned text between the ship and projectile layers. */
export function pickupLabels(scene: Phaser.Scene) {
  const labels: Phaser.GameObjects.Text[] = [];
  return (pickups: readonly PickupSnapshot[]) => {
    pickups.forEach(({ x, y, kind }, index) => {
      const label = (labels[index] ??= scene.add
        .text(0, 0, "", {
          fontFamily: "Arial, sans-serif",
          fontStyle: "bold",
          fontSize: "11px",
          color: "#ffffff",
          stroke: "#030a15",
          strokeThickness: 4,
          resolution: 2,
        })
        .setOrigin(0.5, 0)
        .setDepth(0.75));
      label.setText(badges[kind].label).setVisible(true);
      const edge = label.width / 2 + 1;
      label.setPosition(
        Math.max(edge, Math.min(x, viewport.width - edge)),
        Math.round(y + radius),
      );
    });
    for (let i = pickups.length; i < labels.length; i++)
      labels[i]?.setVisible(false);
  };
}
