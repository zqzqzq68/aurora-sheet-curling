// Aurora Sheet — match flow, input and the render loop.
// You skip Aurora (teal) against the Ember skip: aim with the mouse,
// set the handle, charge the weight, deliver, then sweep your stone
// home. Full ends, hammer, free-guard-zone and hog-line rules included.

import {
  DELIVERY,
  DIFFICULTIES,
  HOUSE,
  SHEET,
  STONES_PER_END,
  TEAMS,
  clamp,
  distance,
} from "./config.js";
import {
  anyMoving,
  cloneStones,
  inFreeGuardZone,
  inHouse,
  isOutOfPlay,
  makeStone,
  scorePosition,
  simulateShot,
  speedOf,
  stepStones,
} from "./physics.js";
import { planAiShot } from "./ai.js";
import { SoundBank } from "./audio.js";
import {
  drawAimGuide,
  drawArena,
  drawBrushTrail,
  drawParticles,
  drawPlayer,
  drawSheet,
  drawStone,
} from "./render.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const els = {
  menu: document.getElementById("menu"),
  banner: document.getElementById("banner"),
  message: document.getElementById("message"),
  turnLabel: document.getElementById("turn-label"),
  stonesLeft: document.getElementById("stones-left"),
  endLabel: document.getElementById("end-label"),
  hammerLabel: document.getElementById("hammer-label"),
  scoreHead: document.getElementById("score-head"),
  scoreBody: document.getElementById("score-body"),
  powerFill: document.getElementById("power-fill"),
  powerMark: document.getElementById("power-mark"),
  spinReadout: document.getElementById("spin-readout"),
  optEnds: document.getElementById("opt-ends"),
  optDifficulty: document.getElementById("opt-difficulty"),
};
const sound = new SoundBank();

const state = {
  phase: "menu", // menu | aim | charging | delivering | sliding | aiWait | endDone | gameOver | demo
  stones: [],
  end: 1,
  totalEnds: 6,
  difficulty: "club",
  hammerTeam: 1,
  turnTeam: 0,
  thrown: [0, 0],
  scores: [[], []], // per-end points by team
  aimAngle: 0,
  spin: 0.6,
  power: 0.3,
  suggestedPower: 0.3,
  chargeStart: 0,
  activeStone: null,
  delivery: null,
  snapshot: null,
  trail: [],
  particles: [],
  sweeping: false,
  aiSweepPlan: false,
  bannerUntil: 0,
  phaseTimer: 0,
  countingIds: [],
  lastShotLabel: "",
  time: 0,
};

function stonesLeft(team) {
  return STONES_PER_END - state.thrown[team];
}

function setMessage(text) {
  els.message.textContent = text;
}

function showBanner(text, seconds = 2.6) {
  els.banner.textContent = text;
  els.banner.classList.remove("hidden");
  state.bannerUntil = state.time + seconds;
}

function powerToSpeed(power) {
  return DELIVERY.minSpeed + (DELIVERY.maxSpeed - DELIVERY.minSpeed) * power;
}

function speedToPower(speed) {
  return clamp(
    (speed - DELIVERY.minSpeed) / (DELIVERY.maxSpeed - DELIVERY.minSpeed),
    0,
    1,
  );
}

// Speed that stops a stone after travelling `dist` on unswept ice.
function drawSpeedFor(dist) {
  return Math.sqrt(2 * 52 * Math.max(dist, 1)) * 1.015;
}

function resetMatch() {
  state.totalEnds = Number(els.optEnds.value) || 6;
  state.difficulty = els.optDifficulty.value;
  state.scores = [[], []];
  state.end = 1;
  state.hammerTeam = 1; // Ember has hammer first; you throw first stone.
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.thrown = [0, 0];
  state.trail = [];
  state.particles = [];
  state.countingIds = [];
  state.activeStone = null;
  state.turnTeam = 1 - state.hammerTeam;
  updateScoreboard();
  beginTurn();
}

