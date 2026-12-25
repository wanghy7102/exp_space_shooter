import { planetTexture } from "./planet";
import type Phaser from "phaser";
import { viewport } from "../config";
import { clampSectorNumber } from "../config/sectorThemes";

/** Native 3:4 backdrop dimensions (720×960) cropped over the 480×640 playfield. */
export const panoramaConfig = {
  backdropWidth: 720,
  backdropHeight: 960,
  backdropOffsetX: (viewport.width - 720) / 2, // -120 px centered horizontally
  maxScrollPx: 960 - viewport.height, // 320 px vertical travel (-320 -> 0)
  reducedMotionProgress: 0.5,
  normalInterpStep: 0.0045,
  bossInterpFactor: 0.25,
  farStarSpeed: 0.15,
  nebulaSpeed: 0.35,
  planetSpeed: 0.65,
  foregroundSpeed: 1.1,
} as const;

/** Clamp progress into `[0, 1]`. */
function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * Map normalized sector progress (0..1) to the backdrop's top Y coordinate.
 * Starts at the lower crop (-320 px) and reveals higher scenery toward 0 px
 * so distant planets travel smoothly downward as encounters advance.
 */
export function computeBackdropY(
  scrollProgress: number,
  reducedMotion: boolean,
): number {
  const effective = reducedMotion
    ? panoramaConfig.reducedMotionProgress
    : clamp01(scrollProgress);
  return -panoramaConfig.maxScrollPx * (1 - effective) || 0;
}

/** Advance smoothed panorama scroll progress while honoring boss slowdown and pause. */
export function advancePanoramaProgress(
  current: number,
  target: number,
  isBossActive: boolean,
  reducedMotion: boolean,
): number {
  if (reducedMotion) return panoramaConfig.reducedMotionProgress;
  const clampedTarget = clamp01(target);
  if (clampedTarget <= current) return current;
  const step =
    panoramaConfig.normalInterpStep *
    (isBossActive ? panoramaConfig.bossInterpFactor : 1);
  return Math.min(clampedTarget, current + step);
}

interface SectorLandmark {
  readonly nebulaColor: number;
  readonly planetColor: number;
  readonly rimColor: number;
  readonly planetX: number;
  readonly baseY: number;
  readonly radius: number;
  readonly hasRing?: boolean;
  readonly hasTwinMoon?: boolean;
}

const sectorLandmarks: Readonly<Record<number, SectorLandmark>> = {
  1: {
    nebulaColor: 0x16395c,
    planetColor: 0x0b1d33,
    rimColor: 0x4b93c9,
    planetX: 392,
    baseY: 160,
    radius: 54,
  },
  2: {
    nebulaColor: 0x0c4252,
    planetColor: 0x082330,
    rimColor: 0x52c7db,
    planetX: 84,
    baseY: 150,
    radius: 62,
    hasRing: true,
  },
  3: {
    nebulaColor: 0x4a2f12,
    planetColor: 0x26170b,
    rimColor: 0xc98f46,
    planetX: 404,
    baseY: 140,
    radius: 46,
    hasTwinMoon: true,
  },
  4: {
    nebulaColor: 0x471713,
    planetColor: 0x210c0b,
    rimColor: 0xc25740,
    planetX: 78,
    baseY: 180,
    radius: 58,
  },
  5: {
    nebulaColor: 0x33144f,
    planetColor: 0x170a26,
    rimColor: 0x9b66cf,
    planetX: 386,
    baseY: 130,
    radius: 52,
    hasRing: true,
  },
  6: {
    nebulaColor: 0x472312,
    planetColor: 0x12090d,
    rimColor: 0xe69f4c,
    planetX: 240,
    baseY: 112,
    radius: 66,
    hasTwinMoon: true,
  },
};

/**
 * Own the 4-layer low-contrast deep-space parallax state (far stars, nebula
 * wisps, sector celestial landmarks, near stars & outer-margin debris).
 */
export class SectorPanorama {
  private planet?: Phaser.GameObjects.Image;
  private sector = 0;
  private scrollProgress = 0;
  private targetProgress = 0;
  private driftTick = 0;

  /** Reset panorama to the lower crop when entering a new sector or hard restart. */
  setSector(sector: number, initialProgress = 0): void {
    const safe = clampSectorNumber(sector);
    if (safe === this.sector) return;
    this.sector = safe;
    this.driftTick = 0;
    this.scrollProgress = clamp01(initialProgress);
    this.targetProgress = this.scrollProgress;
  }

