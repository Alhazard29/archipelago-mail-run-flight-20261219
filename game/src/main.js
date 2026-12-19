// main.js — boot, game loop and screen state for Kitepost Archipelago.
// One job: wire input -> flight model -> missions -> renderer, and own the
// title / flying / paused / help / debrief state machine.

import { ChaseCamera, VIEW } from "./camera.js";
import { freshPlane, stepFlight, touchdownReport } from "./flight-model.js";
import { MISSIONS, newMissionState, stepMission, judgeFinish } from "./missions.js";
import { drawWorld } from "./render-world.js";
import { drawChasePlane, drawCockpit, drawPlaneShadow } from "./aircraft.js";
import { drawHud } from "./hud.js";
import { drawTitle, drawHelp, drawPause, drawDebrief } from "./screens.js";
import { Input } from "./input.js";
import { PostAudio } from "./audio.js";
import { Particles } from "./particles.js";
import { terrainHeight } from "./world-data.js";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const input = new Input(canvas);
const audio = new PostAudio();
const camera = new ChaseCamera();
const particles = new Particles();

const params = new URLSearchParams(location.search);
const shotMode = params.get("shot"); // deterministic poses for screenshots

let screen = "title"; // title | flying | paused | help | debrief
let selected = 0;
let plane = freshPlane(MISSIONS[0].start);
let state = newMissionState(MISSIONS[0]);
let cockpit = false;
let clock = 0;
let lastReport = null;
let finishTimer = -1;
let stallBeepAt = 0;
let titleOrbit = 0;

function startMission(index) {
  selected = index;
  const mission = MISSIONS[index];
  plane = freshPlane({ ...mission.start, fuel: mission.fuel });
  state = newMissionState(mission);
  lastReport = null;
  finishTimer = -1;
  particles.list.length = 0;
  camera.snapTo(plane, cockpit);
  screen = "flying";
  audio.ensure();
  audio.click();
}

function toTitle() {
  screen = "title";
  plane = freshPlane(MISSIONS[selected].start);
  state = newMissionState(MISSIONS[selected]);
  camera.snapTo(plane, false);
}

// ------------------------------------------------------------ screenshot poses
// ?shot=1..4 freezes a real, rendered moment of the actual game (same code
// paths as play) so the store screenshots show the game, not a mock-up.
function setupShot(n) {
  if (n === "1") {
    // Cover: chase view on final approach — runway and gate ring ahead,
    // town and coast around, full HUD.
    selected = 0;
    plane = freshPlane({ x: 640, y: -1480, alt: 215, heading: -0.24, speed: 53, throttle: 0.42, fuel: 78 });
    plane.roll = -0.16; plane.pitch = -0.05;
    state = newMissionState(MISSIONS[0]);
    state.phase = "return"; state.next = 6;
    state.elapsed = 152; state.score = 2400;
    state.message = "Final approach to Kitepost Field — strip ahead, gate ring over the threshold.";
    state.messageUntil = 999;
    cockpit = false;
  } else if (n === "2") {
    // Cockpit: lit gauges, banking over Riverbend's river and town.
    selected = 0;
    plane = freshPlane({ x: 1450, y: 350, alt: 640, heading: 0.62, speed: 72, throttle: 0.68 });
    plane.roll = 0.34; plane.pitch = 0.06;
    state = newMissionState(MISSIONS[0]);
    state.next = 3; state.score = 1200; state.elapsed = 74;
    state.message = "Riverbend below — Ring 4 ahead, wind light from the west.";
    state.messageUntil = 999;
    cockpit = true;
  } else if (n === "3") {
    // Mail drop in action over Wheatford, crate under its parachute.
    selected = 1;
    plane = freshPlane({ x: -3380, y: 560, alt: 395, heading: 0.30, speed: 54, throttle: 0.46, fuel: 71 });
    plane.roll = 0.20; plane.pitch = -0.04;
    state = newMissionState(MISSIONS[1]);
    state.elapsed = 96; state.score = 0; state.cratesLeft = 5;
    state.crates.push({
      x: -3130, y: 850, alt: 245, vx: 4, vyForward: 20, vy: -9,
      landed: false, spin: 0,
    });
    state.message = "Crate away over Wheatford — low and slow lands true.";
    state.messageUntil = 999;
    cockpit = false;
  } else if (n === "4") {
    // Home on the strip: debrief after a greased landing.
    selected = 0;
    plane = freshPlane({ x: 6, y: 120, alt: 17, heading: 0, speed: 0, throttle: 0, fuel: 63 });
    plane.grounded = true;
    state = newMissionState(MISSIONS[0]);
    state.phase = "return"; state.next = 6;
    state.elapsed = 168; state.score = 3718;
    state.done = true; state.won = true;
    state.breakdown = { landing: 500, smooth: 600, time: 264, fuel: 252 };
    state.message = "A greaser! Wheels kiss the strip, mail signed for, kettle on.";
    state.messageUntil = 999;
    lastReport = { onStrip: true, sink: 1.4, speedKmh: 148, alignedDeg: 1, centreline: 6, smooth: true };
    cockpit = false;
    screen = "debrief";
    camera.snapTo(plane, false);
    // Park the camera a touch higher so the strip reads behind the board.
    camera.alt = 185; camera.y = plane.y - 460; camera.x = 150; camera.heading = -0.06; camera.roll = 0; camera.pitch = -0.05;
    clock = 8.4;
    return;
  }
  screen = "flying";
  clock = 8.4;
  camera.snapTo(plane, cockpit);
}

