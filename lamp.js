// Lava lamp preview: a 16 x 32 LED cylinder drawn on a canvas, unrolled.
// A simplified browser sketch of the animations - the real ones run in Python
// on the Raspberry Pi. Row 0 is the bottom, columns wrap around.
"use strict";

const LW = 16, LH = 32;

const THEMES = [
  { name: "Classic", bg: [0.35, 0.03, 0.02], edge: [1.0, 0.25, 0.0], core: [1.0, 0.75, 0.15] },
  { name: "Ocean",   bg: [0.0, 0.06, 0.2],   edge: [0.0, 0.55, 0.9], core: [0.5, 1.0, 0.95] },
  { name: "Purple",  bg: [0.12, 0.0, 0.2],   edge: [0.75, 0.1, 0.9], core: [1.0, 0.55, 0.9] },
  { name: "Forest",  bg: [0.0, 0.12, 0.03],  edge: [0.2, 0.8, 0.1],  core: [0.85, 1.0, 0.3] },
  { name: "Sunset",  bg: [0.2, 0.0, 0.12],   edge: [1.0, 0.2, 0.35], core: [1.0, 0.8, 0.3] },
  { name: "Ice",     bg: [0.02, 0.06, 0.15], edge: [0.4, 0.8, 1.0],  core: [0.95, 1.0, 1.0] },
];

const NY_STAGES = [
  { id: "warm",       time: "16:00 – 18:30", name: "Warm glow",          text: "Calm orange lava. The evening starts." },
  { id: "dinner",     time: "18:30 – 19:30", name: "Dinner",             text: "Warm lava slowly alternating orange and sunset colours." },
  { id: "glitter",    time: "19:30 – 20:30", name: "Golden glitter",     text: "Warm lava with gold sparkles." },
  { id: "champagne",  time: "20:30 – 21:30", name: "Champagne",          text: "Golden bubbles rising through the lamp." },
  { id: "party",      time: "21:30 – 22:30", name: "Party lava",         text: "Lava running through all colours, with sparkles." },
  { id: "distant",    time: "22:30 – 23:30", name: "Distant fireworks",  text: "Night sky with stars. One firework at a time, taking turns around the lamp." },
  { id: "fireworks",  time: "23:30 – 00:30", name: "Fireworks",          text: "Wild: several fireworks at once all around the lamp, blooms kept apart. No midnight event – the countdown is on TV." },
  { id: "afterparty", time: "00:30 – 01:30", name: "After-party",        text: "Party lava with a rocket now and then." },
  { id: "winding",    time: "01:30 – 02:30", name: "Golden glitter",     text: "Winding down: warm lava with gold sparkles." },
  { id: "warm2",      time: "02:30 – 06:00", name: "Warm glow",          text: "Calm orange lava until 06:00, then the normal lamp again." },
];

const WEATHER = [
  { id: "clear",   name: "Sunny",         codes: "0, 1" },
  { id: "partly",  name: "Partly cloudy", codes: "2" },
  { id: "cloudy",  name: "Cloudy",        codes: "3" },
  { id: "fog",     name: "Fog",           codes: "45, 48" },
  { id: "rain",    name: "Rain",          codes: "51–67, 80–82" },
  { id: "snow",    name: "Snow",          codes: "71–77, 85–86" },
  { id: "thunder", name: "Thunderstorm",  codes: "95–99" },
];

function wmoToWeather(code) {
  if (code <= 1) return "clear";
  if (code === 2) return "partly";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95) return "thunder";
  return "rain";
}

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
const wrapDx = (a, b) => { let d = a - b; d -= LW * Math.round(d / LW); return d; };
function hsv(h, s, v) {
  const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][((i % 6) + 6) % 6];
}

// Alarm sounds (same rhythms as alarm.py) and their pictures.
const ALARM_SOUNDS = (() => {
  const r = (n, a) => Array.from({ length: n }, () => a);
  return {
    beeps: { notes: r(4, [90, 90]), gap: 700 },
    rising: { notes: [[70, 90], [0, 350], [70, 90], [70, 90], [0, 350], [70, 90], [70, 90], [70, 90]], gap: 900 },
    chirps: { notes: r(7, [18, 40]), gap: 900 },
    heartbeat: { notes: [[60, 110], [130, 0]], gap: 850 },
    ticks: { notes: [[25, 0]], gap: 950 },
  };
})();
const ALARM_COLOURS = {
  beepLow: [1, 0.52, 0.2], beepHigh: [1, 0.8, 0.45], riseLow: [1, 0.32, 0.34], riseHigh: [1, 0.72, 0.45],
  chirpGold: [1, 0.85, 0.45], chirpPale: [0.85, 1, 0.65], heartDeep: [0.85, 0.1, 0.18], heartRose: [1, 0.38, 0.42],
  tickLight: [1, 0.82, 0.58], tickMark: [1, 0.55, 0.25],
};
const ALARM_LOOKS = {
  beeps: { colour: [1, 0.62, 0.28], life: 1.3 }, rising: { colour: [1, 0.45, 0.35], life: 1.6 },
  chirps: { colour: [1, 0.85, 0.45], life: 0.8 }, heartbeat: { colour: [1, 0.22, 0.28], life: 1.2 },
  ticks: { colour: [1, 0.78, 0.55], life: 2.4 },
};

