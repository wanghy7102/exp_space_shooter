import type Phaser from "phaser";
import type { EventLoop } from "../events/EventLoop";
import type { Events } from "../events/types";
import { viewport } from "../config";

const gridSize = 40;
const markerSize = 16;
export class GameRenderer {
  /** Redraw the calibration grid and a marker at its reported position. */
  connect(loop: EventLoop<Events>, graphics: Phaser.GameObjects.Graphics) {
    return loop.on("marker", ({ x }) => {
      const { width, height } = viewport;
      graphics.clear().lineStyle(1, 0x294564);
      for (let column = 0; column < width; column += gridSize)
        graphics.lineBetween(column, 0, column, height);
      for (let row = 0; row < height; row += gridSize)
        graphics.lineBetween(0, row, width, row);
      graphics
        .fillStyle(0x72ebd9)
        .fillRect(x, height / 2, markerSize, markerSize);
    });
  }
}
