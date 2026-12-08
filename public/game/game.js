import { Engine, PRESETS, INSTANCE_FLOATS, MAX_LIGHTS } from "./engine.js";
import { touch, consumeTouchEdges, firstPad, isXbox, rumble, initTouch, menuNav, toggleFullscreen, enterFullscreen, isTouch, cloudFromUrl, launchedAsApp } from "./platform.js";

const CELL = 48, ROAD = 16, GRID = 9, W = GRID * CELL + ROAD;
const SAVE_KEY = "reckoning.web.save.v1";
const SETTINGS_KEY = "reckoning.web.settings.v1";
const DETECT_RADIUS = 70;
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const roadCenter = i => i * CELL + ROAD / 2;
const blockCenter = i => i * CELL + ROAD + (CELL - ROAD) / 2;

function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rng = mulberry32(20261207);

class Batch {
  constructor(max) { this.data = new Float32Array(max * INSTANCE_FLOATS); this.count = 0; this.max = max; }
  reset() { this.count = 0; }
  box(x, y, z, yaw, sx, sy, sz, r, g, b, e = 0, pat = 0) {
    if (this.count >= this.max) return;
    const o = this.count++ * INSTANCE_FLOATS, d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = yaw; d[o + 4] = sx; d[o + 5] = sy; d[o + 6] = sz; d[o + 7] = pat;
    d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = e;
  }
  local(px, pz, yaw, lx, ly, lz, sx, sy, sz, r, g, b, e = 0, pat = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    this.box(px + c * lx + s * lz, ly, pz - s * lx + c * lz, yaw, sx, sy, sz, r, g, b, e, pat);
  }
}

// ---------- City ----------
const SPECIAL = {
  relays: [[1, 2], [7, 1], [1, 7]],
  depot: [7, 7],
  plaza: [2, 4],
  arena: [[4, 4], [4, 5], [5, 4], [5, 5]]
};
const key = (i, j) => i + "," + j;
const openCells = new Set([...SPECIAL.relays, SPECIAL.depot, SPECIAL.plaza, ...SPECIAL.arena].map(([i, j]) => key(i, j)));
const ARENA = { x0: 4 * CELL + ROAD, z0: 4 * CELL + ROAD, x1: 6 * CELL, z1: 6 * CELL };
const GATE = { x0: 4 * CELL, x1: 4 * CELL + ROAD };
const cellCols = [];
const staticBatch = new Batch(6000);
const streetLights = [];
const dynamicWalls = [];

function addCollider(b) {
  const i0 = Math.floor(b.x0 / CELL), i1 = Math.floor(b.x1 / CELL), j0 = Math.floor(b.z0 / CELL), j1 = Math.floor(b.z1 / CELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { (cellCols[i] ||= [])[j] ||= []; cellCols[i][j].push(b); }
}
const NEON = [[0.1, 0.9, 1], [1, 0.15, 0.55], [1, 0.55, 0.1], [0.6, 0.25, 1], [0.2, 1, 0.5]];

function buildCity() {
  const B = staticBatch;
  for (let i = 0; i < GRID; i++) for (let j = 0; j < GRID; j++) {
    if (openCells.has(key(i, j))) continue;
    const x0 = i * CELL + ROAD + 2.5, z0 = j * CELL + ROAD + 2.5, size = CELL - ROAD - 5;
    const mode = rng();
    const parts = [];
    if (mode < 0.3) parts.push([x0, z0, size, size]);
    else if (mode < 0.6) { const s = (size - 3) / 2; if (rng() < 0.5) { parts.push([x0, z0, s, size], [x0 + s + 3, z0, s, size]); } else { parts.push([x0, z0, size, s], [x0, z0 + s + 3, size, s]); } }
    else { const s = (size - 3) / 2; parts.push([x0, z0, s, s], [x0 + s + 3, z0, s, s], [x0, z0 + s + 3, s, s], [x0 + s + 3, z0 + s + 3, s, s]); }
    const centrality = 1 - Math.hypot(i - 4, j - 4) / 6;
    for (const [bx, bz, sx, sz] of parts) {
      const h = 10 + rng() * 26 + Math.max(0, centrality) * 40 * rng();
      const tone = 0.07 + rng() * 0.06;
      const cx = bx + sx / 2, cz = bz + sz / 2;
      B.box(cx, 0, cz, 0, sx, h, sz, tone, tone, tone * 1.15, 0, 1 + rng() * 0.99);
      const n = NEON[Math.floor(rng() * NEON.length)];
      B.box(cx, h, cz, 0, sx + 0.4, 0.5, sz + 0.4, n[0], n[1], n[2], 3);
      B.box(cx, 0.0, cz, 0, sx + 0.3, 0.35, sz + 0.3, n[0], n[1], n[2], 2.2);
      if (rng() < 0.45) {
        const n2 = NEON[Math.floor(rng() * NEON.length)], side = rng() < 0.5 ? -1 : 1;
        const sh = 6 + rng() * Math.min(14, h - 8);
        B.box(cx + side * (sx / 2 + 0.25), 4 + rng() * (h - sh - 4), cz, 0, 0.4, sh, 1.6, n2[0], n2[1], n2[2], 4, 3);
      }
      if (h > 30 && rng() < 0.5) B.box(cx, h, cz, 0, 0.5, 8, 0.5, 1, 0.1, 0.1, 5, 3);
      addCollider({ x0: bx, z0: bz, x1: bx + sx, z1: bz + sz, h });
    }
  }
  for (let i = 0; i <= GRID; i++) for (let j = 0; j <= GRID; j++) {
    const x = i * CELL + 1.2, z = j * CELL + 1.2;
    const warm = (i + j) % 2 === 0;
    const c = warm ? [1, 0.6, 0.25] : [0.3, 0.75, 1];
    B.box(x, 0, z, 0, 0.35, 8, 0.35, 0.12, 0.12, 0.14);
    B.box(x, 8, z, 0, 1.4, 0.4, 1.4, c[0], c[1], c[2], 6);
    streetLights.push({ x: roadCenter(i), y: 7, z: roadCenter(j), r: 30, c, i: 1.5 });
  }
  const wallH = 7, t = 1.5;
  B.box(W / 2, 0, -t / 2, 0, W + 2 * t, wallH, t, 0.1, 0.1, 0.12, 0, 2);
  B.box(-t / 2, 0, W / 2, 0, t, wallH, W, 0.1, 0.1, 0.12, 0, 2);
  B.box(W + t / 2, 0, W / 2, 0, t, wallH, W, 0.1, 0.1, 0.12, 0, 2);
  B.box(GATE.x0 / 2, 0, W + t / 2, 0, GATE.x0 + t, wallH, t, 0.1, 0.1, 0.12, 0, 2);
  B.box((GATE.x1 + W) / 2, 0, W + t / 2, 0, W - GATE.x1 + t, wallH, t, 0.1, 0.1, 0.12, 0, 2);
  for (const x of [GATE.x0 - 1, GATE.x1 + 1]) B.box(x, 0, W + t / 2, 0, 2, 12, 2.4, 0.15, 0.15, 0.18);
  B.box((GATE.x0 + GATE.x1) / 2, 12, W + t / 2, 0, ROAD + 4, 1.4, 2.4, 1, 0.5, 0.1, 3);
  for (const [i, j] of SPECIAL.relays) addCollider({ x0: blockCenter(i) - 1.2, z0: blockCenter(j) - 1.2, x1: blockCenter(i) + 1.2, z1: blockCenter(j) + 1.2, h: 30 });
  const [pi, pj] = SPECIAL.plaza;
  B.box(blockCenter(pi), 0, blockCenter(pj), 0, 12, 0.25, 12, 0.1, 1, 0.45, 2.5);
  B.box(blockCenter(pi), 0, blockCenter(pj), 0, 9, 0.3, 9, 0.02, 0.05, 0.04);
  for (const [i, j] of SPECIAL.arena) B.box(blockCenter(i), 0, blockCenter(j), 0, CELL - ROAD - 2, 0.12, CELL - ROAD - 2, 0.06, 0.04, 0.08);
}

const arenaWalls = [
  { x0: ARENA.x0 - 1, z0: ARENA.z0 - 1, x1: ARENA.x1 + 1, z1: ARENA.z0, h: 4 },
  { x0: ARENA.x0 - 1, z0: ARENA.z1, x1: ARENA.x1 + 1, z1: ARENA.z1 + 1, h: 4 },
  { x0: ARENA.x0 - 1, z0: ARENA.z0, x1: ARENA.x0, z1: ARENA.z1, h: 4 },
  { x0: ARENA.x1, z0: ARENA.z0, x1: ARENA.x1 + 1, z1: ARENA.z1, h: 4 }
].map(w => ({ ...w, active: true, kind: "arena", lift: 1 }));
const gateWall = { x0: GATE.x0, z0: W - 0.5, x1: GATE.x1, z1: W + 2, h: 11, active: true, kind: "gate", lift: 1 };
dynamicWalls.push(...arenaWalls, gateWall);

function blockedAt(x, z, y = 1) {
  if (x < 0 || z < 0 || x > W || (z > W && !(x > GATE.x0 && x < GATE.x1 && !gateWall.active))) return true;
  const list = cellCols[Math.floor(x / CELL)]?.[Math.floor(z / CELL)];
  if (list) for (const b of list) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y < b.h) return true;
  for (const b of dynamicWalls) if (b.active && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y < b.h) return true;
  return false;
}
function lineOfSight(a, b) {
  const d = dist(a, b), steps = Math.ceil(d / 3);
  for (let k = 1; k < steps; k++) { const t = k / steps; if (blockedAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 1.5)) return false; }
  return true;
}
function resolveBox(e, b, r) {
  const cx = clamp(e.x, b.x0, b.x1), cz = clamp(e.z, b.z0, b.z1);
  const dx = e.x - cx, dz = e.z - cz, d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return 0;
  let d = Math.sqrt(d2), nx, nz;
  if (d < 1e-4) {
    const pl = e.x - b.x0, pr = b.x1 - e.x, pb = e.z - b.z0, pt = b.z1 - e.z, m = Math.min(pl, pr, pb, pt);
    if (m === pl) { nx = -1; nz = 0; d = -pl; } else if (m === pr) { nx = 1; nz = 0; d = -pr; } else if (m === pb) { nx = 0; nz = -1; d = -pb; } else { nx = 0; nz = 1; d = -pt; }
  } else { nx = dx / d; nz = dz / d; }
  e.x += nx * (r - d); e.z += nz * (r - d);
  const vn = e.vx * nx + e.vz * nz;
  if (vn < 0) { e.vx -= 1.5 * vn * nx; e.vz -= 1.5 * vn * nz; return -vn; }
  return 0;
}
function collide(e) {
  const r = e.radius;
  let impact = 0;
  const ci = Math.floor(e.x / CELL), cj = Math.floor(e.z / CELL);
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    const list = cellCols[ci + di]?.[cj + dj];
    if (list) for (const b of list) impact = Math.max(impact, resolveBox(e, b, r));
  }
  for (const b of dynamicWalls) if (b.active) impact = Math.max(impact, resolveBox(e, b, r));
  const inGate = !gateWall.active && e.x > GATE.x0 + r && e.x < GATE.x1 - r;
  const maxZ = inGate ? W + 40 : W - r;
  if (e.x < r) { impact = Math.max(impact, -e.vx); e.x = r; e.vx = Math.abs(e.vx) * 0.5; }
  if (e.x > W - r) { impact = Math.max(impact, e.vx); e.x = W - r; e.vx = -Math.abs(e.vx) * 0.5; }
  if (e.z < r) { impact = Math.max(impact, -e.vz); e.z = r; e.vz = Math.abs(e.vz) * 0.5; }
  if (e.z > maxZ) { impact = Math.max(impact, e.vz); e.z = maxZ; e.vz = -Math.abs(e.vz) * 0.5; }
  return impact;
}

