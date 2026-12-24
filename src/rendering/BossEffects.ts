import type Phaser from "phaser";
import {
  aftermath,
  bossConfig,
  rewardModules,
  type RewardTrackId,
} from "../config/campaign";
import { combineUnsubscribes, type EventLoop } from "../events/EventLoop";
import type { BossSnapshot, Events } from "../events/types";
import { bossTextureKey } from "./ShipSprites";

type Graphics = Phaser.GameObjects.Graphics;
const moduleColors: Readonly<Record<RewardTrackId, number>> = {
  damage: 0xffad56,
  shield: 0x5ae6fc,
  speed: 0xb99aff,
};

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

/** Paint a staggered series of blasts with a steady, fading core in reduced motion. */
function drawBursts(
  g: Graphics,
  x: number,
  y: number,
  tick: number,
  reduced: boolean,
) {
  const points = [
    [-66, 9],
    [58, -12],
    [-24, -23],
    [32, 18],
    [0, 0],
  ] as const;
  const intervalTicks = 11;
  const duration = aftermath.burstTicks - (points.length - 1) * intervalTicks;
  points.forEach(([dx, dy], index) => {
    const age = tick - index * intervalTicks;
    if (age < 0 || age >= duration) return;
    const opacity = 1 - age / duration;
    const r =
      (index === points.length - 1 ? 90 : 45) *
      (reduced ? 0.55 : 1 - opacity * 0.75);
    g.fillStyle(0xff4a0f, opacity * 0.5).fillCircle(x + dx, y + dy, r);
    g.fillStyle(0xffba44, opacity).fillCircle(x + dx, y + dy, r * 0.64);
    g.fillStyle(0xfff2c6, opacity).fillCircle(x + dx, y + dy, r * 0.32);
    if (!reduced)
      g.lineStyle(2, 0xffbd69, opacity).strokeCircle(x + dx, y + dy, r * 1.3);
  });
}

/** Render a plasma bolt, shield and twin thrust chevrons at their collision centers. */
function drawModules(g: Graphics) {
  for (const { id, x } of rewardModules) {
    const y = aftermath.moduleY;
    const color = moduleColors[id];
    for (let r = 46; r > 26; r -= 4)
      g.fillStyle(color, 0.075).fillCircle(x, y, r);
    g.fillStyle(0x091425).fillCircle(x, y, 30);
    g.lineStyle(2, color)
      .strokeCircle(x, y, 30)
      .lineStyle(1, color, 0.6)
      .strokeCircle(x, y, aftermath.radius);
    g.fillStyle(color);
    if (id === "damage") {
      g.fillTriangle(x + 8, y - 21, x - 13, y + 3, x + 2, y + 3).fillTriangle(
        x - 8,
        y + 21,
        x + 13,
        y - 3,
        x - 2,
        y - 3,
      );
    } else if (id === "shield") {
      g.fillRoundedRect(x - 14, y - 15, 28, 20, 4).fillTriangle(
        x - 14,
        y + 2,
        x + 14,
        y + 2,
        x,
        y + 19,
      );
      g.fillStyle(0x15456e).fillTriangle(x, y - 10, x + 10, y - 10, x, y + 13);
    } else {
      for (const offset of [-8, 5])
        g.lineStyle(5, color)
          .lineBetween(x - 14, y + offset + 6, x, y + offset - 4)
          .lineBetween(x, y + offset - 4, x + 14, y + offset + 6);
    }
  }
}

/** Allocate the wreck and reward labels once per scene. */
function createAftermathArt(scene: Phaser.Scene) {
  const label = (x: number, y: number, text: string, size: number) =>
    scene.add
      .text(x, y, text, {
        fontFamily: "monospace",
        fontSize: size + "px",
        fontStyle: "bold",
        color: "#ecf8ff",
        stroke: "#060b19",
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(3)
      .setVisible(false);
  const bonus = label(240, 234, "", 14).setAlign("center");
  const labels = [
    bonus,
    label(240, 188, "FLY INTO ONE UPGRADE", 21),
    ...rewardModules.map(({ id, x, label: name }) =>
      label(x, aftermath.moduleY + 61, name, 17).setTint(moduleColors[id]),
    ),
  ];
  const wreck = scene.add
    .image(0, 0, "boss-1")
    .setVisible(false)
    .setTint(0xc07152);
  return { wreck, labels, bonus };
}
/** Fit the settled bonus breakdown above the pickup lane. */
function bonusLines(breakdown: Events["score:bonusesSettled"]["breakdown"]) {
  return [
    `SECTOR BONUS  +${breakdown.totalBonus}`,
    `Accuracy +${breakdown.accuracyBonus}   Survival +${breakdown.survivalBonus}   Flawless +${breakdown.flawlessBonus}`,
  ];
}
/** Keep wreckage and labels in scene space, driven by simulation ticks even under pause. */
export function connectBossEffects(
  loop: EventLoop<Events>,
  scene: Phaser.Scene,
  reduced: () => boolean,
) {
  const g = scene.add.graphics().setDepth(2);
  const { wreck, labels, bonus } = createAftermathArt(scene);
  let tick = 0;
  let status: Events["render:run"]["status"] = "playing";
  return combineUnsubscribes([
    loop.on("boss:defeated", ({ x, y, sector }) => {
      tick = 0;
      wreck
        .setTexture(bossTextureKey(sector))
        .setDisplaySize(bossConfig.width, bossConfig.height)
        .setPosition(x, Math.max(y, bossConfig.halfHeight));
    }),
    loop.on("move", () => {
      if (tick < aftermath.burstTicks) tick++;
    }),
    loop.on("score:bonusesSettled", ({ breakdown }) => {
      bonus.setText(bonusLines(breakdown));
    }),
    loop.on("render:run", (event) => {
      status = event.status;
    }),
    loop.on("present", () => {
      g.clear();
      const exploding = status === "destroying" && tick < aftermath.burstTicks;
      wreck.setVisible(exploding);
      if (exploding) {
        wreck.setAlpha(1 - tick / aftermath.burstTicks);
        drawBursts(g, wreck.x, wreck.y, tick, reduced());
      }
      for (const text of labels) text.setVisible(status === "choosing");
      if (status === "choosing") drawModules(g);
    }),
  ]);
}