class Lamp {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.small = document.createElement("canvas");
    this.small.width = LW; this.small.height = LH;
    this.sctx = this.small.getContext("2d");
    this.img = this.sctx.createImageData(LW, LH);
    this.buf = new Float32Array(LW * LH * 3);
    this.scene = opts.scene || "lava";
    this.theme = 0;
    this.hour = null;              // time-of-day preview (null = real clock)
    this.brightness = 1;           // preview only
    this.t = 0;
    this.last = performance.now();
    this.rng = Math.random;
    this.reset();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  reset() {
    this.blobs = [];
    for (let i = 0; i < 4; i++) this.blobs.push(this.newBlob(i % 2 === 0, 4 + i * 6, 9));
    this.parts = [];
    this.flash = 0; this.nextBolt = 3; this.bolt = null;
    this.nextLaunch = 0; this.lastX = 0;
    this.fish = [0, 1, 2, 3].map(i => ({ x: i * 4, y: 9 + i * 4.5, v: 1.2 + i * 0.35, col: [[1, .25, .1], [1, .85, .1], [.15, .35, 1], [1, .5, .1]][i], len: [3, 2, 2, 3][i] }));
  }

  // A blob is born inside the pool (rising) or the top blob (sinking) and
  // grows out of it; at the far end it shrinks back into the wax before it is
  // replaced. Nothing ever appears or jumps, so the animation loops seamlessly.
  newBlob(up, y, age = 0) {
    return { x: this.rng() * LW, y: y ?? (up ? 1.5 : LH - 1.5), up, r: 1.8 + this.rng() * 0.9, v: 1.2 + this.rng() * 1.2, ph: this.rng() * 6, age };
  }
  blobSize(b) {
    const grow = clamp(b.age / 2.5), left = b.up ? LH - 0.5 - b.y : b.y - 0.5;
    const k = grow * grow * (3 - 2 * grow) * clamp(left / 5);
    return b.r * k;
  }

  setScene(scene) { if (scene !== this.scene) { this.scene = scene; this.livePrev = this.liveNext = null; this.al = null; this.reset(); } }

  // --- drawing helpers -------------------------------------------------------
  clear(c) { for (let i = 0; i < LW * LH; i++) { this.buf[i * 3] = c[0]; this.buf[i * 3 + 1] = c[1]; this.buf[i * 3 + 2] = c[2]; } }
  idx(x, y) { return ((((Math.round(x) % LW) + LW) % LW) + y * LW) * 3; }
  add(x, y, c, a = 1) {
    y = Math.round(y); if (y < 0 || y >= LH) return;
    const i = this.idx(x, y); this.buf[i] += c[0] * a; this.buf[i + 1] += c[1] * a; this.buf[i + 2] += c[2] * a;
  }
  put(x, y, c, a = 1) {
    y = Math.round(y); if (y < 0 || y >= LH) return;
    const i = this.idx(x, y);
    for (let k = 0; k < 3; k++) this.buf[i + k] = this.buf[i + k] * (1 - a) + c[k] * a;
  }
  splat(x, y, c, a = 1) {           // soft dot at a fractional position
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    this.add(x0, y0, c, a * (1 - fx) * (1 - fy)); this.add(x0 + 1, y0, c, a * fx * (1 - fy));
    this.add(x0, y0 + 1, c, a * (1 - fx) * fy); this.add(x0 + 1, y0 + 1, c, a * fx * fy);
  }
  sky(top, bottom) {
    for (let y = 0; y < LH; y++) { const c = mix(bottom, top, y / (LH - 1)); for (let x = 0; x < LW; x++) this.put(x, y, c); }
  }

  // --- scenes ----------------------------------------------------------------
  lava(dt, theme, sparkle = 0) {
    const th = theme || THEMES[this.theme];
    for (const b of this.blobs) {
      b.age += dt;
      b.y += (b.up ? 1 : -1) * b.v * dt * (0.6 + 0.4 * Math.sin(this.t * 0.4 + b.ph)) * clamp(b.age / 1.5, 0.25, 1);
      b.x = (b.x + Math.sin(this.t * 0.3 + b.ph) * 0.15 * dt + LW) % LW;
      if (b.up && b.y > LH - 0.5) Object.assign(b, this.newBlob(false));        // melted into the top: a drop starts there
      else if (!b.up && b.y < 0.5) Object.assign(b, this.newBlob(true));        // melted into the pool: a new blob starts
    }
    for (const b of this.blobs) b.size = this.blobSize(b);
    for (let y = 0; y < LH; y++) {
      for (let x = 0; x < LW; x++) {
        const pool = 2.2 + 0.5 * Math.sin(x / LW * 6.28 + this.t * 0.15) + 0.3 * Math.sin(x / LW * 12.57 - this.t * 0.11);
        const above = Math.max(0, y - pool);
        let f = 1 / (above * above + 0.3);
        const cdx = wrapDx(x, (this.t * 0.2) % LW), cdy = y - (LH - 1.2);
        f += 4.5 / (0.45 * cdx * cdx + 1.1 * cdy * cdy + 0.3);
        for (const b of this.blobs) {
          const dx = wrapDx(x, b.x), dy = (y - b.y) / 1.35, r = b.size;
          f += r * r / (dx * dx + 0.8 * dy * dy + 0.3);
        }
        const glow = 0.25 + 0.35 * (1 - y / LH);
        const inside = smooth(0.8, 1.3, f);
        const blob = mix(th.edge, th.core, clamp((f - 1.3) / 1.5));
        const bg = th.bg.map(v => v * glow);
        const i = (x + y * LW) * 3;
        for (let k = 0; k < 3; k++) this.buf[i + k] = bg[k] * (1 - inside) + blob[k] * inside;
      }
    }
    if (sparkle) for (let n = 0; n < sparkle; n++) if (this.rng() < 0.5) this.add(this.rng() * LW, this.rng() * LH, [1, 0.85, 0.4], 0.9);
  }