// ---------- Audio ----------
class Sfx {
  constructor() { this.ctx = null; this.muted = false; }
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0.45; this.master.connect(ctx.destination);
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.eng = ctx.createOscillator(); this.eng.type = "sawtooth"; this.eng.frequency.value = 40;
    this.engF = ctx.createBiquadFilter(); this.engF.type = "lowpass"; this.engF.frequency.value = 400;
    this.engG = ctx.createGain(); this.engG.gain.value = 0;
    this.eng.connect(this.engF).connect(this.engG).connect(this.master); this.eng.start();
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.45; }
  burst(dur, freq, type, vol, q = 1) {
    if (!this.ctx || vol <= 0.01) return;
    const c = this.ctx, t = c.currentTime, src = c.createBufferSource(); src.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (type === "lowpass") f.frequency.exponentialRampToValueAtTime(60, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master); src.start(t); src.stop(t + dur + 0.05);
  }
  tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || vol <= 0.01) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  shot(v) { this.burst(0.07, 2200, "bandpass", 0.35 * v, 2); }
  missile(v) { this.tone(180, 0.35, "sawtooth", 0.18 * v, 700); this.burst(0.3, 900, "bandpass", 0.2 * v); }
  boom(v) { this.burst(0.9, 900, "lowpass", 0.9 * v); this.tone(70, 0.6, "sine", 0.6 * v, 30); }
  hit(v) { this.burst(0.05, 4000, "highpass", 0.25 * v); }
  pickup() { this.tone(660, 0.12, "triangle", 0.3); setTimeout(() => this.tone(990, 0.18, "triangle", 0.3), 90); }
  alert() { this.tone(880, 0.1, "square", 0.12); setTimeout(() => this.tone(660, 0.12, "square", 0.12), 130); }
  engine(speed, throttle) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.eng.frequency.setTargetAtTime(38 + Math.abs(speed) * 2.6 + throttle * 12, t, 0.08);
    this.engF.frequency.setTargetAtTime(300 + Math.abs(speed) * 25, t, 0.1);
    this.engG.gain.setTargetAtTime(paused || !running ? 0 : 0.06 + Math.abs(throttle) * 0.05, t, 0.1);
  }
}
const sfx = new Sfx();

// ---------- Input ----------
const keys = new Set();
const pressed = new Set();
addEventListener("keydown", e => {
  const formControl = e.target instanceof Element && e.target.matches("input, select, textarea");
  if (!formControl && ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
  if (!keys.has(e.code)) pressed.add(e.code);
  keys.add(e.code);
});
addEventListener("keyup", e => keys.delete(e.code));
addEventListener("blur", () => keys.clear());
let padPrev = [];
let padName = "";
function readInput() {
  const k = c => keys.has(c);
  const ctl = {
    throttle: (k("KeyW") || k("ArrowUp") ? 1 : 0) - (k("KeyS") || k("ArrowDown") ? 1 : 0),
    steer: (k("KeyD") || k("ArrowRight") ? 1 : 0) - (k("KeyA") || k("ArrowLeft") ? 1 : 0),
    fire: k("Space") || k("KeyJ"), missile: pressed.has("KeyF") || pressed.has("KeyK"),
    handbrake: k("KeyE") || k("KeyL"), boost: k("ShiftLeft") || k("ShiftRight"),
    camera: pressed.has("KeyV"), pause: pressed.has("Escape") || pressed.has("KeyP"),
    mute: pressed.has("KeyM"), perf: pressed.has("F2"), confirm: pressed.has("Enter"), photo: pressed.has("KeyC"),
    nav: {}
  };
  const te = consumeTouchEdges();
  ctl.throttle = clamp(ctl.throttle + touch.throttle, -1, 1);
  ctl.steer = clamp(ctl.steer + touch.steer, -1, 1);
  ctl.fire ||= touch.fire; ctl.boost ||= touch.boost; ctl.handbrake ||= touch.handbrake;
  ctl.missile ||= te.missile; ctl.pause ||= te.pause; ctl.camera ||= te.camera;
  const p = firstPad();
  if (p && !padName) { toast(isXbox(p.id) ? "XBOX CONTROLLER CONNECTED" : "CONTROLLER CONNECTED"); rumble(0.4, 0.4, 150); }
  if (!p && padName) toast("CONTROLLER DISCONNECTED");
  padName = p ? p.id : "";
  document.body.classList.toggle("pad", !!p);
  if (p) {
    const b = i => p.buttons[i]?.value || 0, on = i => !!p.buttons[i]?.pressed, edge = i => on(i) && !padPrev[i];
    const ax = Math.abs(p.axes[0]) > 0.15 ? p.axes[0] : 0, ay = Math.abs(p.axes[1]) > 0.5 ? p.axes[1] : 0;
    ctl.steer = clamp(ctl.steer + ax + b(15) - b(14), -1, 1);
    ctl.throttle = clamp(ctl.throttle + b(7) - b(6), -1, 1);
    ctl.fire ||= b(0) > 0.5; ctl.missile ||= edge(1); ctl.handbrake ||= b(2) > 0.5;
    ctl.boost ||= b(5) > 0.5 || b(4) > 0.5; ctl.camera ||= edge(3); ctl.pause ||= edge(9); ctl.photo ||= edge(8);
    ctl.nav = {
      up: edge(12) || (ay < 0 && !padPrev.ay), down: edge(13) || (ay > 0 && !padPrev.ay), left: edge(14), right: edge(15),
      upHeld: on(12) || ay < 0, downHeld: on(13) || ay > 0, leftHeld: on(14) || p.axes[0] < -0.5, rightHeld: on(15) || p.axes[0] > 0.5,
      a: edge(0), b: edge(1)
    };
    padPrev = p.buttons.map(x => x.pressed);
    padPrev.ay = ay !== 0;
  } else padPrev = [];
  pressed.clear();
  return ctl;
}

// ---------- Entities ----------
const cars = [], bullets = [], missiles = [], particles = [], pickups = [], flashes = [];
let player;
const ARCHETYPES = {
  player: { hp: 220, speedMax: 40, accel: 26, radius: 2.3, scale: 1, color: [1, 0.2, 0.15] },
  grunt: { hp: 60, speedMax: 31, accel: 20, radius: 2.3, scale: 1, color: [1, 0.08, 0.08], dmg: 2, rate: 0.2, spread: 0.07 },
  rival: { hp: 240, speedMax: 37, accel: 24, radius: 2.4, scale: 1.1, color: [0.1, 0.9, 1], dmg: 3, rate: 0.14, spread: 0.05 },
  boss: { hp: 1500, speedMax: 27, accel: 18, radius: 4.4, scale: 1.9, color: [1, 0.2, 0.9], dmg: 4, rate: 0.12, spread: 0.04 }
};
function spawnCar(kind, x, z, yaw = 0, extra = {}) {
  const a = ARCHETYPES[kind];
  const e = {
    kind, x, z, yaw, vx: 0, vz: 0, fwd: 0, hp: a.hp, maxHp: a.hp, speedMax: a.speedMax, accel: a.accel, radius: a.radius,
    scale: a.scale, color: a.color, team: kind === "player" ? 0 : 1, fireCd: 0, missileCd: 2 + rng() * 3, nitro: 1,
    missiles: kind === "player" ? 6 : 99, alive: true, flash: 0, tag: null, name: "", detected: false,
    ai: { stuck: 0, reverse: 0, side: rng() < 0.5 ? -1 : 1, phase: 1, spawned: false }, ...extra
  };
  cars.push(e);
  return e;
}
function enemies() { return cars.filter(c => c.alive && c.team === 1); }

function updateCar(e, ctl, dt) {
  let fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), rx = -Math.cos(e.yaw), rz = Math.sin(e.yaw);
  let fwd = e.vx * fx + e.vz * fz, lat = e.vx * rx + e.vz * rz;
  const boosting = ctl.boost && e.nitro > 0.02 && ctl.throttle > 0;
  const maxF = e.speedMax * (boosting ? 1.45 : 1);
  const accel = e.accel * (boosting ? 1.9 : 1);
  if (ctl.throttle > 0) fwd += accel * ctl.throttle * dt * (fwd < 0 ? 2.5 : 1);
  else if (ctl.throttle < 0) {
    if (fwd > 0.5) fwd -= e.accel * 2.4 * -ctl.throttle * dt;
    else fwd = Math.max(fwd - e.accel * 0.7 * -ctl.throttle * dt, -e.speedMax * 0.4);
  } else fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), 5 * dt);
  fwd *= Math.exp(-0.25 * dt);
  if (fwd > maxF) fwd -= (fwd - maxF) * Math.min(1, 3 * dt);
  lat *= Math.exp(-(ctl.handbrake ? 1.1 : 9) * dt);
  if (ctl.handbrake) fwd *= Math.exp(-0.9 * dt);
  const auth = clamp(fwd / 9, -1, 1);
  const turn = 2.3 * (1 - 0.35 * clamp(Math.abs(fwd) / e.speedMax, 0, 1)) * (ctl.handbrake ? 1.55 : 1);
  e.yaw = wrap(e.yaw - ctl.steer * turn * auth * dt);
  fx = Math.sin(e.yaw); fz = Math.cos(e.yaw); rx = -Math.cos(e.yaw); rz = Math.sin(e.yaw);
  e.vx = fx * fwd + rx * lat; e.vz = fz * fwd + rz * lat;
  e.x += e.vx * dt; e.z += e.vz * dt;
  e.fwd = fwd; e.drift = Math.abs(lat);
  e.nitro = boosting ? Math.max(0, e.nitro - 0.33 * dt) : Math.min(1, e.nitro + 0.07 * dt);
  e.boosting = boosting;
  const impact = collide(e);
  if (impact > 14) {
    damage(e, (impact - 14) * 0.9, null);
    sparks(e.x + fx * e.radius, 1, e.z + fz * e.radius, 8, [1, 0.7, 0.3]);
    if (e === player) { shake = Math.min(1.5, shake + impact * 0.03); sfx.hit(1); }
  }
  if (boosting && rng() < 0.7) particles.push({ x: e.x - fx * 2.6 * e.scale, y: 0.6, z: e.z - fz * 2.6 * e.scale, vx: -fx * 8 + (rng() - 0.5) * 3, vy: rng() * 2, vz: -fz * 8 + (rng() - 0.5) * 3, life: 0.35, max: 0.35, size: 0.5, c: [0.3, 0.6, 1], e: 6, g: 0 });
  if (e.drift > 7 && rng() < 0.5) particles.push({ x: e.x - fx * 1.5, y: 0.2, z: e.z - fz * 1.5, vx: (rng() - 0.5) * 2, vy: 1.5, vz: (rng() - 0.5) * 2, life: 0.8, max: 0.8, size: 0.9, c: [0.25, 0.25, 0.3], e: 0, g: -1 });
  e.fireCd -= dt; e.missileCd -= dt; e.flash = Math.max(0, e.flash - dt * 5);
  if (ctl.fire && e.fireCd <= 0) fireGun(e);
  if (ctl.missile && e.missileCd <= 0 && e.missiles > 0) fireMissile(e);
}

