// 地表模拟：先锋操控、小队、觅食、协力搬运、战斗、Boss、昼夜与殖民地经济
import * as THREE from 'three';
import { Crowd } from '../creatures/crowd.js';
import { makeRig, makeState, animate } from '../creatures/walker.js';
import { mul, aim, ptx, pty, ptz } from '../creatures/m34.js';
import { CATER } from '../creatures/rigs.js';
import { PropBatch, mat4 } from '../world/flora.js';
import { PLACES } from '../world/terrain.js';
import { rng } from '../world/rand.js';
import { U } from '../engine/core.js';
import { Audio as A } from '../engine/audio.js';
import { UNIT, DIFF, BROOD, CARDS, GOALS, LINES, ROOMS } from './data.js';

const { hypot, sin, cos, atan2, min, max, abs, PI, random, exp, sqrt } = Math;
const R = (a, b) => a + (b - a) * random(), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const angd = (a, b) => { let d = (b - a) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; return d; };
const HOME = PLACES.home, RED = PLACES.red, HOLE = 1.7;
export const DAY = 440;

export class Game {
  constructor(app, world, fx, diff = 'normal', save = null) {
    this.app = app; this.w = world; this.fx = fx; this.diff = diff; this.D = DIFF[diff]; this.ground = world.ground; this.ev = [];
    this.units = []; this.items = []; this.sources = []; this.aphids = []; this.t = 0; this.day = 1; this.time = 0.055; this.over = null; this.goal = 0; this.cards = {}; this.flags = {}; this.storm = 0; this.stormT = 0; this.stormAt = 9; this.shake = 0; this.slow = 0;
    this.stat = { heroD: 0, delivered: 0, squad: 0, hauled: 0, rooms: 0, hatched: 0, milked: 0, soldiers: 0, stag: 0, spider: 0, redqueen: 0, kills: 0, lost: 0, food: 0 };
    this.mods = { atk: 1, hp: 1, spd: 1, carry: 0, hatch: 1, acid: 1, acidCost: 1, spray: 0, rally: 1, hero: 1, regen: 0, grip: 1 };
    this.col = { food: 30, honey: 0, queen: 400, queenMax: 400, brood: [], queue: [], rooms: { granary: 0, nursery: 0, barracks: 0, honey: 0, fungus: 0 }, slots: {}, guard: 0.0 };
    const S = app.scene, T = app.tex, sf = new THREE.Vector4(0.35, 0.75, 1, 1), se = new THREE.Vector4(1, 0.12, 0.05, 1.6), sg = new THREE.Vector4(1, 0.62, 0.12, 1.4);
    const hi = app.Q.scatter < 0.6 ? 4 : 12, C = (n, cap, o) => new Crowd(S, n, cap, T, { maxHi: hi, ...o });
    this.crowds = { worker: C('worker', 170, { sense: sf }), soldier: C('soldier', 60, { sense: sf }), red: C('red', 100, { sense: se }), lady: C('lady', 8, { sense: se, lod: [9, 26, 60], detail: 2 }), cater: C('cater', 8, { sense: sg, lod: [9, 26, 60], detail: 2 }), spider: C('spider', 2, { sense: se, lod: [16, 40, 90], detail: 2 }), stag: C('stag', 2, { sense: se, lod: [16, 40, 90], detail: 1.2 }), redqueen: C('redqueen', 1, { sense: se, lod: [16, 40, 90], detail: 3 }) };
    this.rigs = {}; for (const k in this.crowds) if (k !== 'cater') this.rigs[k] = makeRig(k);
    const B = (n, cap, o = {}) => { const b = new PropBatch(S, n, T, cap, { sense: sg, ...o }); b.items = []; return b; }; this.batch = { seed: B('seed', 420, { lod: [7, 18, 45], detail: 3 }), crumb: B('crumb', 60), berry: B('berry', 24), acorn: B('acorn', 12), amber: B('amber', 160, { lod: [5, 14, 40] }), aphid: B('aphid', 40, { lod: [8, 20, 45], sense: sg }) };
    // 树干状障碍的空间哈希
    this.stems = new Map(); for (const s of world.flora.stems) { const r = s[2] + 0.3; for (let i = Math.floor((s[0] - r) / 3); i <= Math.floor((s[0] + r) / 3); i++) for (let j = Math.floor((s[1] - r) / 3); j <= Math.floor((s[1] + r) / 3); j++) { const k = i * 4096 + j; let a = this.stems.get(k); if (!a) this.stems.set(k, a = []); a.push(s); } }
    this.grid = new Map(); this.hero = this.spawn('hero', 3.5, 6.5); this.hero.st.yaw = 0.5; Object.assign(this.hero, { acid: 100, stam: 100, bite: 0, dash: 0, inv: 0, combo: 0 });
    this.populate(); if (save) this.load(save); else { for (let i = 0; i < 9; i++) this.spawn('worker', R(-5, 5), R(3.5, 8)); }
    this.redCap = 14; for (let i = 0; i < this.redCap; i++) this.spawnRed(i % 5 === 4 ? 'redmajor' : 'red', 'guard'); for (let i = 0; i < 8; i++) { const a = R(0, 6.28), r = R(38, 85), u = this.spawnRed('red', 'patrol', cos(a) * r, sin(a) * r); u.hx = u.st.x; u.hz = u.st.z; }
    if (!this.stat.stag) this.stag = this.spawn('stag', PLACES.arena[0], PLACES.arena[1], 1); if (!this.stat.spider) this.spider = this.spawn('spider', PLACES.lair[0], PLACES.lair[1], 1); for (const b of [this.stag, this.spider]) if (b) { b.mode = 'boss'; b.hx = b.st.x; b.hz = b.st.z; b.phase = 'idle'; b.pt = 0; }
    for (let i = 0; i < 5; i++) { const a = R(0, 6.28), r = R(26, 75), u = this.spawn('cater', cos(a) * r, sin(a) * r, 2); u.mode = 'graze'; }
  }
  emit(k, d) { this.ev.push([k, d]); } say(t, big) { this.emit(big ? 'banner' : 'toast', t); }

  /* ================================ 生成 ================================ */
  spawn(kind, x, z, side = 0) {
    const d = UNIT[kind], u = { kind, d, side, x, z, max: d.hp * (side === 1 ? this.D.hp : side === 0 ? this.mods.hp : 1), cd: random(), mode: side ? 'idle' : 'idle', r: d.r, dead: false, deadT: 0, slot: 0, think: random(), stun: 0, flash: 0 }; u.hp = u.max;
    if (d.chain) { u.st = { x, y: 0, z, yaw: R(0, 6), vx: 0, vz: 0, spd: 0, turn: 0, dead: 0, up: [0, 1, 0] }; u.trail = []; u.ph = random() * 6; } else { u.st = makeState(this.rigs[d.crowd], x, 0, z, R(0, 6.28)); u.st.scale = (d.scale ?? 1) * (side === 0 && kind === 'worker' ? R(0.92, 1.06) : 1); }
    u.st.y = this.ground(x, z); u.body = new Float32Array(12); this.units.push(u); return u;
  }
  spawnRed(kind, mode, x, z) { if (x === undefined) { const a = R(0, 6.28), r = R(4, 12); x = RED[0] + cos(a) * r; z = RED[1] + sin(a) * r; } const u = this.spawn(kind, x, z, 1); u.mode = mode; u.hx = x; u.hz = z; return u; }
  hatch(kind, silent) { const a = R(0, 6.28), u = this.spawn(kind, cos(a) * 1.1, sin(a) * 1.1); u.st.yaw = atan2(cos(a), sin(a)); u.mode = kind === 'worker' ? 'idle' : 'guard'; if (!silent) { this.stat.hatched++; this.emit('hatch', kind); } return u; }
  populate() {
    const r = rng(77), src = (type, x, z, n) => { const s = { type, x, z, n, claimed: 0, found: hypot(x, z) < 26, it: [] }; this.sources.push(s); return s; };
    const seeds = (x, z, n) => { const s = src('seed', x, z, n); for (let i = 0; i < n; i++) { const a = r() * 6.28, d = sqrt(r()) * 1.8, px = x + cos(a) * d, pz = z + sin(a) * d; s.it.push({ x: px, z: pz, it: this.batch.seed.add(mat4(px, this.ground(px, pz) + 0.14, pz, r.r(0.8, 1.15), r() * 6.28, r.r(-0.3, 0.3), r.r(-0.4, 0.4))) }); } };
    seeds(9, 13, 9); seeds(-11, 9, 10); seeds(15, -9, 10); seeds(-4, -17, 9); for (let i = 0; i < 30; i++) { const a = r() * 6.28, d = r.r(24, 104), x = cos(a) * d, z = sin(a) * d; if (this.wet(x, z) > -2) continue; seeds(x, z, 7 + r() * 8 | 0); }
    const [px, pz] = PLACES.picnic; for (let i = 0; i < 13; i++) { const x = px + r.r(-16, 6), z = pz + r.r(-14, 14), sc = r.r(0.5, 1.6), s = src('crumb', x, z, 10 + sc * 14 | 0); s.full = s.n; s.sc = sc; s.it.push({ x, z, it: this.batch.crumb.add(mat4(x, this.ground(x, z) + sc * 0.4, z, sc, r() * 6)) }); }
    for (const [x, z] of this.w.flora.sugar) src('sugar', x, z, 120);
    const haul = (type, x, z, sc, value, need) => this.addItem({ type, sc, value, need, max: need * 2, lift: sc * (type === 'acorn' ? 0.95 : 0.9) }, x, z);
    haul('berry', -8, -9.5, 0.95, 40, 5); for (const [x, z] of [[24, 6], [-24, 18], [6, 40], [-44, -8], [50, -28], [-10, -52], [-66, -30], [30, 66], [88, -20]]) haul('berry', x + r.r(-2, 2), z + r.r(-2, 2), r.r(0.85, 1.2), 45, 6); for (const [x, z] of [[-36, 46], [46, -52], [-80, 10], [20, 86]]) haul('acorn', x, z, 1.25, 120, 12);
    const [ax, az] = PLACES.aphid; for (let i = 0; i < 14; i++) { const c = this.w.flora.clovers[i], x = c[0] + r.r(-0.6, 0.6), z = c[1] + r.r(-0.6, 0.6); if (hypot(x - ax, z - az) > 11) continue; const s = { type: 'aphid', x, z, n: 1e9, honey: 1, claimed: 0, found: false, it: [], hp: 20, yaw: r() * 6.28, seed: r() * 50, sc: r.r(0.85, 1.25) }; s.it.push({ x, z, it: this.batch.aphid.add(mat4(x, this.ground(x, z) + 0.17, z, s.sc, s.yaw)) }); this.sources.push(s); this.aphids.push(s); }
  }
  addItem(o, x, z) { const i = { x, z, y: 0, yaw: random() * 6, pitch: random() * 6, carriers: [], vx: 0, vz: 0, go: 0, found: hypot(x, z) < 20, ...o }; i.y = this.ground(x, z) + (i.lift ?? 0.2); if (this.batch[i.type]) i.it = this.batch[i.type].add(new THREE.Matrix4()); this.items.push(i); this.placeItem(i); return i; }
  placeItem(i) { if (i.it) i.it.m.copy(mat4(i.x, i.y, i.z, i.sc * (i.shrink ?? 1), i.yaw, i.type === 'acorn' ? 1.5 : 0.2, 0.15)); }
  wet(x, z) { const p = PLACES.puddle; return 13.2 - hypot(x - p[0], (z - p[1]) * 1.25); } // >0 表示在水里

