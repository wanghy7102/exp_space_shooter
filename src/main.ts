import Phaser from "phaser";
import { Calibration } from "./scenes/Calibration";
import { viewport } from "./config";

new Phaser.Game({
  type: Phaser.CANVAS,
  parent: "main",
  ...viewport,
  backgroundColor: "#101d32",
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: Calibration,
});
