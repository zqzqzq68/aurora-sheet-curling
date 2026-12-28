// The opposing skip. Rather than scripted shots, it plans: it builds a
// list of candidate deliveries (draws, guards, takeouts, freezes, taps),
// simulates every one through the real physics, scores the resulting
// position, and throws the best — with a little human error on top.

import { DELIVERY, HOUSE, SHEET, STONE_RADIUS, clamp, distance } from "./config.js";
import { inHouse, scorePosition, simulateShot } from "./physics.js";

// Rough positional value from `team`'s point of view. Counting stones
// dominate; shot stone proximity, guards and buried stones add flavour.
export function evaluatePosition(stones, team, hammerTeam, stonesLeft) {
  const score = scorePosition(stones);
  let value = 0;
  if (score.team === team) value += 3.2 * score.points;
  else if (score.team !== null) value -= 3.2 * score.points;

  for (const stone of stones) {
    if (stone.removed) continue;
    const d = distance(stone.x, stone.y, HOUSE.x, HOUSE.y);
    const mine = stone.team === team;
    const sign = mine ? 1 : -1;
    if (inHouse(stone)) {
      // Closer to the button is better; the button itself is gold.
      value += sign * (1.5 * Math.exp(-d / 55) + 0.35);
    } else if (stone.x > SHEET.farHogX && stone.x < SHEET.teeX) {
      // A guard in front of the house protects what is behind it.
      const centred = 1 - Math.abs(stone.y - SHEET.centreY) / 150;
      value += sign * 0.38 * Math.max(0, centred);
    }
  }
  // With hammer and the last stone, a blank end is acceptable; without
  // hammer, stealing matters more, so value counting a touch higher.
  if (hammerTeam !== team && stonesLeft <= 1 && score.team === team) value += 0.8;
  return value;
}

function speedForDistance(dist) {
  // Invert the friction model: v = sqrt(2 * a * d), with a small margin
  // because curl bleeds a little forward speed.
  return Math.sqrt(2 * 52 * Math.max(dist, 1)) * 1.015;
}

// Candidate target points, expressed as where the stone should finish
// (draws/guards) or which stone it should strike (takeouts/taps).
function candidateTargets(stones, team) {
  const targets = [];
  const mine = stones.filter((s) => !s.removed && s.team === team);
  const theirs = stones.filter((s) => !s.removed && s.team !== team);
  const score = scorePosition(stones);

  // Draws: button, either side of the button, back of the house.
  targets.push({ kind: "draw", x: HOUSE.x, y: HOUSE.y, weight: 1 });
  targets.push({ kind: "draw", x: HOUSE.x - 34, y: HOUSE.y - 42, weight: 1 });
  targets.push({ kind: "draw", x: HOUSE.x - 34, y: HOUSE.y + 42, weight: 1 });
  targets.push({ kind: "draw", x: HOUSE.x + 52, y: HOUSE.y, weight: 0.92 });
  // Guards: centre guard and corner guards.
  targets.push({ kind: "guard", x: SHEET.teeX - 205, y: SHEET.centreY, weight: 0.9 });
  targets.push({ kind: "guard", x: SHEET.teeX - 185, y: SHEET.centreY - 86, weight: 0.85 });
  targets.push({ kind: "guard", x: SHEET.teeX - 185, y: SHEET.centreY + 86, weight: 0.85 });
  // Come-around behind a guard when the house is already ours to protect.
  if (score.team === team && mine.length) {
    targets.push({ kind: "draw", x: HOUSE.x - 58, y: HOUSE.y, weight: 1.05 });
  }
  // Takeouts and taps on every opposing stone in or near the house.
  for (const stone of theirs) {
    const d = distance(stone.x, stone.y, HOUSE.x, HOUSE.y);
    if (d < HOUSE.rings[0] + 90) {
      targets.push({ kind: "takeout", stone, weight: 1.1 });
      targets.push({ kind: "tap", stone, weight: 0.95 });
      targets.push({ kind: "freeze", stone, weight: 0.9 });
    }
  }
  // Raise one of our own guards into the house.
  for (const stone of mine) {
    if (!inHouse(stone) && stone.x > SHEET.farHogX && stone.x < SHEET.teeX) {
      targets.push({ kind: "raise", stone, weight: 0.8 });
    }
  }
  return targets;
}