  bubbles(dt, rate, colour, size = 0.8) {
    if (this.rng() < rate * dt) this.parts.push({ kind: "bubble", x: this.rng() * LW, y: 0, v: 3 + this.rng() * 3, s: size });
    for (const p of this.parts) if (p.kind === "bubble") {
      p.y += p.v * dt; p.x += Math.sin(this.t * 3 + p.y) * 0.4 * dt;
      this.splat(p.x, p.y, colour, 0.9);
    }
    this.parts = this.parts.filter(p => p.kind !== "bubble" || p.y < LH);
  }

  aquarium(dt) {
    this.sky([0.0, 0.08, 0.25], [0.0, 0.25, 0.45]);
    for (let x = 0; x < LW; x++) {
      const sand = 3 + Math.sin(x * 0.8) * 0.8;
      for (let y = 0; y < sand; y++) this.put(x, y, [0.75, 0.55, 0.25]);
    }
    for (const px of [1, 5, 9, 13]) {
      const hgt = 10 + (px * 7) % 9;
      for (let y = 3; y < hgt; y++) this.put(px + Math.sin(this.t * 1.2 + y * 0.35 + px) * 0.8 * (y / hgt), y, [0.1, 0.65, 0.15]);
    }
    for (const f of this.fish) {
      f.x = (f.x + f.v * dt + LW) % LW;
      for (let k = 0; k < f.len; k++) this.put(f.x - k, f.y + Math.sin(this.t * 2 + f.v) * 0.5, f.col);
      this.put(f.x - f.len, f.y + Math.sin(this.t * 2 + f.v) * 0.5, f.col.map(v => v * 0.6));
    }
    this.bubbles(dt, 1.2, [0.7, 0.9, 1.0]);
  }

