// missions.js — the four postal rounds of the archipelago.
// One job: define each mission's goals and judge progress. The renderer only
// asks "what is the next target?" and the flight model only flies.

import { TOWNS, RUNWAY } from "./world-data.js";

export const MISSIONS = [
  {
    id: "slalom",
    title: "1 · Ring Slalom",
    brief: "Thread all six sky-rings over Home Island and Riverbend, then land back at Kitepost Field.",
    difficulty: "Gentle",
    fuel: 100, timeLimit: 300, weather: { windX: 0, windY: 0, gust: 0 },
    start: { x: 0, y: -2750, alt: 430, heading: 0, speed: 66, throttle: 0.62 },
  },
  {
    id: "maildrop",
    title: "2 · Mail Drop",
    brief: "Drop a mail crate (SPACE) into the marked square at Wheatford, Riverbend Port and Palm Village. Low and slow drops land true.",
    difficulty: "Steady",
    fuel: 88, timeLimit: 420, weather: { windX: 3, windY: -1, gust: 0.6 },
    start: { x: 0, y: -2750, alt: 460, heading: 0, speed: 68, throttle: 0.64 },
  },
  {
    id: "rescue",
    title: "3 · Storm Rescue",
    brief: "A fishing crew is stranded on Stormpeak. Fly through the rescue flare ring in gusting wind, then bring them home to Kitepost Field.",
    difficulty: "Rough",
    fuel: 92, timeLimit: 480, weather: { windX: -6, windY: -4, gust: 5.5 },
    start: { x: 0, y: -2750, alt: 520, heading: 0, speed: 72, throttle: 0.7 },
  },
  {
    id: "landing",
    title: "4 · Precision Landing",
    brief: "One approach, judged like an examiner: centreline, sink rate, speed and alignment on the Kitepost strip. Grease it.",
    difficulty: "Exacting",
    fuel: 60, timeLimit: 240, weather: { windX: 4, windY: 0, gust: 1.2 },
    start: { x: 420, y: -3400, alt: 560, heading: -0.1, speed: 64, throttle: 0.5 },
  },
];

// Sky-rings for the slalom: a readable course a new pilot can follow by eye.
function slalomRings() {
  return [
    { x: 0,     y: -1450, alt: 430, r: 95,  label: "Ring 1" },
    { x: 350,   y: -350,  alt: 470, r: 90,  label: "Ring 2" },
    { x: 1050,  y: 650,   alt: 520, r: 90,  label: "Ring 3" },
    { x: 1850,  y: 1250,  alt: 560, r: 85,  label: "Ring 4" },
    { x: 2650,  y: 1850,  alt: 600, r: 85,  label: "Ring 5" },
    { x: 1500,  y: 2550,  alt: 640, r: 95,  label: "Ring 6" },
  ];
}

export function newMissionState(mission) {
  const base = {
    mission, elapsed: 0, score: 0, done: false, won: false,
    message: mission.brief, messageUntil: 9, crates: [], drops: [],
    log: [],
  };
  if (mission.id === "slalom") return { ...base, rings: slalomRings(), next: 0, phase: "rings" };
  if (mission.id === "maildrop") {
    const targets = [TOWNS[1], TOWNS[2], TOWNS[3]].map((t) => ({ ...t, hit: false }));
    return { ...base, targets, next: 0, phase: "drops", cratesLeft: 6 };
  }
  if (mission.id === "rescue") {
    return { ...base, phase: "outbound",
      flare: { x: 600, y: 4600, alt: 980, r: 130, label: "Rescue flare" } };
  }
  return { ...base, phase: "approach" }; // precision landing
}

// The single thing the pilot should aim at right now (for HUD + marker).
export function currentTarget(state) {
  if (!state || state.done) return null;
  if (state.phase === "rings") return state.rings[state.next] || null;
  if (state.phase === "drops") {
    const t = state.targets[state.next];
    return t ? { x: t.x, y: t.y, alt: 60, r: 170, label: t.name } : null;
  }
  if (state.phase === "outbound") return state.flare;
  // landing / return-home phases aim at the strip threshold
  return { x: RUNWAY.cx, y: RUNWAY.cy - RUNWAY.length / 2 + 160, alt: RUNWAY.elevation, r: 90, label: RUNWAY.name };
}

function say(state, text, seconds = 5) {
  state.message = text;
  state.messageUntil = state.elapsed + seconds;
  state.log.push(text);
}