function fireGun(e) {
  const a = ARCHETYPES[e.kind];
  const shots = e.kind === "boss" ? 3 : 1;
  for (let s = 0; s < shots; s++) {
    const spread = (e.team === 0 ? 0.015 : a.spread) * (rng() - 0.5) * 2 + (shots > 1 ? (s - 1) * 0.12 : 0);
    const yaw = e.yaw + spread, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const side = e.team === 0 ? (e.gunSide = -(e.gunSide || 1)) * 0.6 : 0;
    bullets.push({ x: e.x + fx * 3 * e.scale - Math.cos(e.yaw) * side, y: 1.4 * e.scale, z: e.z + fz * 3 * e.scale + Math.sin(e.yaw) * side,
      vx: fx * 150 + e.vx, vz: fz * 150 + e.vz, yaw, life: 0.75, team: e.team, dmg: e.team === 0 ? 6 : a.dmg });
  }
  e.fireCd = e.team === 0 ? 1 / 11 : a.rate * (e.ai.phase === 2 ? 0.7 : 1);
  const v = e === player ? 0.6 : clamp(1 - dist(e, player) / 140, 0, 1) * 0.5;
  sfx.shot(v);
  if (e === player) flashes.push({ x: e.x + Math.sin(e.yaw) * 4, y: 1.6, z: e.z + Math.cos(e.yaw) * 4, r: 14, c: [1, 0.8, 0.4], i: 1.2, life: 0.05 });
}

function fireMissile(e, target) {
  if (!target) {
    let best = null, bestScore = Infinity;
    for (const c of cars) {
      if (!c.alive || c.team === e.team) continue;
      const d = dist(e, c), ang = Math.abs(wrap(Math.atan2(c.x - e.x, c.z - e.z) - e.yaw));
      if (d < 160 && ang < 0.9) { const s = d * (1 + ang * 2); if (s < bestScore) { bestScore = s; best = c; } }
    }
    target = best;
  }
  const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
  missiles.push({ x: e.x + fx * 3 * e.scale, y: 1.8 * e.scale, z: e.z + fz * 3 * e.scale, yaw: e.yaw, speed: Math.max(70, e.fwd + 45), target, life: 4, team: e.team, dmg: e.team === 0 ? 55 : 30 });
  if (e.team === 0) e.missiles--;
  e.missileCd = e.team === 0 ? 0.45 : (e.kind === "boss" ? 0.35 : 5 + rng() * 3);
  if (e.ai?.reload) { e.missileCd = e.ai.reload; e.ai.reload = 0; }
  sfx.missile(e === player ? 1 : clamp(1 - dist(e, player) / 140, 0, 1));
}

function sparks(x, y, z, n, c, speed = 10) {
  for (let k = 0; k < n; k++) particles.push({ x, y, z, vx: (rng() - 0.5) * speed, vy: rng() * speed * 0.8, vz: (rng() - 0.5) * speed, life: 0.3 + rng() * 0.3, max: 0.6, size: 0.25, c, e: 6, g: 20 });
}

function explode(x, z, radius, dmg, team, big = false) {
  for (let k = 0; k < (big ? 70 : 30); k++) {
    const hot = rng() < 0.6;
    particles.push({ x, y: 1 + rng() * 2, z, vx: (rng() - 0.5) * (big ? 34 : 22), vy: 4 + rng() * (big ? 22 : 14), vz: (rng() - 0.5) * (big ? 34 : 22),
      life: 0.6 + rng() * (big ? 1.4 : 0.7), max: 2, size: hot ? 0.5 + rng() * 0.8 : 0.4 + rng() * 0.6,
      c: hot ? [1, 0.35 + rng() * 0.4, 0.1] : [0.15, 0.15, 0.17], e: hot ? 5 : 0, g: hot ? 6 : 22 });
  }
  flashes.push({ x, y: 3, z, r: big ? 60 : 32, c: [1, 0.5, 0.2], i: big ? 5 : 3, life: big ? 0.7 : 0.4, max: big ? 0.7 : 0.4 });
  const v = clamp(1 - Math.hypot(player.x - x, player.z - z) / 160, 0, 1);
  sfx.boom(v * (big ? 1 : 0.7));
  shake = Math.min(2, shake + v * (big ? 1.4 : 0.6));
  if (v > 0.2) rumble(v * (big ? 1 : 0.6), v * 0.5, big ? 320 : 180);
  if (dmg > 0) for (const c of cars) {
    if (!c.alive || c.team === team) continue;
    const d = Math.hypot(c.x - x, c.z - z);
    if (d < radius + c.radius) damage(c, dmg * (1 - 0.6 * d / (radius + c.radius)), team);
  }
}

function damage(e, amt, fromTeam) {
  if (!e.alive || amt <= 0) return;
  e.hp -= amt; e.flash = 1;
  if (e === player) { damageFlash = Math.min(0.6, damageFlash + amt / 60); rumble(Math.min(1, amt / 30), Math.min(1, amt / 15), 90); }
  if (e.hp <= 0) {
    e.hp = 0; e.alive = false;
    explode(e.x, e.z, 0, 0, -1, true);
    if (e === player) { onWrecked(); return; }
    stats.kills++;
    if (e.kind === "grunt" && rng() < 0.4) pickups.push({ x: e.x, z: e.z, type: rng() < 0.55 ? "health" : "ammo", t: 0 });
    mission?.onKill?.(e);
  }
}