  /** Smoothly advance target scroll progress within the active sector. */
  setTargetProgress(progress: number): void {
    this.targetProgress = Math.max(this.targetProgress, clamp01(progress));
  }

  /** Advance parallax tick and scroll interpolation on simulation `advance`. */
  tick(isBossActive: boolean, reducedMotion: boolean): void {
    if (reducedMotion) {
      this.scrollProgress = panoramaConfig.reducedMotionProgress;
      return;
    }
    this.scrollProgress = advancePanoramaProgress(
      this.scrollProgress,
      this.targetProgress,
      isBossActive,
      false,
    );
    this.driftTick += isBossActive ? panoramaConfig.bossInterpFactor : 1;
  }

  /** Return the current smoothed scroll progress (0..1). */
  get progress(): number {
    return this.scrollProgress;
  }

  /** Compute the active backdrop Y coordinate for the `720x960` image. */
  backdropY(reducedMotion: boolean): number {
    return computeBackdropY(this.scrollProgress, reducedMotion);
  }

  /** Paint 4 low-contrast depth layers behind combat without hiding enemy shots. */
  drawLayers(g: Phaser.GameObjects.Graphics, reducedMotion: boolean): void {
    const landmark = sectorLandmarks[this.sector] ?? sectorLandmarks[1];
    const progress = reducedMotion
      ? panoramaConfig.reducedMotionProgress
      : this.scrollProgress;
    const travel = progress * 240 + (reducedMotion ? 0 : this.driftTick * 0.25);

    this.drawFarStars(g, travel * panoramaConfig.farStarSpeed);
    if (landmark) {
      this.drawNebulaWisps(
        g,
        landmark.nebulaColor,
        travel * panoramaConfig.nebulaSpeed,
      );
      // Limit ambient drift so later encounters still contribute visible travel.
      const ambient = reducedMotion ? 0 : 95 * Math.tanh(this.driftTick / 6500);
      this.drawLandmark(
        g,
        landmark,
        progress * 240 * panoramaConfig.planetSpeed + ambient,
      );
    }
    this.drawEdgeDebris(g, travel * panoramaConfig.foregroundSpeed);
  }

  /** Paint the slowest deep star layer. */
  private drawFarStars(g: Phaser.GameObjects.Graphics, offset: number): void {
    for (let i = 0; i < 20; i++) {
      const x = (i * 193 + 31) % viewport.width;
      const y = (i * 149 + 19 + offset) % viewport.height;
      g.fillStyle(0xc8dcf5, 0.26).fillCircle(x, y, 1);
    }
  }

  /** Paint subtle low-alpha nebula wisps that keep the center lane dark. */
  private drawNebulaWisps(
    g: Phaser.GameObjects.Graphics,
    color: number,
    offset: number,
  ): void {
    for (let i = 0; i < 3; i++) {
      const x = i % 2 === 0 ? 78 : viewport.width - 78;
      const y = ((i * 230 + offset) % (viewport.height + 180)) - 90;
      g.fillStyle(color, 0.08).fillEllipse(x, y, 190, 96);
    }
  }

  /** Paint sector-distinct celestial landmarks drifting steadily downward. */
  private drawLandmark(
    g: Phaser.GameObjects.Graphics,
    l: SectorLandmark,
    offset: number,
  ): void {
    const key = planetTexture(g.scene, l);
    if (!this.planet) {
      this.planet = g.scene.add.image(l.planetX, l.baseY, key).setScale(0.5);
      g.scene.children.moveBelow(this.planet, g);
    }
    if (this.planet.texture.key !== key) this.planet.setTexture(key);
    this.planet.setPosition(l.planetX, l.baseY + offset);
  }

  /** Paint dark foreground debris silhouettes strictly along outer margins. */
  private drawEdgeDebris(g: Phaser.GameObjects.Graphics, offset: number): void {
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const x =
        side < 0 ? 18 + ((i * 29) % 58) : viewport.width - 18 - ((i * 29) % 58);
      const y = ((i * 124 + offset) % (viewport.height + 40)) - 20;
      g.fillStyle(0x0b1322, 0.55).fillRect(x - 6, y - 3, 12, 6);
    }
  }
}
