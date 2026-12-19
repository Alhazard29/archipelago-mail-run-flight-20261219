// aircraft.js — the Postie herself, chase view and cockpit view.
// One job: draw a built-looking little mail plane (paint, canopy, prop blur,
// control surfaces that move) and a flown-looking instrument panel.

import { VIEW } from "./camera.js";
import { knots, feet, headingDeg } from "./flight-model.js";
import { roundRect, ellipse } from "./render-world.js";

const PAINT = {
  cream: "#f6ecd4", red: "#c8402e", redDark: "#9c2f22",
  teal: "#1f6f7a", ink: "#26343c", brass: "#c9973f",
};

// Chase view: camera behind and above, so we see wing tops, canopy, tail
// closest to us and the prop disc shimmering at the nose. The whole plane
// banks with roll and pitches with pitch; ailerons/elevator/rudder deflect.
export function drawChasePlane(ctx, plane, controls, t) {
  const cx = VIEW.cx + Math.sin(t * 1.3) * 2;
  const cy = 478 - plane.pitch * 90;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.92);
  const bob = Math.sin(t * 7) * (plane.grounded ? 0.4 : 1.6);
  ctx.translate(0, bob);
  const s = 1; // design units below are already screen pixels at 1280x720
  void s;

  // Prop blur disc at the nose (far end, top of frame).
  const propR = 80;
  const blur = ctx.createRadialGradient(0, -128, 6, 0, -128, propR);
  blur.addColorStop(0, "rgba(240,240,235,0.03)");
  blur.addColorStop(0.75, `rgba(235,235,228,${0.04 + plane.throttle * 0.08})`);
  blur.addColorStop(0.97, `rgba(60,60,60,${0.16 + plane.throttle * 0.22})`);
  blur.addColorStop(1, "rgba(60,60,60,0)");
  ctx.fillStyle = blur;
  ellipse(ctx, 0, -128, propR, propR * 0.96);
  // Two blade ghosts sweeping inside the disc.
  ctx.strokeStyle = `rgba(50,46,42,${0.28 + plane.throttle * 0.3})`;
  ctx.lineWidth = 9; ctx.lineCap = "round";
  for (let i = 0; i < 2; i++) {
    const a = plane.propPhase + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 14, -128 + Math.sin(a) * 13);
    ctx.lineTo(Math.cos(a) * (propR - 8), -128 + Math.sin(a) * (propR - 10));
    ctx.stroke();
  }

  // Main wing (behind fuselage top surface): slight dihedral + sweep, red
  // tips, cream centre, ailerons at the trailing edge deflecting with roll.
  const wing = (side) => {
    const tipX = side * 248, tipY = -34;
    const rootY = 6;
    ctx.beginPath();
    ctx.moveTo(side * 26, rootY - 44);          // leading edge root
    ctx.lineTo(tipX, tipY - 16);                // leading edge tip
    ctx.quadraticCurveTo(side * 262, tipY + 2, tipX, tipY + 20);
    ctx.lineTo(side * 26, rootY + 30);          // trailing edge root
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -60, 0, 40);
    g.addColorStop(0, "#fdf6e0"); g.addColorStop(0.6, PAINT.cream); g.addColorStop(1, "#e2d2ac");
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = "rgba(90,70,40,0.35)"; ctx.lineWidth = 2; ctx.stroke();
    // Red tip band + teal mail stripe.
    ctx.save(); ctx.clip();
    ctx.fillStyle = PAINT.red;
    ctx.fillRect(side > 0 ? 196 : -262, -70, 66, 110);
    ctx.fillStyle = PAINT.teal;
    ctx.fillRect(side > 0 ? 178 : -196, -70, 16, 110);
    // Rib stitching lines.
    ctx.strokeStyle = "rgba(120,95,55,0.22)"; ctx.lineWidth = 1.4;
    for (let i = 1; i < 7; i++) {
      const x = side * (36 + i * 30);
      ctx.beginPath(); ctx.moveTo(x, -52 + i * 3); ctx.lineTo(x, 34 - i * 2); ctx.stroke();
    }
    ctx.restore();
    // Aileron.
    const deflect = (controls?.roll || 0) * side * 13;
    ctx.fillStyle = "#eadbb6";
    ctx.beginPath();
    ctx.moveTo(side * 150, 22);
    ctx.lineTo(side * 238, tipY + 22);
    ctx.lineTo(side * 238, tipY + 34 + deflect);
    ctx.lineTo(side * 150, 36 + deflect * 0.6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(90,70,40,0.4)"; ctx.lineWidth = 1.6; ctx.stroke();
    // Registration on the right wing, roundel-ish post horn on the left.
    if (side > 0) {
      ctx.fillStyle = PAINT.ink;
      ctx.font = "800 30px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.save(); ctx.translate(118, -8); ctx.rotate(0.045); ctx.fillText("KP-7", 0, 0); ctx.restore();
    } else {
      ctx.fillStyle = PAINT.red;
      ctx.beginPath(); ctx.arc(-118, -8, 21, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff7e0";
      ctx.font = "800 22px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("✉", -118, -7);
    }
    // Nav light at the tip: port red, starboard green, blinking strobe.
    const blink = (t % 1.1) < 0.09;
    ctx.fillStyle = side < 0 ? "#ff4a3a" : "#38e07a";
    ctx.beginPath(); ctx.arc(tipX, tipY + 2, 6, 0, Math.PI * 2); ctx.fill();
    if (blink) {
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath(); ctx.arc(tipX, tipY + 2, 11, 0, Math.PI * 2); ctx.fill();
    }
  };
  wing(-1); wing(1);

  // Fuselage: tapered body from spinner (top) to tail (bottom, nearest).
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, "#dcc9a0"); body.addColorStop(0.32, "#fdf6e0");
  body.addColorStop(0.62, PAINT.cream); body.addColorStop(1, "#cbb586");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -140);
  ctx.quadraticCurveTo(40, -118, 44, -58);
  ctx.quadraticCurveTo(46, 20, 34, 92);
  ctx.quadraticCurveTo(26, 142, 12, 158);
  ctx.lineTo(-12, 158);
  ctx.quadraticCurveTo(-26, 142, -34, 92);
  ctx.quadraticCurveTo(-46, 20, -44, -58);
  ctx.quadraticCurveTo(-40, -118, 0, -140);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(90,70,40,0.4)"; ctx.lineWidth = 2; ctx.stroke();
  // Red cheatline sweeping to the tail.
  ctx.strokeStyle = PAINT.red; ctx.lineWidth = 9; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-40, -30); ctx.quadraticCurveTo(-38, 60, -16, 140); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(40, -30); ctx.quadraticCurveTo(38, 60, 16, 140); ctx.stroke();
  // Engine cowling + spinner + exhaust stacks.
  ctx.fillStyle = PAINT.red;
  ctx.beginPath();
  ctx.moveTo(0, -142);
  ctx.quadraticCurveTo(38, -122, 42, -84);
  ctx.lineTo(-42, -84);
  ctx.quadraticCurveTo(-38, -122, 0, -142);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PAINT.brass;
  ellipse(ctx, 0, -132, 13, 17);
  ctx.fillStyle = "#4a423a";
  ellipse(ctx, -44, -66, 6, 13); ellipse(ctx, 44, -66, 6, 13);

  // Canopy with the pilot inside, goggles and scarf flying.
  const canopy = ctx.createLinearGradient(-30, -80, 30, 10);
  canopy.addColorStop(0, "rgba(190,230,245,0.95)");
  canopy.addColorStop(0.5, "rgba(110,180,215,0.88)");
  canopy.addColorStop(1, "rgba(70,130,175,0.92)");
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.moveTo(0, -82);
  ctx.quadraticCurveTo(31, -74, 30, -26);
  ctx.quadraticCurveTo(29, 16, 0, 26);
  ctx.quadraticCurveTo(-29, 16, -30, -26);
  ctx.quadraticCurveTo(-31, -74, 0, -82);
  ctx.closePath(); ctx.fill();
  // Pilot head + helmet + scarf.
  ctx.fillStyle = "#7a4a2e";
  ctx.beginPath(); ctx.arc(0, -34, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#e8b48c";
  ctx.beginPath(); ctx.arc(0, -29, 11.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#33424c";
  roundRect(ctx, -12, -38, 24, 8, 4); ctx.fill(); // goggle strap
  const scarfWave = Math.sin(t * 9) * 5;
  ctx.strokeStyle = PAINT.red; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(6, -16);
  ctx.quadraticCurveTo(22 + scarfWave, 2, 14 + scarfWave, 26); ctx.stroke();
  // Canopy frame + shine.
  ctx.strokeStyle = "rgba(40,60,72,0.75)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, -82); ctx.lineTo(0, 24); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-19, -66); ctx.quadraticCurveTo(-24, -30, -17, 2); ctx.stroke();
  // Headrest + mail sack bulge behind the seat.
  ctx.fillStyle = PAINT.teal;
  roundRect(ctx, -17, 30, 34, 30, 10); ctx.fill();
  ctx.fillStyle = "#fff7e0";
  ctx.font = "800 19px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("✉", 0, 46);

  // Tailplane + fin + rudder (nearest the camera, biggest).
  const elev = (controls?.pitch || 0) * 10;
  for (const side of [-1, 1]) {
    ctx.fillStyle = PAINT.cream;
    ctx.beginPath();
    ctx.moveTo(side * 10, 118);
    ctx.lineTo(side * 112, 132);
    ctx.quadraticCurveTo(side * 122, 146, side * 110, 156 + elev * 0.4);
    ctx.lineTo(side * 10, 152);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(90,70,40,0.4)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = PAINT.red;
    ctx.fillRect(side > 0 ? 86 : -112, 128, 26, 26);
  }
  // Fin with post-horn flash and deflecting rudder.
  const rudder = (controls?.yaw || 0) * 12;
  ctx.fillStyle = PAINT.red;
  ctx.beginPath();
  ctx.moveTo(0, 74);
  ctx.quadraticCurveTo(9, 112, 7, 150);
  ctx.lineTo(-7, 150);
  ctx.quadraticCurveTo(-9, 112, 0, 74);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PAINT.redDark;
  ctx.beginPath();
  ctx.moveTo(2, 116); ctx.lineTo(16 + rudder, 150); ctx.lineTo(2, 158); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff7e0";
  ctx.font = "800 17px 'Trebuchet MS', sans-serif";
  ctx.fillText("✉", 0, 112);
  // Beacon on the fin, pulsing.
  const beacon = 0.45 + 0.55 * Math.max(0, Math.sin(t * 4.2));
  ctx.fillStyle = `rgba(255,70,50,${beacon.toFixed(2)})`;
  ctx.beginPath(); ctx.arc(0, 72, 6, 0, Math.PI * 2); ctx.fill();

  // Fixed gear legs + spats peeking below the wing.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = "#5a4a38"; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(side * 44, 8); ctx.lineTo(side * 66, 44); ctx.stroke();
    ctx.fillStyle = PAINT.red;
    ellipse(ctx, side * 68, 50, 13, 19);
    ctx.fillStyle = "#2c2c2c";
    ellipse(ctx, side * 68, 60, 10, 9);
  }
  ctx.restore();
}