// ---------- AI ----------
function think(e, dt) {
  const p = player, ctl = { throttle: 1, steer: 0, fire: false, missile: false, handbrake: false, boost: false };
  const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz);
  let tx = p.x, tz = p.z;
  if ((e.kind === "rival" || e.kind === "boss") && d < 40) { tx += -dz / d * 22 * e.ai.side; tz += dx / d * 22 * e.ai.side; }
  if (e.kind === "boss" && e.ai.charge > 0) { tx = p.x; tz = p.z; }
  const want = Math.atan2(tx - e.x, tz - e.z);
  const diff = wrap(want - e.yaw);
  ctl.steer = clamp(-diff * 2.2, -1, 1);
  const look = 10 + Math.abs(e.fwd) * 0.35;
  const probe = a => blockedAt(e.x + Math.sin(e.yaw + a) * look, e.z + Math.cos(e.yaw + a) * look, 1);
  if (probe(0.45)) ctl.steer += 1;
  if (probe(-0.45)) ctl.steer -= 1;
  if (probe(0)) { ctl.steer += e.ai.side * 0.8; ctl.throttle = 0.5; }
  ctl.steer = clamp(ctl.steer, -1, 1);
  if (d < 14 && e.kind !== "boss") ctl.throttle = 0.4;
  if (e.ai.reverse > 0) { e.ai.reverse -= dt; ctl.throttle = -1; ctl.steer = -ctl.steer; }
  else if (Math.abs(e.fwd) < 2.5) { e.ai.stuck += dt; if (e.ai.stuck > 1.1) { e.ai.reverse = 0.9; e.ai.stuck = 0; e.ai.side *= -1; } }
  else e.ai.stuck = 0;
  const aim = Math.abs(wrap(Math.atan2(dx, dz) - e.yaw));
  const los = d < 90 && lineOfSight(e, p);
  e.detected = d < DETECT_RADIUS && (los || d < 30);
  if (los && aim < (e.kind === "boss" ? 0.4 : 0.14) && d < 80) ctl.fire = true;
  if (los && e.missileCd <= 0 && d < 110 && aim < 0.8) {
    if (e.kind === "rival") ctl.missile = true;
    if (e.kind === "boss") { e.ai.volley = (e.ai.volley || 0) + 1; ctl.missile = true; if (e.ai.volley >= 3) { e.ai.volley = 0; e.ai.reload = e.ai.phase === 2 ? 4 : 6; } }
  }
  if (e.kind === "boss") {
    if (e.ai.phase === 1 && e.hp < e.maxHp * 0.5) {
      e.ai.phase = 2; e.speedMax = 33; toast("THE KING IS ENRAGED"); sfx.alert();
      for (const s of [-1, 1]) mission.track(spawnCar("grunt", clamp(e.x + s * 25, ARENA.x0 + 5, ARENA.x1 - 5), clamp(e.z + 20, ARENA.z0 + 5, ARENA.z1 - 5), e.yaw));
    }
    e.ai.chargeCd = (e.ai.chargeCd ?? 8) - dt;
    if (e.ai.chargeCd <= 0) { e.ai.charge = 2.2; e.ai.chargeCd = e.ai.phase === 2 ? 6 : 9; }
    if (e.ai.charge > 0) { e.ai.charge -= dt; ctl.boost = true; e.nitro = 1; }
  }
  return ctl;
}

// ---------- Missions ----------
const RIVALS = [
  { id: "rival_kade_static_morrow", name: "KADE \"STATIC\" MORROW", color: [0.1, 0.9, 1] },
  { id: "rival_juno_vex", name: "JUNO VEX", color: [1, 0.85, 0.1] }
];
let save = loadSave();
let mission = null, missionIndex = 0, missionGen = 0;
function loadSave() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && Array.isArray(s.completed)) return s; } catch { /* ignore corrupt save */ }
  return { district: "Neon Ruins", mission: 1, completed: [], rivalsDefeated: [], bossKeys: [], unlockedDistricts: ["Neon Ruins"], chapterComplete: false };
}
function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* storage unavailable */ } }

function baseMission(def) {
  return Object.assign({ tracked: [], phase: 0, track(c) { this.tracked.push(c); return c; }, aliveTracked() { return this.tracked.filter(c => c.alive); } }, def);
}
function ringSpawn(kind, n, cx, cz, r, extra) {
  const out = [];
  for (let k = 0; k < n; k++) {
    let x, z, tries = 0;
    do { const a = rng() * Math.PI * 2; x = clamp(cx + Math.cos(a) * r, 8, W - 8); z = clamp(cz + Math.sin(a) * r, 8, W - 8); tries++; }
    while ((blockedAt(x, z) || blockedAt(x + 3, z) || blockedAt(x - 3, z) || blockedAt(x, z + 3) || blockedAt(x, z - 3)) && tries < 60);
    if (tries >= 60) { const i = Math.round((x - ROAD / 2) / CELL), j = Math.round((z - ROAD / 2) / CELL); x = roadCenter(clamp(i, 0, GRID)); z = roadCenter(clamp(j, 0, GRID)); }
    out.push(spawnCar(kind, x, z, Math.atan2(cx - x, cz - z), extra));
  }
  return out;
}

const MISSIONS = [
  () => baseMission({
    id: "M01", title: "Welcome to the Wreckage", distance: 0,
    start() { this.phase = 0; this.distance = 0; toast("W/S DRIVE · A/D STEER · SPACE FIRE · F MISSILE · SHIFT NITRO · E HANDBRAKE", 6); },
    objective() { return this.phase === 0 ? `Learn the controls: drive ${Math.max(0, 180 - this.distance | 0)} m` : `Survive the ambush: destroy hostiles (${this.tracked.length - this.aliveTracked().length}/${this.tracked.length})`; },
    target() { return this.phase === 1 ? this.aliveTracked()[0] : null; },
    update(dt) {
      if (this.phase === 0) {
        this.distance += Math.abs(player.fwd) * dt;
        if (this.distance >= 180) { this.phase = 1; ringSpawn("grunt", 4, player.x, player.z, 75).forEach(c => this.track(c)); toast("AMBUSH! HOSTILES INBOUND"); sfx.alert(); }
      } else if (!this.aliveTracked().length) return true;
    }
  }),
  () => baseMission({
    id: "M02", title: "Signal in the Static",
    start() { this.relays = SPECIAL.relays.map(([i, j]) => ({ x: blockCenter(i), z: blockCenter(j), on: false })); this.next = 0; },
    objective() { return `Track the signal: activate relay ${Math.min(this.next + 1, 3)}/3`; },
    target() { return this.relays[this.next]; },
    update() {
      const r = this.relays[this.next];
      if (r && dist(player, r) < 8) {
        r.on = true; this.next++; sfx.pickup(); toast(`RELAY ${this.next}/3 ONLINE`);
        if (this.next < 3) ringSpawn("grunt", this.next + 1, player.x, player.z, 70).forEach(c => this.track(c));
      }
      return this.next >= 3;
    }
  }),
  () => baseMission({
    id: "M03", title: "The Alley Tax",
    start() {
      this.phase = 0; this.token = null;
      const cx = roadCenter(8), cz = roadCenter(4);
      RIVALS.forEach((r, k) => {
        if (save.rivalsDefeated.includes(r.id)) return;
        const c = spawnCar("rival", cx, cz + (k ? 20 : -20), Math.PI, { name: r.name, rivalId: r.id, color: r.color });
        this.track(c);
      });
      ringSpawn("grunt", 2, cx, cz, 35).forEach(c => this.track(c));
      toast("REQUIRED RIVALS: KADE \"STATIC\" MORROW & JUNO VEX", 4);
    },
    objective() {
      if (this.phase === 1) return "Recover the access token";
      const left = this.tracked.filter(c => c.rivalId && c.alive).length;
      return `Defeat the required rival crew (${2 - left}/2 rivals)`;
    },
    target() { return this.phase === 1 ? this.token : this.tracked.find(c => c.rivalId && c.alive); },
    onKill(e) {
      if (e.rivalId) {
        if (!save.rivalsDefeated.includes(e.rivalId)) save.rivalsDefeated.push(e.rivalId);
        writeSave(); toast(`RIVAL DEFEATED: ${e.name}`);
        if (!this.tracked.some(c => c.rivalId && c.alive)) { this.phase = 1; this.token = { x: e.x, z: e.z, type: "token", t: 0 }; pickups.push(this.token); }
      }
    },
    update() { if (this.phase === 0 && RIVALS.every(r => save.rivalsDefeated.includes(r.id)) && !this.token) { this.phase = 1; this.token = { x: player.x, z: player.z, type: "token", t: 0 }; pickups.push(this.token); } return this.phase === 1 && this.token.taken; }
  }),
  () => baseMission({
    id: "M04", title: "No Safe Exit",
    start() {
      const [i, j] = SPECIAL.depot, cx = blockCenter(i), cz = blockCenter(j);
      this.crates = [[-9, -9], [9, -6], [0, 10]].map(([ox, oz]) => { const c = { x: cx + ox, z: cz + oz, type: "crate", t: 0 }; pickups.push(c); return c; });
      this.terminal = { x: (ARENA.x0 + ARENA.x1) / 2, z: ARENA.z0 - ROAD / 2 };
      this.phase = 0; this.ambushed = false;
    },
    objective() {
      const got = this.crates.filter(c => c.taken).length;
      return this.phase === 0 ? `Collect supplies from the depot (${got}/3)` : "Open the service gate at the arena terminal";
    },
    target() { return this.phase === 0 ? this.crates.find(c => !c.taken) : this.terminal; },
    update() {
      const got = this.crates.filter(c => c.taken).length;
      if (got >= 1 && !this.ambushed) { this.ambushed = true; ringSpawn("grunt", 3, player.x, player.z, 60).forEach(c => this.track(c)); toast("HOSTILES CLOSING ON THE DEPOT"); sfx.alert(); }
      if (this.phase === 0 && got === 3) { this.phase = 1; toast("SUPPLIES SECURED"); }
      if (this.phase === 1 && dist(player, this.terminal) < 7) { arenaWalls.forEach(w => (w.opening = true)); toast("SERVICE GATE OPEN — THE KING AWAITS"); sfx.pickup(); return true; }
    }
  }),
  () => baseMission({
    id: "M05", title: "King of Neon",
    start() {
      arenaWalls.forEach(w => { w.opening = true; });
      const ready = ["M01", "M02", "M03", "M04"].every(id => save.completed.includes(id)) && RIVALS.every(r => save.rivalsDefeated.includes(r.id));
      this.ready = ready;
      if (!ready) toast("BOSS LOCKED: COMPLETE CHAPTER MISSIONS AND REQUIRED RIVALS", 4);
      this.boss = null; this.phase = 0;
      if (save.bossKeys.includes("Key of Neon")) { this.phase = 2; gateWall.opening = true; }
      this.arenaCenter = { x: (ARENA.x0 + ARENA.x1) / 2, z: (ARENA.z0 + ARENA.z1) / 2 };
    },
    objective() {
      if (this.phase === 0) return this.ready ? "Enter the arena" : "Boss locked: complete M01–M04 and defeat both required rivals";
      if (this.phase === 1) return "Defeat the King of Neon";
      return "Key of Neon acquired — drive through the Foundry Gate";
    },
    target() { return this.phase === 0 ? this.arenaCenter : this.phase === 1 ? this.boss : { x: (GATE.x0 + GATE.x1) / 2, z: W + 4 }; },
    onKill(e) {
      if (e === this.boss) {
        this.phase = 2;
        if (!save.bossKeys.includes("Key of Neon")) save.bossKeys.push("Key of Neon");
        if (!save.unlockedDistricts.includes("The Foundry")) save.unlockedDistricts.push("The Foundry");
        writeSave();
        gateWall.opening = true;
        toast("KEY OF NEON ACQUIRED — THE FOUNDRY GATE IS OPENING", 5); sfx.pickup();
        for (const c of enemies()) damage(c, 9999, 0);
      }
    },
    update() {
      if (this.phase === 0 && this.ready && player.x > ARENA.x0 + 4 && player.x < ARENA.x1 - 4 && player.z > ARENA.z0 + 4 && player.z < ARENA.z1 - 4) {
        this.phase = 1;
        this.boss = this.track(spawnCar("boss", this.arenaCenter.x, ARENA.z1 - 12, Math.PI, { name: "THE KING OF NEON" }));
        toast("BOSS: THE KING OF NEON", 3); sfx.alert();
      }
      if (this.phase === 2 && player.z > W + 6) return true;
    }
  })
];

