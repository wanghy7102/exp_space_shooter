import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events, ProjectileSnapshot } from "../events/types";

/** Expose positions for fixture playtests without coupling them to sprite colors. */
export function connectBattleProbe(
  loop: EventLoop<Events>,
  canvas: HTMLCanvasElement,
): Unsubscribe {
  if (!import.meta.env.DEV || import.meta.env.MODE !== "browser-test")
    return () => undefined;

  let playerX: number | null = null;
  let bossX: number | null = null;
  let targetX: number | null = null;
  let shots: readonly ProjectileSnapshot[] = [];
  return combineUnsubscribes([
    loop.on("render:player", ({ player }) => {
      playerX = player.lives > 0 ? player.x : null;
    }),
    loop.on("render:boss", ({ boss }) => {
      bossX = boss?.x ?? null;
    }),
    loop.on("render:enemies", ({ enemies }) => {
      targetX = enemies.find((enemy) => enemy.kind === "shooter")?.x ?? null;
    }),
    loop.on("render:projectiles", ({ projectiles }) => {
      shots = projectiles;
    }),
    loop.on("present", () => {
      canvas.dataset.battleProbe = JSON.stringify({
        playerX,
        bossX,
        targetX: bossX ?? targetX,
        threatX:
          playerX === null ? null : (closestThreat(shots, playerX)?.x ?? null),
      });
    }),
    () => delete canvas.dataset.battleProbe,
  ]);
}

/** Find the leading enemy shot within the test pilot's horizontal dodge window. */
function closestThreat(
  shots: readonly ProjectileSnapshot[],
  playerX: number,
): ProjectileSnapshot | undefined {
  let closest: ProjectileSnapshot | undefined;
  for (const shot of shots) {
    if (shot.owner !== "enemy" || shot.y < 240 || shot.y > 600) continue;
    if (Math.abs(shot.x - playerX) > 75) continue;
    if (!closest || shot.y > closest.y) closest = shot;
  }
  return closest;
}
