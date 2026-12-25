import type Phaser from "phaser";
import { viewport } from "../config";
import { aftermath, bossConfig } from "../config/campaign";
import { combineUnsubscribes, type EventLoop } from "../events/EventLoop";
import type {
  BossSnapshot,
  BossStagingSnapshot,
  Events,
} from "../events/types";
import { bossDestructionNodes, getDetonationOrder } from "../utils/bossStaging";
import { bossTextureKey } from "./ShipSprites";

type Graphics = Phaser.GameObjects.Graphics;

/** Highlight the two wing mounts, exposed core and engine trails during descent. */
export function drawBossDamage(g: Graphics, b: BossSnapshot) {
  for (const sign of [-1, 1]) {
    const x = b.x + sign * bossConfig.cannonOffset;
    const y = b.y + 18;
    if (b.entering) {
      for (let width = 18; width > 0; width -= 4)
        g.fillStyle(0xff6033, 0.12).fillTriangle(
          x - width,
          b.y - 24,
          x + width,
          b.y - 24,
          x,
          b.y - 105,
        );
    }
    const broken = (sign < 0 ? b.leftHp : b.rightHp) === 0;
    const light = broken ? 0xff5522 : b.stage > 1 ? 0xffcf58 : 0x98dfff;
    g.fillStyle(0x080e18, 0.95).fillCircle(x, y, 11);
    g.lineStyle(2, light, 0.85).strokeCircle(x, y, 10);
    if (broken) {
      g.lineStyle(3, light)
        .lineBetween(x - 6, y - 5, x + 6, y + 5)
        .lineBetween(x + 5, y - 6, x - 6, y + 6);
      g.fillStyle(0x170e12, 0.7).fillCircle(x - sign * 8, y - 14, 8);
    } else {
      g.fillStyle(light).fillRoundedRect(x - 3, y - 4, 6, 15, 2);
    }
  }
  drawCore(g, b);
  if (b.shielded) drawShield(g, b);
}

/** Indicate that the next segment is protected until the volley launches. */
function drawShield(g: Graphics, b: BossSnapshot) {
  g.fillStyle(0x57caff, 0.11).fillEllipse(
    b.x,
    b.y,
    bossConfig.width,
    bossConfig.height,
  );
  g.lineStyle(2, 0x8beaff, 0.85).strokeEllipse(
    b.x,
    b.y,
    bossConfig.width,
    bossConfig.height,
  );
}

/** Reveal a progressively brighter reactor through the damaged hull. */
function drawCore(g: Graphics, b: BossSnapshot) {
  if (b.stage > 1) {
    const r = b.stage === 3 ? 17 : 10;
    g.fillStyle(0xff320d, 0.55).fillCircle(b.x, b.y, r);
    g.fillStyle(0xffdb81).fillCircle(b.x, b.y, r * 0.5);
    for (const sign of [-1, 1])
      g.lineStyle(2, 0xff6725)
        .lineBetween(b.x, b.y, b.x + sign * r, b.y - 12)
        .lineBetween(b.x + sign * r, b.y - 12, b.x + sign * 2 * r, b.y - 9);
  }
}

/** Paint harmless burning debris venting outward from exploding hull nodes. */
function drawDebris(
  g: Graphics,
  cx: number,
  cy: number,
  age: number,
  seed: number,
) {
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 + seed * 0.7;
    const dist = 12 + age * 1.45;
    g.fillStyle(i % 2 === 0 ? 0xff7a33 : 0x262933, Math.max(0, 1 - age / 40));
    g.fillRect(cx + Math.cos(angle) * dist, cy + Math.sin(angle) * dist, 4, 3);
  }
}

/** Paint one chained detonation burst and optional expanding shockwave ring. */
function drawSingleBurst(
  g: Graphics,
  x: number,
  y: number,
  age: number,
  duration: number,
  maxRadius: number,
  reduced: boolean,
  seed: number,
) {
  if (age < 0 || age >= duration) return;
  const opacity = 1 - age / duration;
  const r = maxRadius * (reduced ? 0.55 : 0.25 + (1 - opacity) * 0.75);
  g.fillStyle(0xff4a0f, opacity * 0.5).fillCircle(x, y, r);
  g.fillStyle(0xffba44, opacity).fillCircle(x, y, r * 0.64);
  g.fillStyle(0xfff2c6, opacity).fillCircle(x, y, r * 0.32);
  if (!reduced) {
    g.lineStyle(2, 0xffbd69, opacity).strokeCircle(x, y, r * 1.3);
    drawDebris(g, x, y, age, seed);
  }
}