function beginTurn() {
  state.snapshot = cloneStones(state.stones);
  state.trail = [];
  if (state.turnTeam === 0) {
    state.phase = "aim";
    state.power = state.suggestedPower;
    const left = stonesLeft(0);
    els.turnLabel.textContent =
      left === 1 ? "Your last stone" : `Your stone · ${left} to throw`;
    setMessage(
      "Aim with the mouse, Q/E for handle, hold Space or mouse to charge weight, release to deliver.",
    );
  } else {
    state.phase = "aiWait";
    state.phaseTimer = 0.9;
    els.turnLabel.textContent = "Ember to throw";
    setMessage("The Ember skip studies the house…");
  }
  updateTurnPanel();
}

function updateTurnPanel() {
  const team = TEAMS[state.turnTeam];
  els.stonesLeft.innerHTML = "";
  for (let i = 0; i < STONES_PER_END; i++) {
    const pip = document.createElement("span");
    pip.className = "pip" + (i < state.thrown[state.turnTeam] ? " spent" : "");
    pip.style.setProperty("--pip", team.colour);
    els.stonesLeft.appendChild(pip);
  }
  els.endLabel.textContent = `End ${state.end} of ${state.totalEnds}`;
  els.hammerLabel.textContent = `Hammer: ${TEAMS[state.hammerTeam].name}`;
  els.spinReadout.textContent = `handle ${state.spin >= 0 ? "+" : ""}${state.spin.toFixed(2)}`;
  els.powerMark.style.left = `${state.suggestedPower * 100}%`;
}

function updateScoreboard() {
  const ends = Math.max(state.totalEnds, state.scores[0].length);
  let head = "<th></th>";
  for (let e = 1; e <= ends; e++) head += `<th>${e}</th>`;
  head += "<th>Total</th>";
  els.scoreHead.innerHTML = head;
  els.scoreBody.innerHTML = TEAMS.map((team) => {
    let row = `<td class="team-name">${team.name}${
      state.hammerTeam === team.id ? ' <span class="hammer-dot" title="Hammer">⚒</span>' : ""
    }</td>`;
    let total = 0;
    for (let e = 0; e < ends; e++) {
      const value = state.scores[team.id][e];
      if (typeof value === "number") total += value;
      row += `<td>${typeof value === "number" ? value : "·"}</td>`;
    }
    row += `<td class="total">${total}</td>`;
    return `<tr class="row-${team.name.toLowerCase()}">${row}</tr>`;
  }).join("");
  updateTurnPanel();
}

function totalScore(team) {
  return state.scores[team].reduce((sum, v) => sum + (v || 0), 0);
}

// ---- Delivery -----------------------------------------------------------

function deliver(shot) {
  const stone = makeStone(shot.team, SHEET.hackX, SHEET.centreY);
  stone.spin = shot.spin;
  stone.delivered = true;
  state.stones.push(stone);
  state.activeStone = stone;
  state.thrown[shot.team] += 1;
  state.delivery = { shot, t: 0, stone };
  state.phase = "delivering";
  state.aiSweepPlan = shot.team === 1 && Math.random() < 0.75;
  sound.ensure();
  sound.startRumble();
  updateTurnPanel();
}

function releaseStone() {
  const { shot, stone } = state.delivery;
  stone.x = DELIVERY.releaseX;
  stone.y = SHEET.centreY;
  stone.vx = Math.cos(shot.angle) * shot.speed;
  stone.vy = Math.sin(shot.angle) * shot.speed;
  state.phase = "sliding";
  sound.release();
  if (shot.team === 0) {
    setMessage("Away! Hold S or the mouse to sweep — sweeping carries it farther and straighter.");
  }
}