function startMission(idx, fromCheckpoint = false) {
  missionIndex = idx; missionGen++;
  for (const c of cars) if (c !== player) c.alive = false;
  cars.length = 0; bullets.length = 0; missiles.length = 0; pickups.length = 0;
  if (fromCheckpoint || !player) {
    const cp = checkpointFor(idx);
    player = spawnCar("player", cp.x, cp.z, cp.yaw);
  } else { cars.push(player); }
  player.missiles = Math.max(player.missiles, 6);
  for (const w of arenaWalls) { w.active = idx < 3 || (idx === 3 && !save.completed.includes("M04")); w.lift = w.active ? 1 : 0; w.opening = false; }
  if (idx === 4) arenaWalls.forEach(w => { w.active = false; w.lift = 0; });
  gateWall.active = true; gateWall.lift = 1; gateWall.opening = false;
  mission = MISSIONS[idx]();
  mission.start();
  save.mission = idx + 1; writeSave();
  $("#missionTitle").textContent = `${mission.id} · ${mission.title.toUpperCase()}`;
  toast(`${mission.id} — ${mission.title.toUpperCase()}`, 3);
  checkpoint = { x: player.x, z: player.z, yaw: player.yaw };
}
let checkpoint = null;
function checkpointFor(idx) {
  if (checkpoint && missionIndex === idx) return checkpoint;
  if (idx === 0) return { x: roadCenter(4), z: 30, yaw: 0 };
  if (idx === 4) return { x: (ARENA.x0 + ARENA.x1) / 2, z: ARENA.z0 - ROAD / 2, yaw: 0 };
  return { x: roadCenter(4), z: roadCenter(1), yaw: 0 };
}
function completeMission() {
  if (!save.completed.includes(mission.id)) save.completed.push(mission.id);
  writeSave();
  if (missionIndex + 1 < MISSIONS.length) {
    toast(`MISSION COMPLETE: ${mission.title.toUpperCase()}`, 3);
    const next = missionIndex + 1, gen = missionGen;
    setTimeout(() => { if (running && gen === missionGen) startMission(next); }, 2200);
    mission = { ...mission, update() { }, objective() { return "Mission complete"; }, target() { return null; } };
  } else {
    save.chapterComplete = true; writeSave();
    showResult(true);
  }
}
let wreckTimer = 0;
function onWrecked() { wreckTimer = 3; stats.wrecks++; $("#wrecked").hidden = false; }

// ---------- Rendering helpers ----------
const dyn = new Batch(9000);
function drawCar(e, t) {
  const s = e.scale, [r, g, b] = e.color, fl = e.flash;
  const body = [0.1 + r * 0.12 + fl, 0.1 + g * 0.12 + fl, 0.12 + b * 0.12 + fl];
  const L = (lx, ly, lz, sx, sy, sz, c, em = 0, pat = 0) => dyn.local(e.x, e.z, e.yaw, lx * s, ly * s, lz * s, sx * s, sy * s, sz * s, c[0], c[1], c[2], em, pat);
  L(0, 0.02, 0, 2.7, 0.1, 5, e.color, 3);
  L(0, 0.45, 0, 2.4, 0.85, 4.6, body);
  L(0, 1.3, -0.4, 1.9, 0.7, 2.2, [0.04, 0.05, 0.07]);
  L(0, 0.95, 0, 2.46, 0.14, 4.66, e.color, 2.5);
  const spin = t * e.fwd;
  for (const [wx, wz] of [[1.25, 1.5], [-1.25, 1.5], [1.25, -1.5], [-1.25, -1.5]]) L(wx, 0, wz, 0.55, 0.85, 0.95, [0.03, 0.03, 0.03]);
  L(0.75, 0.6, 2.31, 0.55, 0.22, 0.1, [1, 0.95, 0.85], 6);
  L(-0.75, 0.6, 2.31, 0.55, 0.22, 0.1, [1, 0.95, 0.85], 6);
  L(0.8, 0.65, -2.31, 0.6, 0.2, 0.1, [1, 0.05, 0.05], e.fwd < -1 ? 2 : 5);
  L(-0.8, 0.65, -2.31, 0.6, 0.2, 0.1, [1, 0.05, 0.05], e.fwd < -1 ? 2 : 5);
  L(0, 1.75, 0.5, 0.35, 0.3, 1.8, [0.2, 0.2, 0.22]);
  if (e.kind === "boss") {
    L(0, 2.0, -0.8, 2.2, 0.25, 0.25, e.color, 4);
    for (const sx of [-1.35, 1.35]) L(sx, 0.4, 0, 0.3, 1.0, 4.0, [0.2, 0.2, 0.22], 0, 2);
    L(0, 0.2, 2.6, 2.6, 0.9, 0.5, [0.25, 0.25, 0.28], 0, 2);
    L(0, 2.05, 0.8, 0.2, 0.4, 0.2, [1, 0.8, 0.2], 5 + Math.sin(t * 8) * 3);
  }
  if (e.kind === "rival") L(0, 2.1, -0.4, 0.15, 0.6, 0.15, e.color, 6, 3);
  void spin;
}

let camMode = 0, camEye = [0, 20, -20], camTarget = [0, 0, 0], camYaw = 0, shake = 0, damageFlash = 0;
const lightPos = new Float32Array(MAX_LIGHTS * 4), lightCol = new Float32Array(MAX_LIGHTS * 4);

