// render-world.js — sky, sea, islands, towns, runway and sky-rings.
// One job: draw the archipelago from the chase camera. Everything is drawn
// shapes; the game ships no image assets at all.

import { ISLANDS, TOWNS, RUNWAY, coastRadius, islandFeatures, townHouses, terrainHeight, rng } from "./world-data.js";
import { VIEW, tracePolygon, angleDiff } from "./camera.js";

const SUN_AZIMUTH = 0.85; // morning sun in the north-east

export function drawWorld(ctx, camera, plane, state, t) {
  drawSky(ctx, camera, t);
  drawSea(ctx, camera, plane, t);
  drawIslandsAndStrip(ctx, camera, plane, t);
  drawTargets(ctx, camera, state, t);
  drawCrates(ctx, camera, state);
  drawClouds(ctx, camera, plane, t);
}

// ---------------------------------------------------------------- sky & sea
function drawSky(ctx, camera, t) {
  const horizon = VIEW.cy + camera.pitch * 300;
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(horizon, 60));
  sky.addColorStop(0, "#2f6ea6");
  sky.addColorStop(0.45, "#6fb3d4");
  sky.addColorStop(0.82, "#cfe3d8");
  sky.addColorStop(1, "#f7dcab");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  // Sun disc + glow, fixed on the chart so it swings as you turn.
  const rel = angleDiff(SUN_AZIMUTH, camera.heading);
  if (Math.abs(rel) < 1.25) {
    const sx = VIEW.cx + Math.tan(rel) * VIEW.focal;
    const sy = horizon - 215 + camera.pitch * 120;
    const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 240);
    glow.addColorStop(0, "rgba(255,246,205,0.95)");
    glow.addColorStop(0.18, "rgba(255,224,150,0.55)");
    glow.addColorStop(1, "rgba(255,224,150,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 250, sy - 250, 500, 500);
    ctx.fillStyle = "#fff3c4";
    ctx.beginPath(); ctx.arc(sx, sy, 34, 0, Math.PI * 2); ctx.fill();
  }

  // High wisps that parallax with heading.
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  const rand = rng(4242);
  for (let i = 0; i < 14; i++) {
    const az = rand() * Math.PI * 2;
    const relA = angleDiff(az, camera.heading);
    if (Math.abs(relA) > 1.3) continue;
    const x = VIEW.cx + Math.tan(relA) * VIEW.focal;
    const y = 36 + rand() * 150 + camera.pitch * 160;
    const w = 130 + rand() * 240;
    ellipse(ctx, x, y, w, 13 + rand() * 12);
    ellipse(ctx, x + w * 0.3, y + 8, w * 0.6, 10);
  }
  void t;
}

function drawSea(ctx, camera, plane, t) {
  const horizon = VIEW.cy + camera.pitch * 300;
  const sea = ctx.createLinearGradient(0, Math.max(0, horizon - 40), 0, VIEW.h);
  sea.addColorStop(0, "#7fc4c9");
  sea.addColorStop(0.25, "#3f96ad");
  sea.addColorStop(0.7, "#1f6f8f");
  sea.addColorStop(1, "#155a7c");
  ctx.fillStyle = sea;
  // Sea fills below the (rolled) horizon: draw a big rotated slab.
  ctx.save();
  ctx.translate(VIEW.cx, VIEW.cy);
  ctx.rotate(-camera.roll);
  ctx.fillRect(-VIEW.w, horizon - VIEW.cy, VIEW.w * 2, VIEW.h * 2);
  ctx.restore();

  // Sun glitter + wave dashes on a chart grid: this is what sells speed.
  const step = 420;
  const gx = Math.floor(plane.x / step), gy = Math.floor(plane.y / step);
  ctx.lineCap = "round";
  for (let i = -9; i <= 9; i++) {
    for (let j = -9; j <= 9; j++) {
      const x = (gx + i) * step + ((i * 37 + j * 91) % 160);
      const y = (gy + j) * step + ((i * 53 + j * 29) % 160);
      if (terrainHeight(x, y) > 3) continue;
      const s = camera.project(x, y, 0);
      if (!s || s.depth > 6500 || s.x < -60 || s.x > VIEW.w + 60 || s.y < horizon - 6) continue;
      const w = Math.min(46, 26 * s.scale);
      const twinkle = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.7 + j * 2.3);
      ctx.strokeStyle = `rgba(235,250,255,${(0.10 + 0.22 * twinkle * Math.min(1, 900 / s.depth)).toFixed(3)})`;
      ctx.lineWidth = Math.max(1, 2.4 * s.scale * 0.4);
      ctx.beginPath();
      ctx.moveTo(s.x - w / 2, s.y);
      ctx.quadraticCurveTo(s.x, s.y - w * 0.14, s.x + w / 2, s.y);
      ctx.stroke();
    }
  }
}

