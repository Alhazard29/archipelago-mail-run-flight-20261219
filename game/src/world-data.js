// world-data.js — the archipelago itself: islands, towns, runway, terrain height.
// Coordinates are metres on a flat chart: x east, y north. Heading 0 = north,
// heading grows clockwise (east = PI/2), matching a compass card.

export const WORLD = {
  seaLevel: 0,
  ceiling: 2600,
  bound: 9500, // soft edge of the chart; the post plane gets turned back by wind
};

export const RUNWAY = {
  name: "Kitepost Field",
  cx: 0, cy: 0,          // centre of the strip
  heading: 0,            // strip runs south -> north
  length: 980,
  width: 96,
  elevation: 14,
};

// Hand-placed islands so every screenshot and every mission has recognisable
// geography: a home island with the strip, farm islands, a river island, a
// mountain island for the rescue, and small cays to navigate by.
export const ISLANDS = [
  { name: "Home Island",  cx: 0,     cy: -150,  r: 1750, peak: 130, seed: 11, kind: "home" },
  { name: "Wheat Cay",    cx: -2900, cy: 1500,  r: 1350, peak: 90,  seed: 23, kind: "farm" },
  { name: "Riverbend",    cx: 2750,  cy: 1900,  r: 1500, peak: 210, seed: 37, kind: "river" },
  { name: "Palm Shoal",   cx: -1750, cy: -2950, r: 950,  peak: 55,  seed: 41, kind: "palm" },
  { name: "Gull Rock",    cx: 2150,  cy: -2600, r: 820,  peak: 150, seed: 53, kind: "rock" },
  { name: "Stormpeak",    cx: 600,   cy: 4600,  r: 1700, peak: 640, seed: 67, kind: "mountain" },
  { name: "Turtle Isle",  cx: -4200, cy: 4300,  r: 1250, peak: 120, seed: 71, kind: "farm" },
  { name: "Copper Cay", cx: 4600, cy: 4200, r: 900, peak: 80, seed: 83, kind: "palm" },
  { name: "Far Post",     cx: -600,  cy: 7200,  r: 1100, peak: 160, seed: 97, kind: "river" },
  { name: "South Spit",   cx: 300,   cy: -5200, r: 760,  peak: 45,  seed: 103, kind: "palm" },
];

export const TOWNS = [
  { name: "Kitepost Town", x: 620,   y: -620,  island: 0 },
  { name: "Wheatford",     x: -2850, y: 1350,  island: 1 },
  { name: "Riverbend Port",x: 2620,  y: 1680,  island: 2 },
  { name: "Palm Village",  x: -1720, y: -2920, island: 3 },
  { name: "Turtle Bay",    x: -4150, y: 4250,  island: 6 },
  { name: "Far Post Hamlet", x: -560, y: 7150, island: 8 },
];

// Deterministic little RNG so terrain, trees and fields are the same chart
// every flight (and every screenshot) without shipping any asset files.
export function rng(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// Coastline radius of an island at a chart angle: three harmonics give each
// island a blobby, hand-drawn shore instead of a perfect circle.
export function coastRadius(island, angle) {
  const a = island.seed * 0.37;
  return island.r * (1
    + 0.16 * Math.sin(angle * 3 + a)
    + 0.10 * Math.sin(angle * 5 + a * 2.1)
    + 0.05 * Math.sin(angle * 9 + a * 4.7));
}

export function islandAt(x, y) {
  let best = null;
  for (const isl of ISLANDS) {
    const dx = x - isl.cx, dy = y - isl.cy;
    const d = Math.hypot(dx, dy);
    const shore = coastRadius(isl, Math.atan2(dy, dx));
    if (d < shore && (!best || d / shore < best.frac)) best = { island: isl, frac: d / shore, d };
  }
  return best;
}

// Ground height under a chart point. The home strip is graded flat so a
// careful pilot can actually land on it; everywhere else hills rise toward
// each island's middle.
export function terrainHeight(x, y) {
  let h = 0;
  for (const isl of ISLANDS) {
    const dx = x - isl.cx, dy = y - isl.cy;
    const d = Math.hypot(dx, dy);
    const shore = coastRadius(isl, Math.atan2(dy, dx));
    if (d < shore) {
      const t = 1 - d / shore;
      h = Math.max(h, isl.peak * Math.pow(t, 1.6) + 6 * t);
    }
  }
  // Flatten a generous apron around the runway, stretched along the strip
  // axis so both approach corridors are graded, not hillside.
  const along = y - RUNWAY.cy, across = Math.abs(x - RUNWAY.cx);
  const dStrip = Math.hypot(Math.max(0, Math.abs(along) - RUNWAY.length / 2) * 0.42, across);
  if (dStrip < 620) {
    const t = dStrip / 620;
    h = RUNWAY.elevation * (1 - t) + h * t;
  }
  return h;
}

export function overRunway(x, y, margin = 0) {
  return Math.abs(x - RUNWAY.cx) <= RUNWAY.width / 2 + margin
      && Math.abs(y - RUNWAY.cy) <= RUNWAY.length / 2 + margin;
}

// Scattered chart features per island (trees, field plots, houses) generated
// once from the island seed — same chart every time, zero asset bytes.
const featureCache = new Map();
export function islandFeatures(island) {
  if (featureCache.has(island.seed)) return featureCache.get(island.seed);
  const rand = rng(island.seed);
  const trees = [], fields = [], rocks = [];
  for (let i = 0; i < 90; i++) {
    const ang = rand() * Math.PI * 2;
    const rr = Math.sqrt(rand()) * 0.82;
    const shore = coastRadius(island, ang);
    const x = island.cx + Math.cos(ang) * shore * rr;
    const y = island.cy + Math.sin(ang) * shore * rr;
    if (island.kind === "home" && overRunway(x, y, 190)) continue;
    trees.push({ x, y, s: 0.7 + rand() * 0.9, tone: rand() });
  }
  for (let i = 0; i < 14; i++) {
    const ang = rand() * Math.PI * 2;
    const rr = 0.25 + Math.sqrt(rand()) * 0.55;
    const shore = coastRadius(island, ang);
    const x = island.cx + Math.cos(ang) * shore * rr;
    const y = island.cy + Math.sin(ang) * shore * rr;
    if (island.kind === "home" && overRunway(x, y, 320)) continue;
    fields.push({ x, y, w: 260 + rand() * 420, d: 200 + rand() * 340, rot: rand() * Math.PI, tone: rand() });
  }
  for (let i = 0; i < 16; i++) {
    const ang = rand() * Math.PI * 2;
    const shore = coastRadius(island, ang);
    rocks.push({ x: island.cx + Math.cos(ang) * shore * 0.97, y: island.cy + Math.sin(ang) * shore * 0.97, s: 0.5 + rand() });
  }
  const out = { trees, fields, rocks };
  featureCache.set(island.seed, out);
  return out;
}

export function townHouses(town) {
  const rand = rng(town.name.length * 131 + 7);
  const houses = [];
  for (let i = 0; i < 26; i++) {
    const ang = rand() * Math.PI * 2, rr = Math.sqrt(rand()) * 240;
    houses.push({
      x: town.x + Math.cos(ang) * rr, y: town.y + Math.sin(ang) * rr * 0.8,
      w: 34 + rand() * 30, h: 16 + rand() * 22, rot: rand() * Math.PI, tone: rand(),
    });
  }
  return houses;
}