  /* ================================ 查询 ================================ */
  near(x, z, rad, f) { const c = 4, r = Math.ceil(rad / c), I = Math.floor(x / c), J = Math.floor(z / c); let best = null, bd = rad; for (let i = I - r; i <= I + r; i++) for (let j = J - r; j <= J + r; j++) { const a = this.grid.get(i * 4096 + j); if (a) for (const u of a) { const d = hypot(u.st.x - x, u.st.z - z) - u.r; if (d < bd && f(u)) { bd = d; best = u; } } } return best; }
  each(x, z, rad, f) { const c = 4, r = Math.ceil(rad / c), I = Math.floor(x / c), J = Math.floor(z / c); for (let i = I - r; i <= I + r; i++) for (let j = J - r; j <= J + r; j++) { const a = this.grid.get(i * 4096 + j); if (a) for (const u of a) { const d = hypot(u.st.x - x, u.st.z - z); if (d < rad) f(u, d); } } }
  get squad() { return this.units.filter((u) => !u.dead && u.mode === 'squad'); }
  count(k) { let n = 0; for (const u of this.units) if (!u.side && !u.dead && u.kind === k) n++; return n; }
  cap(k) { const r = this.col.rooms; return k === 'food' ? 100 + r.granary * 120 : k === 'honey' ? 30 + r.honey * 60 : k === 'soldier' ? r.barracks * 6 : k === 'brood' ? 2 + r.nursery * 4 : k === 'worker' ? 110 : 0; }
  gain(k, v) { this.col[k] = clamp(this.col[k] + v, 0, max(this.cap(k), this.col[k])); if (k === 'food' && v > 0) this.stat.food += v; }

  /* ================================ 运动 ================================ */
  steer(u, tx, tz, spd, dt, stop = 0.25, turnR) {
    const s = u.st; let dx = tx - s.x, dz = tz - s.z, d = hypot(dx, dz), go = d > stop ? 1 : 0; if (go) { dx /= d; dz /= d; } else dx = dz = 0; let ax = dx, az = dz;
    const st = this.stems.get(Math.floor((s.x + dx * 0.8) / 3) * 4096 + Math.floor((s.z + dz * 0.8) / 3)); if (st && go) for (const o of st) { const ox = s.x - o[0], oz = s.z - o[1], q = hypot(ox, oz), rr = o[2] + u.r + 0.55; if (q < rr && q > 1e-3) { const k = (rr - q) / rr * 3, side = ox * dz - oz * dx > 0 ? 1 : -1; if (ox * dx + oz * dz < 0) { ax += (dz * side) * k; az += (-dx * side) * k; } ax += ox / q * k * 0.5; az += oz / q * k * 0.5; } }
    const w = this.wet(s.x + dx, s.z + dz); if (w > -1.6 && u.kind !== 'spider') { const p = PLACES.puddle; let ox = s.x - p[0], oz = (s.z - p[1]) * 1.25; const l = hypot(ox, oz) || 1; ox /= l; oz /= l; const side = ox * dz - oz * dx > 0 ? -1 : 1, k = (w + 1.6) * 1.2; ax += ox * k * 0.8 + -oz * side * k * -1; az += oz * k * 0.8 + ox * side * k * -1; }
    let sx = 0, sz = 0; if (!u.d.boss) this.each(s.x, s.z, 1.5, (o, q) => { if (o !== u && !o.latch && !o.fly && o.side === u.side) { const rr = (u.r + o.r) * 1.05; if (q < rr && q > 1e-3) { const k = (rr - q) / rr; sx += (s.x - o.st.x) / q * k; sz += (s.z - o.st.z) / q * k; } } }); if (go) { ax += sx * 1.1; az += sz * 1.1; }
    const l = hypot(ax, az), y0 = s.y, ah = go ? this.ground(s.x + ax / (l || 1) * 0.6, s.z + az / (l || 1) * 0.6) - y0 : 0, slope = clamp(1 - max(0, ah) * 0.45, 0.35, 1.08); const sp = go ? spd * slope * min(1, d / 0.7 + 0.35) : 0, wx = go ? ax / (l || 1) * sp : sx * 1.2, wz = go ? az / (l || 1) * sp : sz * 1.2, k = 1 - exp(-dt * 9); s.vx = lerp(s.vx, wx, k); s.vz = lerp(s.vz, wz, k);
    s.x += s.vx * dt; s.z += s.vz * dt; const v = s.spd = hypot(s.vx, s.vz), e = hypot(s.x, s.z); if (e > 112) { s.x *= 112 / e; s.z *= 112 / e; }
    if (v > 0.4) this.face(u, atan2(s.vx, s.vz), dt, turnR); else s.turn *= 0.8; return d;
  }
  face(u, yaw, dt, rate) { const s = u.st, d = angd(s.yaw, yaw), r = rate ?? (u.d.boss ? 2.6 : 8), t = clamp(d * 6, -r, r); s.yaw += t * dt; s.turn = t * 0.6; return abs(d); }
  goHome(u, dt, spd) { return this.steer(u, HOME[0], HOME[1], spd, dt, 0.3); }

  /* ================================ 战斗 ================================ */
  damage(t, v, src, quiet) {
    if (t.dead || this.over) return; if (t === this.hero && t.inv > 0) return; if (t.side === 0) v *= this.D.dmg * (t === this.hero ? 0.8 : 1); t.hp -= v; t.flash = 1; t.hurtT = this.t; t.foe = src && !src.dead ? src : t.foe; const s = t.st;
    if (!quiet) { this.fx.chips(s.x, s.y + 0.25, s.z, 2, t.side === 1 ? [0.75, 0.25, 0.06] : [0.35, 0.15, 0.08], 2.4); }
    if (t === this.hero) { this.emit('hurt'); this.shake = max(this.shake, 0.18); A.hurt(); } if (t.mode === 'graze') t.fear = 6; if (t.hp <= 0) this.die(t, src);
  }
  die(u, src) {
    u.dead = true; u.hp = 0; u.st.spd = 0; u.st.vx = u.st.vz = 0; u.latch = null; for (const o of this.units) if (o.latch?.e === u) this.fling(o, 1.2); this.release(u); if (u.carry) this.dropCarry(u);
    if (u.side === 0) { this.stat.lost++; if (u === this.hero) this.heroDown(); return; } this.stat.kills++;
    const d = u.d; if (d.value) { const it = this.addItem({ type: 'corpse', unit: u, value: d.value, need: d.need, max: d.need * 2, lift: 0, found: true, sc: 1 }, u.st.x, u.st.z); it.yaw = u.st.yaw; u.item = it; }
    if (d.boss) { this.stat[u.kind] = 1; this.slow = 1.6; this.shake = 0.9; A.heavy(); A.screech(); this.fx.dustPuff(u.st.x, u.st.y, u.st.z, 26, 0.9); this.emit('bossdown', u); this.gain('honey', 20); if (u.kind === 'redqueen') this.win(); }
  }
  heroDown() { this.emit('died'); this.hero.reT = 3.2; this.slow = 1.2; }
  fling(o, k = 1, from) { o.latch = null; const a = from ? atan2(o.st.x - from.st.x, o.st.z - from.st.z) + R(-0.5, 0.5) : R(0, 6.28); o.fly = { y: o.st.y + 0.1, vy: R(4, 7) * sqrt(k), vx: sin(a) * R(2, 5) * k, vz: cos(a) * R(2, 5) * k, spin: R(-9, 9) }; this.release(o); }
  // 近战：攀附巨兽或贴身撕咬
  attack(u, e, dt) {
    const s = u.st, d = hypot(e.st.x - s.x, e.st.z - s.z), big = e.d.big; u.cd -= dt * (this.mods.rally > 1 && hypot(s.x - this.hero.st.x, s.z - this.hero.st.z) < 8 ? 1.2 : 1);
    if (u.kind !== 'worker' && u.side === 0 && this.mods.spray && d < 6 && d > 1.4 + e.r && u.cd <= 0) { u.cd = 1.5; s.gas = 1; this.spit(u, e, u.d.atk * 0.8 * this.mods.atk); return; }
    if (big && u.side === 0 && d < e.r + 0.7 && !e.fly && e.phase !== 'charge') { let n = 0; for (const o of this.units) if (o.latch?.e === e) n++; if (n < 7 + e.r * 5) { const a = R(0, 6.28), up = R(0.45, 1), q = sqrt(1 - up * up), [c, r] = big, k = 1 / (e.st.scale); u.latch = { e, l: [c[0] + cos(a) * q * r[0], c[1] + up * r[1], c[2] + sin(a) * q * r[2]], n: [cos(a) * q / r[0], up / r[1], sin(a) * q / r[2]], yaw: R(0, 6.28), in: 0 }; return; } }
    const reach = e.r + u.r + 0.25; if (d > reach) { const a = u.st.seed ?? 0; this.steer(u, e.st.x + sin(a) * e.r * 0.7, e.st.z + cos(a) * e.r * 0.7, u.d.spd * this.sp(u) * 1.15, dt, 0.1); s.mand = lerp(s.mand, 0.7, 0.1); }
    else { s.vx *= 0.8; s.vz *= 0.8; s.spd = hypot(s.vx, s.vz); this.face(u, atan2(e.st.x - s.x, e.st.z - s.z), dt); if (u.cd <= 0) { u.cd = u.d.cd * R(0.85, 1.2); u.lun = 1; this.damage(e, u.d.atk * (u.side ? 1 : this.mods.atk), u); if (hypot(s.x - this.hero.st.x, s.z - this.hero.st.z) < 12) A.hit(); } }
  }
  sp(u) { return (u.side ? 1 : this.mods.spd) * (1 - this.storm * 0.12); }
  spit(u, e, dmg) { const s = u.st, tx = e.st.x - s.x, tz = e.st.z - s.z, d = hypot(tx, tz); for (let i = 0; i < 6; i++) this.jet(s.x + tx / d * 0.5, s.y + 0.35, s.z + tz / d * 0.5, tx / d * 8, 1.6 + d * 0.25, tz / d * 8, dmg / 6, u.side, 0.12); A.acid(); }
  jet(x, y, z, vx, vy, vz, dmg, side, j = 0.4) { (this.shots ??= []).push({ x, y, z, vx: vx + R(-j, j) * 2, vy: vy + R(-j, j) * 2, vz: vz + R(-j, j) * 2, dmg, side, t: 0 }); }
  blast(x, z, r, dmg, src, k = 1) { this.each(x, z, r + 1, (o, d) => { if (o.side === 0 && !o.dead && d < r + o.r) { this.damage(o, dmg * R(0.7, 1.1), src); if (!o.dead && o !== this.hero) this.fling(o, k, src); else if (o === this.hero && o.inv <= 0) { const a = atan2(o.st.x - src.st.x, o.st.z - src.st.z); o.kb = [sin(a) * 9 * k, cos(a) * 9 * k]; } } }); this.shake = max(this.shake, 0.5 * clamp(1 - hypot(x - this.hero.st.x, z - this.hero.st.z) / 25, 0, 1)); }