if (shotMode) setupShot(shotMode);
else toTitle();

// ------------------------------------------------------------------- loop
let lastTs = performance.now();
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  if (shotMode) { render(); return; }
  clock += dt;
  update(dt);
  render();
}
requestAnimationFrame(frame);

function update(dt) {
  const pressed = (k) => input.wasPressed(k);
  if (input.pressed.size) audio.ensure();

  if (screen === "title") {
    for (let i = 0; i < 4; i++) if (pressed(String(i + 1))) { selected = i; audio.click(); }
    if (pressed("arrowdown")) selected = (selected + 1) % 4;
    if (pressed("arrowup")) selected = (selected + 3) % 4;
    if (pressed("enter", " ")) startMission(selected);
    if (pressed("h")) screen = "help";
    // Slow scenic drift behind the board: the Postie on a gentle circuit.
    titleOrbit += dt * 0.05;
    plane.heading = Math.sin(titleOrbit) * 0.35;
    plane.x = Math.sin(titleOrbit * 2) * 260;
    plane.y = -2150 + Math.cos(titleOrbit) * 180;
    plane.alt = 432 + Math.sin(clock * 0.7) * 14;
    plane.roll = Math.cos(titleOrbit) * 0.16;
    plane.propPhase += dt * 30;
    camera.follow(plane, dt, false);
    particles.update(dt);
    input.clearPressed();
    return;
  }

  if (screen === "help") {
    if (pressed("h", "escape", "enter")) screen = state && plane.speed > 0 && state.elapsed > 0 ? "flying" : "title";
    input.clearPressed();
    return;
  }

  if (screen === "debrief") {
    if (pressed("enter", "r")) startMission(selected);
    if (pressed("escape")) toTitle();
    camera.follow(plane, dt, false);
    particles.update(dt);
    input.clearPressed();
    return;
  }

  if (pressed("p")) screen = screen === "paused" ? "flying" : "paused";
  if (pressed("h")) { screen = "help"; input.clearPressed(); return; }
  if (pressed("m")) audio.toggleMute();
  if (pressed("c")) { cockpit = !cockpit; camera.snapTo(plane, cockpit); audio.click(); }
  if (pressed("r")) { startMission(selected); input.clearPressed(); return; }
  if (pressed("escape")) { toTitle(); input.clearPressed(); return; }
  if (screen === "paused") { input.clearPressed(); return; }

  const controls = input.controls();
  const action = input.actionPressed() && state.phase === "drops";
  const weather = state.mission.weather;
  const events = stepFlight(plane, controls, dt, weather);
  const notes = stepMission(state, plane, dt, action);
  handleEvents(events, notes);
  camera.follow(plane, dt, cockpit);
  if (events.includes("gust")) camera.shake = Math.max(camera.shake, 0.35);
  if (!plane.grounded && !plane.crashed && plane.fuel > 0) particles.exhaust(plane);
  particles.update(dt);
  audio.update(plane, true);

  // Finish: crashed, or stopped on the ground after flying.
  if (!state.done && finishTimer < 0) {
    if (plane.crashed) finishTimer = 1.6;
    else if (plane.grounded && plane.speed < 1.2 && state.elapsed > 6) finishTimer = 0.9;
  }
  if (finishTimer >= 0) {
    finishTimer -= dt;
    if (finishTimer < 0) {
      lastReport = touchdownReport(plane);
      judgeFinish(state, plane, lastReport);
      screen = "debrief";
      if (state.won) audio.win();
    }
  }
  input.clearPressed();
}