function shotForTarget(target, team, spin) {
  const startX = DELIVERY.releaseX;
  const startY = SHEET.centreY;
  let aimX;
  let aimY;
  let speed;
  if (target.kind === "takeout") {
    aimX = target.stone.x;
    aimY = target.stone.y;
    speed = speedForDistance(distance(startX, startY, aimX, aimY)) * 1.62;
  } else if (target.kind === "tap" || target.kind === "raise") {
    aimX = target.stone.x;
    aimY = target.stone.y;
    speed = speedForDistance(distance(startX, startY, aimX, aimY)) * 1.22;
  } else if (target.kind === "freeze") {
    aimX = target.stone.x - STONE_RADIUS * 2 - 2;
    aimY = target.stone.y;
    speed = speedForDistance(distance(startX, startY, aimX, aimY));
  } else {
    aimX = target.x;
    aimY = target.y;
    speed = speedForDistance(distance(startX, startY, aimX, aimY));
  }
  // Aim off for the curl: the stone bends toward the handle side, so
  // start it on the opposite side of the target line.
  const travel = distance(startX, startY, aimX, aimY);
  const curlAllowance = spin * clamp(travel * 0.058, 0, 60);
  const angle = Math.atan2(aimY - curlAllowance - startY, aimX - startX);
  return {
    team,
    angle,
    speed: clamp(speed, DELIVERY.minSpeed, DELIVERY.maxSpeed),
    spin,
    kind: target.kind,
  };
}

const SHOT_NAMES = {
  draw: "draws to the house",
  guard: "puts up a guard",
  takeout: "calls the takeout",
  tap: "taps it back",
  freeze: "freezes onto it",
  raise: "raises the guard",
};

// Plan and return the AI's delivery { angle, speed, spin, kind, label }.
export function planAiShot(state, difficulty, random = Math.random) {
  const team = state.turnTeam;
  const stonesLeft = state.stonesLeft[team];
  const candidates = [];
  for (const target of candidateTargets(state.stones, team)) {
    for (const spin of [0.75, -0.75]) {
      const base = shotForTarget(target, team, spin);
      // Small variations around each idea; the planner keeps the best.
      for (const speedScale of [0.985, 1, 1.015]) {
        for (const angleShift of [-0.004, 0, 0.004]) {
          candidates.push({
            ...base,
            speed: clamp(base.speed * speedScale, DELIVERY.minSpeed, DELIVERY.maxSpeed),
            angle: base.angle + angleShift,
            weight: target.weight,
          });
        }
      }
    }
  }
  let best = null;
  for (const candidate of candidates) {
    const result = simulateShot(state.stones, candidate);
    let value = evaluatePosition(result.stones, team, state.hammerTeam, stonesLeft);
    value *= candidate.weight;
    // Prefer not to throw the stone through the house for nothing.
    if (result.thrown.removed) value -= 0.4;
    if (!best || value > best.value) best = { ...candidate, value };
  }
  // Human error, scaled by difficulty. Lower `plan` also sometimes
  // picks a merely-good idea instead of the best one.
  if (random() > difficulty.plan && candidates.length > 4) {
    const pick = candidates[Math.floor(random() * candidates.length)];
    best = { ...pick, value: 0 };
  }
  const gauss = () => (random() + random() + random() - 1.5) / 1.5;
  best.speed = clamp(
    best.speed * (1 + gauss() * difficulty.powerError),
    DELIVERY.minSpeed,
    DELIVERY.maxSpeed,
  );
  best.angle += gauss() * difficulty.angleError;
  best.label = SHOT_NAMES[best.kind] || "delivers";
  return best;
}