  /* ================================ 任务 ================================ */
  release(u) { if (u.src) { u.src.claimed--; u.src = null; } if (u.haul) { const i = u.haul.carriers.indexOf(u); if (i >= 0) u.haul.carriers.splice(i, 1); u.haul = null; } }
  dropCarry(u) { const c = u.carry; if (c.it) this.batch[c.type].remove(c.it); u.carry = null; u.st.fat = 0; }
  take(u, s) { // 从食物源取一份
    const T = { seed: ['seed', 4], crumb: ['crumb', 4], sugar: ['amber', 2, 'honey'], aphid: [null, 1, 'honey'] }[s.type]; if (s.type === 'aphid') { s.honey = 0; s.cool = 14; } else s.n--; let sc = 0.9;
    if (s.type === 'seed') { const q = s.it.pop(); if (q) this.batch.seed.remove(q.it); } if (s.type === 'crumb') { sc = 0.16; const q = s.it[0]; q.it.m.copy(mat4(q.x, this.ground(q.x, q.z) * 0 + this.w.terrain.bare(q.x, q.z) + s.sc * 0.4 * (s.n / s.full), q.z, s.sc * (0.35 + 0.65 * s.n / s.full), q.x)); if (s.n <= 0) this.batch.crumb.remove(q.it); } if (s.type === 'sugar') sc = 0.17;
    u.carry = { type: T[0], v: T[1] + (T[2] ? (this.mods.carry ? 1 : 0) : this.mods.carry * 2), res: T[2] ?? 'food', sc, it: T[0] ? this.batch[T[0]].add(new THREE.Matrix4()) : null, src: s.type }; if (!T[0]) u.st.fat = 1; if (hypot(u.st.x - this.hero.st.x, u.st.z - this.hero.st.z) < 14) A.pick(); if (s.n <= 0) this.sources.splice(this.sources.indexOf(s), 1);
  }
  deliver(u) { const c = u.carry; if (u === this.hero) this.stat.heroD++; this.gain(c.res, c.v); if (c.src === 'aphid') this.stat.milked += c.v; this.stat.delivered++; this.dropCarry(u); this.emit('gain', [c.res, c.v]); if (hypot(this.hero.st.x, this.hero.st.z) < 20) A.drop(); this.fx.glow(u.st.x, u.st.y + 0.6, u.st.z, c.res === 'honey' ? [2.2, 1.2, 0.2] : [1.4, 1.2, 0.6], 0.5); }
  pickSource(u) { let b = null, bd = 1e9; for (const s of this.sources) { if (!s.found || s.claimed >= (s.type === 'aphid' ? 1 : min(s.n, 9)) || (s.type === 'aphid' && !s.honey) || (s.type === 'aphid' || s.type === 'sugar' ? this.col.honey >= this.cap('honey') : this.col.food >= this.cap('food'))) continue; const d = hypot(s.x - u.st.x, s.z - u.st.z) + (u.seedj ??= R(0, 14)) * (s.claimed + 1) * 0.25; if (d < bd && hypot(s.x, s.z) < 70) { bd = d; b = s; } } return b; }
  assign(u, s) { this.release(u); u.src = s; s.claimed++; u.mode = 'gather'; u.wt = 0; }
  assignHaul(u, i) { this.release(u); if (u.carry) this.dropCarry(u); u.haul = i; i.carriers.push(u); u.mode = 'haul'; }