// ------------------------------------------------------- islands and strip
function islandOutline(island, scale = 1, lift = 0) {
  const pts = [];
  const n = 42;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = coastRadius(island, a) * scale;
    pts.push({
      x: island.cx + Math.cos(a) * r,
      y: island.cy + Math.sin(a) * r,
      alt: lift + terrainHeight(island.cx + Math.cos(a) * r * 0.98, island.cy + Math.sin(a) * r * 0.98) * (scale < 1 ? 1 : 0.25),
    });
  }
  return pts;
}

const KIND_COLORS = {
  home:     { grass: "#69a95b", deep: "#4c8a4c" },
  farm:     { grass: "#7db35e", deep: "#5c9448" },
  river:    { grass: "#5da463", deep: "#3f7d4a" },
  palm:     { grass: "#86bb68", deep: "#5f9c52" },
  rock:     { grass: "#7d9a68", deep: "#5b7a52" },
  mountain: { grass: "#6d9668", deep: "#4a7355" },
};

function drawIslandsAndStrip(ctx, camera, plane, t) {
  const drawables = [];
  for (const island of ISLANDS) {
    const c = camera.toCamera(island.cx, island.cy, island.peak * 0.4);
    if (c.f < -island.r * 1.4) continue;
    drawables.push({ depth: c.f, kind: "island", island });
  }
  drawables.sort((a, b) => b.depth - a.depth);
  for (const d of drawables) drawIsland(ctx, camera, d.island, plane, t);
  // The strip sits graded into Home Island, so it paints after the islands
  // (sorting it by centre depth let the island bury its own runway).
  const rc = camera.toCamera(RUNWAY.cx, RUNWAY.cy, RUNWAY.elevation);
  if (rc.f > -900) drawRunway(ctx, camera, t);
  // Towns sit on top of their islands.
  for (const town of TOWNS) drawTown(ctx, camera, town, t);
}

function fillPoly(ctx, camera, pts, style) {
  const screen = camera.projectPolygon(pts);
  if (!screen) return false;
  tracePolygon(ctx, screen);
  ctx.fillStyle = style;
  ctx.fill();
  return true;
}

