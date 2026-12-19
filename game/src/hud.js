// hud.js — the pilot's overlay: tapes, compass strip, minimap, target marker.
// One job: make altitude, speed and heading unmissable at a glance (and in
// a thumbnail), without hiding the world they describe.

import { VIEW, angleDiff } from "./camera.js";
import { ISLANDS, TOWNS, RUNWAY, coastRadius } from "./world-data.js";
import { knots, feet, headingDeg, compassPoint, PLANE } from "./flight-model.js";
import { currentTarget } from "./missions.js";
import { roundRect } from "./render-world.js";

const INK = "rgba(10,32,44,0.78)";
const PAPER = "#fff7e0";
const AMBER = "#ffc440";

export function drawHud(ctx, plane, state, camera, t, opts = {}) {
  drawCompassStrip(ctx, plane);
  drawMissionBar(ctx, state);
  // In cockpit view the panel gauges carry speed/altitude/fuel, so the
  // overlay tapes step aside and only navigation + warnings remain.
  if (!opts.cockpit) {
    drawTapes(ctx, plane);
    drawSystems(ctx, plane, state);
    drawMinimap(ctx, plane, state, t);
  }
  drawTargetMarker(ctx, plane, state, camera, t);
  drawMessage(ctx, state, opts.cockpit);
  if (plane.speed < PLANE.stallSpeed + 4 && !plane.grounded && !plane.crashed) {
    const flash = Math.sin(t * 9) > -0.2;
    if (flash) {
      ctx.fillStyle = "rgba(200,50,35,0.92)";
      roundRect(ctx, VIEW.cx - 150, 168, 300, 46, 12); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "900 27px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("⚠ STALL — NOSE DOWN", VIEW.cx, 192);
    }
  }
  if (!opts.cockpit) drawHintLine(ctx, state);
}

function panel(ctx, x, y, w, h, r = 14) {
  ctx.fillStyle = INK;
  roundRect(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = "rgba(255,214,140,0.45)"; ctx.lineWidth = 2; ctx.stroke();
}

function drawCompassStrip(ctx, plane) {
  const w = 430, x = VIEW.cx - w / 2, y = 14;
  panel(ctx, x, y, w, 52);
  const deg = headingDeg(plane.heading);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 8, y + 4, w - 16, 44); ctx.clip();
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (let card = Math.floor((deg - 60) / 15) * 15; card <= deg + 60; card += 15) {
    const d = card - deg;
    const cardNorm = ((card % 360) + 360) % 360;
    const px = VIEW.cx + d * 3.4;
    const major = cardNorm % 45 === 0;
    ctx.strokeStyle = major ? AMBER : "rgba(255,247,224,0.6)";
    ctx.lineWidth = major ? 3 : 2;
    ctx.beginPath(); ctx.moveTo(px, y + 36); ctx.lineTo(px, y + (major ? 22 : 29)); ctx.stroke();
    if (major) {
      ctx.fillStyle = cardNorm === 0 ? "#ff8a70" : PAPER;
      ctx.font = "800 17px 'Trebuchet MS', sans-serif";
      ctx.fillText(compassPoint(cardNorm), px, y + 13);
    }
  }
  ctx.restore();
  // Centre lubber + digital heading: the number a screenshot must show.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(VIEW.cx, y + 50); ctx.lineTo(VIEW.cx - 8, y + 36); ctx.lineTo(VIEW.cx + 8, y + 36);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = INK;
  roundRect(ctx, VIEW.cx - 52, y + 54, 104, 34, 9); ctx.fill();
  ctx.strokeStyle = "rgba(255,214,140,0.45)"; ctx.stroke();
  ctx.fillStyle = PAPER;
  ctx.font = "900 21px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(`HDG ${String(deg).padStart(3, "0")}°`, VIEW.cx, y + 72);
}