  /* ------------------------------- 工蚁 / 兵蚁 ------------------------------- */
  ally(u, dt) {
    const s = u.st, H = this.hero.st; s.gas = lerp(s.gas, 0, dt * 3); s.mand = lerp(s.mand, u.carry ? 0.55 : 0.1, dt * 5); s.carry = lerp(s.carry, u.carry?.it || u.mode === 'haul' ? 1 : 0, dt * 6); if (u.lun > 0) { u.lun = max(0, u.lun - dt * 5); s.lunge = sin(u.lun * PI) * 0.6; s.mand = u.lun; }
    if (u.latch) return this.onLatch(u, dt); u.think -= dt;
    if (u.think <= 0) { u.think = R(0.25, 0.45); const rad = u.mode === 'squad' ? 6.5 : u.kind === 'worker' ? 3 : 9; u.foe = (u.mode === 'haul' || (u.kind === 'worker' && u.carry)) ? null : u.order && !u.order.dead ? u.order : this.near(s.x, s.z, rad, (o) => o.side === 1 && !o.dead && (!o.d.boss || u.mode === 'squad' || o.phase !== 'idle')); if (u.foe && u.mode === 'squad' && !u.order && hypot(s.x - H.x, s.z - H.z) > 13) u.foe = null; if (u.kind === 'worker' && u.mode !== 'squad' && u.foe && u.hp < u.max * 0.4) u.foe = null; }
    if (u.order?.dead) { u.order = null; u.mode = 'squad'; } if (u.foe && !u.foe.dead) return this.attack(u, u.foe, dt); const v = u.d.spd * this.sp(u);
    switch (u.mode) {
      case 'squad': { const i = u.slot, a = i * 2.39996, r = 1.25 + 0.58 * sqrt(i), bx = H.x - sin(H.yaw) * 1.1, bz = H.z - cos(H.yaw) * 1.1, tx = bx + cos(a) * r, tz = bz + sin(a) * r, d = hypot(tx - s.x, tz - s.z); this.steer(u, tx, tz, d > 3 ? max(v * 1.35, H.spd * 1.12) : max(v * 0.7, H.spd), dt, 0.45); if (H.spd < 0.5 && s.spd < 0.4) this.face(u, H.yaw + sin(u.st.seed) * 0.5, dt, 2); break; }
      case 'gather': { const q = u.src; if (u.carry) { u.mode = 'return'; break; } if (!q || q.n <= 0 || (q.type === 'aphid' && !q.honey)) { this.release(u); u.mode = 'idle'; break; } const tg = q.it.length ? q.it[q.it.length - 1] : q, rr = { seed: 0.75, crumb: 0.7 + (q.sc ?? 0) * 0.8, sugar: 2.3, aphid: 0.75 }[q.type], a = u.st.seed, tx = q.type === 'seed' ? tg.x : tg.x + sin(a) * rr * 0.8, tz = q.type === 'seed' ? tg.z : tg.z + cos(a) * rr * 0.8; if (hypot(tg.x - s.x, tg.z - s.z) > rr) this.steer(u, tx, tz, v, dt, 0.1); else { s.vx = s.vz = s.spd = 0; this.face(u, atan2(tg.x - s.x, tg.z - s.z), dt); u.wt += dt; s.mand = 0.3 + 0.3 * sin(this.t * 14); s.headP = 0.2; if (u.wt > (q.type === 'aphid' ? 1.6 : 0.6)) { this.take(u, q); this.release(u); s.headP = 0; u.last = q; u.mode = 'return'; } } break; }
      case 'return': { if (!u.carry) { u.mode = 'idle'; break; } if (this.goHome(u, dt, v * 0.86) < HOLE) { this.deliver(u); u.mode = 'idle'; if (u.last && this.sources.includes(u.last) && u.last.claimed < 9 && (u.last.type !== 'aphid')) this.assign(u, u.last); } this.fx.deposit(s.x, s.z, dt * 0.7); break; }
      case 'haul': { const q = u.haul; if (!q) { u.mode = 'idle'; break; } const i = q.carriers.indexOf(u), n = max(q.carriers.length, q.need), a = i / n * 2 * PI + q.yaw, rr = q.rad ?? (q.rad = q.unit ? q.unit.r * 1.15 + 0.35 : q.sc * 0.92 + 0.30), tx = q.x + cos(a) * rr, tz = q.z + sin(a) * rr, d = hypot(tx - s.x, tz - s.z); u.at = d < 0.55; if (q.go && d < 1.2) { const k = 1 - exp(-dt * 10); s.vx = q.vx; s.vz = q.vz; s.x = lerp(s.x + q.vx * dt, tx, k); s.z = lerp(s.z + q.vz * dt, tz, k); s.spd = hypot(q.vx, q.vz); this.face(u, atan2(q.x - s.x, q.z - s.z), dt, 5); s.carry = 1; s.headP = 0.25; } else { this.steer(u, tx, tz, v * 1.1, dt, 0.18); if (u.at) this.face(u, atan2(q.x - s.x, q.z - s.z), dt); } break; }
      case 'hold': if (this.steer(u, u.tx, u.tz, v, dt, 0.5) < 0.8 && random() < dt * 0.2) u.st.yaw += R(-0.4, 0.4); break;
      case 'scout': { u.sct -= dt; const d = this.steer(u, u.tx, u.tz, v * 0.85, dt, 0.5); if (random() < dt * 3) for (const q of this.sources) if (!q.found && hypot(q.x - s.x, q.z - s.z) < 8) { q.found = true; u.sct = 0; this.say('侦察蚁找到了新的食物'); break; } if (d < 1 || u.sct <= 0) { u.mode = 'idle'; u.pt = 0; } break; }
      case 'guard': { if (u.gt === undefined || random() < dt * 0.06) { u.gt = R(0, 6.28); u.gr = R(6, 12); } this.steer(u, cos(u.gt) * u.gr, sin(u.gt) * u.gr, v * 0.45, dt, 0.8); break; }
      default: { if (u.carry) { u.mode = 'return'; break; } if (u.kind !== 'worker') { u.mode = 'guard'; break; } if ((u.pt = (u.pt ?? 0) - dt) <= 0) { u.pt = R(0.8, 2); const q = this.pickSource(u); if (q) { this.assign(u, q); break; } if (random() < 0.3 && this.time < 0.6 && this.storm < 0.3) { const a = R(0, 6.28), d = R(18, 58); u.mode = 'scout'; u.tx = cos(a) * d; u.tz = sin(a) * d; u.sct = 30; break; } } if (u.gt === undefined || random() < dt * 0.12) { u.gt = R(0, 6.28); u.gr = R(3.2, 9); } this.steer(u, cos(u.gt) * u.gr, sin(u.gt) * u.gr, v * 0.4, dt, 0.6); }
    }
  }
  onLatch(u, dt) {
    const L = u.latch, e = L.e, M = e.body, s = u.st, x = ptx(M, 0, ...L.l), y = pty(M, 0, ...L.l), z = ptz(M, 0, ...L.l); let nx = M[0] * L.n[0] + M[1] * L.n[1] + M[2] * L.n[2], ny = M[4] * L.n[0] + M[5] * L.n[1] + M[6] * L.n[2], nz = M[8] * L.n[0] + M[9] * L.n[1] + M[10] * L.n[2]; const l = hypot(nx, ny, nz) || 1; nx /= l; ny = max(0.32, ny / l); nz /= l;
    L.in = min(1, L.in + dt * 3.2); const k = L.in; s.x = lerp(s.x, x, k); s.z = lerp(s.z, z, k); u.gf = (a, b) => lerp(this.ground(a, b), y - (nx * (a - x) + nz * (b - z)) / ny, k); s.yaw = e.st.yaw + L.yaw; s.spd = 0; s.vx = s.vz = 0; s.mand = 0.4 + 0.4 * sin(this.t * 11 + s.seed); s.gas = 0.35; u.cd -= dt; if (u.cd <= 0 && k >= 1) { u.cd = u.d.cd; u.lun = 1; this.damage(e, u.d.atk * this.mods.atk * this.mods.grip * 1.15, u, random() < 0.6); }
  }
  order(tgt) { // F：把小队派往目标
    const S = this.squad; if (!S.length) { this.say('没有随行的蚂蚁，按住 Q 召集'); A.no(); return; } A.command(); this.emit('order', tgt);
    if (tgt?.unit && tgt.unit.side) { for (const u of S) { u.order = tgt.unit; u.foe = tgt.unit; } return this.say(`全队进攻：${tgt.unit.d.name}`); }
    if (tgt?.item) { const i = tgt.item, n = i.max - i.carriers.length; S.sort((a, b) => hypot(a.st.x - i.x, a.st.z - i.z) - hypot(b.st.x - i.x, b.st.z - i.z)); S.slice(0, n).forEach((u) => this.assignHaul(u, i)); if (i.carriers.length < i.need) this.say(`还差 ${i.need - i.carriers.length} 只蚂蚁才能抬起它`); return; }
    if (tgt?.source) { const q = tgt.source; q.found = true; const list = q.type === 'aphid' ? this.aphids : [q]; let k = 0; for (const u of S) { if (u.kind !== 'worker') continue; const t = list.find((e) => this.sources.includes(e) && e.claimed < (q.type === 'aphid' ? 1 : min(q.n, 12)) && (e.type !== 'aphid' || e.honey)); if (!t) break; t.found = true; if (u.carry) { u.mode = 'return'; continue; } this.assign(u, t); k++; } if (!k) this.say('这里已经有足够的工蚁了'); return; }
    if (tgt?.p) { S.forEach((u, i) => { const a = i * 2.4, r = 0.5 * sqrt(i); u.mode = 'hold'; u.tx = tgt.p.x + cos(a) * r; u.tz = tgt.p.z + sin(a) * r; }); this.say('小队前往此处驻守'); }
  }
  dismiss() { for (const u of this.squad) { u.mode = u.kind === 'worker' ? 'idle' : 'guard'; u.order = null; } this.say('小队解散，返回岗位'); }
  whistle(rad) { let n = 0; const H = this.hero.st; this.each(H.x, H.z, rad, (u) => { if (u.side || u.dead || u === this.hero || u.mode === 'squad' || u.latch || u.fly) return; if (u.mode === 'haul' && u.haul?.go) return; this.release(u); u.order = null; u.mode = 'squad'; n++; }); if (n) this.reslot(); return n; }
  reslot() { let i = 0; for (const u of this.units) if (!u.dead && u.mode === 'squad') u.slot = i++; }