function drawIsland(ctx, camera, island, plane, t) {
  const dist = Math.hypot(plane.x - island.cx, plane.y - island.cy);
  const colors = KIND_COLORS[island.kind] || KIND_COLORS.farm;

  // Shallows, sand rim, grass — three nested coastlines read as "island"
  // from any height, even as a thumbnail.
  fillPoly(ctx, camera, islandOutline(island, 1.14), "rgba(140,220,205,0.55)");
  fillPoly(ctx, camera, islandOutline(island, 1.045, 2), "#ecd9a0");
  fillPoly(ctx, camera, islandOutline(island, 0.985, 5), colors.grass);
  fillPoly(ctx, camera, islandOutline(island, 0.72), colors.deep);
  if (island.peak > 260) {
    fillPoly(ctx, camera, islandOutline(island, 0.42), "#7c7f72");
    fillPoly(ctx, camera, islandOutline(island, 0.2), "#eef3ee"); // snowy crown
  }

  if (dist > 7200) return; // far islands stay as clean silhouettes
  const feats = islandFeatures(island);

  // Farm plots: patchwork rectangles in wheat, green and ploughed brown.
  const fieldColors = ["#d9b95c", "#8fbf5f", "#a9764a", "#c8d977", "#6fae56"];
  for (const f of feats.fields) {
    const cos = Math.cos(f.rot), sin = Math.sin(f.rot);
    const fieldAlt = terrainHeight(f.x, f.y) + 2;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const lx = a * f.w / 2, ly = b * f.d / 2;
      const x = f.x + lx * cos - ly * sin, y = f.y + lx * sin + ly * cos;
      return { x, y, alt: fieldAlt };
    });
    fillPoly(ctx, camera, corners, fieldColors[Math.floor(f.tone * fieldColors.length)]);
  }

  // Riverbend and Far Post get a proper river winding to the sea.
  if (island.kind === "river") {
    ctx.strokeStyle = "rgba(90,190,225,0.9)";
    ctx.lineCap = "round";
    let prev = null;
    for (let i = 0; i <= 22; i++) {
      const tt = i / 22;
      const x = island.cx + Math.sin(tt * 5.2 + island.seed) * island.r * 0.34 + (tt - 0.5) * island.r * 0.5;
      const y = island.cy + (tt - 0.5) * island.r * 1.75;
      const s = camera.project(x, y, terrainHeight(x, y) + 3);
      if (s && prev) {
        ctx.lineWidth = Math.max(1.5, 34 * s.scale * 0.5);
        ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(s.x, s.y); ctx.stroke();
      }
      prev = s;
    }
  }

  // Trees: little dark canopies with a sunlit top; palms lean on the shore.
  const trees = feats.trees
    .map((tree) => ({ tree, s: camera.project(tree.x, tree.y, terrainHeight(tree.x, tree.y)) }))
    .filter((e) => e.s && e.s.depth < 5200)
    .sort((a, b) => b.s.depth - a.s.depth);
  for (const { tree, s } of trees) {
    const h = Math.max(2, 30 * tree.s * s.scale * 0.62);
    if (h < 2.5) continue;
    ctx.strokeStyle = "rgba(90,64,40,0.85)";
    ctx.lineWidth = Math.max(1, h * 0.1);
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x, s.y - h * 0.55); ctx.stroke();
    ctx.fillStyle = tree.tone > 0.5 ? "#2f6b3c" : "#3c7f45";
    ellipse(ctx, s.x, s.y - h * 0.78, h * 0.42, h * 0.34);
    ctx.fillStyle = "rgba(190,235,160,0.5)";
    ellipse(ctx, s.x - h * 0.12, s.y - h * 0.92, h * 0.2, h * 0.13);
  }

  // Shore rocks.
  ctx.fillStyle = "#8a8d84";
  for (const rock of feats.rocks) {
    const s = camera.project(rock.x, rock.y, 4);
    if (!s || s.depth > 4200) continue;
    const r = Math.max(1.5, 16 * rock.s * s.scale * 0.5);
    ellipse(ctx, s.x, s.y - r * 0.3, r, r * 0.62);
  }
  void t;
}

function drawTown(ctx, camera, town, t) {
  const c = camera.project(town.x, town.y, terrainHeight(town.x, town.y));
  if (!c || c.depth > 6800) return;
  const houses = townHouses(town)
    .map((h) => ({ h, s: camera.project(h.x, h.y, terrainHeight(h.x, h.y)) }))
    .filter((e) => e.s)
    .sort((a, b) => b.s.depth - a.s.depth);
  const wallColors = ["#f3e5c8", "#e8cfa8", "#f6efe0", "#e3b98d"];
  const roofColors = ["#b4503c", "#9c4a34", "#c96a44", "#7d5a43"];
  for (const { h, s } of houses) {
    const w = Math.max(2, h.w * s.scale * 0.72);
    const hh = Math.max(2, h.h * s.scale * 0.72);
    if (w < 2.5) continue;
    ctx.fillStyle = wallColors[Math.floor(h.tone * wallColors.length)];
    ctx.fillRect(s.x - w / 2, s.y - hh, w, hh);
    ctx.fillStyle = roofColors[Math.floor(h.tone * roofColors.length)];
    ctx.beginPath();
    ctx.moveTo(s.x - w * 0.62, s.y - hh);
    ctx.lineTo(s.x, s.y - hh - w * 0.34);
    ctx.lineTo(s.x + w * 0.62, s.y - hh);
    ctx.closePath(); ctx.fill();
    if (w > 9) { // lit windows — the town is awake and expecting its mail
      ctx.fillStyle = "rgba(255,214,120,0.95)";
      ctx.fillRect(s.x - w * 0.28, s.y - hh * 0.62, Math.max(1.5, w * 0.14), Math.max(1.5, hh * 0.3));
      ctx.fillRect(s.x + w * 0.12, s.y - hh * 0.62, Math.max(1.5, w * 0.14), Math.max(1.5, hh * 0.3));
    }
  }
  // Church / post-office tower so each town has a landmark.
  const tw = Math.max(3, 30 * c.scale * 0.72), th = Math.max(6, 74 * c.scale * 0.72);
  ctx.fillStyle = "#f6efe0";
  ctx.fillRect(c.x - tw / 2, c.y - th, tw, th);
  ctx.fillStyle = "#3f6f8f";
  ctx.beginPath();
  ctx.moveTo(c.x - tw * 0.7, c.y - th);
  ctx.lineTo(c.x, c.y - th - tw * 1.1);
  ctx.lineTo(c.x + tw * 0.7, c.y - th);
  ctx.closePath(); ctx.fill();
  const blink = 0.55 + 0.45 * Math.sin(t * 2.4 + town.x);
  ctx.fillStyle = `rgba(255,90,70,${blink.toFixed(2)})`;
  ctx.beginPath(); ctx.arc(c.x, c.y - th - tw * 1.1, Math.max(1.6, tw * 0.16), 0, Math.PI * 2); ctx.fill();
}

