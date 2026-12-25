import type Phaser from "phaser";
import { playerConfig, viewport, simulationConfig } from "../config";
import { getSectorBounds, isSectorStartWave } from "../config/sectorBounds";
import { getSectorTheme } from "../config/sectorThemes";
import { combineUnsubscribes, type EventLoop } from "../events/EventLoop";
import type { Events } from "../events/types";

const center = viewport.width / 2;
const hintTicks = 3 * simulationConfig.ticksPerSecond;
const crossingTicks = simulationConfig.ticksPerSecond;
type Graphics = Phaser.GameObjects.Graphics;

/** Recede the two docking rails into the edges as the fighter clears its berth. */
function drawBerth(g: Graphics, t: number) {
  const gap = 112 + 140 * t * t;
  for (const side of [-1, 1]) {
    const x = center + side * gap;
    const left = side < 0 ? x - 160 : x;
    g.fillStyle(0x07111f, 0.94).fillRect(left, 0, 160, viewport.height);
    for (let row = -1; row < 10; row++) {
      const y = row * 76 + ((t * t * 420) % 76);
      g.fillStyle(0x1a3043).fillRoundedRect(left + 3, y, 154, 70, 6);
      g.fillStyle(0x0b1929).fillRoundedRect(left + 12, y + 6, 136, 55, 4);
      g.lineStyle(3, 0x29485e).lineBetween(
        x + side * 18,
        y + 8,
        x + side * 75,
        y + 58,
      );
      for (let vent = 0; vent < 5; vent++) {
        const ventY = y + 14 + vent * 8;
        g.lineStyle(3, 0x385064).lineBetween(
          x + side * 91,
          ventY,
          x + side * 124,
          ventY,
        );
      }
      g.fillStyle(0x78c5db).fillCircle(x + side * 25, y + 53, 2);
      g.lineStyle(3, 0xffb957).lineBetween(
        x + side * 9,
        y + 14,
        x + side * 9,
        y + 36,
      );
    }
    g.lineStyle(2, 0x80dfff).lineBetween(x, 0, x, viewport.height);
  }
}

/** Stretch stars behind the flight path while leaving the center lane open. */
function drawTrails(g: Graphics, t: number, color = 0x9deaff) {
  for (let i = 0; i < 46; i++) {
    const x = (i * 137) % viewport.width;
    if (Math.abs(x - center) < 46) continue;
    const y = (i * 59 + 850 * t * t) % viewport.height;
    g.lineStyle(1, color, 0.5).lineBetween(x, y, x, y + 8 + 55 * t);
  }
}

/** Keep guidance below the HUD and behind combat sprites. */
function createArt(scene: Phaser.Scene) {
  const graphics = scene.add.graphics();
  const ship = scene.add.image(center, 0, "player").setVisible(false);
  const text = scene.add
    .text(center, 0, "", {
      fontFamily: "monospace",
      fontStyle: "bold",
      fontSize: "16px",
      color: "#ecf8ff",
      stroke: "#05101e",
      strokeThickness: 4,
      align: "center",
      lineSpacing: 6,
    })
    .setOrigin(0.5);
  return { graphics, ship, text };
}

/** Pull back from the docked ship to its exact flight size and position. */
function launch(
  art: ReturnType<typeof createArt>,
  progress: number,
  reduced: boolean,
) {
  const { graphics, ship, text } = art;
  const t = reduced ? 1 : progress * progress * (3 - 2 * progress);
  const y = playerConfig.startY - 205 * (1 - t);
  const size = playerConfig.width * (3 - 2 * t);
  if (!reduced) {
    drawTrails(graphics, t);
    drawBerth(graphics, t);
    graphics
      .fillStyle(0x4dbfff, 0.55)
      .fillTriangle(
        center - 9,
        y + size * 0.34,
        center + 9,
        y + size * 0.34,
        center,
        y + size * 0.9,
      );
  }
  ship.setVisible(true).setDisplaySize(size, size).setY(y);
  text
    .setText("LAUNCH\nMove or fire to skip")
    .setY(190)
    .setAlpha(Math.min(1, (1 - progress) * 6));
}