function drawMissionBar(ctx, state) {
  if (!state) return;
  panel(ctx, 18, 14, 372, 76);
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillStyle = AMBER;
  ctx.font = "900 21px 'Trebuchet MS', sans-serif";
  ctx.fillText(`✉ ${state.mission.title}`, 36, 38);
  const remain = Math.max(0, state.mission.timeLimit - state.elapsed);
  const mm = Math.floor(remain / 60), ss = String(Math.floor(remain % 60)).padStart(2, "0");
  ctx.fillStyle = PAPER;
  ctx.font = "700 17px 'Trebuchet MS', sans-serif";
  ctx.fillText(`Score ${state.score}    Daylight ${mm}:${ss}`, 36, 66);
  const target = currentTarget(state);
  if (target) {
    ctx.fillStyle = "#bfe3ee";
    ctx.font = "600 15.5px 'Trebuchet MS', sans-serif";
    ctx.fillText(`Next: ${target.label}`, 264, 66);
  }
}

function drawTapes(ctx, plane) {
  // Left: airspeed tape. Right of it: altitude. Big numerals first.
  tape(ctx, 18, 196, 128, 300, {
    label: "SPEED", value: knots(plane.speed), unit: "kt",
    min: 0, max: 240, dangerBelow: knots(PLANE.stallSpeed),
  });
  tape(ctx, 158, 196, 140, 300, {
    label: "ALTITUDE", value: feet(plane.alt), unit: "ft",
    min: 0, max: 8500, step: 500,
  });
  // Vertical speed chip under the altitude tape.
  panel(ctx, 158, 508, 140, 44, 11);
  ctx.fillStyle = plane.vy >= 0 ? "#6edc8c" : "#ffb35c";
  ctx.font = "800 19px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(`${plane.vy >= 0 ? "▲" : "▼"} ${Math.abs(Math.round(plane.vy * 197))} fpm`, 228, 531);
}

function tape(ctx, x, y, w, h, o) {
  panel(ctx, x, y, w, h);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#bfe3ee";
  ctx.font = "800 15px 'Trebuchet MS', sans-serif";
  ctx.fillText(o.label, x + w / 2, y + 22);
  ctx.fillStyle = PAPER;
  ctx.font = "900 37px 'Trebuchet MS', sans-serif";
  ctx.fillText(String(o.value), x + w / 2, y + 58);
  ctx.fillStyle = AMBER;
  ctx.font = "800 16px 'Trebuchet MS', sans-serif";
  ctx.fillText(o.unit, x + w / 2, y + 86);
  // Scrolling scale behind a fixed pointer.
  const top = y + 104, bottom = y + h - 18, mid = (top + bottom) / 2;
  const span = o.label === "SPEED" ? 90 : 2400;
  const step = o.step || 20;
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 6, top, w - 12, bottom - top); ctx.clip();
  const first = Math.floor((o.value - span / 2) / step) * step;
  for (let v = first; v <= o.value + span / 2; v += step) {
    if (v < o.min || v > o.max) continue;
    const py = mid + ((o.value - v) / span) * (bottom - top);
    const major = v % (step * 2) === 0;
    ctx.strokeStyle = o.dangerBelow && v < o.dangerBelow ? "#ff5a44" : "rgba(255,247,224,0.75)";
    ctx.lineWidth = major ? 3 : 2;
    ctx.beginPath(); ctx.moveTo(x + 14, py); ctx.lineTo(x + (major ? 44 : 32), py); ctx.stroke();
    if (major) {
      ctx.fillStyle = PAPER;
      ctx.font = "700 14px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(String(v), x + 50, py);
      ctx.textAlign = "center";
    }
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(x + w - 6, mid); ctx.lineTo(x + w - 22, mid - 9); ctx.lineTo(x + w - 22, mid + 9);
  ctx.closePath(); ctx.fill();
}

