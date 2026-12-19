// flight-model.js — how the little mail plane flies.
// One job: turn pilot inputs + throttle into motion, fuel burn, damage and
// touchdown verdicts. It knows nothing about drawing.

import { WORLD, RUNWAY, terrainHeight, overRunway } from "./world-data.js";

export const PLANE = {
  name: "Kitepost KP-7 “Postie”",
  stallSpeed: 34,      // m/s — below this the wing stops holding her up
  cruiseSpeed: 74,
  maxSpeed: 118,
  minSpeed: 18,
  maxRoll: 1.05,       // radians of bank
  maxPitch: 0.52,
};

export function freshPlane(start = {}) {
  return {
    x: start.x ?? 0,
    y: start.y ?? -2750,
    alt: start.alt ?? 430,
    heading: start.heading ?? 0,
    pitch: 0, roll: 0,
    speed: start.speed ?? 66,
    throttle: start.throttle ?? 0.62,
    vy: 0,               // vertical speed m/s, for the variometer + touchdown
    fuel: start.fuel ?? 100,
    damage: 0,
    grounded: false,
    crashed: false,
    propPhase: 0,
    gustPhase: 0,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// input: { pitch:-1..1, roll:-1..1, yaw:-1..1, throttleDelta:-1..1 }
// env:   { windX, windY, gust } — missions supply weather; calm by default.
// Returns events that happened this step ("stall", "touchdown", "crash"...).
export function stepFlight(p, input, dt, env = {}) {
  const events = [];
  if (p.crashed) return events;
  dt = Math.min(dt, 0.05);

  // --- throttle & engine -------------------------------------------------
  p.throttle = clamp(p.throttle + (input.throttleDelta || 0) * dt * 0.55, 0, 1);
  const engineAlive = p.fuel > 0;
  if (engineAlive) p.fuel = Math.max(0, p.fuel - dt * (0.16 + p.throttle * 0.85));
  else if (p.throttle > 0.02) events.push("fuel-empty");

  // --- attitude: controls answer at every speed, but a slow wing is mushy -
  const authority = clamp(p.speed / PLANE.cruiseSpeed, 0.35, 1.25);
  const targetRoll = clamp((input.roll || 0), -1, 1) * PLANE.maxRoll;
  p.roll = lerp(p.roll, targetRoll, 1 - Math.exp(-dt * 3.2 * authority));
  const targetPitch = clamp((input.pitch || 0), -1, 1) * PLANE.maxPitch;
  p.pitch = lerp(p.pitch, targetPitch, 1 - Math.exp(-dt * 2.6 * authority));

  // --- turning: bank makes the turn, rudder only tidies it ----------------
  const turnRate = Math.tan(p.roll) * 9.81 / Math.max(p.speed, 24)
                 + (input.yaw || 0) * 0.14 * authority;
  p.heading += turnRate * dt;

  // --- speed: throttle pushes, climbing bleeds, diving pays back ----------
  const thrustTarget = engineAlive
    ? PLANE.minSpeed + p.throttle * (PLANE.maxSpeed - PLANE.minSpeed)
    : PLANE.minSpeed;
  p.speed += (thrustTarget - p.speed) * dt * (p.throttle < 0.12 ? 0.45 : 0.35);
  p.speed -= Math.sin(p.pitch) * 13.5 * dt;
  p.speed = clamp(p.speed, 8, 142);

  // --- climb / sink, with a real stall ------------------------------------
  const stalled = p.speed < PLANE.stallSpeed && !p.grounded;
  const pitchClimb = Math.sin(p.pitch) * p.speed * 0.92;
  let climb = pitchClimb;
  // Progressive mushing sink as speed decays, so a flare settles onto the
  // strip instead of floating then dropping out of a stall.
  climb -= Math.max(0, PLANE.stallSpeed + 9 - p.speed) * 0.5;
  if (stalled) {
    climb -= 3;
    p.pitch = lerp(p.pitch, -0.22, dt * 1.6); // nose drops on its own
    events.push("stall");
  }
  climb -= Math.abs(p.roll) * 2.2; // steep banks cost height
  // Mushing/stall sink is bounded relative to the flown path: a stall is a
  // heavy mush you can land from, a steep dive still arrives hard.
  climb = Math.max(climb, pitchClimb - 8.5);
  p.vy = lerp(p.vy, climb, 1 - Math.exp(-dt * 2.4));
  p.alt += p.vy * dt;
  p.alt = Math.min(p.alt, WORLD.ceiling);

  // --- move over the chart --------------------------------------------------
  const gust = env.gust || 0;
  p.gustPhase += dt;
  const gustX = Math.sin(p.gustPhase * 1.7) * gust;
  const gustY = Math.cos(p.gustPhase * 1.3) * gust * 0.7;
  p.x += (Math.sin(p.heading) * p.speed + (env.windX || 0) + gustX) * dt;
  p.y += (Math.cos(p.heading) * p.speed + (env.windY || 0) + gustY) * dt;
  if (gust > 2 && Math.random() < dt * 0.6) events.push("gust");

  // Soft chart edge: a friendly headwind nudges the post plane home.
  const r = Math.hypot(p.x, p.y);
  if (r > WORLD.bound) {
    p.x *= WORLD.bound / r; p.y *= WORLD.bound / r;
    events.push("chart-edge");
  }

  p.propPhase += dt * (4 + p.throttle * 46) * (engineAlive ? 1 : 0.25);

  // --- ground contact --------------------------------------------------------
  const ground = terrainHeight(p.x, p.y);
  const gearHeight = ground + 3;
  if (p.alt <= gearHeight) {
    const verdict = judgeTouchdown(p);
    p.alt = gearHeight;
    if (verdict === "crash") {
      p.crashed = true; p.damage = 100; p.speed = 0; p.vy = 0;
      events.push("crash");
    } else {
      if (!p.grounded) events.push(verdict); // "landed" | "rough" | "ditched"
      if (verdict === "rough") p.damage = clamp(p.damage + 22, 0, 100);
      p.grounded = true;
      p.vy = 0;
      p.pitch = lerp(p.pitch, 0, dt * 6);
      p.roll = lerp(p.roll, 0, dt * 6);
      // Rolling: brakes with throttle idle, drag always.
      p.speed = Math.max(0, p.speed - dt * (p.throttle < 0.15 ? 16 : 5));
      if (p.speed < 1.5 && p.throttle > 0.75 && verdict !== "ditched") {
        p.grounded = false; // full throttle on the strip = take off again
        p.alt = gearHeight + 2; p.pitch = 0.18;
        events.push("takeoff");
      }
      if (p.damage >= 100) { p.crashed = true; events.push("crash"); }
    }
  } else if (p.alt > gearHeight + 6) {
    p.grounded = false;
  }
  return events;
}

// A landing is a judgement, not a dice roll: sink rate, speed, bank and
// where the wheels meet the world all count, and the debrief says which.
export function judgeTouchdown(p) {
  const onStrip = overRunway(p.x, p.y, 26);
  const inSea = terrainHeight(p.x, p.y) <= 1;
  const sink = -p.vy;
  if (sink > 13 || p.speed > 96 || Math.abs(p.roll) > 0.62) return "crash";
  if (inSea) return p.speed < 52 && sink < 5 ? "ditched" : "crash";
  if (!onStrip) {
    const flat = terrainHeight(p.x, p.y) < 34;
    return flat && p.speed < 58 && sink < 6 && Math.abs(p.roll) < 0.34 ? "rough" : "crash";
  }
  if (sink > 6.5 || p.speed > 78 || Math.abs(p.roll) > 0.34) return "rough";
  return "landed";
}

export function touchdownReport(p) {
  const onStrip = overRunway(p.x, p.y, 26);
  const headingErr = Math.abs(((p.heading * 180 / Math.PI) % 360 + 360) % 360);
  const aligned = Math.min(headingErr, Math.abs(headingErr - 180), Math.abs(headingErr - 360));
  return {
    onStrip,
    sink: Math.max(0, -p.vy),
    speedKmh: Math.round(p.speed * 3.6),
    alignedDeg: Math.round(aligned),
    centreline: Math.round(Math.abs(p.x - RUNWAY.cx)),
    smooth: -p.vy < 2.2 && p.speed < 58 && Math.abs(p.roll) < 0.14 && onStrip,
  };
}

export const knots = (ms) => Math.round(ms * 1.944);
export const feet = (m) => Math.round(m * 3.281);
export const headingDeg = (h) => ((Math.round(h * 180 / Math.PI) % 360) + 360) % 360;
export const compassPoint = (deg) =>
  ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(deg / 45) % 8];
