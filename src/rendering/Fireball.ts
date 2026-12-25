import { noise } from "./noise";
import type Phaser from "phaser";
type Graphics = Phaser.GameObjects.Graphics;
/** Throw incandescent fragments along fixed trajectories, slowing as they cool. */
function drawDebris(
  g: Graphics,
  x: number,
  y: number,
  r: number,
  t: number,
  seed: number,
): void {
  for (let i = 0; i < (r > 60 ? 72 : 24); i++) {
    const angle = i * 2.39996 + seed;
    const speed = 0.7 + 1.65 * (0.5 + 0.5 * Math.sin(i * 73 + seed));
    const d = r * speed * (1 - (1 - t) ** 3);
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    const px = x + dx * d,
      py = y + dy * d + r * t * t * 0.38;
    const tail = r * speed * 0.24 * (1 - t) ** 2;
    g.lineStyle(2, 0xff601e, (1 - t) * 0.68).lineBetween(
      px - dx * tail,
      py - dy * tail,
      px,
      py,
    );
    g.lineStyle(1, 0xffefb0, 1 - t).lineBetween(
      px - dx * tail * 0.45,
      py - dy * tail * 0.45,
      px,
      py,
    );
    if (i % 4 === 0)
      g.fillStyle(0xffb248, 1 - t).fillTriangle(
        px,
        py,
        px - 4 * dx,
        py - 4 * dy,
        px + 2 * dy,
        py - 2 * dx,
      );
  }
}

/** Generate a turbulent heat field once per game, shared across all hull impacts. */
export function makePlumes(scene: Phaser.Scene) {
  const key = "reactor-plume";
  if (!scene.textures.exists(key)) {
    const size = 256;
    const texture = scene.textures.createCanvas(key, size, size);
    if (!texture) throw new Error("Cannot allocate blast texture");
    const image = texture.context.createImageData(size, size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const u = x / size,
          v = y / size;
        const distance = Math.hypot(u - 0.5, v - 0.5) * 2;
        const a = noise(u * 7, v * 7);
        const b = noise(u * 18 + a, v * 18 - a);
        const c = noise(u * 50 + b, v * 50 + a);
        const heat =
          1.05 -
          distance +
          (a - 0.5) * 0.75 +
          (b - 0.5) * 0.48 +
          (c - 0.5) * 0.29;
        const index = (x + y * size) * 4;
        image.data[index] = 85 + heat * 450;
        image.data[index + 1] = 12 + heat * 300;
        image.data[index + 2] = 10 + Math.max(0, heat - 0.5) * 390;
        image.data[index + 3] = Math.min(1, heat * 4, (1 - distance) * 5) * 255;
      }
    texture.context.putImageData(image, 0, 0);
    texture.refresh();
  }
  return Array.from({ length: 5 }, () =>
    scene.add.image(0, 0, key).setVisible(false).setDepth(1.9),
  );
}
/** Paint overlapping billows. Cooler outer lobes continue rising as the core burns out. */
export function drawSingleBurst(
  plume: Phaser.GameObjects.Image | undefined,
  g: Graphics,
  x: number,
  y: number,
  age: number,
  duration: number,
  maxRadius: number,
  reduced: boolean,
  seed: number,
): void {
  if (age < 0 || age >= duration) return;
  const fade = 1 - age / duration;
  const t = reduced ? 0.22 : 1 - fade;
  const r = maxRadius * (0.15 + 0.85 * (1 - (1 - t) ** 4));
  plume
    ?.setVisible(true)
    .setPosition(x, y - r * t * t * 0.25)
    .setDisplaySize(r * 2.35, r * 2.35)
    .setRotation(seed + t * 0.4)
    .setAlpha(Math.min(1, fade * 1.6));
  for (let i = 1; i <= 12; i++)
    g.fillStyle(0xff7822, 0.06 * fade).fillCircle(x, y, (r * i) / 8);
  if (reduced) return;
  drawDebris(g, x, y, maxRadius, t, seed);
  // A brief lens streak at ignition narrows to a hot white filament.
  for (let i = 1; i <= 6; i++)
    g.fillStyle(0xffedab, 0.3 * fade ** 8).fillEllipse(
      x,
      y,
      maxRadius * (5 - i * 0.45),
      i * 4,
    );
}
