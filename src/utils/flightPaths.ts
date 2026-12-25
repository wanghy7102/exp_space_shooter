import {
  formationConfig,
  enemyConfig,
  viewport,
  type FlightPath,
} from "../config";

interface Flight {
  x: number;
  y: number;
  ageTicks: number;
  speedMultiplier: number;
  diveX?: number;
  readonly spawnX: number;
}

const { entryHeight, lowerEntryY, flankProtectionTicks } = formationConfig;
const sweepTicks = 88;
const lowerClimbTicks = 78;
const diveTicks = 85;
const cruiseSpeedPxPerTick = 1.9;
const sideSpeedPxPerTick = 4;
const lowerClimbSpeedXPxPerTick = 2.8;
const lowerClimbSpeedYPxPerTick = -1.9;
const diveSpeedPxPerTick = 3.9;
const staggerPixelsPerTick = 6;

/** Return true when a flight path is one of the bottom-quarter flanking sweeps. */
export function isLowerFlank(
  path?: FlightPath,
): path is "lower-left" | "lower-right" {
  return path === "lower-left" || path === "lower-right";
}

/** Return true once an enemy hull sits completely inside the logical viewport. */
export function isFullyVisibleInViewport(x: number, y: number): boolean {
  return (
    x >= enemyConfig.halfWidth &&
    x <= viewport.width - enemyConfig.halfWidth &&
    y >= enemyConfig.halfHeight &&
    y <= viewport.height - enemyConfig.halfHeight
  );
}

/** Aim once using the previous player position and withdraw toward the nearer flank. */
function dive(ship: Flight, targetX: number, elapsed: number): void {
  if (elapsed > diveTicks) {
    ship.x +=
      ship.x < viewport.width / 2 ? -sideSpeedPxPerTick : sideSpeedPxPerTick;
    ship.y -= cruiseSpeedPxPerTick;
    return;
  }
  ship.diveX ??= (targetX - ship.x) / diveTicks;
  ship.x += ship.diveX;
  ship.y += diveSpeedPxPerTick;
}

/** Start side files just outside the hull boundary. Top entries use the scheduled lane. */
export function sideEntry({
  path,
  x,
  y,
}: {
  path?: FlightPath;
  x: number;
  y: number;
}) {
  if (path === "left") return { x: -enemyConfig.halfWidth, y: entryHeight };
  if (path === "right") {
    return { x: viewport.width + enemyConfig.halfWidth, y: entryHeight };
  }
  if (path === "lower-left") {
    return { x: -enemyConfig.halfWidth, y: y > 0 ? y : lowerEntryY };
  }
  if (path === "lower-right") {
    return {
      x: viewport.width + enemyConfig.halfWidth,
      y: y > 0 ? y : lowerEntryY,
    };
  }
  return { x, y };
}

/**
 * Predict the position where a lower-flank ship exits its 45-tick full-visibility
 * protection window so `WaveDirector` can delay unsafe entries before spawning.
 */
export function flankProtectionEndPoint(
  path: "lower-left" | "lower-right",
  entryY: number,
  speedMultiplier: number,
): { readonly x: number; readonly y: number } {
  const start = sideEntry({ path, x: 0, y: entryY });
  const sim: Flight = {
    x: start.x,
    y: start.y,
    ageTicks: 0,
    speedMultiplier,
    spawnX: start.x,
  };
  let visibleTicks = 0;
  // Valid independently of targetX because visibleTicks passes 45 before lowerClimbTicks (78).
  for (let tick = 0; tick < lowerClimbTicks + diveTicks; tick++) {
    sim.ageTicks += 1;
    advanceFormation(sim, path, viewport.width / 2);
    if (isFullyVisibleInViewport(sim.x, sim.y)) {
      visibleTicks += 1;
      if (visibleTicks > flankProtectionTicks) break;
    }
  }
  return { x: sim.x, y: sim.y };
}

/** Pick whichever bottom-quarter entry altitude maximizes clearance from the player. */
export function selectSafeFlankAltitude(
  path: "lower-left" | "lower-right",
  speedMultiplier: number,
  playerX: number,
  playerY: number,
): number {
  const minEnd = flankProtectionEndPoint(
    path,
    formationConfig.lowerMinEntryY,
    speedMultiplier,
  );
  const maxEnd = flankProtectionEndPoint(
    path,
    formationConfig.lowerMaxEntryY,
    speedMultiplier,
  );
  const minClearance = Math.hypot(minEnd.x - playerX, minEnd.y - playerY);
  const maxClearance = Math.hypot(maxEnd.x - playerX, maxEnd.y - playerY);
  return minClearance >= maxClearance
    ? formationConfig.lowerMinEntryY
    : formationConfig.lowerMaxEntryY;
}

/** Climb inward from a bottom-quarter flank edge before breaking into a dive. */
function advanceLowerFlank(
  ship: Flight,
  path: "lower-left" | "lower-right",
  targetX: number,
): void {
  const dir = path === "lower-left" ? 1 : -1;
  if (ship.ageTicks <= lowerClimbTicks) {
    ship.x += dir * lowerClimbSpeedXPxPerTick;
    ship.y += lowerClimbSpeedYPxPerTick * ship.speedMultiplier;
    return;
  }
  dive(ship, targetX, ship.ageTicks - lowerClimbTicks);
}

/** Keep wing spacing until breakaway, lock aim once, then peel back toward the flank. */
export function advanceFormation(
  ship: Flight,
  path: FlightPath,
  targetX: number,
): void {
  if (isLowerFlank(path)) {
    advanceLowerFlank(ship, path, targetX);
    return;
  }

  const side = path === "left" || path === "right";
  const age = ship.ageTicks;
  // Stagger the break by lane so mirrored escorts do not dive as a single stack.
  const breakTick =
    sweepTicks + (side ? 0 : Math.round(ship.spawnX / staggerPixelsPerTick));
  if (age <= breakTick || path === "row" || path === "gunner") {
    if (side) ship.x += (path === "left" ? 1 : -1) * sideSpeedPxPerTick;
    ship.y += cruiseSpeedPxPerTick * ship.speedMultiplier;
    return;
  }
  dive(ship, targetX, age - breakTick);
}
