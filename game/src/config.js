// Aurora Sheet — shared geometry and tuning for the curling sheet.
// The sheet runs left to right: hack on the left, house on the right.
// All distances are canvas pixels; the house outer ring is the 12-foot.

export const VIEW = { width: 1280, height: 640 };

export const SHEET = {
  left: 44,
  right: 1236,
  top: 64,
  bottom: 576,
  centreY: 320,
  hackX: 148,
  nearHogX: 318,
  farHogX: 664,
  teeX: 1052,
  backX: 1164,
};

export const HOUSE = {
  x: SHEET.teeX,
  y: SHEET.centreY,
  rings: [112, 75, 37, 15], // 12-foot, 8-foot, 4-foot, button
};

export const STONE_RADIUS = 17;
export const STONES_PER_END = 8;

export const ICE = {
  friction: 52, // px/s^2 of rolling deceleration on unswept ice
  sweptFrictionScale: 0.52, // sweeping melts a film of water: less drag
  sweptCurlScale: 0.42, // and the stone holds its line straighter
  curlStrength: 10, // lateral acceleration at full handle, low speed
  restitution: 0.94, // stone-on-stone bounciness (granite is lively)
  stopSpeed: 4.5, // below this a stone is considered at rest
};

export const DELIVERY = {
  minSpeed: 185,
  maxSpeed: 625,
  slideSeconds: 0.85, // thrower slides out of the hack before release
  releaseX: 288, // where the stone leaves the hand, before the near hog line
};

export const TEAMS = [
  {
    id: 0,
    name: "Aurora",
    short: "AUR",
    colour: "#0e7c86",
    bright: "#19c2cf",
    dark: "#084c53",
    human: true,
  },
  {
    id: 1,
    name: "Ember",
    short: "EMB",
    colour: "#c23b2e",
    bright: "#ff7a5c",
    dark: "#7c2118",
    human: false,
  },
];

export const DIFFICULTIES = {
  rookie: { label: "Rookie skip", powerError: 0.045, angleError: 0.011, plan: 0.55 },
  club: { label: "Club skip", powerError: 0.026, angleError: 0.006, plan: 0.85 },
  pro: { label: "Pro skip", powerError: 0.013, angleError: 0.003, plan: 1 },
};

export function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

// Deterministic pseudo-random generator so demo scenes and ice pebble
// look identical on every load (and in every screenshot).
export function seededRandom(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
