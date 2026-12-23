import Phaser from "phaser";
import { enemyConfig, playerConfig } from "../config";
import { bossConfig } from "../config/campaign";
import type {
  BossSnapshot,
  EnemySnapshot,
  PlayerSnapshot,
} from "../events/types";

const bossTextures = [
  "boss-1",
  "boss-2",
  "boss-3",
  "boss-4",
  "boss-5",
  "boss-6",
] as const;

const textureUrls = {
  player: new URL("./ships/player.png", import.meta.url).href,
  straight: new URL("./ships/straight.png", import.meta.url).href,
  zigzag: new URL("./ships/zigzag.png", import.meta.url).href,
  shooter: new URL("./ships/shooter.png", import.meta.url).href,
  "boss-1": new URL("./ships/boss-1.png", import.meta.url).href,
  "boss-2": new URL("./ships/boss-2.png", import.meta.url).href,
  "boss-3": new URL("./ships/boss-3.png", import.meta.url).href,
  "boss-4": new URL("./ships/boss-4.png", import.meta.url).href,
  "boss-5": new URL("./ships/boss-5.png", import.meta.url).href,
  "boss-6": new URL("./ships/boss-6.png", import.meta.url).href,
};

/** Load all original ship textures, including one for each campaign sector. */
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
    // Smooth the detailed source images when downsampling to the hitbox size.
    for (const key of Object.keys(textureUrls)) {
      scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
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

  /** Render the sector's boss using the same canvas bounds as its collision shape. */
  showBoss(boss: BossSnapshot | undefined): void {
    if (!boss) {
      this.boss.setVisible(false);
      return;
    }
    const texture = bossTextures[boss.sector - 1] ?? bossTextures[0];
    this.boss
      .setTexture(texture)
      .setDisplaySize(bossConfig.width, bossConfig.height)
      .setPosition(boss.x, boss.y)
      .setVisible(true);
  }

  /** Reuse enemy image slots across spawn, kill, escape and wave transitions. */
  showEnemies(enemies: readonly EnemySnapshot[]): void {
    for (const [index, enemy] of enemies.entries()) {
      const sprite = this.enemies[index] ?? this.addEnemySlot(enemy);
      sprite
        .setTexture(enemy.kind)
        .setDisplaySize(enemyConfig.width, enemyConfig.height)
        .setPosition(enemy.x, enemy.y)
        .setVisible(true);
    }
    for (let index = enemies.length; index < this.enemies.length; index++) {
      this.enemies[index]?.setVisible(false);
    }
  }

  /** Place new enemy slots alongside the player and boss, under combat graphics. */
  private addEnemySlot(enemy: EnemySnapshot): Phaser.GameObjects.Image {
    const sprite = this.scene.add.image(enemy.x, enemy.y, enemy.kind);
    this.enemies.push(sprite);
    return sprite;
  }
}
