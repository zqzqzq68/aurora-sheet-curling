// Canvas rendering: a top-down championship sheet under arena lights.
// Everything is drawn with code — pebbled ice, painted house rings,
// granite stones with coloured handles, brush trails and the players.

import {
  HOUSE,
  SHEET,
  STONE_RADIUS,
  TEAMS,
  VIEW,
  clamp,
  seededRandom,
} from "./config.js";
import { speedOf } from "./physics.js";

const pebbles = (() => {
  const random = seededRandom(20261228);
  const dots = [];
  for (let i = 0; i < 2600; i++) {
    dots.push({
      x: SHEET.left + random() * (SHEET.right - SHEET.left),
      y: SHEET.top + random() * (SHEET.bottom - SHEET.top),
      r: 0.6 + random() * 1.5,
      a: 0.05 + random() * 0.13,
    });
  }
  return dots;
})();

const scratches = (() => {
  const random = seededRandom(777);
  const lines = [];
  for (let i = 0; i < 46; i++) {
    lines.push({
      x: SHEET.left + 60 + random() * (SHEET.right - SHEET.left - 120),
      y: SHEET.top + 30 + random() * (SHEET.bottom - SHEET.top - 60),
      len: 26 + random() * 90,
      bend: (random() - 0.5) * 26,
      a: 0.05 + random() * 0.09,
    });
  }
  return lines;
})();