// Soft shadow blob on the ground/water below — the pilot's height cue.
export function drawPlaneShadow(ctx, camera, plane) {
  const s = camera.project(plane.x, plane.y, Math.max(0, plane.alt - 620));
  if (!s) return;
  const hFrac = Math.min(1, plane.alt / 700);
  const w = Math.min(170, (150 - hFrac * 70) * Math.min(1.1, s.scale));
  ctx.fillStyle = `rgba(18,42,52,${(0.30 - hFrac * 0.17).toFixed(2)})`;
  ellipse(ctx, s.x, s.y, Math.max(14, w), Math.max(5, w * 0.22));
}

// ---------------------------------------------------------------- cockpit
// Panel with lit gauges, yoke that turns with roll, throttle lever, prop
// blur over the cowling and a clipboard with the day's round written on it.
export function drawCockpit(ctx, plane, state, controls, t) {
  // Windshield pillars + top frame.
  ctx.fillStyle = "#22313a";
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(88, 0); ctx.lineTo(150, 470); ctx.lineTo(0, 560); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(VIEW.w, 0); ctx.lineTo(VIEW.w - 88, 0); ctx.lineTo(VIEW.w - 150, 470); ctx.lineTo(VIEW.w, 560); ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, VIEW.w, 30);
  // Cowling nose + prop blur arc.
  ctx.fillStyle = PAINT.red;
  ctx.beginPath();
  ctx.moveTo(470, 560); ctx.quadraticCurveTo(640, 452, 810, 560);
  ctx.lineTo(810, 600); ctx.lineTo(470, 600); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.beginPath(); ctx.ellipse(640, 520, 300, 42, 0, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = `rgba(60,55,50,${0.08 + plane.throttle * 0.12})`;
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.ellipse(640, 522, 308, 40, 0, Math.PI * 1.02, Math.PI * 1.98); ctx.stroke();
  const bladeA = plane.propPhase;
  ctx.strokeStyle = `rgba(45,42,40,${0.3 + plane.throttle * 0.3})`;
  ctx.lineWidth = 15; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(640 + Math.cos(bladeA) * 26, 522 + Math.sin(bladeA) * 5);
  ctx.lineTo(640 + Math.cos(bladeA) * 292, 522 + Math.sin(bladeA) * 42);
  ctx.stroke();

  // Panel.
  const panelY = 548;
  const panel = ctx.createLinearGradient(0, panelY, 0, VIEW.h);
  panel.addColorStop(0, "#37474f"); panel.addColorStop(1, "#1d2a31");
  ctx.fillStyle = panel;
  ctx.beginPath();
  ctx.moveTo(60, VIEW.h); ctx.lineTo(120, panelY + 26);
  ctx.quadraticCurveTo(640, panelY - 34, 1160, panelY + 26);
  ctx.lineTo(1220, VIEW.h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,214,140,0.35)"; ctx.lineWidth = 2.5; ctx.stroke();
  // Rivets.
  ctx.fillStyle = "rgba(220,225,228,0.55)";
  for (let i = 0; i < 26; i++) {
    ctx.beginPath(); ctx.arc(150 + i * 40, panelY + 14 + Math.sin(i / 25 * Math.PI) * -16, 2.4, 0, Math.PI * 2); ctx.fill();
  }

  drawGauge(ctx, 300, 640, 62, "KNOTS", knots(plane.speed) / 240, String(knots(plane.speed)));
  drawHorizon(ctx, 470, 640, 62, plane);
  drawGauge(ctx, 640, 640, 62, "ALT FT", (feet(plane.alt) % 10000) / 10000, String(feet(plane.alt)));
  drawCompassGauge(ctx, 810, 640, 62, plane);
  drawGauge(ctx, 980, 640, 62, "FUEL", plane.fuel / 100, `${Math.round(plane.fuel)}%`,
    plane.fuel < 18 ? "#ff5a44" : null);

  // Variometer needle strip + throttle quadrant + yoke.
  ctx.fillStyle = "#101c22";
  roundRect(ctx, 1082, 588, 86, 108, 10); ctx.fill();
  ctx.strokeStyle = "rgba(255,214,140,0.4)"; ctx.stroke();
  ctx.fillStyle = "#ffe9b8";
  ctx.font = "700 13px 'Trebuchet MS', sans-serif"; ctx.textAlign = "center";
  ctx.fillText("CLIMB", 1125, 606);
  const vyFrac = Math.max(-1, Math.min(1, plane.vy / 14));
  ctx.fillStyle = vyFrac >= 0 ? "#6edc8c" : "#ffb35c";
  const barH = Math.abs(vyFrac) * 36;
  ctx.fillRect(1112, vyFrac >= 0 ? 650 - barH : 650, 26, barH);
  ctx.fillStyle = "#ffe9b8"; ctx.fillText(`${plane.vy >= 0 ? "+" : ""}${plane.vy.toFixed(1)}`, 1125, 690);

  // Throttle lever on the left of the panel.
  ctx.fillStyle = "#101c22";
  roundRect(ctx, 150, 588, 58, 108, 10); ctx.fill();
  ctx.strokeStyle = "rgba(255,214,140,0.4)"; ctx.stroke();
  ctx.fillStyle = "#ffe9b8"; ctx.fillText("THR", 179, 606);
  ctx.strokeStyle = "#8fa5ad"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(179, 684); ctx.lineTo(179, 618); ctx.stroke();
  const leverY = 684 - plane.throttle * 62;
  ctx.fillStyle = PAINT.red;
  ctx.beginPath(); ctx.arc(179, leverY, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff7e0"; ctx.font = "800 12px 'Trebuchet MS', sans-serif";
  ctx.fillText(`${Math.round(plane.throttle * 100)}`, 179, leverY + 4);

  // Yoke, turning with the pilot's roll input.
  ctx.save();
  ctx.translate(640, 742);
  ctx.rotate((controls?.roll || 0) * 0.55 + plane.roll * 0.25);
  ctx.strokeStyle = "#141f26"; ctx.lineWidth = 15; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(0, 0, 74, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-62, -33); ctx.lineTo(0, 4); ctx.lineTo(62, -33); ctx.stroke();
  ctx.fillStyle = PAINT.brass;
  ctx.beginPath(); ctx.arc(0, 2, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#26343c"; ctx.font = "800 16px 'Trebuchet MS', sans-serif";
  ctx.fillText("✉", 0, 8);
  ctx.restore();

  // Clipboard with the round, clipped to the right pillar.
  ctx.save();
  ctx.translate(1096, 300); ctx.rotate(0.05);
  ctx.fillStyle = "#8a5a3a"; roundRect(ctx, -78, -104, 156, 208, 8); ctx.fill();
  ctx.fillStyle = "#fdf6e0"; roundRect(ctx, -68, -92, 136, 188, 5); ctx.fill();
  ctx.fillStyle = "#5a6a72"; roundRect(ctx, -26, -112, 52, 22, 6); ctx.fill();
  ctx.fillStyle = PAINT.ink; ctx.textAlign = "center";
  ctx.font = "800 16px 'Trebuchet MS', sans-serif";
  ctx.fillText("TODAY'S ROUND", 0, -62);
  ctx.font = "600 14.5px 'Trebuchet MS', sans-serif";
  const lines = (state?.mission?.title || "Free flight").split("·").map((x) => x.trim());
  lines.forEach((line, i) => ctx.fillText(line, 0, -32 + i * 22));
  ctx.strokeStyle = "rgba(90,70,40,0.4)"; ctx.lineWidth = 1.4;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(-52, 26 + i * 24); ctx.lineTo(52, 26 + i * 24); ctx.stroke();
  }
  ctx.fillStyle = PAINT.red;
  ctx.font = "800 21px 'Trebuchet MS', sans-serif";
  ctx.fillText("✉ KITEPOST", 0, 84);
  ctx.restore();
  void t;
}

function gaugeFace(ctx, x, y, r, label) {
  const face = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
  face.addColorStop(0, "#2b3b44"); face.addColorStop(1, "#101c22");
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PAINT.brass; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = "rgba(255,233,184,0.9)";
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.lineWidth = i % 5 === 0 ? 3.4 : 1.8;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  ctx.fillStyle = "#ffe9b8";
  ctx.font = `800 ${Math.max(11, r * 0.22)}px 'Trebuchet MS', sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(label, x, y + r * 0.48);
}

export function drawGauge(ctx, x, y, r, label, frac, value, warnColor = null) {
  gaugeFace(ctx, x, y, r, label);
  const a = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  ctx.strokeStyle = warnColor || "#ffb35c";
  ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(a) * r * 0.16, y - Math.sin(a) * r * 0.16);
  ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
  ctx.stroke();
  ctx.fillStyle = "#f4f1e4";
  ctx.beginPath(); ctx.arc(x, y, r * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = warnColor || "#fff7e0";
  ctx.font = `800 ${Math.max(15, r * 0.34)}px 'Trebuchet MS', sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(value, x, y - r * 0.34);
}

function drawHorizon(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  ctx.translate(0, plane.pitch * r * 1.15);
  ctx.fillStyle = "#5ea9cf"; ctx.fillRect(-r * 1.6, -r * 1.6, r * 3.2, r * 1.6);
  ctx.fillStyle = "#8a6a44"; ctx.fillRect(-r * 1.6, 0, r * 3.2, r * 1.6);
  ctx.strokeStyle = "#fff7e0"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, 0); ctx.lineTo(r * 1.6, 0); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = PAINT.brass; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = "#ffb35c"; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x - r * 0.2, y + r * 0.16);
  ctx.moveTo(x + r * 0.62, y); ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.2, y + r * 0.16);
  ctx.stroke();
  ctx.fillStyle = "#ffb35c";
  ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffe9b8";
  ctx.font = `800 ${Math.max(11, r * 0.22)}px 'Trebuchet MS', sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("ATTITUDE", x, y + r * 0.72);
}

function drawCompassGauge(ctx, x, y, r, plane) {
  gaugeFace(ctx, x, y, r, "HEADING");
  const deg = headingDeg(plane.heading);
  ctx.fillStyle = "#fff7e0";
  ctx.font = `800 ${Math.max(15, r * 0.34)}px 'Trebuchet MS', sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(`${String(deg).padStart(3, "0")}°`, x, y - r * 0.3);
  // Rotating card letters.
  ctx.font = `800 ${Math.max(12, r * 0.26)}px 'Trebuchet MS', sans-serif`;
  for (const [letter, cardDeg] of [["N", 0], ["E", 90], ["S", 180], ["W", 270]]) {
    const a = (cardDeg - deg) * Math.PI / 180 - Math.PI / 2;
    ctx.fillStyle = letter === "N" ? "#ff7a5c" : "#cfe0e8";
    ctx.fillText(letter, x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66);
  }
  ctx.fillStyle = "#ffb35c";
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.94); ctx.lineTo(x - 7, y - r * 0.78); ctx.lineTo(x + 7, y - r * 0.78);
  ctx.closePath(); ctx.fill();
}