  /* ------------------------------- 敌人 ------------------------------- */
  enemy(u, dt) {
    const s = u.st, d = u.d; s.mand = lerp(s.mand, 0.15, dt * 4); if (u.lun > 0) { u.lun = max(0, u.lun - dt * 5); s.lunge = sin(u.lun * PI) * 0.6; s.mand = u.lun; } if (d.boss) return this.boss(u, dt); u.think -= dt;
    if (u.think <= 0) { u.think = R(0.25, 0.5); u.foe = this.near(s.x, s.z, u.mode === 'raid' ? 4.5 : 7.5, (o) => o.side === 0 && !o.dead && !o.fly); if (u.foe && u.mode !== 'raid' && hypot(s.x - u.hx, s.z - u.hz) > 26) u.foe = null; }
    if (u.kind === 'lady') { if (u.foe && u.hurtT > this.t - 5) return this.attack(u, u.foe, dt); let b = null, bd = 60; for (const a of this.aphids) { const q = hypot(a.x - s.x, a.z - s.z); if (!a.gone && q < bd) { bd = q; b = a; } } if (!b) return this.steer(u, u.hx, u.hz, d.spd, dt); if (bd > 0.9) this.steer(u, b.x, b.z, d.spd, dt, 0.5); else { s.vx = s.vz = s.spd = 0; b.hp -= dt * 5; if (b.hp <= 0) { b.gone = 60; b.it[0].it.on = false; b.honey = 0; this.say('瓢虫吃掉了一只蚜虫！'); } } return; }
    if (u.foe && !u.foe.dead) return this.attack(u, u.foe, dt);
    if (u.mode === 'raid') { if (this.steer(u, HOME[0], HOME[1], d.spd * 0.72, dt, 0.4) < HOLE + 0.3) { this.col.queen -= u.kind === 'redmajor' ? 22 : 9; this.gain('food', -6); this.fx.dustPuff(s.x, s.y, s.z, 5); u.dead = u.gone = true; this.emit('breach'); A.hurt(); if (this.col.queen <= 0) this.lose(); } return; }
    if (u.gt === undefined || random() < dt * 0.14) { u.gt = R(0, 6.28); u.gr = R(1, u.mode === 'patrol' ? 11 : 6); } this.steer(u, u.hx + cos(u.gt) * u.gr, u.hz + sin(u.gt) * u.gr, d.spd * 0.42, dt, 0.7);
  }
  boss(u, dt) {
    const s = u.st, d = u.d, H = this.hero.st, dh = hypot(H.x - s.x, H.z - s.z), P = (p, t) => { u.phase = p; u.pt = t; }; u.pt -= dt; u.sum = (u.sum ?? 7) - dt; u.shk = (u.shk ?? 5) - dt; let lat = 0; for (const o of this.units) if (o.latch?.e === u) lat++;
    const homeD = hypot(s.x - u.hx, s.z - u.hz), leash = u.kind === 'spider' ? 42 : 24, tgt = u.foe && !u.foe.dead ? u.foe : null; if ((u.think -= dt) <= 0) { u.think = 0.5; u.foe = dh < 14 && !this.hero.dead && random() < 0.65 ? this.hero : this.near(s.x, s.z, 11, (o) => o.side === 0 && !o.dead && !o.latch && !o.fly) ?? (dh < 17 && !this.hero.dead ? this.hero : null); }
    s.rear = lerp(s.rear, u.phase === 'wind' && u.kind !== 'stag' ? 0.55 : 0, dt * 7); if (u.phase !== 'idle') u.awake = true;
    if (lat >= 4 && u.shk <= 0 && !u.fly && u.phase !== 'charge') { P('shake', 1.0); u.shk = R(6, 9) * this.mods.grip; A.screech(); }
    switch (u.phase) {
      case 'idle': if (tgt && homeD < leash) { P('hunt', 0); this.emit('boss', u); A.screech(); } else { if (homeD > 3) this.steer(u, u.hx, u.hz, d.spd * 0.6, dt, 1); else { s.vx = s.vz = s.spd = 0; s.turn *= 0.9; } u.hp = min(u.max, u.hp + dt * 12); if (u.kind === 'spider' && this.time > 0.64 && this.time < 0.93) { if (u.gt === undefined || random() < dt * 0.1) { u.gt = R(0, 6.28); u.gr = R(5, 32); } this.steer(u, u.hx + cos(u.gt) * u.gr, u.hz + sin(u.gt) * u.gr, d.spd * 0.5, dt, 1); } } break;
      case 'hunt': { if (!tgt || homeD > leash) { P('idle', 0); break; } const D = this.steer(u, tgt.st.x, tgt.st.z, d.spd * (u.hp < u.max * 0.4 ? 1.2 : 1), dt, 0.5), front = abs(angd(s.yaw, atan2(tgt.st.x - s.x, tgt.st.z - s.z))); s.mand = 0.6; if (u.pt > 0) break;
        if (u.kind === 'stag') { if (D < 11 && D > 3.5 && front < 0.35) P('wind', 0.95); else if (D < 3.4 && front < 0.8) P('bitewind', 0.45); } else if (u.kind === 'spider') { if (D > 4.5 && D < 12 && front < 0.6) P('wind', 0.62); else if (D < 3.2 && front < 0.9) P('bitewind', 0.38); } else { if (u.sum <= 0 && this.units.filter((o) => o.side === 1 && !o.dead && !o.d.boss && hypot(o.st.x - s.x, o.st.z - s.z) < 20).length < 9) { u.sum = 17; P('summon', 1.1); } else if (D < 2.9 && front < 0.9) P('bitewind', 0.42); else if (D < 9 && front < 0.5 && random() < 0.02) P('wind', 0.8); } break; }
      case 'wind': s.vx *= 0.8; s.vz *= 0.8; s.spd *= 0.8; s.mand = 1; if (tgt) this.face(u, atan2(tgt.st.x - s.x, tgt.st.z - s.z), dt, 2.2); if (u.kind === 'stag') { s.pitch = lerp(s.pitch, -0.10, 0.1); if (random() < dt * 14) this.fx.dustPuff(s.x - sin(s.yaw) * 2, s.y, s.z - cos(s.yaw) * 2, 2, 0.35); }
        if (u.pt <= 0) { if (u.kind === 'stag') { P('charge', 1.25); u.cy = s.yaw; u.hit = new Set(); A.heavy(); } else if (u.kind === 'spider') { const T = tgt?.st ?? H, D = min(13, hypot(T.x - s.x, T.z - s.z)), t = 0.55, a = atan2(T.x + (T.vx ?? 0) * 0.3 - s.x, T.z + (T.vz ?? 0) * 0.3 - s.z); u.fly = { y: s.y, vy: 14 * t * 0.5 + 0.8, vx: sin(a) * D / t * 0.92, vz: cos(a) * D / t * 0.92, spin: 0, boss: true, g: 14 }; P('pounce', 1.2); } else { for (let i = 0; i < 26; i++) { const a = s.yaw + R(-0.6, 0.6); this.jet(s.x + sin(a) * 1.2, s.y + 0.7, s.z + cos(a) * 1.2, sin(a) * R(5, 9), R(2, 4.5), cos(a) * R(5, 9), 4.5, 1, 0.4); } A.acid(); P('recover', 1.0); } } break;
      case 'charge': { const v = 10.5; s.vx = sin(u.cy) * v; s.vz = cos(u.cy) * v; s.x += s.vx * dt; s.z += s.vz * dt; s.spd = v; s.yaw = u.cy; this.each(s.x + sin(u.cy) * 1.5, s.z + cos(u.cy) * 1.5, 2.6, (o) => { if (o.side === 0 && !o.dead && !u.hit.has(o) && !o.latch) { u.hit.add(o); this.damage(o, d.atk, u); if (o === this.hero) { if (o.inv <= 0) o.kb = [s.vx * 1.1, s.vz * 1.1]; } else if (!o.dead) this.fling(o, 1.7, u); this.shake = 0.4; } }); if (random() < dt * 40) this.fx.dustPuff(s.x, s.y, s.z, 2, 0.5); if (u.pt <= 0 || hypot(s.x - u.hx, s.z - u.hz) > 19) { P('recover', 2.0); this.shake = max(this.shake, 0.3 * clamp(1 - dh / 25, 0, 1)); } break; }
      case 'pounce': if (!u.fly) { this.blast(s.x, s.z, 2.9, d.atk, u, 1.1); this.fx.dustPuff(s.x, s.y, s.z, 16, 0.7); A.heavy(); P('recover', 0.8); } break;
      case 'bitewind': s.vx *= 0.7; s.vz *= 0.7; s.spd *= 0.7; s.mand = 1; if (tgt) this.face(u, atan2(tgt.st.x - s.x, tgt.st.z - s.z), dt, 3); if (u.pt <= 0) { u.lun = 1; A.bite(); const k = u.r + 0.6; this.blast(s.x + sin(s.yaw) * k, s.z + cos(s.yaw) * k, 1.45, d.atk * 0.85, u, 0.7); P('hunt', R(0.5, 1.1)); } break;
      case 'shake': s.vx *= 0.8; s.vz *= 0.8; s.spd = 0; s.roll = sin(this.t * 34) * 0.22; s.lift = 0.3 * abs(sin(this.t * 17)) / 0.1 * 0.1; if (u.pt <= 0) { s.roll = 0; s.lift = 0; for (const o of this.units) if (o.latch?.e === u && random() < 1 / this.mods.grip) { this.damage(o, 3, u); if (!o.dead) this.fling(o, 1.3); } this.shake = 0.35; A.heavy(); P('recover', 0.9); } break;
      case 'summon': s.vx = s.vz = s.spd = 0; s.gas = 0.6; if (u.pt <= 0) { s.gas = 0; for (let i = 0; i < 3; i++) this.spawnRed(i ? 'red' : 'redmajor', 'guard', s.x + R(-3, 3), s.z + R(-3, 3)); this.fx.dustPuff(s.x, s.y, s.z, 14, 0.6, [0.7, 0.2, 0.08]); this.say('赤潮之母召来了援军！'); P('hunt', 1); } break;
      default: s.vx *= 0.85; s.vz *= 0.85; s.spd = hypot(s.vx, s.vz); s.pitch *= 0.9; if (u.pt <= 0) P(tgt ? 'hunt' : 'idle', 0.4);
    }
  }
  graze(u, dt) { const s = u.st; if (u.fear > 0) u.fear -= dt; if (u.gt === undefined || random() < dt * 0.12) u.gt = s.yaw + R(-1, 1); const v = u.d.spd * (u.fear > 0 ? 2 : 1), w = this.wet(s.x + sin(u.gt) * 3, s.z + cos(u.gt) * 3); if (w > -1 || hypot(s.x, s.z) > 100) u.gt = atan2(-s.x, -s.z); if (hypot(s.x, s.z) < 16) u.gt = atan2(s.x, s.z); this.face(u, u.gt, dt, 0.8); s.vx = sin(s.yaw) * v; s.vz = cos(s.yaw) * v; s.x += s.vx * dt; s.z += s.vz * dt; s.spd = v; u.ph += dt * v * 5; }