function finishShot() {
  sound.stopRumble();
  const thrownStone = state.activeStone;
  state.activeStone = null;
  state.sweeping = false;

  // Free guard zone: among the first five stones of the end, a guard
  // in the zone cannot be removed by the opponent. If it was, restore
  // the sheet and remove the delivered stone instead.
  const stonesThrownTotal = state.thrown[0] + state.thrown[1];
  if (stonesThrownTotal <= 5 && state.snapshot) {
    const violated = state.snapshot.some((before) => {
      if (before.team === thrownStone.team || !inFreeGuardZone(before)) return false;
      const now = state.stones.find((s) => s.id === before.id);
      return !now || now.removed || isOutOfPlay(now);
    });
    if (violated) {
      state.stones = state.snapshot;
      showBanner("Free guard zone — guard restored, stone removed");
      setMessage("Guards in the free guard zone are protected for the first five stones.");
      advanceTurn();
      return;
    }
  }

  // Hog line: the delivered stone must fully cross the far hog line
  // unless it touched another stone on the way.
  let hogged = false;
  if (
    thrownStone &&
    !thrownStone.touched &&
    thrownStone.x - 17 <= SHEET.farHogX &&
    !isOutOfPlay(thrownStone)
  ) {
    thrownStone.removed = true;
    hogged = true;
    showBanner("Hogged stone — removed");
  }

  // Remove anything out of play, with a little ice spray where it left.
  for (const stone of state.stones) {
    if (!stone.removed && isOutOfPlay(stone)) {
      stone.removed = true;
      spray(stone.x, stone.y, TEAMS[stone.team].bright, 14);
    }
  }
  state.stones = state.stones.filter((s) => !s.removed);
  if (!hogged) {
    const score = scorePosition(state.stones);
    if (score.team !== null) {
      setMessage(
        `${TEAMS[score.team].name} is counting ${score.points} right now.`,
      );
    }
  }
  advanceTurn();
}

function advanceTurn() {
  if (stonesLeft(0) === 0 && stonesLeft(1) === 0) {
    scoreEnd();
    return;
  }
  state.turnTeam = 1 - state.turnTeam;
  if (stonesLeft(state.turnTeam) === 0) state.turnTeam = 1 - state.turnTeam;
  beginTurn();
}

function scoreEnd() {
  const score = scorePosition(state.stones);
  state.countingIds = score.counting;
  const points = [0, 0];
  if (score.team !== null) points[score.team] = score.points;
  state.scores[0].push(points[0]);
  state.scores[1].push(points[1]);
  state.phase = "endDone";
  state.phaseTimer = 3.4;
  if (score.team === null) {
    showBanner(`End ${state.end}: blank end — hammer stays with ${TEAMS[state.hammerTeam].name}`, 3.2);
    sound.chime(true);
  } else {
    const steal = score.team !== state.hammerTeam;
    showBanner(
      `End ${state.end}: ${TEAMS[score.team].name} counts ${score.points}${steal ? " — a steal!" : ""}`,
      3.2,
    );
    sound.chime(score.team === 0);
    state.hammerTeam = 1 - score.team;
  }
  els.turnLabel.textContent = "End complete";
  setMessage(
    `Score: Aurora ${totalScore(0)} — Ember ${totalScore(1)}. ` +
      (state.end >= state.totalEnds ? "" : "Next end coming up…"),
  );
  updateScoreboard();
}

function afterEnd() {
  if (state.end >= state.totalEnds) {
    if (totalScore(0) === totalScore(1)) {
      state.totalEnds += 1;
      state.end += 1;
      showBanner("Tied — extra end!", 3);
      startEnd();
      return;
    }
    state.phase = "gameOver";
    const winner = totalScore(0) > totalScore(1) ? 0 : 1;
    showBanner(
      winner === 0
        ? `Aurora wins ${totalScore(0)}–${totalScore(1)}! Champions of the sheet.`
        : `Ember wins ${totalScore(1)}–${totalScore(0)}. Shake hands and re-rack.`,
      6,
    );
    els.turnLabel.textContent = "Match complete";
    setMessage("Press Restart or R for another match.");
    sound.chime(winner === 0);
    updateScoreboard();
    return;
  }
  state.end += 1;
  startEnd();
}

