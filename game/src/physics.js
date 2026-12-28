// Stone physics: rolling friction, handle-driven curl, sweeping and
// elastic stone-on-stone collisions. Pure functions over plain stone
// objects so the AI planner and the aim predictor can simulate freely.

import { DELIVERY, HOUSE, ICE, SHEET, STONE_RADIUS, clamp, distance } from "./config.js";

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 0, // -1 (counter-clockwise handle) .. 1 (clockwise)
    angle: 0, // visual rotation of the handle
    moving: false,
    delivered: false, // has this stone been thrown this end?
    touched: false, // did the delivered stone touch another stone?
    removed: false,
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

// One integration step for every stone on the sheet.
// `sweepingId` is the id of the stone currently being swept, if any.
// Returns a list of collision events { a, b, impact } for sound/effects.
export function stepStones(stones, dt, sweepingId = -1) {
  const collisions = [];
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    for (const stone of stones) {
      if (stone.removed) continue;
      const speed = speedOf(stone);
      if (speed <= 0) continue;
      const swept = stone.id === sweepingId;
      const friction = ICE.friction * (swept ? ICE.sweptFrictionScale : 1);
      // Curl: the handle makes the stone bend sideways, and the bend
      // sharpens as the stone slows (the classic curling "curl").
      const curlScale = clamp(150 / Math.max(speed, 40), 0.32, 1.9);
      const curl =
        stone.spin *
        ICE.curlStrength *
        curlScale *
        (swept ? ICE.sweptCurlScale : 1);
      const ux = stone.vx / speed;
      const uy = stone.vy / speed;
      // Lateral direction, 90 degrees clockwise from travel for +spin.
      stone.vx += -uy * curl * h;
      stone.vy += ux * curl * h;
      const newSpeed = Math.max(0, speed - friction * h);
      if (newSpeed < ICE.stopSpeed && speed < ICE.stopSpeed * 2.2) {
        stone.vx = 0;
        stone.vy = 0;
      } else {
        const scale = newSpeed / Math.max(speedOf(stone), 0.0001);
        stone.vx *= scale;
        stone.vy *= scale;
      }
      stone.x += stone.vx * h;
      stone.y += stone.vy * h;
      stone.angle += stone.spin * h * 1.6;
    }
    resolveCollisions(stones, collisions);
  }
  for (const stone of stones) {
    stone.moving = speedOf(stone) > 0;
  }
  return collisions;
}

function resolveCollisions(stones, events) {
  const diameter = STONE_RADIUS * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.removed) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.removed) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= diameter || dist === 0) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      // Separate overlapping stones evenly.
      const overlap = (diameter - dist) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      // Equal masses: exchange the normal component of velocity,
      // scaled by restitution. Tangential velocity is mostly kept,
      // which is what makes thin hits and rolls possible.
      const aNormal = a.vx * nx + a.vy * ny;
      const bNormal = b.vx * nx + b.vy * ny;
      const closing = aNormal - bNormal;
      if (closing <= 0) continue;
      const impulse = ((1 + ICE.restitution) / 2) * closing;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;
      // A struck stone picks up a little handle from the hit.
      b.spin = clamp(b.spin + (a.spin - b.spin) * 0.25, -1, 1);
      a.touched = true;
      b.touched = true;
      if (closing > 18) events.push({ a: a.id, b: b.id, impact: closing });
    }
  }
}

export function anyMoving(stones) {
  return stones.some((s) => !s.removed && speedOf(s) > 0);
}

// A stone is out of play when it fully crosses a side line or the
// back line, or comes back over the near hog line.
export function isOutOfPlay(stone) {
  if (stone.x - STONE_RADIUS > SHEET.backX) return true;
  if (stone.y - STONE_RADIUS < SHEET.top) return true;
  if (stone.y + STONE_RADIUS > SHEET.bottom) return true;
  if (stone.x + STONE_RADIUS < SHEET.nearHogX && stone.delivered) return true;
  return false;
}

export function inHouse(stone) {
  return distance(stone.x, stone.y, HOUSE.x, HOUSE.y) <= HOUSE.rings[0] + STONE_RADIUS;
}

export function inFreeGuardZone(stone) {
  return (
    stone.x + STONE_RADIUS > SHEET.farHogX &&
    stone.x - STONE_RADIUS < SHEET.teeX &&
    !inHouse(stone) &&
    Math.abs(stone.y - SHEET.centreY) < HOUSE.rings[0]
  );
}

// Simulate a delivery from the hack and return sampled points, used by
// the aim predictor (ghost path) and by the AI shot planner.
// The input stone list is not mutated.
export function simulateShot(stones, shot, options = {}) {
  const sim = cloneStones(stones).filter((s) => !s.removed);
  const thrown = makeStone(shot.team, DELIVERY.releaseX, SHEET.centreY);
  thrown.vx = Math.cos(shot.angle) * shot.speed;
  thrown.vy = Math.sin(shot.angle) * shot.speed;
  thrown.spin = shot.spin;
  thrown.delivered = true;
  sim.push(thrown);
  const path = [];
  const dt = 1 / 120;
  let firstContact = null;
  for (let t = 0; t < 14; t += dt) {
    const events = stepStones(sim, dt, options.sweep ? thrown.id : -1);
    if (!firstContact && events.length) {
      firstContact = { x: thrown.x, y: thrown.y, t };
    }
    if (options.samplePath && Math.round(t / dt) % 6 === 0) {
      path.push({ x: thrown.x, y: thrown.y });
    }
    if (!anyMoving(sim)) break;
  }
  return { stones: sim, thrown, path, firstContact };
}

// Who is counting right now, and by how much?
// Returns { team: 0|1|null, points, counting: [stoneIds], closest }
export function scorePosition(stones) {
  const inPlay = stones.filter((s) => !s.removed && inHouse(s));
  if (!inPlay.length) return { team: null, points: 0, counting: [], closest: null };
  const ranked = inPlay
    .map((s) => ({ stone: s, d: distance(s.x, s.y, HOUSE.x, HOUSE.y) }))
    .sort((p, q) => p.d - q.d);
  const leader = ranked[0].stone.team;
  const counting = [];
  for (const entry of ranked) {
    if (entry.stone.team !== leader) break;
    counting.push(entry.stone.id);
  }
  return {
    team: leader,
    points: counting.length,
    counting,
    closest: ranked[0].stone,
  };
}