function buildFrame(t, dt) {
  dyn.reset();
  for (const c of cars) if (c.alive) drawCar(c, t);
  for (const b of bullets) dyn.box(b.x, b.y - 0.08, b.z, b.yaw, 0.18, 0.18, 2.4, b.team === 0 ? 1 : 1, b.team === 0 ? 0.85 : 0.2, b.team === 0 ? 0.3 : 0.15, 8);
  for (const m of missiles) { dyn.box(m.x, m.y - 0.2, m.z, m.yaw, 0.45, 0.45, 1.8, 0.8, 0.8, 0.85); dyn.box(m.x - Math.sin(m.yaw) * 1.1, m.y - 0.15, m.z - Math.cos(m.yaw) * 1.1, m.yaw, 0.35, 0.35, 0.4, 1, 0.6, 0.2, 10); }
  for (const p of particles) { const k = p.life / p.max, sz = p.size * (0.4 + k); dyn.box(p.x, p.y, p.z, p.x * 3 + t * 4, sz, sz, sz, p.c[0], p.c[1], p.c[2], p.e * Math.min(1, k * 2)); }
  for (const p of pickups) {
    if (p.taken) continue;
    const bob = 1 + Math.sin(t * 3 + p.x) * 0.35, c = p.type === "health" ? [0.1, 1, 0.4] : p.type === "ammo" ? [1, 0.75, 0.1] : p.type === "token" ? [0.3, 0.8, 1] : [1, 0.4, 0.1];
    dyn.box(p.x, bob, p.z, t * 2, 1.6, 1.6, 1.6, c[0], c[1], c[2], p.type === "crate" ? 1.2 : 3, p.type === "crate" ? 2 : 0);
    dyn.box(p.x, 0.02, p.z, 0, 3, 0.05, 3, c[0], c[1], c[2], 2);
  }
  if (mission?.relays) for (const r of mission.relays) {
    const c = r.on ? [0.1, 1, 0.4] : [0.2, 0.6, 1];
    dyn.box(r.x, 0, r.z, 0, 2.4, 22, 2.4, 0.1, 0.1, 0.12, 0, 2);
    dyn.box(r.x, 22, r.z, t * 1.5, 3, 1.2, 3, c[0], c[1], c[2], r.on ? 6 : 2.5, 3);
  }
  for (const w of dynamicWalls) {
    if (w.lift <= 0.01) continue;
    const h = w.h * w.lift;
    const col = w.kind === "gate" ? [1, 0.45, 0.1] : [1, 0.1, 0.2];
    dyn.box((w.x0 + w.x1) / 2, 0, (w.z0 + w.z1) / 2, 0, w.x1 - w.x0, h, w.z1 - w.z0, col[0], col[1], col[2], 1.4, 2);
  }
  const tgt = mission?.target?.();
  if (tgt && running) {
    const pulse = 2 + Math.sin(t * 5) * 1.5;
    dyn.box(tgt.x, 0, tgt.z, 0, 0.6, 70, 0.6, 1, 0.85, 0.2, pulse);
    dyn.box(tgt.x, 0.03, tgt.z, t, 5, 0.06, 5, 1, 0.85, 0.2, pulse);
  }

  // lights
  let n = 0;
  const addLight = (x, y, z, r, c, i) => { if (n >= MAX_LIGHTS) return; lightPos.set([x, y, z, r], n * 4); lightCol.set([c[0], c[1], c[2], i], n * 4); n++; };
  const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
  if (player.alive) addLight(player.x + fx * 12, 3, player.z + fz * 12, 30, [1, 0.95, 0.85], 1.6);
  const dynLights = [];
  for (const f of flashes) dynLights.push([f.x, f.y, f.z, f.r, f.c, f.i * (f.max ? f.life / f.max : 1)]);
  for (const m of missiles) dynLights.push([m.x, m.y, m.z, 16, [1, 0.6, 0.2], 1.6]);
  for (const c of cars) if (c.alive && c !== player) dynLights.push([c.x, 1, c.z, 12, c.color, 1.2]);
  const byDist = (a, b) => Math.hypot(a[0] - player.x, a[2] - player.z) - Math.hypot(b[0] - player.x, b[2] - player.z);
  dynLights.sort(byDist);
  for (const l of dynLights.slice(0, 12)) addLight(...l);
  const sl = streetLights.map(l => [l.x, l.y, l.z, l.r, l.c, l.i]).sort((a, b) => Math.hypot(a[0] - camEye[0], a[2] - camEye[2]) - Math.hypot(b[0] - camEye[0], b[2] - camEye[2]));
  for (const l of sl) addLight(...l);

  const flash = damageFlash > 0 ? [0.8, 0.02, 0.02, damageFlash] : [0, 0, 0, 0];
  return { eye: camEye, target: camTarget, fov: camMode === 1 ? 0.95 : 1.05, dyn: dyn.data, dynCount: dyn.count, lightPos, lightCol, lightCount: n, time: t, fogColor: [0.025, 0.02, 0.05], fogDensity: 0.0042, flash };
}

function updateCamera(dt) {
  const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
  const sp = clamp(Math.abs(player.fwd) / 40, 0, 1.4);
  let eye, tgt;
  if (camMode === 0) { const back = 13 + sp * 4; eye = [player.x - fx * back, 6.5 + sp * 1.5, player.z - fz * back]; tgt = [player.x + fx * 8, 1.5, player.z + fz * 8]; }
  else { eye = [player.x - fx * 18, 55, player.z - fz * 18]; tgt = [player.x + fx * 6, 0, player.z + fz * 6]; }
  const k = 1 - Math.exp(-dt * (camMode === 0 ? 7 : 4));
  for (let i = 0; i < 3; i++) { camEye[i] += (eye[i] - camEye[i]) * k; camTarget[i] += (tgt[i] - camTarget[i]) * Math.min(1, k * 1.6); }
  // keep the chase camera out of buildings
  if (camMode === 0) for (let s = 0; s < 6 && blockedAt(camEye[0], camEye[2], camEye[1]); s++) { camEye[0] += (player.x - camEye[0]) * 0.3; camEye[2] += (player.z - camEye[2]) * 0.3; }
  shake = Math.max(0, shake - dt * 3);
  if (shake > 0) { camEye[0] += (rng() - 0.5) * shake; camEye[1] += (rng() - 0.5) * shake; camEye[2] += (rng() - 0.5) * shake; }
  camYaw = Math.atan2(camTarget[0] - camEye[0], camTarget[2] - camEye[2]);
}

// ---------- Simulation ----------
const stats = { kills: 0, wrecks: 0, time: 0 };
function step(dt, ctl) {
  stats.time += dt;
  if (wreckTimer > 0) {
    wreckTimer -= dt;
    if (wreckTimer <= 0) { $("#wrecked").hidden = true; startMission(missionIndex, true); }
  } else if (player.alive) updateCar(player, ctl, dt);
  for (const c of cars) if (c.alive && c !== player) updateCar(c, player.alive ? think(c, dt) : { throttle: 0.2, steer: 0 }, dt);
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j];
    if (!a.alive || !b.alive) continue;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = a.radius + b.radius;
    if (d < m && d > 0.001) {
      const nx = dx / d, nz = dz / d, push = (m - d) / 2;
      a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
      const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (rv < 0) {
        const wa = b.scale / (a.scale + b.scale), wb = a.scale / (a.scale + b.scale);
        a.vx += rv * nx * wa * 1.3; a.vz += rv * nz * wa * 1.3; b.vx -= rv * nx * wb * 1.3; b.vz -= rv * nz * wb * 1.3;
        if (-rv > 10 && a.team !== b.team) { damage(a, -rv * 0.6 * wa * 2, b.team); damage(b, -rv * 0.6 * wb * 2, a.team); sparks((a.x + b.x) / 2, 1, (a.z + b.z) / 2, 12, [1, 0.8, 0.3]); if (a === player || b === player) shake += 0.5; }
      }
    }
  }
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    let dead = false;
    for (let s = 0; s < 3 && !dead; s++) {
      b.x += b.vx * dt / 3; b.z += b.vz * dt / 3;
      if (blockedAt(b.x, b.z, b.y)) { sparks(b.x, b.y, b.z, 3, [1, 0.7, 0.3], 6); dead = true; break; }
      for (const c of cars) {
        if (!c.alive || c.team === b.team) continue;
        if (Math.hypot(c.x - b.x, c.z - b.z) < c.radius + 0.3) { damage(c, b.dmg, b.team); sparks(b.x, b.y, b.z, 3, [1, 0.9, 0.5], 6); if (c !== player) sfx.hit(0.3); dead = true; break; }
      }
    }
    b.life -= dt;
    if (dead || b.life <= 0) bullets.splice(i, 1);
  }
  for (let i = missiles.length - 1; i >= 0; i--) {
    const m = missiles[i];
    if (m.target?.alive) { const want = Math.atan2(m.target.x - m.x, m.target.z - m.z); m.yaw = wrap(m.yaw + clamp(wrap(want - m.yaw), -2.8 * dt, 2.8 * dt)); }
    m.speed = Math.min(m.speed + 40 * dt, 110);
    m.x += Math.sin(m.yaw) * m.speed * dt; m.z += Math.cos(m.yaw) * m.speed * dt;
    m.life -= dt;
    particles.push({ x: m.x - Math.sin(m.yaw) * 1.5, y: m.y, z: m.z - Math.cos(m.yaw) * 1.5, vx: (rng() - 0.5), vy: 1 + rng(), vz: (rng() - 0.5), life: 0.5, max: 0.5, size: 0.5, c: rng() < 0.4 ? [1, 0.5, 0.15] : [0.35, 0.35, 0.4], e: rng() < 0.4 ? 4 : 0, g: -2 });
    let hit = blockedAt(m.x, m.z, m.y) || m.life <= 0;
    for (const c of cars) if (c.alive && c.team !== m.team && Math.hypot(c.x - m.x, c.z - m.z) < c.radius + 1) hit = true;
    if (hit) { explode(m.x, m.z, 9, m.dmg, m.team); missiles.splice(i, 1); }
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < 0.05) { p.y = 0.05; p.vy *= -0.3; p.vx *= 0.7; p.vz *= 0.7; }
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
  if (particles.length > 2500) particles.splice(0, particles.length - 2500);
  for (let i = flashes.length - 1; i >= 0; i--) { flashes[i].life -= dt; if (flashes[i].life <= 0) flashes.splice(i, 1); }
  for (const p of pickups) {
    if (p.taken || !player.alive || dist(p, player) > 4) continue;
    if (p.type === "health") { if (player.hp >= player.maxHp) continue; player.hp = Math.min(player.maxHp, player.hp + 60); toast("+ARMOR"); }
    if (p.type === "ammo") { player.missiles += 3; toast("+3 MISSILES"); }
    if (p.type === "token") toast("ACCESS TOKEN RECOVERED");
    if (p.type === "crate") { player.missiles += 2; toast("SUPPLIES COLLECTED"); }
    p.taken = true; sfx.pickup();
  }
  for (let i = pickups.length - 1; i >= 0; i--) if (pickups[i].taken && pickups[i].type !== "crate" && pickups[i].type !== "token") pickups.splice(i, 1);
  const [pi, pj] = SPECIAL.plaza;
  if (player.alive && Math.abs(player.x - blockCenter(pi)) < 6 && Math.abs(player.z - blockCenter(pj)) < 6 && player.hp < player.maxHp) {
    player.hp = Math.min(player.maxHp, player.hp + 30 * dt); player.missiles = Math.max(player.missiles, 4); regenOn = true;
  } else regenOn = false;
  for (const w of dynamicWalls) if (w.opening) { w.lift = Math.max(0, w.lift - dt * 0.6); if (w.lift < 0.3) w.active = false; if (w.lift <= 0) w.opening = false; }
  damageFlash = Math.max(0, damageFlash - dt * 1.2);
  if (mission && player.alive && wreckTimer <= 0 && mission.update(dt)) completeMission();
}
let regenOn = false;