// ---- Shot presets --------------------------------------------------------

function applyPreset(kind) {
  if (state.phase !== "aim") return;
  const theirs = state.stones.filter((s) => s.team === 1);
  const counting = scorePosition(state.stones);
  let targetX = HOUSE.x;
  let targetY = HOUSE.y;
  let speedScale = 1;
  if (kind === "guard") {
    targetX = SHEET.teeX - 205;
    targetY = SHEET.centreY;
  } else if (kind === "draw") {
    targetX = HOUSE.x - 20;
    targetY = HOUSE.y;
  } else if (kind === "takeout" || kind === "freeze") {
    const victim =
      counting.closest && counting.closest.team === 1
        ? counting.closest
        : theirs.filter((s) => inHouse(s)).sort(
            (a, b) =>
              distance(a.x, a.y, HOUSE.x, HOUSE.y) -
              distance(b.x, b.y, HOUSE.x, HOUSE.y),
          )[0];
    if (!victim) {
      setMessage("No Ember stone in the house to attack — draw to the button instead.");
      return;
    }
    targetX = kind === "freeze" ? victim.x - 36 : victim.x;
    targetY = victim.y;
    speedScale = kind === "takeout" ? 1.62 : 1;
  }
  const travel = distance(DELIVERY.releaseX, SHEET.centreY, targetX, targetY);
  const curlAllowance = state.spin * clamp(travel * 0.058, 0, 60);
  state.aimAngle = Math.atan2(
    targetY - curlAllowance - SHEET.centreY,
    targetX - DELIVERY.releaseX,
  );
  state.suggestedPower = speedToPower(drawSpeedFor(travel) * speedScale);
  state.power = state.suggestedPower;
  setMessage(
    `${kind[0].toUpperCase() + kind.slice(1)} called. The white tick is the suggested weight — hold Space and release on it.`,
  );
  updateTurnPanel();
}

// ---- Effects -------------------------------------------------------------

function spray(x, y, colour, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 130;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 26,
      r: 1.4 + Math.random() * 2.6,
      life: 0.7 + Math.random() * 0.5,
      colour,
    });
  }
}

function updateEffects(dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 190 * dt;
    p.life -= dt * 1.5;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const point of state.trail) point.life -= dt * 0.16;
  state.trail = state.trail.filter((p) => p.life > 0);
}

// ---- Input ---------------------------------------------------------------

const keys = new Set();
let mouseDown = false;

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

canvas.addEventListener("pointermove", (event) => {
  if (state.phase !== "aim" && state.phase !== "charging") return;
  const point = canvasPoint(event);
  const dx = Math.max(point.x - DELIVERY.releaseX, 60);
  state.aimAngle = clamp(
    Math.atan2(point.y - SHEET.centreY, dx),
    -0.16,
    0.16,
  );
});

canvas.addEventListener("pointerdown", (event) => {
  sound.ensure();
  mouseDown = true;
  if (state.phase === "aim" && state.turnTeam === 0) startCharge();
});

window.addEventListener("pointerup", () => {
  mouseDown = false;
  if (state.phase === "charging") releaseCharge();
});

function startCharge() {
  if (state.phase !== "aim") return;
  state.phase = "charging";
  state.chargeStart = state.time;
  setMessage("Charging weight… release on the white tick for the called shot.");
}

function releaseCharge() {
  if (state.phase !== "charging") return;
  deliver({
    team: 0,
    angle: state.aimAngle,
    speed: powerToSpeed(state.power),
    spin: state.spin,
    kind: "player",
  });
}

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key === " ") {
    event.preventDefault();
    sound.ensure();
    if (!keys.has(" ")) startCharge();
  }
  keys.add(key);
  if (key === "q") adjustSpin(-0.15);
  if (key === "e") adjustSpin(0.15);
  if (key === "arrowleft") state.aimAngle = clamp(state.aimAngle - 0.0022, -0.16, 0.16);
  if (key === "arrowright") state.aimAngle = clamp(state.aimAngle + 0.0022, -0.16, 0.16);
  if (key === "arrowup") state.power = clamp(state.power + 0.01, 0, 1);
  if (key === "arrowdown") state.power = clamp(state.power - 0.01, 0, 1);
  if (key === "1") applyPreset("guard");
  if (key === "2") applyPreset("draw");
  if (key === "3") applyPreset("takeout");
  if (key === "4") applyPreset("freeze");
  if (key === "m") toggleSound();
  if (key === "r" && state.phase !== "menu") {
    els.menu.classList.add("hidden");
    resetMatch();
  }
});