  /* ================================ 主更新 ================================ */
  update(dt0, inp) {
    if (this.slow > 0) this.slow -= dt0; const dt = dt0 * (this.slow > 0 ? 0.28 : 1); this.t += dt; const Hs = this.hero.st;
    this.grid.clear(); for (const u of this.units) if (!u.dead) { const k = Math.floor(u.st.x / 4) * 4096 + Math.floor(u.st.z / 4); let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(u); }
    this.heroCtl(dt, inp); this.director(dt);
    for (const u of this.units) {
      if (u.flash > 0) u.flash -= dt * 6; if (u.dead) { u.deadT += dt; continue; } if (u === this.hero) continue; u.gf = null; if (u.fly) { this.flying(u, dt); continue; } if (u.stun > 0) { u.stun -= dt; u.st.spd = 0; continue; }
      if (u.side === 0) this.ally(u, dt); else if (u.mode === 'graze') this.graze(u, dt); else this.enemy(u, dt); if (this.mods.regen && !u.side && this.t - (u.hurtT ?? -9) > 5) u.hp = min(u.max, u.hp + dt * 3);
    }
    this.moveItems(dt); this.shotsUpdate(dt); this.colony(dt); for (const s of this.sources) { if (!s.found && hypot(s.x - Hs.x, s.z - Hs.z) < 11) { s.found = true; if (!this.flags['f' + s.type]) { this.flags['f' + s.type] = 1; this.say({ seed: '发现草籽堆', crumb: '发现面包屑——来自巨人的馈赠', sugar: '发现糖块！纯粹的能量', aphid: '发现蚜虫群，它们会分泌蜜露' }[s.type]); } } if (s.type === 'aphid') { if (s.gone > 0) { s.gone -= dt; if (s.gone <= 0) { s.gone = 0; s.hp = 20; s.it[0].it.on = true; s.honey = 1; } } else if (!s.honey && (s.cool -= dt) <= 0) s.honey = 1; } }
    for (const i of this.items) if (!i.found && hypot(i.x - Hs.x, i.z - Hs.z) < 12) i.found = true;
    this.units = this.units.filter((u) => !(u.dead && u !== this.hero && !u.item && (u.gone || u.deadT > 16))); this.stat.squad = max(this.stat.squad, this.squad.length); this.stat.soldiers = this.count('soldier') + this.count('major'); this.stat.rooms = Object.values(this.col.rooms).reduce((a, b) => a + b, 0); this.goals(); this.shake *= exp(-dt0 * 5);
  }
  flying(u, dt) { const f = u.fly, s = u.st; f.vy -= (f.g ?? 16) * dt; f.y += f.vy * dt; s.x += f.vx * dt; s.z += f.vz * dt; const g = this.ground(s.x, s.z); if (!f.boss) { s.roll += f.spin * dt; s.pitch += f.spin * 0.6 * dt; } if (f.y <= g && f.vy < 0) { u.fly = null; s.roll = s.pitch = 0; s.vx = s.vz = s.spd = 0; if (!f.boss) { u.stun = 0.7; this.fx.dustPuff(s.x, g, s.z, 3, 0.18); } s.y = g; } else { const y = f.y; u.gf = () => y; } }
  moveItems(dt) {
    for (const i of this.items) {
      if (i.done) { i.shrink = max(0, i.shrink - dt * 2.4); i.y -= dt * 1.5; this.placeItem(i); if (i.unit) { i.unit.st.scale = i.shrink * (i.unit.d.scale ?? 1); } continue; } let n = 0; for (const u of i.carriers) if (u.at) n++; i.ready = n; const go = n >= i.need || (i.go && n >= i.need * 0.7);
      if (go) { if (!i.go) { i.go = 1; if (hypot(i.x - this.hero.st.x, i.z - this.hero.st.z) < 20) A.command(); } const v = min(2.7, 0.9 + 0.75 * n / i.need) * this.mods.spd, m = i.mv ??= { st: { x: i.x, z: i.z, vx: 0, vz: 0, spd: 0, yaw: i.yaw, turn: 0, y: 0 }, r: 0.9, d: { boss: true }, side: 0 }; m.st.x = i.x; m.st.z = i.z; m.st.y = this.ground(i.x, i.z); const d = this.steer(m, 0, 0, v, dt, 0.3); i.x = m.st.x; i.z = m.st.z; i.vx = m.st.vx; i.vz = m.st.vz; i.lifted = min(1, (i.lifted ?? 0) + dt * 2);
        this.fx.deposit(i.x, i.z, dt); if (d < 2.6) { i.done = true; i.shrink = 1; this.gain('food', i.value + this.mods.carry * 4); this.stat.hauled++; this.emit('gain', ['food', i.value]); A.goal(); for (const u of [...i.carriers]) { this.release(u); u.mode = u.kind === 'worker' ? 'idle' : 'guard'; } this.fx.dustPuff(i.x, i.y, i.z, 8, 0.4); } }
      else { i.go = 0; i.vx = i.vz = 0; i.lifted = max(0, (i.lifted ?? 0) - dt * 2); }
      const y = this.ground(i.x, i.z) + (i.lift ?? 0) + (i.lifted ?? 0) * (0.26 + 0.03 * sin(this.t * 9)); i.y = lerp(i.y, y, 1 - exp(-dt * 10)); if (i.unit) { i.unit.st.x = i.x; i.unit.st.z = i.z; i.unit.hoist = (i.lifted ?? 0) * 0.3; } else this.placeItem(i);
    }
    this.items = this.items.filter((i) => { if (i.done && i.shrink <= 0.02) { if (i.it) this.batch[i.type].remove(i.it); if (i.unit) { i.unit.item = null; i.unit.gone = true; } return false; } return true; });
  }
  shotsUpdate(dt) { const S = this.shots; if (!S) return; let n = 0; for (const p of S) { p.t += dt; p.vy -= 12 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const c = p.side ? [1.6, 0.42, 0.12] : [1.0, 1.35, 0.35]; if (random() < dt * 60) this.fx.add({ x: p.x, y: p.y, z: p.z, s: 0.045, gs: 0.35, life: 0.28, c: [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6], a: 0.22, k: 2 }); this.fx.add({ x: p.x, y: p.y, z: p.z, s: 0.034, life: 0.05, c, a: 1, k: 1 }); let hit = null; this.each(p.x, p.z, 3, (o, d) => { if (!hit && !o.dead && (p.side ? o.side === 0 : o.side !== 0) && d < o.r + 0.18 && p.y < o.st.y + o.r * 1.4 + 0.5) hit = o; }); if (hit) { this.damage(hit, p.dmg, p.side ? null : this.hero, true); this.fx.glow(p.x, p.y, p.z, [c[0], c[1], c[2]], 0.16, 0.22); continue; } if (p.y < this.ground(p.x, p.z) || p.t > 2) { this.fx.dustPuff(p.x, p.y, p.z, 1, 0.10, [c[0] * 0.5, c[1] * 0.5, c[2] * 0.4]); continue; } S[n++] = p; } S.length = n; }