// ---------- HUD ----------
let toastTimer = 0;
function toast(msg, secs = 2.2) { const el = $("#toast"); el.textContent = msg; el.classList.add("show"); toastTimer = secs; }
const mm = $("#minimap"), mctx = mm.getContext("2d"), mmStatic = document.createElement("canvas");
const MM = 220, ms = MM / W;
const mmX = x => (W - x) * ms, mmY = z => (W - z) * ms;
function buildMinimap() {
  mmStatic.width = mmStatic.height = MM;
  const c = mmStatic.getContext("2d");
  c.fillStyle = "#07080c"; c.fillRect(0, 0, MM, MM);
  c.fillStyle = "#1b1f29";
  for (let i = 0; i <= GRID; i++) { c.fillRect(mmX(i * CELL + ROAD), 0, ROAD * ms, MM); c.fillRect(0, mmY(i * CELL + ROAD), MM, ROAD * ms); }
  c.fillStyle = "#2c2f3a";
  for (const col of cellCols) if (col) for (const list of col) if (list) for (const b of list) c.fillRect(mmX(b.x1), mmY(b.z1), (b.x1 - b.x0) * ms, (b.z1 - b.z0) * ms);
  c.fillStyle = "#1aff73"; const [pi, pj] = SPECIAL.plaza; c.fillRect(mmX(blockCenter(pi) + 5), mmY(blockCenter(pj) + 5), 10 * ms, 10 * ms);
}
function marker(x, z, color, shape, size = 4, yaw = 0) {
  const X = mmX(x), Y = mmY(z);
  mctx.fillStyle = color; mctx.beginPath();
  if (shape === "tri") { mctx.save(); mctx.translate(X, Y); mctx.rotate(yaw); mctx.moveTo(0, -size * 1.4); mctx.lineTo(size, size); mctx.lineTo(-size, size); mctx.closePath(); mctx.fill(); mctx.restore(); return; }
  if (shape === "diamond") { mctx.moveTo(X, Y - size); mctx.lineTo(X + size, Y); mctx.lineTo(X, Y + size); mctx.lineTo(X - size, Y); }
  else if (shape === "square") mctx.rect(X - size, Y - size, size * 2, size * 2);
  else mctx.arc(X, Y, size, 0, Math.PI * 2);
  mctx.fill();
}
function drawMinimap(t) {
  mctx.drawImage(mmStatic, 0, 0);
  for (const w of dynamicWalls) if (w.active) { mctx.fillStyle = w.kind === "gate" ? "#ff7a1a" : "#ff2244"; mctx.fillRect(mmX(w.x1), mmY(w.z1), Math.max(2, (w.x1 - w.x0) * ms), Math.max(2, (w.z1 - w.z0) * ms)); }
  for (const p of pickups) if (!p.taken) marker(p.x, p.z, p.type === "health" ? "#1aff73" : "#ffc21a", "square", 2.5);
  if (mission?.relays) for (const r of mission.relays) marker(r.x, r.z, r.on ? "#1aff73" : "#3cb4ff", "diamond", 4);
  for (const c of cars) if (c.alive && c.team === 1 && c.detected) marker(c.x, c.z, c.kind === "boss" ? "#ff33e6" : c.kind === "rival" ? "#ff9a1a" : "#ff2a2a", c.kind === "grunt" ? "circle" : "diamond", c.kind === "boss" ? 6 : c.kind === "rival" ? 4.5 : 3.2);
  const tgt = mission?.target?.();
  if (tgt) { mctx.strokeStyle = "#ffd84a"; mctx.lineWidth = 2; mctx.beginPath(); mctx.arc(mmX(tgt.x), mmY(tgt.z), 6 + Math.sin(t * 5) * 2, 0, Math.PI * 2); mctx.stroke(); }
  marker(player.x, player.z, "#ffffff", "tri", 4.5, -player.yaw);
}
let perfVisible = true;
function updateHud(t, dt) {
  $("#hpFill").style.width = `${player.hp / player.maxHp * 100}%`;
  $("#hpText").textContent = Math.ceil(player.hp);
  $("#nitroFill").style.width = `${player.nitro * 100}%`;
  $("#missileCount").textContent = player.missiles;
  $("#speed").textContent = Math.round(Math.abs(player.fwd) * 3.6);
  $("#missionObjective").textContent = mission?.objective?.() || "";
  $("#keys").textContent = save.bossKeys.length ? save.bossKeys.join(" · ") : "NONE";
  $("#regen").hidden = !regenOn;
  const tgt = mission?.target?.(), arrow = $("#objArrow");
  if (tgt && player.alive) {
    const rel = wrap(Math.atan2(tgt.x - player.x, tgt.z - player.z) - camYaw);
    arrow.hidden = false;
    arrow.querySelector("i").style.transform = `rotate(${-rel}rad)`;
    $("#objDist").textContent = `${Math.round(dist(player, tgt))} m`;
  } else arrow.hidden = true;
  const threats = cars.filter(c => c.alive && c.team === 1 && c.detected);
  const th = $("#threat");
  if (threats.length) {
    const near = threats.reduce((a, b) => dist(a, player) < dist(b, player) ? a : b);
    const rel = wrap(Math.atan2(near.x - player.x, near.z - player.z) - camYaw);
    const dir = Math.abs(rel) < 0.6 ? "AHEAD" : Math.abs(rel) > 2.5 ? "BEHIND" : rel > 0 ? "LEFT" : "RIGHT";
    th.hidden = false;
    th.textContent = `${near.kind === "boss" ? "BOSS ENGAGED" : "HOSTILE APPROACHING"} · ${dir} · ${Math.round(dist(near, player))} m`;
    if (!th.dataset.on) { sfx.alert(); th.dataset.on = "1"; }
  } else { th.hidden = true; delete th.dataset.on; }
  const boss = cars.find(c => c.kind === "boss" && c.alive);
  $("#bossBar").hidden = !boss;
  if (boss) $("#bossFill").style.width = `${boss.hp / boss.maxHp * 100}%`;
  const rival = cars.find(c => c.kind === "rival" && c.alive && dist(c, player) < 60);
  $("#rivalTag").hidden = !rival;
  if (rival) $("#rivalTag").textContent = `REQUIRED RIVAL · ${rival.name} · ${Math.ceil(rival.hp)} HP`;
  toastTimer -= dt; if (toastTimer <= 0) $("#toast").classList.remove("show");
  drawMinimap(t);
}
let fpsSmooth = 60, perfAccum = 0;
function updatePerf(dt) {
  fpsSmooth += (1 / Math.max(dt, 1e-4) - fpsSmooth) * 0.05;
  perfAccum += dt;
  if (perfAccum < 0.25) return;
  perfAccum = 0;
  const s = engine.stats();
  const mem = navigator.deviceMemory ? `${navigator.deviceMemory} GB+` : "n/a";
  $("#perf").innerHTML = [
    `<b>${Math.round(fpsSmooth)} FPS</b>`,
    `OUTPUT ${s.out[0]}×${s.out[1]} · ${s.outMP.toFixed(1)} MP${s.clamped ? " (GPU-clamped)" : ""}`,
    `INTERNAL ${s.internal[0]}×${s.internal[1]} · ${s.internalMP.toFixed(1)} MP`,
    `UPSCALE ${s.upscale.toFixed(2)}× · CAS ${engine.settings.sharpness.toFixed(2)}${engine.settings.dynamicRes ? ` · DYN ${Math.round(s.renderScale * 100)}%` : ""}`,
    `GPU BUFFERS ${Math.round(s.gpuMB)} MB · ${s.hdr ? "HDR FP16" : "LDR 8-BIT"}`,
    `MEMORY TARGET 32 GB DDR6 · BROWSER REPORTS ${mem}`,
    engine.settings.cloud ? "CLOUD MODE · 16:9 STREAM" : "",
    padName ? `PAD ${padName.slice(0, 32)}` : ""
  ].filter(Boolean).join("<br>");
}
let dynTimer = 0;
function dynamicResolution(dt) {
  if (!engine.settings.dynamicRes) { if (engine.renderScale !== 1) { engine.renderScale = 1; engine.configure(); } return; }
  dynTimer += dt;
  if (dynTimer < 1.5) return;
  dynTimer = 0;
  if (fpsSmooth < 50 && engine.renderScale > 0.5) { engine.renderScale = Math.round((engine.renderScale - 0.1) * 10) / 10; engine.configure(); }
  else if (fpsSmooth > 58 && engine.renderScale < 1) { engine.renderScale = Math.round((engine.renderScale + 0.1) * 10) / 10; engine.configure(); }
}