window.addEventListener("keyup", (event) => {
  const key = event.key.toLowerCase();
  keys.delete(key);
  if (key === " ") releaseCharge();
});

function adjustSpin(delta) {
  state.spin = clamp(Math.round((state.spin + delta) * 100) / 100, -1, 1);
  updateTurnPanel();
}

function toggleSound() {
  const muted = sound.toggleMute();
  document.getElementById("btn-sound").textContent = muted ? "Sound off" : "Sound on";
}

document.getElementById("btn-start").addEventListener("click", () => {
  sound.ensure();
  els.menu.classList.add("hidden");
  resetMatch();
  showBanner("End 1 — you throw first, Ember has hammer", 2.8);
});
document.getElementById("btn-restart").addEventListener("click", () => {
  els.menu.classList.add("hidden");
  resetMatch();
});
document.getElementById("btn-sound").addEventListener("click", toggleSound);
document.getElementById("btn-spin-left").addEventListener("click", () => adjustSpin(-0.15));
document.getElementById("btn-spin-right").addEventListener("click", () => adjustSpin(0.15));
for (const button of document.querySelectorAll("[data-shot]")) {
  button.addEventListener("click", () => applyPreset(button.dataset.shot));
}
const sweepButton = document.getElementById("btn-sweep");
sweepButton.addEventListener("pointerdown", () => sweepButton.classList.add("held"));
window.addEventListener("pointerup", () => sweepButton.classList.remove("held"));

// ---- Update --------------------------------------------------------------

function update(dt) {
  state.time += dt;
  if (state.bannerUntil && state.time > state.bannerUntil) {
    els.banner.classList.add("hidden");
    state.bannerUntil = 0;
  }
  updateEffects(dt);

  if (state.phase === "charging") {
    // Weight sweeps up and back down: release timing is the skill.
    const t = (state.time - state.chargeStart) % 2.4;
    state.power = t < 1.2 ? t / 1.2 : 2 - t / 1.2;
  }
  els.powerFill.style.width = `${state.power * 100}%`;

  if (state.phase === "aiWait") {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      const shot = planAiShot(
        {
          stones: state.stones,
          turnTeam: 1,
          hammerTeam: state.hammerTeam,
          stonesLeft: [stonesLeft(0), stonesLeft(1)],
        },
        DIFFICULTIES[state.difficulty],
      );
      state.lastShotLabel = shot.label;
      setMessage(`Ember ${shot.label}.`);
      deliver(shot);
    }
    return;
  }

  if (state.phase === "delivering") {
    const delivery = state.delivery;
    delivery.t += dt;
    const progress = clamp(delivery.t / DELIVERY.slideSeconds, 0, 1);
    const eased = progress * progress * (3 - 2 * progress);
    delivery.stone.x =
      SHEET.hackX + (DELIVERY.releaseX - SHEET.hackX) * eased;
    delivery.stone.y = SHEET.centreY;
    delivery.stone.angle += delivery.shot.spin * dt * 0.7;
    sound.setRumble(0.05 + progress * 0.1);
    if (progress >= 1) releaseStone();
    return;
  }

  if (state.phase === "sliding") {
    const stone = state.activeStone;
    const wantSweep =
      stone &&
      ((stone.team === 0 &&
        (keys.has("s") || mouseDown || sweepButton.classList.contains("held"))) ||
        (stone.team === 1 &&
          state.aiSweepPlan &&
          speedOf(stone) < 190 &&
          stone.x < SHEET.teeX));
    state.sweeping = Boolean(wantSweep && speedOf(stone) > 12);
    if (state.sweeping) {
      const brushX = stone.x + 34;
      const brushY = stone.y + Math.sin(state.time * 16) * 10;
      state.trail.push({ x: brushX, y: brushY, life: 1 });
      if (state.trail.length > 240) state.trail.shift();
      if (Math.random() < 0.55) spray(brushX, brushY, "#ffffff", 2);
      if (Math.random() < dt * 2.4) sound.swish();
    }
    const events = stepStones(state.stones, dt, state.sweeping ? stone.id : -1);
    for (const event of events) {
      sound.clack(event.impact);
      const hit = state.stones.find((s) => s.id === event.b);
      if (hit) spray(hit.x, hit.y, "#eaf6fb", Math.min(16, 4 + event.impact / 22));
    }
    const fastest = Math.max(0, ...state.stones.map((s) => speedOf(s)));
    sound.setRumble(clamp(fastest / 900, 0, 0.42));
    if (!anyMoving(state.stones)) finishShot();
    return;
  }

  if (state.phase === "endDone") {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) afterEnd();
  }
}