function drawSystems(ctx, plane, state) {
  const x = VIEW.w - 228, y = 196, w = 210;
  panel(ctx, x, y, w, 196);
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  bar(ctx, x + 18, y + 34, w - 36, "THROTTLE", plane.throttle, "#ffb35c",
    `${Math.round(plane.throttle * 100)}%`);
  bar(ctx, x + 18, y + 88, w - 36, "FUEL", plane.fuel / 100,
    plane.fuel < 18 ? "#ff5a44" : "#6edc8c", `${Math.round(plane.fuel)}%`);
  bar(ctx, x + 18, y + 142, w - 36, "AIRFRAME", 1 - plane.damage / 100,
    plane.damage > 55 ? "#ff5a44" : "#7fc4e8", plane.damage > 3 ? `${Math.round(plane.damage)}% dmg` : "sound");
  if (state?.phase === "drops") {
    ctx.fillStyle = PAPER;
    ctx.font = "800 17px 'Trebuchet MS', sans-serif";
    ctx.fillText(`✉ Crates in hold: ${state.cratesLeft}`, x + 18, y + 182);
  }
}

function bar(ctx, x, y, w, label, frac, color, value) {
  ctx.fillStyle = "#bfe3ee";
  ctx.font = "800 14px 'Trebuchet MS', sans-serif";
  ctx.fillText(label, x, y - 13);
  ctx.fillStyle = PAPER;
  ctx.textAlign = "right";
  ctx.fillText(value, x + w, y - 13);
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  roundRect(ctx, x, y, w, 15, 7); ctx.fill();
  ctx.fillStyle = color;
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (fw > 4) { roundRect(ctx, x, y, fw, 15, 7); ctx.fill(); }
}