// ---------- Boot / menus ----------
let engine, running = false, paused = false;
function loadSettings() { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch { return {}; } }
function persistSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(engine.settings)); } catch { /* storage unavailable */ } }
function syncSettingsUi() {
  for (const sel of document.querySelectorAll(".preset")) sel.value = engine.settings.preset;
  for (const el of document.querySelectorAll(".dynres")) el.checked = engine.settings.dynamicRes;
  for (const el of document.querySelectorAll(".bloom")) el.checked = engine.settings.bloom;
  for (const el of document.querySelectorAll(".sharp")) el.value = engine.settings.sharpness;
  for (const el of document.querySelectorAll(".cloud")) el.checked = !!engine.settings.cloud;
  for (const el of document.querySelectorAll(".fill")) el.checked = !!engine.settings.fill;
  document.body.classList.toggle("cloud", !!engine.settings.cloud);
  $("#view").classList.toggle("fill", !!engine.settings.fill);
}
function setCloud(on) {
  engine.settings.cloud = on;
  if (on) { engine.settings.preset = "stream"; engine.settings.fill = true; perfVisible = true; }
  else if (engine.settings.preset === "stream") engine.settings.preset = "up8k";
  engine.renderScale = 1;
  applySettings();
}
let photoPending = false;
function savePhoto() {
  const [w, h] = engine.out;
  $("#view").toBlob(blob => {
    if (!blob) return toast("PHOTO CAPTURE FAILED", 3);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `reckoning-${w}x${h}-${new Date().toISOString().replace(/[:.]/g, "-")}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, "image/png");
  toast(`PHOTO SAVED · ${w}×${h} · ${(w * h / 1e6).toFixed(1)} MP`, 3);
}
function bindSettings() {
  for (const sel of document.querySelectorAll(".preset")) {
    sel.innerHTML = Object.entries(PRESETS).map(([k, p]) => `<option value="${k}">${p.label}</option>`).join("");
    sel.addEventListener("change", () => { engine.settings.preset = sel.value; engine.renderScale = 1; applySettings(); });
  }
  for (const el of document.querySelectorAll(".dynres")) el.addEventListener("change", () => { engine.settings.dynamicRes = el.checked; applySettings(); });
  for (const el of document.querySelectorAll(".bloom")) el.addEventListener("change", () => { engine.settings.bloom = el.checked; applySettings(); });
  for (const el of document.querySelectorAll(".cloud")) el.addEventListener("change", () => setCloud(el.checked));
  for (const el of document.querySelectorAll(".fill")) el.addEventListener("change", () => { engine.settings.fill = el.checked; applySettings(); });
  for (const el of document.querySelectorAll(".sharp")) el.addEventListener("input", () => { engine.settings.sharpness = Number(el.value); applySettings(); });
}
function applySettings() {
  try { engine.configure(); } catch (e) { engine.settings.preset = "window"; engine.configure(); toast(e.message, 4); }
  syncSettingsUi(); persistSettings();
  const s = engine.stats();
  for (const el of document.querySelectorAll(".resinfo")) el.textContent = `Output ${s.out[0]}×${s.out[1]} (${s.outMP.toFixed(1)} MP) from internal ${s.internal[0]}×${s.internal[1]}${s.clamped ? " — clamped by this GPU's limits" : ""}. Max GPU surface: ${s.limits.maxRb}px. GPU: ${s.gpu}. Memory target: 32 GB DDR6 (hardware); this browser reports ${navigator.deviceMemory ? navigator.deviceMemory + " GB+" : "no value"}.`;
}
function showMenu(which) {
  $("#menu").hidden = which !== "menu";
  $("#pause").hidden = which !== "pause";
  $("#result").hidden = which !== "result";
  $("#hud").hidden = which === "menu";
  $("#touch").hidden = !(isTouch && which === null);
  document.body.classList.toggle("playing", which === null);
  if (which && document.body.classList.contains("pad")) setTimeout(() => document.querySelector(`#${which} .primary`)?.focus(), 0);
}
function newGame(fresh) {
  if (isTouch || engine.settings.cloud) enterFullscreen();
  if (fresh) { save = { district: "Neon Ruins", mission: 1, completed: [], rivalsDefeated: [], bossKeys: [], unlockedDistricts: ["Neon Ruins"], chapterComplete: false }; writeSave(); }
  sfx.init();
  player = null; checkpoint = null;
  stats.kills = 0; stats.wrecks = 0; stats.time = 0;
  const idx = fresh ? 0 : Math.min(save.completed.length, MISSIONS.length - 1);
  missionIndex = -1;
  startMission(idx, true);
  running = true; paused = false;
  $("#wrecked").hidden = true;
  showMenu(null);
}
function setPaused(p) { paused = p; showMenu(p ? "pause" : null); if (p) syncSettingsUi(); }
function showResult(win) {
  running = false;
  const m = Math.floor(stats.time / 60), s = Math.floor(stats.time % 60);
  $("#resultTitle").textContent = win ? "CHAPTER 1 COMPLETE" : "RUN ENDED";
  $("#resultBody").textContent = win ? `The Key of Neon is yours and the Foundry gate is open. Time ${m}:${String(s).padStart(2, "0")} · ${stats.kills} kills · ${stats.wrecks} wrecks. Chapter 2 (The Foundry) is next in the roadmap.` : "";
  showMenu("result");
}

function boot() {
  const canvas = $("#view");
  try { engine = new Engine(canvas); } catch (e) { $("#fatal").hidden = false; $("#fatal").textContent = `RECKONING could not start: ${e.message}`; return; }
  Object.assign(engine.settings, loadSettings());
  if (!PRESETS[engine.settings.preset]) engine.settings.preset = "up8k";
  if (cloudFromUrl && !engine.settings.cloud) { engine.settings.cloud = true; engine.settings.preset = "stream"; engine.settings.fill = true; }
  if (launchedAsApp && isTouch && loadSettings().preset === undefined) { engine.settings.preset = "window"; engine.settings.fill = true; }
  buildCity();
  engine.setCity(CELL, ROAD, W);
  engine.setStatic(staticBatch.data, staticBatch.count);
  buildMinimap();
  bindSettings();
  applySettings();
  player = spawnCar("player", roadCenter(4), 30, 0);
  cars.length = 0;
  $("#continue").disabled = !save.completed.length;
  $("#continue").textContent = save.completed.length ? `CONTINUE (M0${Math.min(save.completed.length + 1, 5)})` : "CONTINUE";
  $("#newGame").addEventListener("click", () => newGame(true));
  $("#continue").addEventListener("click", () => newGame(false));
  $("#resume").addEventListener("click", () => setPaused(false));
  $("#restart").addEventListener("click", () => { setPaused(false); startMission(missionIndex, true); });
  $("#quit").addEventListener("click", () => { running = false; paused = false; showMenu("menu"); $("#continue").disabled = !save.completed.length; });
  $("#again").addEventListener("click", () => newGame(true));
  $("#toMenu").addEventListener("click", () => showMenu("menu"));
  $("#fullscreen").addEventListener("click", () => toggleFullscreen());
  initTouch();
  addEventListener("resize", () => { if (!PRESETS[engine.settings.preset].out) applySettings(); });
  window.__reckoning = { engine, get state() { return { running, paused, missionIndex, mission: mission?.id, objective: mission?.objective?.(), player: player && { x: player.x, z: player.z, hp: player.hp }, enemies: enemies().length, save }; } };
  if (new URLSearchParams(location.search).has("debug")) {
    window.__reckoning.debug = { get player() { return player; }, get mission() { return mission; }, enemies, damage, pickups, ARENA, W, gateWall, startMission };
  }
  let last = performance.now(), menuT = 0;
  const frame = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const ctl = readInput();
    if (ctl.photo) photoPending = true;
    if (!running || paused) {
      menuNav(ctl.nav, dt);
      if (ctl.nav.b) { if (paused) setPaused(false); else if (!$("#result").hidden) showMenu("menu"); }
    }
    if (running) {
      if (ctl.pause) setPaused(!paused);
      if (ctl.mute) { sfx.setMuted(!sfx.muted); toast(sfx.muted ? "AUDIO MUTED" : "AUDIO ON"); }
      if (ctl.perf) { perfVisible = !perfVisible; $("#perf").hidden = !perfVisible; }
      if (ctl.camera) camMode = (camMode + 1) % 2;
      if (!paused) { step(dt, ctl); updateCamera(dt); updateHud(now / 1000, dt); }
      sfx.engine(player.fwd, ctl.throttle);
    } else {
      menuT += dt;
      const a = menuT * 0.12, cx = W / 2, cz = W / 2;
      camEye = [cx + Math.sin(a) * 170, 70, cz + Math.cos(a) * 170]; camTarget = [cx, 10, cz];
      if (ctl.confirm && !$("#menu").hidden && document.activeElement === document.body) newGame(!save.completed.length);
    }
    dynamicResolution(dt);
    updatePerf(dt);
    engine.render(buildFrame(now / 1000, dt));
    if (photoPending) { photoPending = false; savePhoto(); }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
boot();