// ---- Render --------------------------------------------------------------

function render() {
  drawArena(ctx);
  drawSheet(ctx, state);
  drawBrushTrail(ctx, state.trail);

  if ((state.phase === "aim" || state.phase === "charging") && state.turnTeam === 0) {
    const preview = simulateShot(
      state.stones,
      {
        team: 0,
        angle: state.aimAngle,
        speed: powerToSpeed(state.power),
        spin: state.spin,
      },
      { samplePath: true },
    );
    drawAimGuide(ctx, preview.path, { x: preview.thrown.x, y: preview.thrown.y });
    // The stone waiting in the hack, thrower crouched behind it.
    const waiting = { team: 0, x: SHEET.hackX, y: SHEET.centreY, angle: state.spin * 0.6 };
    drawPlayer(ctx, SHEET.hackX - 34, SHEET.centreY + 26, 0, "slide", state.time);
    drawStone(ctx, waiting, { highlight: true });
  }

  // Skips stand at the house calling the line.
  drawPlayer(ctx, HOUSE.x + 138, HOUSE.y - 118, 0, "skip", state.time);
  drawPlayer(ctx, HOUSE.x + 138, HOUSE.y + 118, 1, "skip", state.time);

  const ordered = [...state.stones].sort((a, b) => a.y - b.y);
  for (const stone of ordered) {
    drawStone(ctx, stone, {
      counting: state.countingIds.includes(stone.id),
      highlight: state.activeStone && stone.id === state.activeStone.id,
    });
  }

  if (state.phase === "delivering" && state.delivery) {
    const stone = state.delivery.stone;
    drawPlayer(ctx, stone.x - 40, stone.y + 24, stone.team, "slide", state.time);
  }
  if (state.phase === "sliding" && state.activeStone && state.sweeping) {
    const stone = state.activeStone;
    drawPlayer(ctx, stone.x + 6, stone.y - 44, stone.team, "sweep", state.time);
    drawPlayer(ctx, stone.x + 6, stone.y + 46, stone.team, "sweep", state.time + 0.4);
  }
  drawParticles(ctx, state.particles);
}

let lastFrame = performance.now();
function frame(now) {
  const dt = clamp((now - lastFrame) / 1000, 0, 1 / 30);
  lastFrame = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}

// ---- Demo scenes for screenshots (real renders of the game itself) ------

function placeStone(team, x, y, angle = 0.5) {
  const stone = makeStone(team, x, y);
  stone.delivered = true;
  stone.angle = angle;
  state.stones.push(stone);
  return stone;
}