// Advance mission logic. `events` come from the flight model; `action`
// is true on the frame the pilot presses SPACE (drop / interact).
export function stepMission(state, plane, dt, action) {
  if (state.done) return [];
  const notes = [];
  state.elapsed += dt;
  if (state.elapsed > state.mission.timeLimit) {
    state.done = true; state.won = false;
    say(state, "Out of daylight — the round is called off. The mail waits for dawn.");
    return ["timeout"];
  }

  // Falling mail crates keep the plane's momentum, then gravity + drag.
  for (const c of state.crates) {
    if (c.landed) continue;
    c.vy -= 22 * dt;
    c.vx *= (1 - dt * 0.55); c.vy *= (1 - dt * 0.12);
    c.x += c.vx * dt; c.y += c.vyForward * dt; c.alt += c.vy * dt;
    if (c.alt <= 8) {
      c.alt = 8; c.landed = true;
      notes.push(...judgeDrop(state, c));
    }
  }

  if (action && state.phase === "drops" && state.cratesLeft > 0 && !plane.grounded) {
    state.cratesLeft--;
    state.crates.push({
      x: plane.x, y: plane.y, alt: plane.alt - 6,
      vx: Math.sin(plane.heading) * plane.speed * 0.92,
      vyForward: Math.cos(plane.heading) * plane.speed * 0.92,
      vy: plane.vy - 2, landed: false, spin: 0,
    });
    say(state, `Crate away! ${state.cratesLeft} left in the hold.`, 3);
    notes.push("drop");
  }

  const target = currentTarget(state);

  if (state.phase === "rings" && target) {
    const d = Math.hypot(plane.x - target.x, plane.y - target.y, (plane.alt - target.alt) * 1.15);
    if (d < target.r) {
      state.score += 400; state.next++;
      notes.push("ring");
      if (state.next >= state.rings.length) {
        state.phase = "return";
        say(state, "All six rings threaded! Now bring her home and land at Kitepost Field.");
      } else say(state, `${target.label} clean through! ${state.rings.length - state.next} to go.`);
    }
  }

  if (state.phase === "outbound") {
    const f = state.flare;
    const d = Math.hypot(plane.x - f.x, plane.y - f.y, (plane.alt - f.alt) * 1.1);
    if (d < f.r) {
      state.score += 800; state.phase = "return";
      say(state, "Crew aboard — three souls and one very relieved dog. Home, gently, through the gusts.", 7);
      notes.push("rescue");
    }
  }

  if (state.phase === "drops" && state.targets.every((t) => t.hit)) {
    state.phase = "return";
    say(state, "Every town has its mail. Land back at Kitepost Field to sign the round off.");
  }
  if (state.phase === "drops" && state.cratesLeft === 0
      && state.crates.every((c) => c.landed) && !state.targets.every((t) => t.hit)) {
    state.done = true; state.won = false;
    say(state, "The hold is empty and a town still waits. The postmaster will want a word.");
    notes.push("failed");
  }
  return notes;
}

function judgeDrop(state, crate) {
  if (state.phase !== "drops") return [];
  let best = null;
  for (const t of state.targets) {
    const d = Math.hypot(crate.x - t.x, crate.y - t.y);
    if (!best || d < best.d) best = { t, d };
  }
  state.drops.push({ x: crate.x, y: crate.y, dist: Math.round(best.d) });
  if (best.d <= 190 && !best.t.hit) {
    best.t.hit = true;
    const pts = Math.max(200, 700 - Math.round(best.d * 2));
    state.score += pts;
    if (state.targets[state.next] === best.t) state.next++;
    say(state, `Mail delivered to ${best.t.name} — ${Math.round(best.d)} m from the square. +${pts}`);
    return ["delivered"];
  }
  say(state, best.t.hit
    ? `${best.t.name} already has its mail — that crate feeds the gulls.`
    : `Splash / thud: ${Math.round(best.d)} m from ${best.t.name}. Lower and slower next pass.`);
  return ["missed-drop"];
}

// Called by the main loop when the plane comes to a stop on the ground.
export function judgeFinish(state, plane, report) {
  if (state.done) return;
  const needsHome = state.phase === "return" || state.phase === "approach";
  if (!needsHome) {
    state.done = true; state.won = false;
    say(state, plane.crashed
      ? "The Postie is bent, but the pilot walks away. The archipelago keeps its mail another day."
      : "Down away from home with the round unfinished.");
    return;
  }
  if (plane.crashed || !report.onStrip) {
    state.done = true; state.won = false;
    say(state, plane.crashed
      ? "A hard arrival. The crew is safe; the Postie needs the workshop and a kind word."
      : "Down, but not on the Kitepost strip — the round doesn't count.");
    return;
  }
  const timeBonus = Math.max(0, Math.round((state.mission.timeLimit - state.elapsed) * 2));
  const fuelBonus = Math.round(plane.fuel * 4);
  const smoothBonus = report.smooth ? 600 : 150;
  state.score += 500 + timeBonus + fuelBonus + smoothBonus;
  state.done = true; state.won = true;
  state.breakdown = { landing: 500, smooth: smoothBonus, time: timeBonus, fuel: fuelBonus };
  say(state, report.smooth
    ? "A greaser! Wheels kiss the strip, mail signed for, kettle on."
    : "Home and signed for. The postmaster stamps the round complete.");
}

export function gradeFor(state) {
  if (!state.won) return "—";
  if (state.score >= 3200) return "S · Postmaster's Pride";
  if (state.score >= 2400) return "A · Trusted Postie";
  if (state.score >= 1600) return "B · Steady Wings";
  return "C · Delivered, Eventually";
}
