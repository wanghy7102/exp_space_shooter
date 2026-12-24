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
const { entryHeight } = formationConfig;
const sweepTicks = 88;
const diveTicks = 85;
const cruiseSpeed = 1.9;
const sideSpeed = 4;
const diveSpeed = 3.9;
const staggerPixelsPerTick = 6;

/** Aim once using the previous player position and withdraw toward the nearer flank. */
function dive(ship: Flight, targetX: number, elapsed: number): void {
  if (elapsed > diveTicks) {
    ship.x += ship.x < viewport.width / 2 ? -sideSpeed : sideSpeed;
    ship.y -= cruiseSpeed;
    return;
  }
  ship.diveX ??= (targetX - ship.x) / diveTicks;
  ship.x += ship.diveX;
  ship.y += diveSpeed;
}

/** Start diagonal files just outside the hull boundary. Top entries use the scheduled lane. */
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
  if (path === "right")
    return { x: viewport.width + enemyConfig.halfWidth, y: entryHeight };
  return { x, y };
}

/** Keep wing spacing until breakaway, lock aim once, then peel back toward the flank. */
export function advanceFormation(
  ship: Flight,
  path: FlightPath,
  targetX: number,
): void {
  const side = path === "left" || path === "right";
  const age = ship.ageTicks;
  // Stagger the break by lane so mirrored escorts do not dive as a single stack.
  const breakTick =
    sweepTicks + (side ? 0 : Math.round(ship.spawnX / staggerPixelsPerTick));
  if (age <= breakTick || path === "row" || path === "gunner") {
    if (side) ship.x += (path === "left" ? 1 : -1) * sideSpeed;
    ship.y += cruiseSpeed * ship.speedMultiplier;
    return;
  }
  dive(ship, targetX, age - breakTick);
}
