import { sample, noise } from "./noise";
import type Phaser from "phaser";

interface Surface {
  readonly planetColor: number;
  readonly rimColor: number;
  readonly radius: number;
  readonly hasRing?: boolean;
  readonly hasTwinMoon?: boolean;
}

/** Warp projected cloud belts with turbulent detail at successively finer scales. */
function clouds(x: number, y: number, z: number, s: Surface): number {
  const u = x * 3 + z + (s.rimColor & 255);
  const v = (y + 0.24 * x + 0.19 * z) * (s.hasRing ? 12 : 4);
  const warp = noise(u, v) * 1.8;
  const curl = noise(u * 3 + warp, v * 3 - warp);
  const fine = noise(u * 11 + curl, v * 11);
  const cloud = noise(u + curl * 0.6, v + warp + fine * 0.25);
  return Math.min(
    1,
    Math.max(0, (cloud - 0.52) * 2.8 + curl * 0.6 + fine * 0.4),
  );
}

/** Render the visible hemisphere with grazing sunlight and a soft atmospheric limb. */
function hemisphere(
  ctx: CanvasRenderingContext2D,
  r: number,
  s: Surface,
): void {
  const pixels = ctx.createImageData(r * 2, r * 2);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const x = (((i / 4) % (2 * r)) + 0.5) / r - 1;
    const y = (Math.floor(i / (8 * r)) + 0.5) / r - 1;
    const d = x * x + y * y;
    if (d >= 1) continue;
    const z = Math.sqrt(1 - d);
    const sun = Math.max(0, -0.71 * x - 0.66 * y + 0.19 * z);
    const light = Math.sqrt(sun);
    const haze = Math.pow(1 - z, 3) * light;
    const vapour = clouds(x, y, z, s);
    const albedo = (0.23 + vapour * 0.42) * light + 0.5 * haze;
    for (let channel = 0; channel < 3; channel++) {
      const shift = 16 - channel * 8;
      const night = (s.planetColor >>> shift) & 255;
      const day = (s.rimColor >>> shift) & 255;
      pixels.data[i + channel] =
        night * 0.45 + day * albedo + light * vapour * 28 + haze * 68;
    }
    pixels.data[i + 3] = Math.min(1, (1 - d) * r) * 255;
  }
  const disk = document.createElement("canvas");
  disk.width = disk.height = r * 2;
  disk.getContext("2d")?.putImageData(pixels, 0, 0);
  ctx.drawImage(disk, -r, -r);
}

/** Split the tilted dust bands at the equator for correct planetary occlusion. */
function rings(ctx: CanvasRenderingContext2D, r: number, front: boolean): void {
  ctx.save();
  ctx.rotate(-0.36);
  ctx.strokeStyle = "#bcdfe7";
  const start = front ? 0 : Math.PI;
  for (let i = 0; i < 32; i++) {
    if (i >= 20 && i < 24) continue;
    const radius = r * (1.15 + i * 0.014);
    ctx.globalAlpha = (0.07 + sample(i, 2) * 0.22) * (i > 20 ? 0.58 : 1);
    ctx.lineWidth = r * 0.014;
    ctx.beginPath();
    ctx.ellipse(0, 0, radius, radius * 0.22, 0, start, start + Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

/** Cache one high-resolution, transparent planet texture per sector for all runs. */
export function planetTexture(scene: Phaser.Scene, s: Surface): string {
  const key = "planet-" + s.rimColor;
  if (scene.textures.exists(key)) return key;
  const r = s.radius * 2;
  const size = 4 * r;
  const texture = scene.textures.createCanvas(key, size, size);
  if (!texture) throw new Error("Planet texture creation failed");
  const ctx = texture.context;
  ctx.save();
  ctx.translate(size / 2, size / 2);
  const halo = ctx.createRadialGradient(0, 0, r * 0.95, 0, 0, r * 1.29);
  const color = "#" + s.rimColor.toString(16).padStart(6, "0");
  halo.addColorStop(0, color + "55");
  halo.addColorStop(0.23, color + "1a");
  halo.addColorStop(1, color + "00");
  ctx.fillStyle = halo;
  ctx.fillRect(-size / 2, -size / 2, size, size);
  if (s.hasRing) rings(ctx, r, false);
  hemisphere(ctx, r, s);
  if (s.hasRing) rings(ctx, r, true);
  if (s.hasTwinMoon) {
    ctx.translate(-r * 0.88, r * 0.64);
    hemisphere(ctx, 22, s);
  }
  ctx.restore();
  texture.refresh();
  return key;
}