function drawMinimap(ctx, plane, state, t) {
  const size = 196, x = VIEW.w - size - 18, y = VIEW.h - size - 18;
  panel(ctx, x, y, size, size, 16);
  ctx.save();
  roundRect(ctx, x + 6, y + 6, size - 12, size - 12, 12);
  ctx.clip();
  ctx.fillStyle = "#1d6a8a";
  ctx.fillRect(x, y, size, size);
  const scale = (size - 20) / 15500;
  const mx = (wx) => x + size / 2 + wx * scale;
  const my = (wy) => y + size / 2 - wy * scale;
  for (const island of ISLANDS) {
    ctx.beginPath();
    for (let i = 0; i <= 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const r = coastRadius(island, a);
      const px = mx(island.cx + Math.cos(a) * r), py = my(island.cy + Math.sin(a) * r);
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = "#69a95b"; ctx.fill();
    ctx.strokeStyle = "#ecd9a0"; ctx.lineWidth = 1.6; ctx.stroke();
  }
  // Runway tick + towns.
  ctx.strokeStyle = "#f4f1e4"; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(mx(RUNWAY.cx), my(RUNWAY.cy - RUNWAY.length / 2));
  ctx.lineTo(mx(RUNWAY.cx), my(RUNWAY.cy + RUNWAY.length / 2));
  ctx.stroke();
  ctx.fillStyle = "#ffe9b8";
  for (const town of TOWNS) {
    ctx.beginPath(); ctx.arc(mx(town.x), my(town.y), 2.6, 0, Math.PI * 2); ctx.fill();
  }
  const target = currentTarget(state);
  if (target) {
    const pulse = 5 + Math.sin(t * 4) * 1.6;
    ctx.strokeStyle = AMBER; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(mx(target.x), my(target.y), pulse + 3, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = AMBER;
    ctx.beginPath(); ctx.arc(mx(target.x), my(target.y), 3, 0, Math.PI * 2); ctx.fill();
  }
  // The Postie as a little heading arrow.
  ctx.save();
  ctx.translate(mx(plane.x), my(plane.y));
  ctx.rotate(plane.heading);
  ctx.fillStyle = "#fff7e0";
  ctx.strokeStyle = "#c8402e"; ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(7, 7); ctx.lineTo(0, 3); ctx.lineTo(-7, 7);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = PAPER;
  ctx.font = "800 13px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillText("ISLAND CHART", x + 14, y + 18);
  ctx.fillStyle = "#ff8a70";
  ctx.textAlign = "right";
  ctx.fillText("N ↑", x + size - 14, y + 18);
}

function drawTargetMarker(ctx, plane, state, camera, t) {
  const target = currentTarget(state);
  if (!target || state.done) return;
  const dist = Math.hypot(plane.x - target.x, plane.y - target.y);
  const s = camera.project(target.x, target.y, target.alt);
  const bearing = Math.atan2(target.x - plane.x, target.y - plane.y);
  const rel = angleDiff(bearing, plane.heading);
  let mx, my, offscreen = false;
  if (s && s.x > 70 && s.x < VIEW.w - 70 && s.y > 90 && s.y < VIEW.h - 90) {
    mx = s.x; my = s.y - Math.max(52, (target.r || 80) * s.scale + 34);
  } else {
    offscreen = true;
    mx = VIEW.cx + Math.sin(rel) * 430;
    my = 250 - Math.cos(rel) * 60 + (target.alt > plane.alt + 120 ? -40 : target.alt < plane.alt - 120 ? 50 : 0);
    mx = Math.max(90, Math.min(VIEW.w - 90, mx));
    my = Math.max(130, Math.min(430, my));
  }
  const bob = Math.sin(t * 3.4) * 5;
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(mx, my + 20 + bob); ctx.lineTo(mx - 14, my + bob); ctx.lineTo(mx + 14, my + bob);
  ctx.closePath(); ctx.fill();
  const label = `${target.label} · ${dist >= 1000 ? (dist / 1000).toFixed(1) + " km" : Math.round(dist) + " m"}`;
  ctx.font = "800 16.5px 'Trebuchet MS', sans-serif";
  const w = ctx.measureText(label).width + 24;
  ctx.fillStyle = INK;
  roundRect(ctx, mx - w / 2, my - 36 + bob, w, 30, 9); ctx.fill();
  ctx.strokeStyle = "rgba(255,196,64,0.7)"; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = PAPER;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(label, mx, my - 20 + bob);
  if (offscreen) {
    ctx.fillStyle = AMBER;
    ctx.font = "900 20px 'Trebuchet MS', sans-serif";
    const arrow = rel > 0.25 ? "→" : rel < -0.25 ? "←" : "↑";
    ctx.fillText(arrow, mx, my + 44 + bob);
  }
}

function drawMessage(ctx, state, cockpit = false) {
  if (!state || state.elapsed > state.messageUntil) return;
  ctx.font = "700 20px 'Trebuchet MS', sans-serif";
  const words = state.message.split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    if (ctx.measureText(line + " " + word).width > 760 && line) { lines.push(line); line = word; }
    else line = line ? line + " " + word : word;
  }
  if (line) lines.push(line);
  const h = 30 + lines.length * 27;
  const w = Math.min(820, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 48);
  const top = cockpit ? 452 : VIEW.h - h - 58; // clear of the cockpit panel
  panel(ctx, VIEW.cx - w / 2, top, w, h, 14);
  ctx.fillStyle = PAPER;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  lines.forEach((l, i) => ctx.fillText(l, VIEW.cx, top + 28 + i * 27));
}

function drawHintLine(ctx, state) {
  const hint = state?.phase === "drops"
    ? "W/S throttle · ←→ roll · ↑↓ pitch · A/D rudder · SPACE drop crate · C cockpit · P pause · H help"
    : "W/S throttle · ←→ roll · ↑↓ pitch · A/D rudder · C cockpit · P pause · H help · M mute";
  ctx.font = "600 14.5px 'Trebuchet MS', sans-serif";
  const w = ctx.measureText(hint).width + 30;
  ctx.fillStyle = "rgba(10,32,44,0.55)";
  roundRect(ctx, VIEW.cx - w / 2, VIEW.h - 40, w, 28, 9); ctx.fill();
  ctx.fillStyle = "rgba(255,247,224,0.92)";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(hint, VIEW.cx, VIEW.h - 25);
}