  heroCtl(dt, inp) {
    const u = this.hero, s = u.st; if (u.dead) { if ((u.reT -= dt) <= 0) { u.dead = false; u.hp = u.max; s.dead = 0; s.scale = u.d.scale; s.x = 1.5; s.z = 1.5; s.init = false; u.inv = 2; u.deadT = 0; this.gain('food', -10); this.emit('respawn'); this.say(LINES.reborn); } return; }
    u.inv = max(0, u.inv - dt); u.bite = max(0, u.bite - dt); u.dash = max(0, u.dash - dt); u.dcd = max(0, (u.dcd ?? 0) - dt); u.acid = min(100, u.acid + dt * 9); if (this.t - (u.hurtT ?? -9) > 6) u.hp = min(u.max, u.hp + dt * (2.5 + this.col.rooms.honey * 2.5));
    const I = inp ?? { mx: 0, mz: 0, yaw: 0 }, m = hypot(I.mx, I.mz), sprint = I.sprint && m && u.stam > 1; u.stam = clamp(u.stam + dt * (sprint ? -17 : 15), 0, 100); s.carry = lerp(s.carry, u.carry?.it ? 1 : 0, dt * 6); s.alert = 0.7;
    if (I.dash && u.dcd <= 0 && u.stam > 18) { u.dash = 0.24; u.dcd = 0.55; u.inv = max(u.inv, 0.34); u.stam -= 18; const a = m ? atan2(I.mx, I.mz) + I.yaw : s.yaw; u.dv = [sin(a) * 15, cos(a) * 15]; this.fx.dustPuff(s.x, s.y, s.z, 6, 0.22); A.step(4); }
    const v = u.d.spd * this.sp(u) * (sprint ? 1.65 : 1) * (u.carry?.it ? 0.86 : 1) * (I.spray ? 0.45 : 1); let tx = 0, tz = 0; if (m) { const a = atan2(I.mx, I.mz) + I.yaw; tx = sin(a) * v; tz = cos(a) * v; } if (m) { const ah = this.ground(s.x + tx / v * 0.5, s.z + tz / v * 0.5) - s.y, q = clamp(1 - max(0, ah) * 0.4, 0.4, 1); tx *= q; tz *= q; }
    if (u.dash > 0) { s.vx = u.dv[0]; s.vz = u.dv[1]; } else { const k = 1 - exp(-dt * 11); s.vx = lerp(s.vx, tx, k); s.vz = lerp(s.vz, tz, k); } if (u.kb) { s.vx += u.kb[0]; s.vz += u.kb[1]; u.kb = null; } s.x += s.vx * dt; s.z += s.vz * dt; s.spd = hypot(s.vx, s.vz);
    const st = this.stems.get(Math.floor(s.x / 3) * 4096 + Math.floor(s.z / 3)); if (st) for (const o of st) { const ox = s.x - o[0], oz = s.z - o[1], d = hypot(ox, oz), rr = o[2] + 0.24; if (d < rr && d > 1e-3) { s.x = o[0] + ox / d * rr; s.z = o[1] + oz / d * rr; } } for (const b of this.units) if (b.d.boss && !b.dead) { const ox = s.x - b.st.x, oz = s.z - b.st.z, d = hypot(ox, oz), rr = b.r * 0.85; if (d < rr && d > 1e-3) { s.x = b.st.x + ox / d * rr; s.z = b.st.z + oz / d * rr; } }
    { const w = this.wet(s.x, s.z); if (w > 0) { const p = PLACES.puddle, ox = s.x - p[0], oz = (s.z - p[1]) * 1.25, l = hypot(ox, oz) || 1; s.x += ox / l * w; s.z += oz / l * w; } const e = hypot(s.x, s.z); if (e > 110) { s.x *= 110 / e; s.z *= 110 / e; } }
    if (I.spray || I.biteHeld) this.face(u, I.yaw, dt, 14); else if (s.spd > 0.4) this.face(u, atan2(s.vx, s.vz), dt, 11); else s.turn *= 0.7; if (s.spd > 1 && random() < dt * s.spd * 1.6) A.step();
    if (I.bite && u.bite <= 0) { u.bite = 0.34; u.combo = (u.combo + 1) % 3; u.lun = 1; A.bite(); const f = u.combo === 0 ? 1.9 : 1, ax = s.x + sin(s.yaw) * 0.8, az = s.z + cos(s.yaw) * 0.8; let hit = 0; this.each(ax, az, 3.4, (o, d) => { if (o.side !== 0 && !o.dead && d < o.r + 0.75 && hit < 3) { hit++; this.damage(o, u.d.atk * this.mods.atk * this.mods.hero * f, u); if (!o.d.boss && !o.dead && f > 1) { o.stun = 0.35; o.st.vx = sin(s.yaw) * 5; } } }); if (hit) { this.shake = max(this.shake, f > 1 ? 0.22 : 0.1); if (f > 1) this.slow = max(this.slow, 0.05); } }
    if (u.lun > 0) { u.lun = max(0, u.lun - dt * 4.5); s.lunge = sin(u.lun * PI) * 1.0; s.mand = 0.2 + sin(u.lun * PI) * 1.0; } else { s.lunge = 0; s.mand = lerp(s.mand, u.carry?.it ? 0.55 : 0.1, dt * 6); }
    const sp = I.spray && u.acid > 3; s.gas = lerp(s.gas, sp ? 1.25 : 0, dt * 9); s.pitch = lerp(s.pitch, sp ? 0.18 : 0, dt * 9); if (sp) { u.acid -= dt * 30 * this.mods.acidCost; if ((u.jt = (u.jt ?? 0) - dt) <= 0 && s.gas > 0.6) { u.jt = 0.035; const c = cos(I.pitch ?? 0); this.jet(s.x + sin(I.yaw) * 0.55, s.y + 0.22, s.z + cos(I.yaw) * 0.55, sin(I.yaw) * 10 * c, 2.2 - (I.pitch ?? 0) * 5, cos(I.yaw) * 10 * c, 1.5 * this.mods.acid, 0, 0.35); A.acid(); } }
    if (I.use) this.use(); if (u.carry && hypot(s.x, s.z) < HOLE + 0.5) this.deliver(u);
    const seen = this.near(s.x, s.z, 15, (o) => o.side === 1 && !o.dead && (!o.d.boss || o.phase !== 'idle')); this.combat = seen ? min(1, (this.combat ?? 0) + dt) : max(0, (this.combat ?? 0) - dt * 0.25);
  }
  // E 键可执行的动作
  action() {
    const s = this.hero.st, u = this.hero; if (hypot(s.x, s.z) < 4.2 && !u.carry) return { k: 'nest', t: '进入蚁巢' }; if (u.carry) return { k: 'drop', t: '放下' + ({ seed: '草籽', crumb: '面包屑', sugar: '糖粒', aphid: '蜜露' }[u.carry.src] ?? '') };
    let b = null, bd = 1e9; for (const q of this.sources) { const rr = { seed: 1.0, crumb: 0.9 + (q.sc ?? 0), sugar: 2.8, aphid: 1.2 }[q.type]; if (hypot(q.x - s.x, q.z - s.z) > rr + 2.4) continue; for (const e of (q.it.length ? q.it : [q])) { const d = hypot(e.x - s.x, e.z - s.z); if (d < rr && d < bd && (q.type !== 'aphid' || q.honey)) { bd = d; b = { k: 'take', q, e, t: { seed: '衔起草籽', crumb: '撕下面包屑', sugar: '啃下糖粒', aphid: '轻触蚜虫，采集蜜露' }[q.type] }; } } } return b;
  }
  use() { const a = this.action(), u = this.hero; if (!a) return; if (a.k === 'nest') return this.emit('nest'); if (a.k === 'drop') { this.dropCarry(u); return; } if (a.q.type === 'seed') { const i = a.q.it.indexOf(a.e); a.q.it.push(a.q.it.splice(i, 1)[0]); } this.take(u, a.q); u.lun = 0.6; }
  // 准星指向：敌人 > 重物 > 食物源 > 地面
  look(cam) {
    const o = cam.position, d = new THREE.Vector3(); cam.getWorldDirection(d); let b = null, bs = 0.075; const test = (x, y, z, r, v) => { const dx = x - o.x, dy = y - o.y, dz = z - o.z, t = dx * d.x + dy * d.y + dz * d.z; if (t < 0.5 || t > 46) return; const off = max(0, hypot(dx - d.x * t, dy - d.y * t, dz - d.z * t) - r) / t; if (off < bs) { bs = off + 1e-4; b = { ...v, x, y, z }; } };
    for (const u of this.units) if (u.side && !u.dead) test(u.st.x, u.st.y + u.r * 0.5, u.st.z, u.r, { unit: u }); if (!b) for (const i of this.items) if (!i.done) test(i.x, i.y, i.z, i.unit ? i.unit.r : i.sc, { item: i }); if (!b) for (const s of this.sources) if (!s.gone) test(s.x, this.ground(s.x, s.z) + 0.2, s.z, { seed: 1.6, crumb: 0.9, sugar: 2, aphid: 0.5 }[s.type], { source: s });
    let p = null; for (let t = 1; t < 40; t += 0.5) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < this.ground(x, z)) { p = { x, y, z }; break; } } if (b) return b; return p ? { p, ...p } : null;
  }

  /* ================================ 殖民地与导演 ================================ */
  colony(dt) {
    const c = this.col, n = this.units.reduce((a, u) => a + (!u.side && !u.dead ? 1 : 0), 0); c.food = max(0, c.food - n * 0.0032 * dt); c.food = min(this.cap('food'), c.food + c.rooms.fungus * 0.2 * dt); c.queen = min(c.queenMax, c.queen + dt * 0.8);
    if (c.food <= 0) { if ((this.starve = (this.starve ?? 20) - dt) <= 0) { this.starve = 24; const w = this.units.find((u) => !u.side && !u.dead && u.kind === 'worker'); if (w && this.count('worker') > 6) { this.damage(w, 99, null, true); this.say('粮仓空了，有工蚁饿死了！'); } } } else this.starve = 20;
    const sp = this.mods.hatch * (1 + 0.15 * c.rooms.nursery); for (const b of c.brood) { b.t += dt * sp; if (b.t >= b.dur) { b.done = true; this.hatch(b.k); } } c.brood = c.brood.filter((b) => !b.done); while (c.queue.length && c.brood.length < this.cap('brood')) { const k = c.queue.shift(); c.brood.push({ k, t: 0, dur: BROOD[k].t, id: random() }); }
    if (c.dig) { c.dig.t += dt; if (random() < dt * 5) A.dig(); if (c.dig.t >= c.dig.dur) { const d = c.dig; c.dig = null; c.slots[d.slot] = { type: d.type, lv: (c.slots[d.slot]?.lv ?? 0) + 1 }; c.rooms[d.type]++; this.emit('built', d); A.goal(); this.say(`${ROOMS[d.type].name}${c.slots[d.slot].lv > 1 ? '扩建' : ''}完成`); } }
  }
  lay(k) { const b = BROOD[k], c = this.col; if (k !== 'worker' && !c.rooms.barracks) return '需要先挖掘兵营'; if (k === 'major' && !this.stat.stag) return '击败锹甲后解锁'; const pend = (f) => c.queue.filter(f).length + c.brood.filter((q) => f(q.k)).length; if (k === 'worker' ? this.count('worker') + pend((q) => q === 'worker') >= this.cap('worker') : this.count('soldier') + this.count('major') + pend((q) => q !== 'worker') >= this.cap('soldier')) return k === 'worker' ? '工蚁已达上限' : '兵力已达上限，扩建兵营'; if (c.food < b.food) return '食物不足'; if (c.honey < b.honey) return '蜜露不足'; if (c.queue.length > 11) return '产卵队列已满'; c.food -= b.food; c.honey -= b.honey; c.queue.push(k); return null; }
  buildCost(type, lv) { return Math.round(ROOMS[type].cost * (1 + lv * 0.8)); }
  build(slot, type) { const c = this.col, lv = c.slots[slot]?.lv ?? 0, cost = this.buildCost(type, lv); if (c.dig) return '工蚁正在挖掘另一处'; if (lv >= ROOMS[type].max) return '已达最高等级'; if (c.food < cost) return '食物不足'; c.food -= cost; c.dig = { slot, type, t: 0, dur: 9 + lv * 4 }; return null; }
  director(dt) {
    const pt = this.time; this.time += dt / DAY; if (this.time >= 1) { this.time -= 1; this.day++; this.dawn(); }
    if (pt < 0.61 && this.time >= 0.61) { this.say(LINES.night); this.emit('save'); }
    if (this.day >= 2 && !this.stat.redqueen && pt < 0.68 && this.time >= 0.68) { const n = min(26, Math.round((3 + this.day * 2.4) * this.D.raid)); for (let i = 0; i < n; i++) { const u = this.spawnRed(i % 6 === 5 ? 'redmajor' : 'red', 'raid', RED[0] * 0.62 + R(-6, 6), RED[1] * 0.62 + R(-6, 6)); u.raid = true; } this.say(LINES.raid, true); this.emit('alarm'); A.alarm(); }
    if (this.stormAt < 1 && pt < this.stormAt && this.time >= this.stormAt) { this.stormT = 80; this.say(LINES.storm, true); } if (this.stormT > 0) this.stormT -= dt; const q = this.stormT > 0 ? 1 : 0; this.storm += clamp(q - this.storm, -dt * 0.05, dt * 0.09); if (this.storm > 0.6 && random() < dt * 0.09) { this.emit('flash'); } if (this.storm > 0.5 && random() < dt * 0.10 && !this.hero.dead) { const s = this.hero.st; if (hypot(s.x, s.z) > 5) { const x = s.x + R(-2.5, 2.5), z = s.z + R(-2.5, 2.5); this.fx.splash(x, this.ground(x, z), z, 2.4); this.fx.splash(x, this.ground(x, z), z, 2); if (hypot(x - s.x, z - s.z) < 0.7) { this.damage(this.hero, 5, null); this.hero.kb = [(s.x - x) * 6, (s.z - z) * 6]; } } }
    // 红蚁巢守军补员；清空守军后女王现身
    if (!this.stat.redqueen) { const g = this.units.filter((u) => u.side === 1 && !u.dead && (u.kind === 'red' || u.kind === 'redmajor') && hypot(u.st.x - RED[0], u.st.z - RED[1]) < 26).length, dh = hypot(this.hero.st.x - RED[0], this.hero.st.z - RED[1]); this.redT = (this.redT ?? 0) - dt; if (this.redT <= 0) { this.redT = 26; if (g < this.redCap && dh > 34) this.spawnRed('red', 'guard'); } if (!this.rq && dh < 24 && g <= 4 && this.stat.stag && this.stat.spider) { const q = this.rq = this.spawn('redqueen', RED[0], RED[1], 1); q.mode = 'boss'; q.hx = RED[0]; q.hz = RED[1]; q.phase = 'hunt'; q.pt = 1.5; this.fx.dustPuff(RED[0], q.st.y, RED[1], 30, 1); this.emit('boss', q); this.say('赤潮之母从地底现身！', true); A.screech(); } }
    if (this.stat.milked > 3 && (this.ladyT = (this.ladyT ?? 60) - dt) <= 0) { this.ladyT = R(110, 170); if (this.units.filter((u) => u.kind === 'lady' && !u.dead).length < 2) { const [x, z] = PLACES.aphid, a = R(0, 6.28), u = this.spawn('lady', x + cos(a) * 20, z + sin(a) * 20, 1); u.mode = 'eat'; u.hx = u.st.x; u.hz = u.st.z; this.say('一只瓢虫盯上了蚜虫牧场'); } }
  }
  dawn() {
    this.emit('dawn'); A.dawn(); this.stormAt = random() < 0.5 ? R(0.18, 0.48) : 9; this.redCap = min(24, 14 + this.day); const r = R; for (let k = 0; k < 10; k++) { const a = r(0, 6.28), d = r(14, 62), x = cos(a) * d, z = sin(a) * d; if (this.wet(x, z) > -2 || this.sources.length > 75) continue; const s = { type: 'seed', x, z, n: 8, claimed: 0, found: d < 24, it: [] }; for (let i = 0; i < 8; i++) { const px = x + r(-1.3, 1.3), pz = z + r(-1.3, 1.3); s.it.push({ x: px, z: pz, it: this.batch.seed.add(mat4(px, this.ground(px, pz) + 0.14, pz, r(0.8, 1.1), r(0, 6), r(-0.3, 0.3), r(-0.3, 0.3))) }); } this.sources.push(s); }
    for (let k = 0; k < 2; k++) { if (this.items.filter((i) => i.type === 'berry').length > 10) break; const a = r(0, 6.28), d = r(18, 60), x = cos(a) * d, z = sin(a) * d; if (this.wet(x, z) < -2) this.addItem({ type: 'berry', sc: r(0.85, 1.15), value: 45, need: 6, max: 12, lift: 0.85 }, x, z); } if (this.units.filter((u) => u.kind === 'cater' && !u.dead).length < 4) { const a = r(0, 6.28), u = this.spawn('cater', cos(a) * 50, sin(a) * 50, 2); u.mode = 'graze'; }
  }
  draw3() { const pool = CARDS.filter((c) => (this.cards[c.id] ?? 0) < c.max), out = []; while (out.length < 3 && pool.length) { let s = pool.reduce((a, c) => a + c.w, 0) * random(), i = 0; while ((s -= pool[i].w) > 0) i++; out.push(pool.splice(i, 1)[0]); } return out; }
  choose(c) { this.cards[c.id] = (this.cards[c.id] ?? 0) + 1; c.f(this); A.goal(); }
  goals() { const g = GOALS[this.goal]; if (!g || this.over) return; if (this.stat[g.k] - (this.goalBase ?? 0) >= g.n) { for (const k in g.r) this.gain(k, g.r[k]); this.emit('goal', g); A.goal(); this.goal++; const n = GOALS[this.goal]; this.goalBase = n && ['hauled', 'hatched'].includes(n.k) ? this.stat[n.k] : 0; } }
  goalInfo() { const g = GOALS[this.goal]; if (!g) return null; let at = PLACES[g.at], H = this.hero.st; if (g.at === 'food') { let bd = 1e9; if (this.hero.carry) at = HOME; else for (const s of this.sources) if (s.type === 'seed') { const d = hypot(s.x - H.x, s.z - H.z); if (d < bd) { bd = d; at = [s.x, s.z]; } } } if (g.at === 'berry') { let bd = 1e9; for (const i of this.items) if (i.type === 'berry') { const d = hypot(i.x, i.z); if (d < bd) { bd = d; at = [i.x, i.z]; } } } return { ...g, i: this.goal, p: min(g.n, Math.floor(this.stat[g.k] - (this.goalBase ?? 0))), at }; }
  win() { this.over = 'win'; setTimeout(() => this.emit('end', 'win'), 4200); } lose() { if (this.over) return; this.over = 'lose'; this.emit('end', 'lose'); }

  /* ================================ 绘制 ================================ */
  render(dt, t, cam, hidden) {
    for (const k in this.crowds) this.crowds[k].begin(); const c = cam.position;
    for (const u of this.units) {
      const s = u.st, cr = this.crowds[u.d.crowd], dist = hypot(s.x - c.x, s.y - c.y, s.z - c.z); if (u.gone && !u.item) continue; if (u.dead) s.dead = min(1, s.dead + dt * 2.2); if (dist > 95 && !u.d.boss) continue; const o = cr.slot(); if (o < 0) continue;
      let sink = u.dead && !u.item && u.deadT > 12 ? (u.deadT - 12) * 0.08 : 0; const gf = u.gf ?? (u.hoist || sink ? (x, z) => this.ground(x, z) + (u.hoist ?? 0) - sink : this.ground);
      if (u.d.chain) this.caterpillar(u, dt, gf, cr.data, o); else animate(s, dist > 40 ? min(dt * 1, 0.05) : dt, t, gf, cr.data, o); if (u.d.big) u.body.set(cr.data.subarray(o, o + 12)); if (u.gf && u.fly) s.y = u.fly.y;
      const f = 1 + max(0, u.flash) * 1.4, g = (s.fat ?? 0) * 0.55; if (u === this.hero) cr.commit(dist, 1.12 * f, 1.05 * f, 0.95 * f, 0.02 + g); else cr.commit(dist, f, f, f, g);
      if (u.carry?.it) { const i = u.carry, d = cr.data, h = o + 3 * 12, k = i.type === 'seed' ? 0.30 : 0.29; const x = ptx(d, h, 0, -0.02, k), y = pty(d, h, 0, -0.02, k), z = ptz(d, h, 0, -0.02, k); i.it.m.copy(mat4(x, y + 0.02, z, i.sc, s.yaw + (i.type === 'seed' ? PI / 2 : 0), 0.15)); }
    }
    for (const k in this.crowds) this.crowds[k].end(); for (const a of this.aphids) if (!a.gone) { const e = a.it[0].it, q = a.honey ? 1 : 0.5; e.m.copy(mat4(a.x, this.w.terrain.bare(a.x, a.z) + 0.16 * a.sc, a.z, a.sc * (1 + 0.02 * sin(t * 2 + a.seed)), a.yaw + 0.1 * sin(t * 0.7 + a.seed))); e.t[3] = a.honey ? 0.12 : 0; }
    for (const i of this.items) if (i.it) i.it.on = hypot(i.x - c.x, i.y - c.y, i.z - c.z) > i.sc * 1.5; for (const k in this.batch) this.batch[k].update(c);
  }
  caterpillar(u, dt, gf, out, o) { // 链式身体：沿行走轨迹排列体节，叠加蠕动波
    const s = u.st, S = CATER.scale, L = CATER.seg * S * 0.92; if (!u.dead) { const T = u.trail; if (!T.length || hypot(T[0][0] - s.x, T[0][1] - s.z) > 0.05) { T.unshift([s.x, s.z]); if (T.length > 140) T.pop(); } if (T.length < 100) for (let i = T.length; i < 110; i++) T.push([s.x - sin(s.yaw) * i * 0.05, s.z - cos(s.yaw) * i * 0.05]); }
    const at = (d) => { const T = u.trail; if (u.dead) { const k = d - 2.2; return [s.x - sin(s.yaw + d * 0.25) * k, s.z - cos(s.yaw + d * 0.25) * k]; } let a = [s.x, s.z]; for (const b of T) { const q = hypot(b[0] - a[0], b[1] - a[1]); if (d <= q) { const f = q ? d / q : 0; return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)]; } d -= q; a = b; } return a; }; let pp = null; const pts = [];
    for (let i = 0; i <= 13; i++) { const w = u.dead ? 0 : max(0, sin(u.ph - i * 0.85)), p = at(i * L * (1 - 0.0)); pts.push([p[0], gf(p[0], p[1]) + S * (u.dead ? 0.62 : 0.88 + w * 0.30), p[1]]); } const sq = 1;
    for (let i = 0; i < 13; i++) { const a = pts[i], b = pts[i + 1], dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2]; if (i === 0) aim(a[0] + dx * 0.25, a[1] + 0.05, a[2] + dz * 0.25, dx, dy - 0.02, dz, u.dead ? 0.8 : 0, u.dead ? -0.6 : 1, 0, out, o, 1); if (i < 12) aim(a[0], a[1], a[2], dx, dy, dz, u.dead ? 0.8 : 0, u.dead ? -0.6 : 1, 0, out, o + (1 + i) * 12, sq); } s.y = pts[0][1] - S; }

  /* ================================ 存档 ================================ */
  save() { const c = this.col; return { v: 3, diff: this.diff, day: this.day, time: this.time, goal: this.goal, goalBase: this.goalBase, stat: this.stat, cards: this.cards, flags: this.flags, col: { food: c.food, honey: c.honey, queen: c.queen, rooms: c.rooms, slots: c.slots, brood: c.brood, queue: c.queue, dig: c.dig }, n: { worker: this.count('worker'), soldier: this.count('soldier'), major: this.count('major') }, hero: [this.hero.st.x, this.hero.st.z], when: Date.now() }; }
  load(d) { Object.assign(this, { day: d.day, time: d.time, goal: d.goal, goalBase: d.goalBase, flags: d.flags }); Object.assign(this.stat, d.stat); Object.assign(this.col, d.col); for (const id in d.cards) { const c = CARDS.find((e) => e.id === id); if (!c || c.max > 50) continue; for (let i = 0; i < d.cards[id]; i++) c.f(this); this.cards[id] = d.cards[id]; } for (const k in d.n) for (let i = 0; i < d.n[k]; i++) { const u = this.hatch(k, true); u.st.x = R(-7, 7); u.st.z = R(-7, 7); u.st.init = false; } if (d.hero) { this.hero.st.x = d.hero[0]; this.hero.st.z = d.hero[1]; } this.stormAt = 9; }
}