/** Paint sector-varied staggered component explosions followed by the final shockwave. */
function drawBursts(
  g: Graphics,
  x: number,
  y: number,
  tick: number,
  sector: number,
  reduced: boolean,
) {
  const order = getDetonationOrder(sector);
  for (let step = 0; step < 4; step++) {
    const nodeIdx = order[step] ?? step;
    const node = bossDestructionNodes[nodeIdx] ?? [0, 0];
    const age = tick - step * aftermath.impactIntervalTicks;
    drawSingleBurst(g, x + node[0], y + node[1], age, 48, 46, reduced, step);
  }
  const finalAge = tick - aftermath.chainTicks;
  if (finalAge >= 0 && finalAge < aftermath.rumbleDecayTicks) {
    drawSingleBurst(
      g,
      x,
      y,
      finalAge,
      aftermath.rumbleDecayTicks,
      98,
      reduced,
      sector,
    );
    if (!reduced) {
      const ringRadius = 36 + finalAge * 3.8;
      const alpha = Math.max(0, 1 - finalAge / aftermath.rumbleDecayTicks);
      g.lineStyle(4, 0xffe6b0, alpha * 0.75).strokeCircle(x, y, ringRadius);
    }
  }
}

/** Position and shade the approaching dark boss hull shadow during the 4–6 s stage. */
function updateShadowSprite(
  shadow: Phaser.GameObjects.Image,
  staging: BossStagingSnapshot | undefined,
  reduced: boolean,
): void {
  if (!staging || staging.phase !== "shadow") {
    shadow.setVisible(false);
    return;
  }
  const alpha = reduced
    ? 0.45 * staging.progress
    : 0.18 + 0.52 * staging.progress;
  const y = reduced
    ? bossConfig.patrolY - 120
    : -bossConfig.halfHeight - 10 + staging.progress * 32;
  shadow
    .setTexture(bossTextureKey(staging.sector))
    .setDisplaySize(bossConfig.width * 1.06, bossConfig.height * 1.06)
    .setPosition(viewport.width / 2, y)
    .setTint(0x04070e)
    .setAlpha(alpha)
    .setVisible(true);
}

/** Keep boss arrival shadows and chained destruction explosions in scene space. */
export function connectBossEffects(
  loop: EventLoop<Events>,
  scene: Phaser.Scene,
  reduced: () => boolean,
) {
  const g = scene.add.graphics().setDepth(2);
  const shadow = scene.add.image(0, 0, "boss-1").setVisible(false);
  const wreck = scene.add
    .image(0, 0, "boss-1")
    .setVisible(false)
    .setTint(0xc07152);
  let tick = 0;
  let sector = 1;
  let status: Events["render:run"]["status"] = "playing";
  let staging: BossStagingSnapshot | undefined;
  return combineUnsubscribes([
    loop.on("render:bossStaging", (event) => {
      staging = event.staging;
    }),
    loop.on("boss:defeated", ({ x, y, sector: bossSector }) => {
      tick = 0;
      sector = bossSector;
      wreck
        .setTexture(bossTextureKey(sector))
        .setDisplaySize(bossConfig.width, bossConfig.height)
        .setPosition(x, Math.max(y, bossConfig.halfHeight));
    }),
    loop.on("move", () => {
      if (status === "destroying" && tick < aftermath.burstTicks) tick++;
    }),
    loop.on("render:run", (event) => {
      status = event.status;
    }),
    loop.on("present", () => {
      g.clear();
      updateShadowSprite(shadow, staging, reduced());
      const exploding = status === "destroying" && tick < aftermath.burstTicks;
      wreck.setVisible(exploding);
      if (exploding) {
        const fade = Math.max(0, 1 - tick / Math.max(1, aftermath.chainTicks));
        wreck.setAlpha(fade);
        drawBursts(g, wreck.x, wreck.y, tick, sector, reduced());
      }
    }),
  ]);
}
