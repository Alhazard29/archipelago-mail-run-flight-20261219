// particles.js — exhaust puffs, ring sparkles, touchdown smoke, crate splash.
// One job: short-lived chart-space motes the renderer projects like the world.

export class Particles {
  constructor() { this.list = []; }

  spawn(x, y, alt, opts = {}) {
    const n = opts.count ?? 10;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (opts.spread ?? 6) * (0.3 + Math.random());
      this.list.push({
        x, y, alt,
        vx: Math.cos(a) * sp + (opts.vx ?? 0),
        vy: Math.sin(a) * sp + (opts.vy ?? 0),
        vz: (opts.vz ?? 2) * (0.4 + Math.random()),
        life: 0, maxLife: (opts.life ?? 1.1) * (0.6 + Math.random() * 0.8),
        size: (opts.size ?? 3) * (0.6 + Math.random()),
        color: opts.color ?? "255,240,200",
        grow: opts.grow ?? 2.2,
        gravity: opts.gravity ?? -1.5,
      });
    }
    if (this.list.length > 700) this.list.splice(0, this.list.length - 700);
  }

  exhaust(plane) {
    const bx = plane.x - Math.sin(plane.heading) * 9;
    const by = plane.y - Math.cos(plane.heading) * 9;
    this.spawn(bx, by, plane.alt - 1, {
      count: 1, spread: 1.2, vz: 0.4, life: 0.9, size: 1.6,
      color: plane.damage > 45 ? "90,90,95" : "240,244,246", grow: 5,
      vx: -Math.sin(plane.heading) * 7, vy: -Math.cos(plane.heading) * 7,
    });
  }

  ringBurst(ring) {
    this.spawn(ring.x, ring.y, ring.alt, {
      count: 42, spread: 26, vz: 4, life: 1.3, size: 2.6, color: "255,205,92", grow: 1.4,
    });
  }

  touchdownSmoke(plane, hard) {
    this.spawn(plane.x, plane.y, plane.alt, {
      count: hard ? 34 : 16, spread: 9, vz: 3, life: 1.2,
      size: 3.2, color: "235,230,218", grow: 6,
    });
  }

  splash(x, y) {
    this.spawn(x, y, 4, { count: 30, spread: 8, vz: 11, life: 0.9, size: 2.4, color: "210,240,255", gravity: -16 });
  }

  update(dt) {
    for (const p of this.list) {
      p.life += dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.alt += p.vz * dt;
      p.vz += p.gravity * dt;
      p.size += p.grow * dt;
    }
    this.list = this.list.filter((p) => p.life < p.maxLife && p.alt > -4);
  }

  draw(ctx, camera) {
    const sorted = [...this.list].sort((a, b) => {
      const da = camera.toCamera(a.x, a.y, a.alt).f;
      const db = camera.toCamera(b.x, b.y, b.alt).f;
      return db - da;
    });
    for (const p of sorted) {
      const s = camera.project(p.x, p.y, p.alt);
      if (!s) continue;
      const t = 1 - p.life / p.maxLife;
      const r = Math.max(1, p.size * s.scale * 0.55);
      if (r > 90) continue;
      ctx.fillStyle = `rgba(${p.color},${(0.34 * t).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
}