  clouds(n, col, speed, top = 22) {
    for (let i = 0; i < n; i++) {
      const cx = (i * LW / n + this.t * speed) % LW, cy = top + (i % 3) * 2.5;
      for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
        const dx = wrapDx(x, cx), dy = y - cy;
        const f = 7 / (dx * dx * 0.6 + dy * dy * 1.6 + 0.5);
        const k = smooth(0.9, 1.6, f);
        if (k > 0) this.put(x, y, col, k * 0.95);
      }
    }
  }

  sun(x, y, col = [1, 0.85, 0.3], r = 2.6) {
    for (let yy = 0; yy < LH; yy++) for (let xx = 0; xx < LW; xx++) {
      const d = Math.hypot(wrapDx(xx, x), yy - y);
      const ray = 0.25 * (1 + Math.sin(Math.atan2(yy - y, wrapDx(xx, x)) * 8 + this.t * 1.5));
      if (d < r) this.put(xx, yy, col);
      else this.add(xx, yy, col, clamp(1 - (d - r) / 5) * (0.35 + ray * 0.4));
    }
  }

  weather(dt, kind) {
    if (kind === "clear") {
      this.sky([0.1, 0.35, 0.85], [0.45, 0.7, 1.0]);
      this.sun((this.t * 0.4) % LW, 23);
    } else if (kind === "partly") {
      this.sky([0.12, 0.35, 0.8], [0.4, 0.62, 0.9]);
      this.sun((this.t * 0.25) % LW, 23);
      this.clouds(3, [0.92, 0.92, 0.95], 0.8, 21);
    } else if (kind === "cloudy") {
      this.sky([0.35, 0.38, 0.45], [0.5, 0.54, 0.6]);
      this.clouds(5, [0.85, 0.86, 0.9], 0.6, 18);
      this.clouds(3, [0.6, 0.62, 0.68], 1.0, 24);
    } else if (kind === "fog") {
      this.sky([0.45, 0.47, 0.5], [0.55, 0.57, 0.6]);
      for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++)
        this.add(x, y, [0.3, 0.3, 0.32], 0.5 + 0.5 * Math.sin(y * 0.5 + x * 0.3 + this.t * 0.6));
    } else if (kind === "rain" || kind === "thunder") {
      const storm = kind === "thunder";
      this.sky(storm ? [0.08, 0.08, 0.14] : [0.2, 0.24, 0.32], storm ? [0.12, 0.13, 0.2] : [0.28, 0.33, 0.42]);
      this.clouds(5, storm ? [0.22, 0.22, 0.3] : [0.45, 0.48, 0.55], 1.2, 25);
      const rate = storm ? 14 : 10;                     // drops per second
      if (this.rng() < rate * dt) this.parts.push({ kind: "drop", x: Math.floor(this.rng() * LW), y: 24, v: 14 + this.rng() * 6 });
      for (const p of this.parts) if (p.kind === "drop") {
        p.y -= p.v * dt;
        this.add(p.x, p.y, [0.35, 0.6, 1.0], 0.9); this.add(p.x, p.y + 1, [0.35, 0.6, 1.0], 0.4);
      }
      this.parts = this.parts.filter(p => p.kind !== "drop" || p.y > 0);
      for (let x = 0; x < LW; x++) this.put(x, 0, [0.15, 0.3, 0.6], 0.6 + 0.3 * Math.sin(x + this.t * 3));
      if (storm) {
        this.nextBolt -= dt;
        if (this.nextBolt <= 0) {                     // gentle: at most one flash every few seconds
          this.flash = 0.35; this.nextBolt = 3 + this.rng() * 5;
          let x = this.rng() * LW; this.bolt = [];
          for (let y = 24; y >= 2; y--) { x += (this.rng() - 0.5) * 2; this.bolt.push([x, y]); }
        }
        if (this.flash > 0) {
          const k = this.flash / 0.35;
          for (let i = 0; i < this.buf.length; i++) this.buf[i] += 0.35 * k;
          for (const [bx, by] of this.bolt) this.put(bx, by, [1, 1, 0.85], k);
          this.flash -= dt;
        }
      }
    } else if (kind === "snow") {
      this.sky([0.1, 0.12, 0.22], [0.22, 0.26, 0.38]);
      this.clouds(4, [0.6, 0.62, 0.7], 0.4, 26);
      if (this.rng() < 14 * dt) this.parts.push({ kind: "flake", x: this.rng() * LW, y: 25, v: 2.2 + this.rng() * 1.5, ph: this.rng() * 6 });
      for (const p of this.parts) if (p.kind === "flake") {
        p.y -= p.v * dt; p.x += Math.sin(this.t * 1.3 + p.ph) * 0.8 * dt;
        this.splat(p.x, p.y, [1, 1, 1], 0.95);
      }
      this.parts = this.parts.filter(p => p.kind !== "flake" || p.y > 2);
      for (let x = 0; x < LW; x++) for (let y = 0; y < 2 + Math.sin(x * 0.9); y++) this.put(x, y, [0.9, 0.93, 1.0]);
    }
  }

  // The real sky: the sun and the moon where they are now, seen from the
  // lamp's location. Compass direction = place round the lamp, height = row.
  timeOfDay(dt) {
    const loc = this.location || { lat: 55.68, lon: 12.57 };
    const when = this.hour == null ? Date.now() : (() => { const d = new Date(); d.setHours(Math.floor(this.hour), (this.hour % 1) * 60, 0, 0); return d.getTime(); })();
    const p = skyPositions(loc.lat, loc.lon, when);
    const [sa, sz] = p.sun, [ma, mz] = p.moon;
    const day = clamp((sa + 6) / 12);                                    // 0 night .. 1 day
    const dusk = clamp(1 - Math.abs(sa) / 8) * 0.8;                      // red near sunrise / sunset
    const top = mix(mix([0.01, 0.02, 0.08], [0.2, 0.45, 0.95], day), [0.35, 0.15, 0.4], dusk * 0.5);
    const low = mix(mix([0.02, 0.03, 0.1], [0.45, 0.65, 1.0], day), [1.0, 0.45, 0.2], dusk);
    for (let y = 0; y < LH; y++) { const c = mix(low, top, y / (LH - 1)); for (let x = 0; x < LW; x++) { const i = (x + y * LW) * 3; this.buf[i] = c[0]; this.buf[i + 1] = c[1]; this.buf[i + 2] = c[2]; } }
    if (sa < -4) for (let i = 0; i < 14; i++) this.add((i * 7.3) % LW, 8 + (i * 5.7) % 23, [1, 1, 0.9], (0.3 + 0.3 * Math.sin(this.t * 2 + i)) * clamp((-4 - sa) / 8));
    const [sx, sh] = skyXY(sa, sz);
    if (sa > -3) { const lowSun = 1 - clamp(sa / 12); this.sun(sx, sh, [1, 0.85 - 0.45 * lowSun, 0.35 - 0.3 * lowSun], 2); }
    if (ma > -2 && p.lit > 0.03) {
      const [mx, mh] = skyXY(ma, mz), r = 1.9, side = wrapDx(sx, mx) > 0 ? 1 : -1, glow = sa < 0 ? 0.9 : 0.45;
      for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
        const disc = (cx) => clamp(r + 0.5 - Math.hypot(wrapDx(x, cx), y - mh));
        const k = disc(mx) * (1 - disc(mx - side * 2 * r * p.lit));
        if (k > 0) this.add(x, y, [0.85, 0.9, 1.0], k * glow);
      }
    }
    for (let x = 0; x < LW; x++) {                                      // the hills: the horizon
      const hill = 1.6 + 0.9 * Math.sin(x * 0.8) + 0.5 * Math.sin(x * 2.1 + 1);
      for (let y = 0; y < 4; y++) { const k = clamp(hill - y); if (k > 0) this.put(x, y, [0.02, 0.03, 0.02], k); }
    }
  }


  // A frame from the real lamp (16 x 32 RGB bytes, row 0 = bottom).
  // Frames arrive every 0.1-1 s; blend from what is on screen to the newest one
  // over the measured gap, so the picture moves smoothly in step with the lamp.
  // Party: a sketch of the sound effects, with pretend music (124 beats a minute).
  // The real lamp listens to its microphone; with a live picture the app shows that instead.
  party(dt, style) {
    const th = THEMES[this.theme], t = this.t;
    const bt = t * 124 / 60, ph = bt % 1;
    const beat = Math.floor(bt) !== this.lastBeat; this.lastBeat = Math.floor(bt);
    const level = 0.35 + 0.55 * Math.exp(-ph * 4) + 0.1 * Math.sin(t * 7.3);
    if (!this.pb) { this.pb = { h: new Float32Array(LW), pk: new Float32Array(LW), kick: new Float32Array(LW), rings: [], n: 0 }; }
    const P = this.pb;
    if (style === "lava") {
      this.lava(dt * (1 + 3 * level), th);
      if (beat) for (const b of this.blobs) if (b.up) b.v = Math.min(4, b.v + 0.4);
      for (let y = 0; y < 8; y++) for (let x = 0; x < LW; x++) this.add(x, y, th.core, level * 0.35 * Math.exp(-y / 6));
      return;
    }
    for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) this.put(x, y, th.bg.map(v => v * (0.12 + 0.25 * Math.exp(-y / 3))));
    if (style === "rings") {
      if (beat) P.rings.push({ h: -1, v: 12 + 14 * level, tilt: 1 + 2 * this.rng(), p: this.rng() * 6.28, c: (P.n++) % 2 });
      P.rings = P.rings.filter(r => (r.h += r.v * dt) < LH + 4);
      for (const r of P.rings) for (let x = 0; x < LW; x++) {
        const h = r.h + r.tilt * Math.sin(6.283 * x / LW + r.p);
        for (let y = Math.floor(h - 1.3); y <= Math.ceil(h + 1.3); y++) this.put(x, y, r.c ? th.core : th.edge, clamp(1 - Math.abs(y - h) / 1.3) * (1 - 0.5 * r.h / LH));
      }
      return;
    }
    for (let x = 0; x < LW; x++) {                 // bars
      if (beat) P.kick[x] += 0.1 + 0.35 * this.rng();
      P.kick[x] *= Math.exp(-dt * 4);
      const wob = 0.55 + 0.25 * Math.sin(1.7 * t + x * 2.1) + 0.2 * Math.sin(6.283 * x / LW * 2 + 1.1 * t);
      const target = clamp(level * wob + P.kick[x] * level) * (LH - 2);
      P.h[x] = target > P.h[x] ? P.h[x] + (target - P.h[x]) * Math.min(1, dt * 30) : Math.max(target, P.h[x] - dt * 28);
      P.pk[x] = Math.max(P.h[x], P.pk[x] - dt * 6);
      for (let y = 0; y < LH; y++) {
        const f = clamp(P.h[x] - y + 1);
        if (f > 0) this.put(x, y, mix(th.edge, th.core, y / (LH - 1)), f);
      }
      if (P.pk[x] > 1.5) this.put(x, P.pk[x] + 0.5, th.core.map(v => Math.min(1, v * 0.6 + 0.4)), 1);
    }
  }

  // --- alarm sounds: the same pictures as the lamp draws (alarm.py) -----------
  // The alarm scene is dark with a faint breathing ember at the base; every
  // beep of the chosen sound starts a soft movement. Plays the sound's rhythm
  // over and over while the scene shows.
  alarm(dt, name) {
    const t = this.t, A = this.al || (this.al = { name: null, beeps: [], next: 0, n: 0 });
    if (A.name !== name) { A.name = name; A.beeps = []; A.next = t + 0.6; }
    const snd = ALARM_SOUNDS[name], look = ALARM_LOOKS[name] || ALARM_LOOKS.beeps;
    if (snd && t >= A.next) {                 // next phrase (no sound name: just the ember)
      let at = t, k = 0;
      for (const [on, off] of snd.notes) { if (on) A.beeps.push({ t: at, k: k++, n: ++A.n, x: this.rng() * LW, y: this.rng() }); at += (on + off) / 1000; }
      A.next = at + snd.gap / 1000;
    }
    A.beeps = A.beeps.filter(b => t - b.t < look.life + 1);
    const live = A.beeps.filter(b => b.t <= t), buf = this.buf, TAU = 2 * Math.PI;
    const wrap = d => ((d + LW * 1.5) % LW) - LW / 2;
    const mixc = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    const over = (i, c, a) => { if (a <= 0) return; a = Math.min(1, a); const o = i * 3; for (let k = 0; k < 3; k++) buf[o + k] = buf[o + k] * (1 - a) + c[k] * a; };
    const blob = (cx, cy, r, soft, a, c) => {
      if (a <= 0) return;
      const y0 = Math.max(0, Math.floor(cy - r - soft)), y1 = Math.min(LH - 1, Math.ceil(cy + r + soft));
      for (let y = y0; y <= y1; y++) for (let x = 0; x < LW; x++) over(x + y * LW, c, clamp((r - Math.hypot(wrap(x - cx), y - cy)) / soft + 0.5) * a);
    };
    // background: a faint ember at the base, breathing (4 s) and drifting round
    const breath = 0.09 + 0.04 * Math.sin(t * TAU / 4);
    for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
      const e = Math.pow(clamp(1 - y / 6), 2) * breath * (0.8 + 0.2 * Math.sin(TAU * x / LW + t * 0.4)), o = (x + y * LW) * 3;
      buf[o] = e; buf[o + 1] = e * 0.5; buf[o + 2] = e * 0.2;
    }
    if (!live.length) return;
    const C = ALARM_COLOURS;

    if (name === "heartbeat") {
      const last = live[live.length - 1];
      let swell = 0; for (const b of live.slice(-3)) swell += Math.min(1, (t - b.t) / 0.07) * Math.exp(-(t - b.t) / 0.22);
      const rest = clamp(1 - (t - last.t - 0.9) / 0.6) * clamp((t - live[0].t) / 0.3);
      const col = mixc(C.heartDeep, C.heartRose, Math.min(1, swell));
      for (const b of live.slice(-2)) {
        const age = t - b.t;
        if (b.k === 1 && age < 0.9) for (const cx of [4, 12]) for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
          const d = Math.hypot(wrap(x - cx), y - 14);
          over(x + y * LW, C.heartRose, Math.exp(-(((d - (2.5 + age * 9)) / 0.9) ** 2)) * 0.28 * (1 - age / 0.9));
        }
      }
      for (const cx of [4, 12]) blob(cx, 14, 2.2 + 2.4 * swell, 1.6, 0.55 * rest, col);
      return;
    }
    if (name === "ticks") {
      const last = live[live.length - 1];
      let gl = Math.min(1, (t - last.t) / 0.22); gl = gl * gl * (3 - 2 * gl);
      const pos = 2 * (last.n - 1 + gl), fade = clamp(1 - (t - last.t - 1.4) / 0.8);
      for (let m = 0; m < 8; m++) {
        const near = clamp(1 - Math.abs(wrap(pos - 2 * m)) / 2);
        blob(2 * m, 12, 0.7, 0.8, (0.14 + 0.2 * near) * fade, C.tickMark);
      }
      const tail = 2.6 * Math.sin(Math.PI * gl), steps = Math.floor(tail / 0.4) + 1;
      for (let i = steps; i >= 0; i--) { const d = tail * i / Math.max(1, steps); blob(pos - d, 12, 1.5 - 0.25 * d, 1.1, 0.6 * Math.exp(-d / 1.1) * fade, C.tickLight); }
      return;
    }
    if (name === "rising") {
      let top = 0, newest = 0; for (const b of live) { top = Math.max(top, 2 + 4.5 * b.k); newest = Math.max(newest, b.t); }
      const colFade = clamp(1 - (t - newest) / 1.6);
      for (let y = 0; y < LH; y++) { const a = 0.12 * clamp((top + 1 - y) / 3) * colFade; for (let x = 0; x < LW; x++) over(x + y * LW, C.riseLow, a); }
      for (const b of live) {
        const age = t - b.t, env = Math.min(1, age / 0.1) * Math.max(0, 1 - age / 1.6);
        let ease = Math.min(1, age / 0.3); ease = 1 - (1 - ease) ** 3;
        const h = 2 + 4.5 * b.k - 1.5 * (1 - ease) + 0.8 * age;
        for (let y = Math.max(0, Math.floor(h - 4)); y <= Math.min(LH - 1, Math.ceil(h + 4)); y++) {
          const band = Math.exp(-(((y - h) / 1.25) ** 2)), col = mixc(C.riseLow, C.riseHigh, clamp(y / 28));
          for (let x = 0; x < LW; x++) over(x + y * LW, col, band * (0.78 + 0.22 * Math.sin(2 * TAU * x / LW + 3 * t + b.k)) * 0.6 * env);
        }
      }
      return;
    }
    if (name === "chirps") {
      for (const b of live) {
        const age = t - b.t, env = Math.min(1, age / 0.06) * Math.max(0, 1 - age / 0.8);
        const side = b.n % 2 ? 1 : -1, col = b.n % 3 === 0 ? C.chirpPale : C.chirpGold;
        for (const [back, k] of [[0.1, 0.2], [0.05, 0.4], [0, 0.8]]) {
          const a = Math.max(0, age - back);
          const x = b.x + side * 4.5 * a + 0.6 * Math.sin(a * 14), y = 4 + 10 * b.y + 8 * a + 0.5 * Math.sin(a * 9);
          blob(x, y, (1 + 0.25 * Math.sin(age * 30 + b.n)) * (back === 0 ? 1 : 0.8), 0.9, k * env, col);
        }
      }
      return;
    }
    // beeps: rings that tilt and sway as they rise, a faint glow below, amber to gold
    for (const b of live) {
      const age = t - b.t, env = Math.min(1, age / 0.08) * Math.max(0, 1 - age / look.life);
      const h = age * 24 - 1, col = mixc(C.beepLow, C.beepHigh, clamp(h / 28));
      const hf = Math.pow(Math.max(0, 1 - h / (LH + 2)), 0.6);
      for (let x = 0; x < LW; x++) {
        const hx = h + 1.1 * Math.sin(TAU * x / LW + 1.3 * b.n + 0.8 * age);
        for (let y = Math.max(0, Math.floor(hx - 8)); y <= Math.min(LH - 1, Math.ceil(hx + 3)); y++) {
          const d = y - hx, band = Math.exp(-(d * d)), glow = d < 0 && d > -7 ? Math.exp(d / 2.2) : 0;
          over(x + y * LW, col, Math.max(band * 0.6, glow * 0.2) * env * hf);
        }
      }
    }
  }

  setFrame(bytes) {
    const now = performance.now();
    if (this.liveNext) {
      this.livePrev = Float32Array.from(this.buf, v => v * 255);
      const gap = Math.min(2000, now - this.liveAt);
      this.liveGap = this.liveGap ? this.liveGap * 0.7 + gap * 0.3 : gap;
    }
    this.liveNext = bytes; this.liveAt = now;
    this.scene = "live";
  }

  liveFrame() {
    const a = this.livePrev, b = this.liveNext;
    if (!b) return;
    const k = a ? clamp((performance.now() - this.liveAt) / (this.liveGap || 1)) : 1;
    for (let i = 0; i < LW * LH * 3; i++) this.buf[i] = (a ? a[i] + (b[i] - a[i]) * k : b[i]) / 255;
  }

  fireworks(dt, atOnce, night = true) {
    if (night) {
      this.sky([0.0, 0.01, 0.05], [0.01, 0.02, 0.08]);
      for (let i = 0; i < 16; i++) this.add((i * 9.7) % LW, 6 + (i * 6.1) % 25, [1, 1, 0.9], 0.25 + 0.2 * Math.sin(this.t * 1.7 + i));
    }
    const live = this.parts.filter(p => p.kind === "rocket" || (p.kind === "spark" && p.life > 0.6)).length;
    const blooms = new Set(this.parts.filter(p => p.kind === "spark").map(p => p.id)).size + this.parts.filter(p => p.kind === "rocket").length;
    this.nextLaunch -= dt;
    if (blooms < atOnce && this.nextLaunch <= 0) {
      const x = atOnce === 1 ? (this.lastX + 8 + (this.rng() - 0.5) * 6 + LW) % LW : this.rng() * LW;
      this.lastX = x;
      this.parts.push({ kind: "rocket", x, y: 0, v: 14, top: 18 + this.rng() * 9, col: hsv(this.rng(), 0.7, 1), id: this.rng() });
      this.nextLaunch = atOnce === 1 ? 0.3 : 0.25 + this.rng() * 0.4;
    }
    const born = [];
    for (const p of this.parts) {
      if (p.kind === "rocket") {
        p.y += p.v * dt; this.add(p.x, p.y, [1, 0.8, 0.5], 0.9);
        if (p.y >= p.top) {
          p.dead = true;
          const n = 22;
          for (let i = 0; i < n; i++) { const a = i / n * 6.28, s = 4 + this.rng() * 3;
            born.push({ kind: "spark", id: p.id, x: p.x, y: p.y, vx: Math.cos(a) * s * 0.6, vy: Math.sin(a) * s, life: 1.6 + this.rng() * 0.6, col: p.col }); }
        }
      } else if (p.kind === "spark") {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 4 * dt; p.vx *= 0.97; p.vy *= 0.97; p.life -= dt;
        this.splat(p.x, p.y, p.col, clamp(p.life / 1.2));
      }
    }
    this.parts = this.parts.filter(p => !p.dead && !(p.kind === "spark" && p.life <= 0)).concat(born);
    return live;
  }

  newYear(dt, stage) {
    const classic = THEMES[0], sunset = THEMES.find(t => t.name === "Sunset");
    if (stage === "warm" || stage === "warm2") this.lava(dt, classic);
    else if (stage === "dinner") { const k = 0.5 + 0.5 * Math.sin(this.t * 0.25); this.lava(dt, { bg: mix(classic.bg, sunset.bg, k), edge: mix(classic.edge, sunset.edge, k), core: mix(classic.core, sunset.core, k) }); }
    else if (stage === "glitter" || stage === "winding") this.lava(dt, classic, stage === "glitter" ? 4 : 2);
    else if (stage === "champagne") {
      this.sky([0.25, 0.15, 0.02], [0.45, 0.3, 0.05]);
      this.bubbles(dt, 9, [1, 0.9, 0.55], 1);
    } else if (stage === "party" || stage === "afterparty") {
      const h = (this.t * 0.05) % 1;
      this.lava(dt, { bg: hsv(h, 1, 0.25), edge: hsv(h + 0.15, 1, 1), core: hsv(h + 0.3, 0.5, 1) }, 3);
      if (stage === "afterparty") { if (this.rng() < 0.15 * dt) this.nextLaunch = 0; this.fireworks(dt, this.nextLaunch <= 0 ? 1 : 0, false); }
    } else if (stage === "distant") this.fireworks(dt, 1);
    else if (stage === "fireworks") this.fireworks(dt, 3);
  }

  // --- main loop ---------------------------------------------------------------
  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now; this.t += dt;
    if (this.canvas.offsetParent === null) { requestAnimationFrame(this.loop); return; }   // hidden: skip the work
    const s = this.scene;
    if (s === "lava") this.lava(dt);
    else if (s === "aquarium") this.aquarium(dt);
    else if (s === "time") this.timeOfDay(dt);
    else if (s === "live") this.liveFrame();
    else if (s.startsWith("weather:")) this.weather(dt, s.slice(8));
    else if (s.startsWith("ny:")) this.newYear(dt, s.slice(3));
    else if (s.startsWith("party:")) this.party(dt, s.slice(6));
    else if (s.startsWith("alarm:")) this.alarm(dt, s.slice(6));
    this.draw();
    requestAnimationFrame(this.loop);
  }

  draw() {
    const d = this.img.data, b = this.brightness;
    for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
      const i = (x + y * LW) * 3, o = (x + (LH - 1 - y) * LW) * 4;
      for (let k = 0; k < 3; k++) d[o + k] = Math.round(255 * Math.pow(clamp(this.buf[i + k] * b), 0.8));
      d[o + 3] = 255;
    }
    this.sctx.putImageData(this.img, 0, 0);
    const { canvas, ctx } = this, w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.filter = `blur(${w / LW * 0.45}px)`;                  // the diffuser
    ctx.drawImage(this.small, 0, 0, w, h);
    ctx.filter = "none";
    // cylinder shading: darker towards the sides
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, "rgba(0,0,0,.55)"); g.addColorStop(0.25, "rgba(0,0,0,0)");
    g.addColorStop(0.75, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.55)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
}