function drawRunway(ctx, camera, t) {
  const { cx, cy, length, width, elevation } = RUNWAY;
  const corner = (a, b) => ({ x: cx + a * width / 2, y: cy + b * length / 2, alt: elevation });
  // Apron, strip, threshold bars, centreline, edge lights, big "07".
  fillPoly(ctx, camera, [
    { x: cx - width * 1.5, y: cy - length / 2 - 70, alt: elevation - 1 },
    { x: cx + width * 1.5, y: cy - length / 2 - 70, alt: elevation - 1 },
    { x: cx + width * 1.5, y: cy + length / 2 + 70, alt: elevation - 1 },
    { x: cx - width * 1.5, y: cy + length / 2 + 70, alt: elevation - 1 },
  ], "#9aa08e");
  fillPoly(ctx, camera, [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], "#3d4348");
  fillPoly(ctx, camera, [corner(-0.92, -1), corner(0.92, -1), corner(0.92, -0.86), corner(-0.92, -0.86)], "#e8e4d8");
  fillPoly(ctx, camera, [corner(-0.92, 0.86), corner(0.92, 0.86), corner(0.92, 1), corner(-0.92, 1)], "#e8e4d8");
  for (let i = 0; i < 9; i++) {
    const y0 = cy - length / 2 + 90 + i * 96;
    fillPoly(ctx, camera, [
      { x: cx - 4, y: y0, alt: elevation + 0.4 }, { x: cx + 4, y: y0, alt: elevation + 0.4 },
      { x: cx + 4, y: y0 + 46, alt: elevation + 0.4 }, { x: cx - 4, y: y0 + 46, alt: elevation + 0.4 },
    ], "#f4f1e4");
  }
  // Edge lights, gently pulsing — "come home" in lamp form.
  for (let i = 0; i <= 10; i++) {
    const y = cy - length / 2 + (i / 10) * length;
    for (const side of [-1, 1]) {
      const s = camera.project(cx + side * (width / 2 + 9), y, elevation + 3);
      if (!s) continue;
      const r = Math.max(1.4, 5.5 * s.scale * 0.5);
      const pulse = 0.65 + 0.35 * Math.sin(t * 3 - i * 0.7);
      ctx.fillStyle = `rgba(255,205,92,${pulse.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Hangar + tower beside the strip.
  drawBuilding(ctx, camera, cx + 235, cy - 190, 150, 62, "#c8553d", "#7d3a2c");
  drawBuilding(ctx, camera, cx + 250, cy + 90, 54, 120, "#f1e7cf", "#3f6f8f");
  drawBuilding(ctx, camera, cx - 225, cy + 210, 110, 44, "#e3d3ac", "#8a5a3a");
  // Windsock: honest wind, flapping.
  const pole = camera.project(cx - 150, cy - 320, elevation);
  const poleTop = camera.project(cx - 150, cy - 320, elevation + 46);
  if (pole && poleTop) {
    ctx.strokeStyle = "#e8e4d8"; ctx.lineWidth = Math.max(1, 3 * pole.scale * 0.5);
    ctx.beginPath(); ctx.moveTo(pole.x, pole.y); ctx.lineTo(poleTop.x, poleTop.y); ctx.stroke();
    const flap = Math.sin(t * 6) * 4 * pole.scale;
    ctx.fillStyle = "#f07f2e";
    ctx.beginPath();
    ctx.moveTo(poleTop.x, poleTop.y);
    ctx.lineTo(poleTop.x + 44 * pole.scale, poleTop.y + 5 * pole.scale + flap);
    ctx.lineTo(poleTop.x, poleTop.y + 13 * pole.scale);
    ctx.closePath(); ctx.fill();
  }
}

function drawBuilding(ctx, camera, x, y, w, h, wall, roof) {
  const base = camera.project(x, y, terrainHeight(x, y));
  if (!base || base.depth > 6000) return;
  const sw = Math.max(3, w * base.scale * 0.66);
  const sh = Math.max(3, h * base.scale * 0.66);
  ctx.fillStyle = wall;
  ctx.fillRect(base.x - sw / 2, base.y - sh, sw, sh);
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(base.x - sw * 0.58, base.y - sh);
  ctx.lineTo(base.x, base.y - sh - sw * 0.3);
  ctx.lineTo(base.x + sw * 0.58, base.y - sh);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,220,140,0.9)";
  const cols = Math.max(1, Math.floor(sw / 16));
  for (let i = 0; i < cols; i++) {
    ctx.fillRect(base.x - sw / 2 + 5 + i * 16, base.y - sh * 0.62, 6, Math.max(2, sh * 0.3));
  }
}

// ------------------------------------------------------------ targets
function drawTargets(ctx, camera, state, t) {
  if (!state) return;
  if (state.rings) {
    const sorted = state.rings
      .map((ring, i) => ({ ring, i, c: camera.toCamera(ring.x, ring.y, ring.alt) }))
      .filter((e) => e.c.f > 10)
      .sort((a, b) => b.c.f - a.c.f);
    for (const { ring, i } of sorted) {
      const done = i < state.next, isNext = i === state.next && state.phase === "rings";
      drawRing(ctx, camera, ring, t, { done, isNext, label: String(i + 1) });
    }
  }
  if (state.phase === "outbound" && state.flare) {
    drawRing(ctx, camera, state.flare, t, { isNext: true, label: "✚", rescue: true });
    // Flare smoke column so the crew can be found in the murk.
    for (let i = 0; i < 7; i++) {
      const s = camera.project(state.flare.x + Math.sin(t * 1.4 + i) * 18, state.flare.y, state.flare.alt - 130 + i * 42);
      if (!s) continue;
      ctx.fillStyle = `rgba(255,110,80,${(0.32 - i * 0.035).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(3, (16 + i * 7) * s.scale * 0.5), 0, Math.PI * 2); ctx.fill();
    }
  }
  if (state.targets) {
    for (const target of state.targets) {
      drawDropSquare(ctx, camera, target, t, target.hit);
    }
  }
  if (state.phase === "return" || state.phase === "approach") {
    // Approach gate over the threshold: two posts and a beam to fly between.
    const gate = { x: RUNWAY.cx, y: RUNWAY.cy - RUNWAY.length / 2 + 40, alt: 120, r: 74 };
    drawRing(ctx, camera, gate, t, { isNext: true, label: "⌂" });
  }
}

export function drawRing(ctx, camera, ring, t, opts = {}) {
  const s = camera.project(ring.x, ring.y, ring.alt);
  if (!s) return;
  const r = Math.max(4, ring.r * s.scale);
  if (r > 430) return; // a ring you are inside of should not fill the sky
  const pulse = opts.isNext ? 1 + Math.sin(t * 4) * 0.045 : 1;
  const color = opts.done ? "110,220,140" : opts.rescue ? "255,110,80" : opts.isNext ? "255,196,64" : "110,225,230";
  // Halo, body, rotating dash detail.
  ctx.strokeStyle = `rgba(${color},${opts.isNext ? 0.30 : 0.16})`;
  ctx.lineWidth = Math.max(3, r * 0.30);
  ctx.beginPath(); ctx.arc(s.x, s.y, r * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = `rgba(${color},0.96)`;
  ctx.lineWidth = Math.max(2, r * 0.085);
  ctx.beginPath(); ctx.arc(s.x, s.y, r * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = Math.max(1.2, r * 0.035);
  ctx.setLineDash([r * 0.32, r * 0.22]);
  ctx.lineDashOffset = -t * r * 0.55;
  ctx.beginPath(); ctx.arc(s.x, s.y, r * pulse * 0.93, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  if (r > 26) {
    ctx.fillStyle = `rgba(${color},0.95)`;
    ctx.font = `800 ${Math.min(44, r * 0.42)}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(opts.done ? "✓" : (opts.label || ""), s.x, s.y - r * pulse - Math.min(30, r * 0.3));
  }
}

function drawDropSquare(ctx, camera, target, t, hit) {
  const ground = terrainHeight(target.x, target.y);
  const half = 95;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({
    x: target.x + a * half, y: target.y + b * half,
    alt: terrainHeight(target.x + a * half, target.y + b * half) + 3,
  }));
  const screen = camera.projectPolygon(corners);
  if (screen) {
    tracePolygon(ctx, screen);
    ctx.fillStyle = hit ? "rgba(110,220,140,0.30)" : `rgba(255,196,64,${(0.20 + 0.10 * Math.sin(t * 4)).toFixed(2)})`;
    ctx.fill();
    ctx.strokeStyle = hit ? "#6edc8c" : "#ffc440";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // Light pillar so the square can be found from altitude.
  const base = camera.project(target.x, target.y, ground);
  const top = camera.project(target.x, target.y, ground + 340);
  if (base && top && !hit) {
    const grad = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
    grad.addColorStop(0, "rgba(255,196,64,0.5)");
    grad.addColorStop(1, "rgba(255,196,64,0)");
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(3, 26 * base.scale * 0.5);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
  }
  if (base && base.depth < 5200) {
    ctx.fillStyle = "rgba(20,44,58,0.78)";
    ctx.font = `700 ${Math.max(12, Math.min(22, 30 * base.scale))}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = "center";
    const label = `${hit ? "✓ " : "✉ "}${target.name}`;
    const w = ctx.measureText(label).width + 18;
    roundRect(ctx, base.x - w / 2, base.y - 58 * Math.min(1.4, base.scale) - 16, w, 26, 8);
    ctx.fill();
    ctx.fillStyle = "#ffe9b8";
    ctx.fillText(label, base.x, base.y - 58 * Math.min(1.4, base.scale) + 2);
  }
}

function drawCrates(ctx, camera, state) {
  if (!state?.crates) return;
  for (const crate of state.crates) {
    const s = camera.project(crate.x, crate.y, crate.alt);
    if (!s) continue;
    const size = Math.max(3, 15 * s.scale);
    // Little parachute canopy over the mail crate.
    if (!crate.landed) {
      ctx.fillStyle = "#f4f1e4";
      ctx.beginPath(); ctx.arc(s.x, s.y - size * 1.15, size * 1.05, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = "rgba(60,50,40,0.7)"; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(s.x - size, s.y - size * 1.15); ctx.lineTo(s.x, s.y - size * 0.3);
      ctx.moveTo(s.x + size, s.y - size * 1.15); ctx.lineTo(s.x, s.y - size * 0.3);
      ctx.stroke();
    }
    ctx.fillStyle = "#b07a45";
    ctx.fillRect(s.x - size / 2, s.y - size / 2, size, size * 0.8);
    ctx.strokeStyle = "#7d5327"; ctx.lineWidth = Math.max(1, size * 0.1);
    ctx.strokeRect(s.x - size / 2, s.y - size / 2, size, size * 0.8);
    ctx.fillStyle = "#fff7e0";
    ctx.font = `800 ${Math.max(8, size * 0.62)}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("✉", s.x, s.y);
  }
}

// ---------------------------------------------------------------- clouds
const CLOUDS = (() => {
  const rand = rng(90210);
  return Array.from({ length: 46 }, () => ({
    x: (rand() - 0.5) * 15000, y: (rand() - 0.5) * 15000,
    alt: 850 + rand() * 650, s: 130 + rand() * 260, drift: 2 + rand() * 4,
  }));
})();

function drawClouds(ctx, camera, plane, t) {
  const sorted = CLOUDS
    .map((c) => ({ c, cam: camera.toCamera(c.x + t * c.drift, c.y, c.alt) }))
    .filter((e) => e.cam.f > 60 && e.cam.f < 9000)
    .sort((a, b) => b.cam.f - a.cam.f);
  for (const { c } of sorted) {
    const s = camera.project(c.x + t * c.drift, c.y, c.alt);
    if (!s) continue;
    const w = c.s * s.scale;
    if (w < 8 || w > 1500) continue;
    const alpha = Math.min(0.88, 1400 / s.depth);
    ctx.fillStyle = `rgba(255,252,246,${alpha.toFixed(2)})`;
    ellipse(ctx, s.x, s.y, w, w * 0.30);
    ellipse(ctx, s.x - w * 0.42, s.y + w * 0.08, w * 0.55, w * 0.22);
    ellipse(ctx, s.x + w * 0.45, s.y + w * 0.06, w * 0.6, w * 0.24);
    ellipse(ctx, s.x + w * 0.05, s.y - w * 0.20, w * 0.52, w * 0.26);
    ctx.fillStyle = `rgba(190,215,228,${(alpha * 0.55).toFixed(2)})`;
    ellipse(ctx, s.x, s.y + w * 0.17, w * 0.86, w * 0.16);
  }
  void plane;
}

export function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2);
  ctx.fill();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
