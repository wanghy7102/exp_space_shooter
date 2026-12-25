import Phaser from "phaser";
import { enemyConfig, playerConfig } from "../config";
import { bossConfig } from "../config/campaign";
import { clampSectorNumber } from "../config/sectorThemes";
import type {
  BossSnapshot,
  EnemySnapshot,
  PlayerSnapshot,
} from "../events/types";

const protectedEnemyAlpha = 0.65;

const bossTextures = [
  "boss-1",
  "boss-2",
  "boss-3",
  "boss-4",
  "boss-5",
  "boss-6",
] as const;

/** Return the preloaded Phaser texture key for a sector boss (clamped 1..6). */
export function bossTextureKey(sector: number): string {
  return bossTextures[clampSectorNumber(sector) - 1] ?? bossTextures[0];
}

const textureUrls: Readonly<Record<string, string>> = {
  player: new URL("../../assets/shared/player.png", import.meta.url).href,
  straight: new URL("../../assets/sectors/1/straight.png", import.meta.url)
    .href,
  zigzag: new URL("../../assets/sectors/1/zigzag.png", import.meta.url).href,
  shooter: new URL("../../assets/sectors/1/shooter.png", import.meta.url).href,
  "sector-2-straight": new URL(
    "../../assets/sectors/2/sector-2-straight.png",
    import.meta.url,
  ).href,
  "sector-2-zigzag": new URL(
    "../../assets/sectors/2/sector-2-zigzag.png",
    import.meta.url,
  ).href,
  "sector-2-shooter": new URL(
    "../../assets/sectors/2/sector-2-shooter.png",
    import.meta.url,
  ).href,
  "sector-3-straight": new URL(
    "../../assets/sectors/3/sector-3-straight.png",
    import.meta.url,
  ).href,
  "sector-3-zigzag": new URL(
    "../../assets/sectors/3/sector-3-zigzag.png",
    import.meta.url,
  ).href,
  "sector-3-shooter": new URL(
    "../../assets/sectors/3/sector-3-shooter.png",
    import.meta.url,
  ).href,
  "sector-4-straight": new URL(
    "../../assets/sectors/4/sector-4-straight.png",
    import.meta.url,
  ).href,
  "sector-4-zigzag": new URL(
    "../../assets/sectors/4/sector-4-zigzag.png",
    import.meta.url,
  ).href,
  "sector-4-shooter": new URL(
    "../../assets/sectors/4/sector-4-shooter.png",
    import.meta.url,
  ).href,
  "sector-5-straight": new URL(
    "../../assets/sectors/5/sector-5-straight.png",
    import.meta.url,
  ).href,
  "sector-5-zigzag": new URL(
    "../../assets/sectors/5/sector-5-zigzag.png",
    import.meta.url,
  ).href,
  "sector-5-shooter": new URL(
    "../../assets/sectors/5/sector-5-shooter.png",
    import.meta.url,
  ).href,
  "sector-6-straight": new URL(
    "../../assets/sectors/6/sector-6-straight.png",
    import.meta.url,
  ).href,
  "sector-6-zigzag": new URL(
    "../../assets/sectors/6/sector-6-zigzag.png",
    import.meta.url,
  ).href,
  "sector-6-shooter": new URL(
    "../../assets/sectors/6/sector-6-shooter.png",
    import.meta.url,
  ).href,
  "boss-1": new URL("../../assets/sectors/1/boss-1.png", import.meta.url).href,
  "boss-2": new URL("../../assets/sectors/2/boss-2.png", import.meta.url).href,
  "boss-3": new URL("../../assets/sectors/3/boss-3.png", import.meta.url).href,
  "boss-4": new URL("../../assets/sectors/4/boss-4.png", import.meta.url).href,
  "boss-5": new URL("../../assets/sectors/5/boss-5.png", import.meta.url).href,
  "boss-6": new URL("../../assets/sectors/6/boss-6.png", import.meta.url).href,
};

/** Return the faction sprite key for an enemy class in the active sector. */
export function enemyTextureKey(
  kind: EnemySnapshot["kind"],
  sector: number,
): string {
  const safeSector = clampSectorNumber(sector);
  return safeSector === 1 ? kind : `sector-${safeSector}-${kind}`;
}

/** Load all original ship textures, including faction sets for every sector. */
export function preloadShipSprites(scene: Phaser.Scene): void {
  for (const [key, url] of Object.entries(textureUrls)) {
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}

/** Own the scene's ship images and synchronize them to immutable render snapshots. */
export class ShipSprites {
  private readonly player: Phaser.GameObjects.Image;
  private readonly boss: Phaser.GameObjects.Image;
  private readonly enemies: Phaser.GameObjects.Image[] = [];

  /** Allocate persistent images for the player and the current boss. */
  constructor(private readonly scene: Phaser.Scene) {
    // Smooth the detailed source images when downsampling to the hull size.
    for (const key of Object.keys(textureUrls)) {
      if (scene.textures.exists(key)) {
        scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
      }
    }
    this.player = scene.add
      .image(0, 0, "player")
      .setDepth(0.5)
      .setVisible(false);
    this.boss = scene.add.image(0, 0, bossTextures[0]).setVisible(false);
  }

  /** Reposition player art without changing the simulation hitbox. */
  showPlayer(player: PlayerSnapshot | undefined, opacity: number): void {
    if (!player || player.lives === 0) {
      this.player.setVisible(false);
      return;
    }
    this.player
      .setVisible(true)
      .setPosition(player.x, player.y)
      .setDisplaySize(playerConfig.width, playerConfig.height)
      .setAlpha(opacity);
  }

  /** Render the sector's boss with its full wingspan. */
  showBoss(boss: BossSnapshot | undefined): void {
    if (!boss) {
      this.boss.setVisible(false);
      return;
    }
    this.boss
      .setTexture(bossTextureKey(boss.sector))
      .setDisplaySize(bossConfig.width, bossConfig.height)
      .setPosition(boss.x, boss.y)
      .setVisible(true);
  }

  /** Reuse enemy image slots across spawn, kill, escape and wave transitions. */
  showEnemies(enemies: readonly EnemySnapshot[], sector = 1): void {
    for (const [index, enemy] of enemies.entries()) {
      const candidate = enemyTextureKey(enemy.kind, sector);
      const texture = this.scene.textures.exists(candidate)
        ? candidate
        : enemy.kind;
      const sprite = this.enemies[index] ?? this.addEnemySlot(enemy, texture);
      sprite
        .setTexture(texture)
        .setDisplaySize(enemyConfig.width, enemyConfig.height)
        .setPosition(enemy.x, enemy.y)
        .setAlpha(enemy.protected ? protectedEnemyAlpha : 1)
        .setVisible(true);
    }
    for (let index = enemies.length; index < this.enemies.length; index++) {
      this.enemies[index]?.setVisible(false);
    }
  }

  /** Place new enemy slots alongside the player and boss, under combat graphics. */
  private addEnemySlot(
    enemy: EnemySnapshot,
    texture: string,
  ): Phaser.GameObjects.Image {
    const sprite = this.scene.add.image(enemy.x, enemy.y, texture);
    this.enemies.push(sprite);
    return sprite;
  }
}
