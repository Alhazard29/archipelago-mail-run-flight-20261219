// input.js — keyboard, mouse-drag steering and touch pads.
// One job: turn whatever the pilot is holding into one tidy control state.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();   // edge-triggered, cleared each frame by the loop
    this.mouseSteer = null;     // {x,y} in -1..1 while dragging
    this.touch = new Set();
    this.canvas = canvas;

    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (!this.keys.has(k)) this.pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener("blur", () => { this.keys.clear(); this.touch.clear(); });

    let drag = null;
    canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY }; });
    window.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const r = canvas.getBoundingClientRect();
      this.mouseSteer = {
        x: clamp((e.clientX - drag.x) / (r.width * 0.22), -1, 1),
        y: clamp((e.clientY - drag.y) / (r.height * 0.22), -1, 1),
      };
    });
    window.addEventListener("pointerup", () => { drag = null; this.mouseSteer = null; });

    document.querySelectorAll("#touch button").forEach((btn) => {
      const k = btn.dataset.k;
      const on = (e) => { e.preventDefault(); this.touch.add(k); this.pressed.add("touch:" + k); };
      const off = (e) => { e.preventDefault(); this.touch.delete(k); };
      btn.addEventListener("pointerdown", on);
      btn.addEventListener("pointerup", off);
      btn.addEventListener("pointerleave", off);
      btn.addEventListener("pointercancel", off);
    });
  }

  has(...names) { return names.some((n) => this.keys.has(n)); }
  wasPressed(...names) { return names.some((n) => this.pressed.has(n)); }
  clearPressed() { this.pressed.clear(); }

  // The control state the flight model consumes.
  controls() {
    let pitch = 0, roll = 0, yaw = 0, throttleDelta = 0;
    if (this.has("arrowup") || this.touch.has("pitchU")) pitch += 1;    // pull back = climb
    if (this.has("arrowdown") || this.touch.has("pitchD")) pitch -= 1;
    if (this.has("arrowleft") || this.touch.has("rollL")) roll -= 1;
    if (this.has("arrowright") || this.touch.has("rollR")) roll += 1;
    if (this.has("a")) yaw -= 1;
    if (this.has("d")) yaw += 1;
    if (this.has("w") || this.touch.has("thrUp")) throttleDelta += 1;
    if (this.has("s") || this.touch.has("thrDn")) throttleDelta -= 1;
    if (this.has("shift")) throttleDelta += 1.6; // firewall it, briefly
    if (this.mouseSteer) {
      roll = this.mouseSteer.x;
      pitch = -this.mouseSteer.y;
    }
    return { pitch, roll, yaw, throttleDelta };
  }

  actionPressed() { return this.wasPressed(" ", "enter", "touch:action"); }
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