// Draw the lamp body around a canvas (cap and base) - purely decorative.
function lampFrame(canvas) {
  const wrap = document.createElement("div");
  wrap.className = "lamp-frame";
  canvas.parentNode.insertBefore(wrap, canvas);
  wrap.innerHTML = '<div class="lamp-cap"></div>';
  wrap.appendChild(canvas);
  wrap.insertAdjacentHTML("beforeend", '<div class="lamp-base"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>');
  return wrap;
}

// Top view of the base: the 8 touch sensors in a ring, with a finger showing
// a gesture. Animated unless the reader prefers reduced motion.
const RING = {
  one:   { label: "One finger sliding round the base", frames: [[0], [1], [2], [3], [], []], arcs: [0] },
  two:   { label: "Two fingers on opposite sides, turned the same way", frames: [[0, 4], [1, 5], [2, 6], [3, 7], [], []], arcs: [0, 4] },
  hold:  { label: "One finger held on a sensor for 2 seconds", frames: [[6], [6], [6], [6], [6], [6], [], []], text: "2 s" },
  tap:   { label: "A single tap on a sensor", frames: [[6], [], [], [], []], text: "tap" },
  taps:  { label: "Ten quick taps on one sensor", frames: [[6], [], [6], [], [6], [], [6], [], [], []], text: "10×", fast: true },
};
let ringN = 0;
function sensorRing(kind, size = 120, still = false) {
  const k = RING[kind], id = "ra" + (++ringN);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 150 150"); svg.setAttribute("width", size); svg.setAttribute("height", size);
  svg.setAttribute("role", "img"); svg.setAttribute("aria-label", k.label); svg.classList.add("ring");
  const pos = i => { const a = -Math.PI / 2 + i * Math.PI / 4; return [75 + 50 * Math.cos(a), 75 + 50 * Math.sin(a)]; };
  let h = `<defs><marker id="${id}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#ffb347"/></marker></defs>
    <circle cx="75" cy="75" r="66" fill="#1f1822" stroke="#3a2e3f" stroke-width="2"/>`;
  for (const s of k.arcs || []) {
    const [x1, y1] = pos(s), [x2, y2] = pos(s + 2.6);
    h += `<path d="M${x1} ${y1} A50 50 0 0 1 ${x2} ${y2}" fill="none" stroke="#ffb347" stroke-width="3" stroke-dasharray="1 7" stroke-linecap="round" marker-end="url(#${id})" opacity=".8"/>`;
  }
  for (let i = 0; i < 8; i++) { const [x, y] = pos(i); h += `<circle class="s" cx="${x}" cy="${y}" r="9" fill="#3a2e3f" stroke="#6d5f70"/>`; }
  if (k.text) h += `<text x="75" y="83" text-anchor="middle" fill="#ffb347" font-size="22" font-weight="700" font-family="system-ui, sans-serif">${k.text}</text>`;
  h += `<g class="fingers"></g>`;
  svg.innerHTML = h;
  const dots = svg.querySelectorAll(".s"), fingers = svg.querySelector(".fingers");
  const show = on => {
    dots.forEach((d, i) => { const lit = on.includes(i); d.setAttribute("fill", lit ? "#ff7a2e" : "#3a2e3f"); d.setAttribute("stroke", lit ? "#ffd0a0" : "#6d5f70"); });
    fingers.innerHTML = on.map(i => { const [x, y] = pos(i); return `<circle cx="${x}" cy="${y}" r="15" fill="rgba(255,255,255,.22)" stroke="rgba(255,255,255,.7)" stroke-width="1.5"/>`; }).join("");
  };
  still = still || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  if (still) show([...new Set(k.frames.flat())]);
  else {
    let f = 0; show(k.frames[0]);
    const t = setInterval(() => { if (!svg.isConnected) return clearInterval(t); show(k.frames[++f % k.frames.length]); }, k.fast ? 160 : 380);
  }
  return svg;
}