function demoScene(kind) {
  state.totalEnds = 6;
  state.end = 4;
  state.hammerTeam = 0;
  state.scores = [[2, 0, 1], [0, 1, 0]];
  state.thrown = [5, 5];
  state.turnTeam = 0;
  // A lived-in house: guards up front, counters around the button.
  placeStone(0, SHEET.teeX - 208, SHEET.centreY - 8, 0.4);
  placeStone(1, SHEET.teeX - 178, SHEET.centreY + 84, -0.7);
  placeStone(1, HOUSE.x - 66, HOUSE.y - 40, 0.9);
  placeStone(0, HOUSE.x - 26, HOUSE.y + 30, -0.3);
  placeStone(0, HOUSE.x + 18, HOUSE.y - 14, 0.8);
  placeStone(1, HOUSE.x + 58, HOUSE.y + 44, 0.2);
  placeStone(0, HOUSE.x + 4, HOUSE.y + 66, -0.9);
  placeStone(1, HOUSE.x - 96, HOUSE.y + 58, 0.6);
  updateScoreboard();

  if (kind === "start") {
    state.phase = "menu";
    els.turnLabel.textContent = "End 4 · Aurora counting 2";
    setMessage("Eight stones a side. Aim, handle, weight — then sweep it home.");
    return;
  }
  els.menu.classList.add("hidden");
  if (kind === "play") {
    state.phase = "demo";
    const thrown = placeStone(0, 742, SHEET.centreY - 34, 1.1);
    thrown.spin = 0.75;
    state.activeStone = thrown;
    state.sweeping = true;
    state.thrown = [6, 5];
    // Brush trail swept along the stone's curling line.
    for (let i = 0; i <= 46; i++) {
      const t = i / 46;
      state.trail.push({
        x: 330 + t * 448,
        y: SHEET.centreY + 26 - t * t * 62 + Math.sin(t * 22) * 7,
        life: 0.35 + t * 0.65,
      });
    }
    showBanner("Sweep! Hard!", 30);
    els.turnLabel.textContent = "Your stone · 2 to throw";
    setMessage("Sweeping carries it farther and holds the line — the draw is curling behind the guard.");
    state.power = 0.34;
    updateTurnPanel();
    // Draw the sweepers beside the travelling stone for the still.
    const drawDemoSweepers = () => {
      drawPlayer(ctx, thrown.x + 6, thrown.y - 44, 0, "sweep", 1.2);
      drawPlayer(ctx, thrown.x + 6, thrown.y + 46, 0, "sweep", 1.6);
    };
    state.demoOverlay = drawDemoSweepers;
    return;
  }
  if (kind === "score") {
    state.phase = "demo";
    state.thrown = [8, 8];
    const score = scorePosition(state.stones);
    state.countingIds = score.counting;
    showBanner("End 4: Aurora counts 2 — hammer stays with Ember", 30);
    els.turnLabel.textContent = "End complete";
    setMessage("Gold rings mark the counting stones. Closest to the button takes the end.");
    updateTurnPanel();
    return;
  }
  if (kind === "final") {
    state.phase = "demo";
    state.end = 6;
    state.scores = [[2, 0, 1, 2, 0, 1], [0, 1, 0, 0, 2, 0]];
    state.thrown = [8, 8];
    const score = scorePosition(state.stones);
    state.countingIds = score.counting;
    showBanner("Aurora wins 6–3! Champions of the sheet.", 30);
    els.turnLabel.textContent = "Match complete";
    setMessage("A stolen deuce in the fourth and the hammer draw in the sixth sealed it.");
    updateScoreboard();
  }
}

const originalRender = render;
render = function renderWithDemo() {
  originalRender();
  if (state.demoOverlay) state.demoOverlay();
};

const shotParam = new URLSearchParams(window.location.search).get("shot");
if (shotParam) {
  demoScene(shotParam);
} else {
  state.phase = "menu";
  // A welcoming sheet behind the menu.
  demoScene("start");
  state.phase = "menu";
  els.menu.classList.remove("hidden");
}
updateScoreboard();
requestAnimationFrame(frame);