const crowd = (() => {
  const random = seededRandom(4242);
  const people = [];
  const palette = ["#31435f", "#46587a", "#5d4a68", "#6b5844", "#3c5a54", "#71504f"];
  for (let row = 0; row < 3; row++) {
    for (let x = 18; x < VIEW.width - 10; x += 17) {
      if (random() < 0.16) continue;
      people.push({
        x: x + random() * 6,
        y: 12 + row * 15 + random() * 4,
        c: palette[Math.floor(random() * palette.length)],
        head: 3.4 + random() * 1.4,
      });
      people.push({
        x: x + random() * 6,
        y: VIEW.height - 12 - row * 15 - random() * 4,
        c: palette[Math.floor(random() * palette.length)],
        head: 3.4 + random() * 1.4,
      });
    }
  }
  return people;
})();

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawArena(ctx) {
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  bg.addColorStop(0, "#101b2e");
  bg.addColorStop(0.5, "#16263f");
  bg.addColorStop(1, "#0c1524");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Crowd banks top and bottom.
  for (const person of crowd) {
    ctx.fillStyle = person.c;
    ctx.beginPath();
    ctx.arc(person.x, person.y, person.head + 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#d9b48f";
    ctx.beginPath();
    ctx.arc(person.x, person.y - 1.5, person.head, 0, Math.PI * 2);
    ctx.fill();
  }
  // Aurora ribbons over the stands — the club's namesake.
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let band = 0; band < 3; band++) {
    const grad = ctx.createLinearGradient(0, 0, VIEW.width, 0);
    grad.addColorStop(0, "rgba(25,194,207,0)");
    grad.addColorStop(0.35, `rgba(25,194,207,${0.10 - band * 0.025})`);
    grad.addColorStop(0.65, `rgba(122,255,178,${0.08 - band * 0.02})`);
    grad.addColorStop(1, "rgba(255,122,92,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 26 + band * 13);
    for (let x = 0; x <= VIEW.width; x += 64) {
      ctx.lineTo(x, 26 + band * 13 + Math.sin(x / 190 + band * 1.7) * 11);
    }
    ctx.lineTo(VIEW.width, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawSheet(ctx, state) {
  const { left, right, top, bottom, centreY } = SHEET;
  // Boards around the ice.
  ctx.fillStyle = "#0a2e3a";
  roundedRect(ctx, left - 16, top - 16, right - left + 32, bottom - top + 32, 18);
  ctx.fill();
  ctx.strokeStyle = "rgba(25,194,207,0.5)";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Ice surface with a gentle lengthwise sheen.
  const ice = ctx.createLinearGradient(left, top, right, bottom);
  ice.addColorStop(0, "#eef6fa");
  ice.addColorStop(0.45, "#ddeef6");
  ice.addColorStop(0.78, "#e8f3f9");
  ice.addColorStop(1, "#d7e9f2");
  ctx.fillStyle = ice;
  roundedRect(ctx, left, top, right - left, bottom - top, 10);
  ctx.fill();
  ctx.save();
  roundedRect(ctx, left, top, right - left, bottom - top, 10);
  ctx.clip();
  // Pebbled texture.
  ctx.fillStyle = "#ffffff";
  for (const dot of pebbles) {
    ctx.globalAlpha = dot.a;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Skate and slider scratches.
  ctx.strokeStyle = "#b9d4e2";
  ctx.lineWidth = 1.1;
  for (const line of scratches) {
    ctx.globalAlpha = line.a;
    ctx.beginPath();
    ctx.moveTo(line.x, line.y);
    ctx.quadraticCurveTo(
      line.x + line.len / 2,
      line.y + line.bend,
      line.x + line.len,
      line.y + line.bend * 0.4,
    );
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Centre line and side lines.
  ctx.strokeStyle = "rgba(38,92,140,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left + 8, centreY);
  ctx.lineTo(right - 8, centreY);
  ctx.stroke();
  ctx.strokeStyle = "rgba(38,92,140,0.35)";
  for (const y of [top + 4, bottom - 4]) {
    ctx.beginPath();
    ctx.moveTo(left + 8, y);
    ctx.lineTo(right - 8, y);
    ctx.stroke();
  }
  // Hog lines (red), tee and back lines (blue).
  const lineAt = (x, colour, width) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, top + 6);
    ctx.lineTo(x, bottom - 6);
    ctx.stroke();
  };
  lineAt(SHEET.nearHogX, "rgba(194,59,46,0.75)", 5);
  lineAt(SHEET.farHogX, "rgba(194,59,46,0.75)", 5);
  lineAt(SHEET.teeX, "rgba(38,92,140,0.6)", 3);
  lineAt(SHEET.backX, "rgba(38,92,140,0.6)", 3);
  // House rings, painted under the ice.
  const ringColours = ["#2b6cb0", "#f4f9fc", "#c23b2e", "#f4f9fc"];
  HOUSE.rings.forEach((radius, i) => {
    ctx.fillStyle = ringColours[i];
    ctx.beginPath();
    ctx.arc(HOUSE.x, HOUSE.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(20,50,80,0.25)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
  // Button cross.
  ctx.strokeStyle = "rgba(20,50,80,0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(HOUSE.x - 12, HOUSE.y);
  ctx.lineTo(HOUSE.x + 12, HOUSE.y);
  ctx.moveTo(HOUSE.x, HOUSE.y - 12);
  ctx.lineTo(HOUSE.x, HOUSE.y + 12);
  ctx.stroke();
  // Hacks at the delivery end.
  for (const dy of [-26, 26]) {
    ctx.fillStyle = "#33566e";
    roundedRect(ctx, SHEET.hackX - 34, centreY + dy - 7, 30, 14, 4);
    ctx.fill();
    ctx.fillStyle = "#16263f";
    roundedRect(ctx, SHEET.hackX - 30, centreY + dy - 3.5, 20, 7, 3);
    ctx.fill();
  }
  // Distance labels along the sheet.
  ctx.fillStyle = "rgba(38,92,140,0.75)";
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("HACK", SHEET.hackX, top + 22);
  ctx.fillText("HOG LINE", SHEET.farHogX, top + 22);
  ctx.fillText("TEE LINE", SHEET.teeX, top + 22);
  ctx.fillText("BACK LINE", SHEET.backX, top + 22);
  ctx.fillText("FREE GUARD ZONE", (SHEET.farHogX + SHEET.teeX) / 2, bottom - 14);
  ctx.restore();
  // Board advertising, our own club signage.
  ctx.fillStyle = "rgba(190,235,245,0.9)";
  ctx.font = "800 13px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("AURORA SHEET CURLING CLUB", left - 6, top - 22);
  ctx.textAlign = "right";
  ctx.fillText(state ? `END ${state.end} OF ${state.totalEnds}` : "", right + 6, top - 22);
}

export function drawBrushTrail(ctx, trail) {
  if (trail.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let i = 1; i < trail.length; i++) {
    const p = trail[i];
    const q = trail[i - 1];
    const fade = clamp(p.life, 0, 1);
    // Wide pale swept band, then brighter bristle streaks inside it.
    ctx.strokeStyle = `rgba(120,195,230,${0.42 * fade})`;
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.moveTo(q.x, q.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.strokeStyle = `rgba(30,130,180,${0.55 * fade})`;
    ctx.lineWidth = 3.4;
    for (const offset of [-9, 0, 9]) {
      ctx.beginPath();
      ctx.moveTo(q.x, q.y + offset);
      ctx.lineTo(p.x, p.y + offset);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawStone(ctx, stone, options = {}) {
  const team = TEAMS[stone.team];
  const r = STONE_RADIUS;
  // Soft shadow, offset from the arena lights.
  ctx.fillStyle = "rgba(20,45,70,0.28)";
  ctx.beginPath();
  ctx.ellipse(stone.x + 4, stone.y + 6, r * 0.98, r * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  // Granite body.
  const body = ctx.createRadialGradient(
    stone.x - r * 0.4,
    stone.y - r * 0.45,
    r * 0.15,
    stone.x,
    stone.y,
    r,
  );
  body.addColorStop(0, "#f2f4f6");
  body.addColorStop(0.55, "#c9d2d9");
  body.addColorStop(0.85, "#93a3ae");
  body.addColorStop(1, "#6d7f8c");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(40,60,78,0.55)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Running band groove.
  ctx.strokeStyle = "rgba(70,92,108,0.5)";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, r * 0.82, 0, Math.PI * 2);
  ctx.stroke();
  // Coloured top plate in team colours.
  const plate = ctx.createRadialGradient(
    stone.x - 4,
    stone.y - 5,
    2,
    stone.x,
    stone.y,
    r * 0.62,
  );
  plate.addColorStop(0, team.bright);
  plate.addColorStop(1, team.dark);
  ctx.fillStyle = plate;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Handle: a grip bar across the plate, rotated by the stone's angle
  // so the curl direction is visible as it travels.
  ctx.save();
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.angle);
  ctx.fillStyle = team.colour;
  roundedRect(ctx, -r * 0.52, -3.4, r * 1.04, 6.8, 3.4);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  roundedRect(ctx, -r * 0.52, -3.4, r * 1.04, 2.4, 1.2);
  ctx.fill();
  ctx.fillStyle = "#eef4f8";
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (options.counting) {
    ctx.strokeStyle = "rgba(255,196,0,0.95)";
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, r + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (options.highlight) {
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, r + 4, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawPlayer(ctx, x, y, team, pose, time) {
  // A simple top-down curler: body, head, sliding leg and brush.
  const colours = TEAMS[team];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.35, 1.35);
  ctx.fillStyle = "rgba(20,45,70,0.25)";
  ctx.beginPath();
  ctx.ellipse(3, 6, 15, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  if (pose === "slide") {
    // Extended slider leg trailing behind.
    ctx.strokeStyle = "#22364d";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-6, 4);
    ctx.lineTo(-34, 12);
    ctx.stroke();
    ctx.strokeStyle = colours.colour;
    ctx.beginPath();
    ctx.moveTo(-4, -3);
    ctx.lineTo(-22, -14);
    ctx.stroke();
  }
  // Torso in team jacket.
  const torso = ctx.createRadialGradient(-4, -5, 3, 0, 0, 16);
  torso.addColorStop(0, colours.bright);
  torso.addColorStop(1, colours.dark);
  ctx.fillStyle = torso;
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Head with a team cap.
  ctx.fillStyle = "#e8bf9a";
  ctx.beginPath();
  ctx.arc(2, -2, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colours.colour;
  ctx.beginPath();
  ctx.arc(2, -3.5, 7, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  ctx.fillRect(6, -5, 8, 3);
  if (pose === "sweep") {
    // Brush working side to side in front of the stone.
    const swing = Math.sin(time * 16) * 13;
    ctx.strokeStyle = "#5a4632";
    ctx.lineWidth = 3.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(10, 6);
    ctx.lineTo(38, 12 + swing * 0.4);
    ctx.stroke();
    ctx.fillStyle = "#d8b13c";
    roundedRect(ctx, 34, 4 + swing * 0.4, 9, 18, 3);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(36 + i * 2, 6 + swing * 0.4, 1.2, 14);
    }
  }
  if (pose === "skip") {
    // Skip's broom held upright as the target.
    ctx.strokeStyle = "#5a4632";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(12, 8);
    ctx.lineTo(20, -16);
    ctx.stroke();
    ctx.fillStyle = "#d8b13c";
    roundedRect(ctx, 15, -24, 10, 10, 3);
    ctx.fill();
  }
  ctx.restore();
}

export function drawAimGuide(ctx, path, target) {
  if (!path.length) return;
  ctx.save();
  ctx.fillStyle = "rgba(14,124,134,0.75)";
  path.forEach((point, i) => {
    if (i % 2) return;
    ctx.globalAlpha = 0.28 + 0.6 * (i / path.length);
    ctx.beginPath();
    ctx.arc(point.x, point.y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
  if (target) {
    ctx.strokeStyle = "rgba(14,124,134,0.95)";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(target.x, target.y, STONE_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(target.x - 8, target.y);
    ctx.lineTo(target.x + 8, target.y);
    ctx.moveTo(target.x, target.y - 8);
    ctx.lineTo(target.x, target.y + 8);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawParticles(ctx, particles) {
  ctx.save();
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life, 0, 1) * 0.85;
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function stoneSpeedLabel(stone) {
  return Math.round(speedOf(stone));
}