// Where the sun and the moon are (low-precision formulas, about 1 degree).
function skyPositions(lat, lon, ms) {
  const d = (ms / 1000 - 946728000) / 86400, rad = Math.PI / 180;
  const e = (23.439 - 0.0000004 * d) * rad, g = (357.529 + 0.98560028 * d) * rad;
  const sunLon = (280.459 + 0.98564736 * d) * rad + 1.915 * rad * Math.sin(g) + 0.02 * rad * Math.sin(2 * g);
  const m = (134.963 + 13.064993 * d) * rad, f = (93.272 + 13.22935 * d) * rad;
  const moonLon = (218.316 + 13.176396 * d) * rad + 6.289 * rad * Math.sin(m), moonLat = 5.128 * rad * Math.sin(f);
  const lst = (280.46061837 + 360.98564736629 * d + lon) * rad, phi = lat * rad;
  const place = (l, b) => {
    const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
    const dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l)), ha = lst - ra;
    const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(ha));
    const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(ha));
    return [alt / rad, ((az / rad) % 360 + 360) % 360];
  };
  const elong = Math.acos(Math.cos(moonLat) * Math.cos(moonLon - sunLon));
  return { sun: place(sunLon, 0), moon: place(moonLon, moonLat), lit: (1 - Math.cos(elong)) / 2 };
}
function skyXY(alt, az) { return [(az / 360 * LW) % LW, alt > 0 ? 2.3 + 26 * Math.pow(alt / 90, 0.6) : 2.3 + alt / 3]; }
