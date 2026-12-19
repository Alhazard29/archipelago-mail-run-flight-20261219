// camera.js — chase camera and chart->screen projection.
// One job: given the plane, say where every chart point lands on screen.
// The world renderer and HUD both ask here, so they can never disagree.

export const VIEW = { w: 1280, h: 720, cx: 640, cy: 336, focal: 800, near: 26 };

export class ChaseCamera {
  constructor() {
    this.x = 0; this.y = -3000; this.alt = 480;
    this.heading = 0; this.roll = 0; this.pitch = 0;
    this.shake = 0;
  }

  // Follow behind and above the plane, lagging gently so turns feel flown,
  // never fought. In cockpit view the camera sits at the pilot's eyes.
  follow(plane, dt, cockpit = false) {
    const back = cockpit ? 2 : 118;
    const up = cockpit ? 4 : 34;
    const tx = plane.x - Math.sin(plane.heading) * back;
    const ty = plane.y - Math.cos(plane.heading) * back;
    const tAlt = plane.alt + up;
    const k = cockpit ? 1 : 1 - Math.exp(-dt * 4.2);
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;
    this.alt += (tAlt - this.alt) * k;
    let dh = plane.heading - this.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    this.heading += dh * (cockpit ? 1 : 1 - Math.exp(-dt * 3.4));
    this.roll += ((cockpit ? plane.roll : plane.roll * 0.82) - this.roll) * (1 - Math.exp(-dt * 3.6));
    this.pitch += (plane.pitch - this.pitch) * (1 - Math.exp(-dt * 3));
    this.shake = Math.max(0, this.shake - dt * 2.4);
  }

  snapTo(plane, cockpit = false) {
    this.x = plane.x; this.y = plane.y; this.alt = plane.alt;
    this.heading = plane.heading; this.roll = 0; this.pitch = 0;
    this.follow(plane, 10, cockpit);
    this.roll = cockpit ? plane.roll : plane.roll * 0.82;
    this.pitch = plane.pitch;
  }

  // Chart point -> camera space: r = right, u = up, f = forward (metres).
  toCamera(x, y, alt) {
    const dx = x - this.x, dy = y - this.y;
    const sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    return {
      r: dx * cos - dy * sin,
      u: alt - this.alt,
      f: dx * sin + dy * cos,
    };
  }

  // Camera-space point -> screen pixels, with horizon tilt from pitch and
  // world-roll opposite the bank. Returns null behind the near plane.
  projectCam(c) {
    if (c.f < VIEW.near) return null;
    let sx = VIEW.cx + (c.r / c.f) * VIEW.focal;
    let sy = VIEW.cy - (c.u / c.f) * VIEW.focal + this.pitch * 300;
    if (this.roll !== 0) {
      const dx = sx - VIEW.cx, dy = sy - VIEW.cy;
      const cos = Math.cos(-this.roll), sin = Math.sin(-this.roll);
      sx = VIEW.cx + dx * cos - dy * sin;
      sy = VIEW.cy + dx * sin + dy * cos;
    }
    if (this.shake > 0) {
      sx += Math.sin(performance.now() * 0.09) * this.shake * 7;
      sy += Math.cos(performance.now() * 0.11) * this.shake * 5;
    }
    return { x: sx, y: sy, depth: c.f, scale: VIEW.focal / c.f };
  }

  project(x, y, alt) {
    return this.projectCam(this.toCamera(x, y, alt));
  }

  // Project a chart polygon, clipping against the near plane first so a
  // coastline passing under the wing never flips inside-out on screen.
  projectPolygon(points) {
    let poly = points.map((p) => this.toCamera(p.x, p.y, p.alt ?? 0));
    const clipped = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const aIn = a.f >= VIEW.near, bIn = b.f >= VIEW.near;
      if (aIn) clipped.push(a);
      if (aIn !== bIn) {
        const t = (VIEW.near - a.f) / (b.f - a.f);
        clipped.push({
          r: a.r + (b.r - a.r) * t,
          u: a.u + (b.u - a.u) * t,
          f: VIEW.near,
        });
      }
    }
    poly = clipped;
    if (poly.length < 3) return null;
    const screen = poly.map((c) => this.projectCam(c)).filter(Boolean);
    return screen.length >= 3 ? screen : null;
  }
}

export function tracePolygon(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
}

export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
