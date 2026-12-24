import type Phaser from "phaser";
import {
  getSectorTheme,
  sectorThemes,
  type SectorNumber,
} from "../config/sectorThemes";

const backdropUrls: Readonly<Record<SectorNumber, string>> = {
  1: new URL("../../assets/sectors/1/deep-space.jpg", import.meta.url).href,
  2: new URL("../../assets/sectors/2/sector-2.jpg", import.meta.url).href,
  3: new URL("../../assets/sectors/3/sector-3.jpg", import.meta.url).href,
  4: new URL("../../assets/sectors/4/sector-4.jpg", import.meta.url).href,
  5: new URL("../../assets/sectors/5/sector-5.jpg", import.meta.url).href,
  6: new URL("../../assets/sectors/6/sector-6.jpg", import.meta.url).href,
};

/** Return the preloaded Phaser texture key for a sector backdrop (clamped 1..6). */
export function backdropKeyFor(sector: number): string {
  return getSectorTheme(sector).backdropKey;
}

/** Return the Vite-bundled asset URL for a sector backdrop (clamped 1..6). */
export function backdropUrlFor(sector: number): string {
  return backdropUrls[getSectorTheme(sector).sector];
}

/** Preload all six sector backdrops once per scene start. */
export function preloadBackdrops(scene: Phaser.Scene): void {
  for (const theme of Object.values(sectorThemes)) {
    if (!scene.textures.exists(theme.backdropKey)) {
      scene.load.image(theme.backdropKey, backdropUrls[theme.sector]);
    }
  }
}