function handleEvents(events, notes) {
  for (const e of events) {
    if (e === "stall" && clock - stallBeepAt > 0.85) { audio.stall(); stallBeepAt = clock; }
    if (e === "crash") {
      audio.crash();
      camera.shake = 1;
      particles.touchdownSmoke(plane, true);
      state.message = "Down hard. Hold on — the postmaster is coming with a ladder and a lecture.";
      state.messageUntil = state.elapsed + 6;
    }
    if (e === "landed" || e === "rough" || e === "ditched") {
      lastReport = touchdownReport(plane);
      audio.touchdown(e === "landed" && lastReport.smooth);
      particles.touchdownSmoke(plane, e !== "landed");
      if (e === "rough") {
        state.message = "A rough arrival — the airframe felt that. Roll out gently.";
        state.messageUntil = state.elapsed + 5;
      }
      if (e === "ditched") {
        state.message = "Ditched in the shallows. The mail is damp; the pilot is fine.";
        state.messageUntil = state.elapsed + 5;
      }
    }
    if (e === "takeoff") {
      state.message = "Airborne again — the round goes on.";
      state.messageUntil = state.elapsed + 3.5;
    }
    if (e === "fuel-empty") {
      state.message = "The tank is dry. Glide her somewhere kind, pilot.";
      state.messageUntil = state.elapsed + 5;
    }
    if (e === "chart-edge") {
      state.message = "Edge of the chart — the trade wind turns you back toward the islands.";
      state.messageUntil = state.elapsed + 4;
    }
  }
  for (const n of notes) {
    if (n === "ring") {
      audio.ring();
      const ring = state.rings[state.next - 1];
      if (ring) particles.ringBurst(ring);
    }
    if (n === "delivered") {
      audio.delivered();
      const drop = state.drops[state.drops.length - 1];
      if (drop) particles.spawn(drop.x, drop.y, terrainHeight(drop.x, drop.y) + 16,
        { count: 26, spread: 10, vz: 9, life: 1.1, size: 2.6, color: "255,220,130" });
    }
    if (n === "missed-drop") {
      audio.missed();
      const drop = state.drops[state.drops.length - 1];
      if (drop && terrainHeight(drop.x, drop.y) <= 1) particles.splash(drop.x, drop.y);
    }
    if (n === "drop") audio.drop();
    if (n === "rescue") audio.delivered();
    if (n === "timeout" || n === "failed") finishTimer = 0.4;
  }
}

// ----------------------------------------------------------------- render
function render() {
  const controls = shotMode ? { roll: plane.roll, pitch: plane.pitch, yaw: 0 } : input.controls();
  drawWorld(ctx, camera, plane, state, clock);
  if (!cockpit) {
    drawPlaneShadow(ctx, camera, plane);
    particles.draw(ctx, camera);
    drawChasePlane(ctx, plane, controls, clock);
  } else {
    particles.draw(ctx, camera);
  }
  if (cockpit && screen === "flying") drawCockpit(ctx, plane, state, controls, clock);
  if (screen === "flying" || screen === "paused") {
    drawHud(ctx, plane, state, camera, clock, { cockpit });
  }
  if (screen === "title") drawTitle(ctx, selected, clock);
  if (screen === "help") drawHelp(ctx);
  if (screen === "paused") drawPause(ctx);
  if (screen === "debrief") drawDebrief(ctx, state, plane, lastReport);
  // Gentle vignette so the frame feels like a photograph of a morning flight.
  const vig = ctx.createRadialGradient(VIEW.cx, VIEW.h / 2, VIEW.h * 0.52, VIEW.cx, VIEW.h / 2, VIEW.h * 0.98);
  vig.addColorStop(0, "rgba(10,30,44,0)");
  vig.addColorStop(1, "rgba(10,30,44,0.20)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}

// Small debug handle for automated checks; harmless in play.
window.__kitepost = { get plane() { return plane; }, get state() { return state; }, get screen() { return screen; } };
