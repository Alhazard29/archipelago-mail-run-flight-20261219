// screens.js — title board, help card, pause card and the post-flight debrief.
// One job: every full-screen moment that is not flying, drawn over the live
// world so the archipelago is always behind the paperwork.

import { VIEW } from "./camera.js";
import { MISSIONS, gradeFor } from "./missions.js";
import { roundRect } from "./render-world.js";

const PAPER = "#fff7e0";
const AMBER = "#ffc440";

function board(ctx, x, y, w, h) {
  ctx.fillStyle = "rgba(8,30,44,0.93)";
  roundRect(ctx, x, y, w, h, 22); ctx.fill();
  ctx.strokeStyle = "rgba(255,214,140,0.65)"; ctx.lineWidth = 2.5; ctx.stroke();
  // Postage-stamp perforation down the left edge.
  ctx.fillStyle = "rgba(255,247,224,0.5)";
  for (let py = y + 22; py < y + h - 12; py += 24) {
    ctx.beginPath(); ctx.arc(x + 16, py, 3.2, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawTitle(ctx, selected, t) {
  // Title block, top-left, leaving the plane + runway in frame.
  board(ctx, 44, 40, 620, 196);
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillStyle = AMBER;
  ctx.font = "900 58px 'Trebuchet MS', sans-serif";
  ctx.fillText("KITEPOST", 84, 96);
  ctx.fillStyle = PAPER;
  ctx.font = "900 40px 'Trebuchet MS', sans-serif";
  ctx.fillText("ARCHIPELAGO", 84, 146);
  ctx.fillStyle = "#bfe3ee";
  ctx.font = "600 19px 'Trebuchet MS', sans-serif";
  ctx.fillText("Mail Run — four postal rounds over the islands", 84, 192);
  // Stamp in the corner.
  ctx.save();
  ctx.translate(586, 104); ctx.rotate(0.08);
  ctx.fillStyle = "#c8402e"; roundRect(ctx, -46, -52, 92, 104, 6); ctx.fill();
  ctx.strokeStyle = PAPER; ctx.setLineDash([5, 5]); ctx.lineWidth = 2.4;
  ctx.strokeRect(-39, -45, 78, 90); ctx.setLineDash([]);
  ctx.fillStyle = PAPER; ctx.textAlign = "center";
  ctx.font = "900 40px 'Trebuchet MS', sans-serif";
  ctx.fillText("✉", 0, -8);
  ctx.font = "800 15px 'Trebuchet MS', sans-serif";
  ctx.fillText("AIR POST", 0, 30);
  ctx.restore();

  // Mission board.
  board(ctx, 44, 258, 620, 372);
  ctx.textAlign = "left";
  MISSIONS.forEach((m, i) => {
    const y = 292 + i * 82;
    const active = i === selected;
    if (active) {
      ctx.fillStyle = "rgba(255,196,64,0.20)";
      roundRect(ctx, 70, y - 32, 568, 74, 14); ctx.fill();
      ctx.strokeStyle = AMBER; ctx.lineWidth = 2.4; ctx.stroke();
    }
    ctx.fillStyle = active ? AMBER : PAPER;
    ctx.font = "900 25px 'Trebuchet MS', sans-serif";
    ctx.fillText(m.title, 92, y - 8);
    ctx.fillStyle = "#bfe3ee";
    ctx.font = "700 16px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(m.difficulty, 620, y - 8);
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(255,247,224,0.88)";
    ctx.font = "600 15.5px 'Trebuchet MS', sans-serif";
    wrapText(ctx, m.brief, 92, y + 18, 520, 19, 2);
  });
  const pulse = 0.72 + 0.28 * Math.sin(t * 3.6);
  ctx.fillStyle = `rgba(255,196,64,${pulse.toFixed(2)})`;
  ctx.font = "900 23px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Press 1–4 to choose · ENTER to fly", 354, 668);
}

export function drawHelp(ctx) {
  board(ctx, 300, 84, 680, 552);
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillStyle = AMBER;
  ctx.font = "900 36px 'Trebuchet MS', sans-serif";
  ctx.fillText("Pilot's Notes", 348, 132);
  const rows = [
    ["W / S", "Throttle up / down (Shift = full power)"],
    ["← →", "Roll into a bank — bank is how she turns"],
    ["↑ ↓", "Pitch: pull to climb, push to descend"],
    ["A / D", "Rudder, for tidy turns and crosswind landings"],
    ["SPACE", "Drop a mail crate (Mission 2)"],
    ["C", "Cockpit view with lit gauges / chase view"],
    ["P · H · M", "Pause · these notes · mute the engine"],
    ["R · ESC", "Restart the round · back to the title board"],
    ["Mouse drag", "Steer by dragging; touch pads on small screens"],
  ];
  rows.forEach(([key, what], i) => {
    const y = 186 + i * 40;
    ctx.fillStyle = "rgba(255,196,64,0.16)";
    roundRect(ctx, 348, y - 16, 150, 32, 9); ctx.fill();
    ctx.fillStyle = AMBER;
    ctx.font = "900 18px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(key, 423, y);
    ctx.textAlign = "left";
    ctx.fillStyle = PAPER;
    ctx.font = "600 18.5px 'Trebuchet MS', sans-serif";
    ctx.fillText(what, 522, y);
  });
  ctx.fillStyle = "#bfe3ee";
  ctx.font = "600 17px 'Trebuchet MS', sans-serif";
  wrapText(ctx,
    "Flying tips: speed is life — below the red tape she stalls and the nose drops. " +
    "Land slow, flat and on the strip; sink rate is judged. Fuel is finite, " +
    "so a long scenic detour is a decision, not a free gift.",
    348, 562, 584, 24, 3);
}

export function drawPause(ctx) {
  ctx.fillStyle = "rgba(6,24,36,0.45)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  board(ctx, 440, 252, 400, 216);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = AMBER;
  ctx.font = "900 42px 'Trebuchet MS', sans-serif";
  ctx.fillText("☕ Paused", VIEW.cx, 312);
  ctx.fillStyle = PAPER;
  ctx.font = "600 19px 'Trebuchet MS', sans-serif";
  ctx.fillText("The kettle is on at Kitepost Field.", VIEW.cx, 362);
  ctx.fillText("P resume · R restart · ESC title", VIEW.cx, 404);
}

export function drawDebrief(ctx, state, plane, report) {
  const won = state.won;
  board(ctx, 330, 96, 620, 528);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = won ? "#6edc8c" : "#ff8a70";
  ctx.font = "900 46px 'Trebuchet MS', sans-serif";
  ctx.fillText(won ? "✉ Round Complete!" : "Round Unfinished", VIEW.cx, 156);
  ctx.fillStyle = PAPER;
  ctx.font = "700 20px 'Trebuchet MS', sans-serif";
  wrapText(ctx, state.message, VIEW.cx - 260, 206, 520, 26, 3, true);

  let y = 278;
  ctx.font = "600 18.5px 'Trebuchet MS', sans-serif";
  const line = (label, value) => {
    ctx.textAlign = "left"; ctx.fillStyle = "#bfe3ee";
    ctx.fillText(label, 410, y);
    ctx.textAlign = "right"; ctx.fillStyle = PAPER;
    ctx.fillText(value, 870, y);
    y += 30;
  };
  line("Mission", state.mission.title.replace(/^\d · /, ""));
  line("Time flown", `${Math.floor(state.elapsed / 60)}:${String(Math.floor(state.elapsed % 60)).padStart(2, "0")}`);
  line("Fuel remaining", `${Math.round(plane.fuel)}%`);
  line("Airframe damage", `${Math.round(plane.damage)}%`);
  if (report) {
    line("Touchdown", report.onStrip
      ? `${report.speedKmh} km/h · sink ${report.sink.toFixed(1)} · ${report.centreline} m off`
      : "away from the strip");
  }
  if (won && state.breakdown) {
    line("Landing + smoothness", `${state.breakdown.landing + state.breakdown.smooth} pts`);
    line("Time + fuel bonus", `${state.breakdown.time + state.breakdown.fuel} pts`);
  }
  ctx.strokeStyle = "rgba(255,214,140,0.5)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(410, y + 2); ctx.lineTo(870, y + 2); ctx.stroke();
  y += 38;
  ctx.textAlign = "center";
  ctx.fillStyle = AMBER;
  ctx.font = "900 34px 'Trebuchet MS', sans-serif";
  ctx.fillText(`Score ${state.score}`, VIEW.cx, y);
  ctx.fillStyle = PAPER;
  ctx.font = "800 21px 'Trebuchet MS', sans-serif";
  ctx.fillText(`Grade: ${gradeFor(state)}`, VIEW.cx, y + 38);
  const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 280);
  ctx.fillStyle = `rgba(255,196,64,${pulse.toFixed(2)})`;
  ctx.font = "900 19px 'Trebuchet MS', sans-serif";
  ctx.fillText("ENTER / R fly it again · ESC title board", VIEW.cx, 600);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines, center = false) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    if (ctx.measureText(line + " " + word).width > maxWidth && line) {
      lines.push(line); line = word;
      if (lines.length >= maxLines) break;
    } else line = line ? line + " " + word : word;
  }
  if (line && lines.length < maxLines) lines.push(line);
  const prevAlign = ctx.textAlign;
  if (center) ctx.textAlign = "center";
  lines.forEach((l, i) => ctx.fillText(l, center ? x + maxWidth / 2 : x, y + i * lineHeight));
  ctx.textAlign = prevAlign;
  return lines.length;
}
