import Phaser from "phaser";
import { viewport } from "./config";
import { BattleScene } from "./scenes/BattleScene";

new Phaser.Game({
  type: Phaser.CANVAS,
  parent: "playfield",
  ...viewport,
  backgroundColor: "#0b1324",
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: BattleScene,
});