/** Collect one-time contextual prompts and show them only in the first sector. */
function connectHints(
  loop: EventLoop<Events>,
  show: (message: string) => void,
) {
  const seen = new Set<string>();
  let wave = 0;
  const offer = (message: string) => {
    if (wave > getSectorBounds(1).bossWave || seen.has(message)) return;
    seen.add(message);
    show(message);
  };
  return combineUnsubscribes([
    loop.on("render:wave", (event) => {
      wave = event.wave.waveNumber;
    }),
    loop.on("render:launch", ({ progress }) => {
      if (progress < 1) offer("WASD or arrows to steer · Hold Space to fire");
    }),
    loop.on("pickup:spawn", ({ kind }) => {
      if (kind === "weapon") offer("Fly into green arrows to upgrade fire");
    }),
    loop.on("satellite:incoming", () =>
      offer("Shoot the satellite near enemies"),
    ),
    loop.on("boss:spawn", () => offer("Shield down? Aim for the wing guns")),
  ]);
}

/** Age prompts and the playable sector crossing on combat ticks so pause freezes both. */
export function connectFlight(
  loop: EventLoop<Events>,
  scene: Phaser.Scene,
  reduced: () => boolean,
) {
  const art = createArt(scene);
  const frame = { ...initialFrame };
  const disconnect = combineUnsubscribes([
    connectHints(loop, (message) => {
      frame.hint = message;
      frame.life = hintTicks;
    }),
    loop.on("render:launch", (event) => {
      frame.progress = event.progress;
    }),
    loop.on("render:run", (event) => {
      frame.playing = event.status === "playing";
    }),
    loop.on("render:wave", (event) => {
      frame.wave = event.wave.waveNumber;
      frame.sector = event.wave.sector;
    }),
    loop.on("wave:start", ({ waveNumber, seamless }) => {
      if (!seamless) frame.life = 0;
      const isSectorStart = waveNumber > 1 && isSectorStartWave(waveNumber);
      if (isSectorStart) frame.crossing = crossingTicks;
    }),
    loop.on("move", () => {
      if (frame.life) frame.life--;
      if (frame.crossing) frame.crossing--;
    }),
    loop.on("present", () => {
      drawFlight(art, frame, reduced());
    }),
  ]);
  return { disconnect, launching: () => frame.progress < 1 };
}

const initialFrame: FlightFrame = {
  progress: 1,
  wave: 0,
  sector: 1,
  life: 0,
  crossing: 0,
  hint: "",
  playing: false,
};

interface FlightFrame {
  progress: number;
  hint: string;
  life: number;
  crossing: number;
  wave: number;
  sector: number;
  playing: boolean;
}
/** Paint launch, guidance or the new sector sky from the last completed frame. */
function drawFlight(
  art: ReturnType<typeof createArt>,
  { progress, hint, life, crossing, sector, playing }: FlightFrame,
  reduced: boolean,
) {
  const { graphics, ship, text } = art;
  graphics.clear();
  ship.setVisible(false);
  text.setAlpha(0);
  if (progress < 1) return launch(art, progress, reduced);
  if (!playing) return;
  const theme = getSectorTheme(sector);
  if (theme.skyTintAlpha > 0) {
    graphics
      .fillStyle(theme.skyTintColor, theme.skyTintAlpha)
      .fillRect(0, 0, viewport.width, viewport.height);
  }
  if (crossing && !reduced) {
    drawTrails(
      graphics,
      1 - crossing / crossingTicks,
      theme.crossingTrailColor,
    );
  }
  if (life)
    text
      .setText(hint)
      .setY(453)
      .setAlpha(Math.min(1, life / 36));
}
