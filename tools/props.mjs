// 静物：岩石、种子、浆果、面包屑、伞菌、橡果、松果、蜗牛壳、枯枝、琥珀
import * as s from './sdf.mjs';
const { ell, sph, cap, tube, sun, sub, uni, symX, disp, gauss, sstep, sat, mix, mix3, hex, noise, fbm, worley, hypot, abs, min, max, cos, sin, PI, atan2, floor, pow, smax, smin } = s;
const P = (c, rough, thin = 0, detail = 0, irid = 0) => ({ c, rough, thin, detail, irid });
const one = (name, scale, parts, o = {}) => ({ name, scale, bones: ['root'], parts: parts.map((p) => ({ bone: 'root', ...p })), hairColor: [1, 0.9, 0.7], ...o });

const rock = (seed, col, flat, cr) => () => {
  const f = (x, y, z) => { const w = worley(x * 1.1 + seed, y * 1.1, z * 1.1), k = ell(0, 0, 0, 1, flat, 0.86)(x, y, z); return k + 0.30 * (fbm(x * 0.9 + seed, y * 0.9, z * 0.9, 5)) - cr * 0.22 * (0.6 - w[0]) + 0.05 * sstep(0.08, 0.0, w[1] - w[0]) * cr + 0.012 * noise(x * 16, y * 16, z * 16); };
  return one('rock', 1, [{ f, bb: [-1.35, -1.1, -1.25, 1.35, 1.1, 1.25], res: 96, tris: 5200, aoR: 0.35, mat: (x, y, z, n) => { const a = fbm(x * 2 + seed, y * 2, z * 2), b = noise(x * 11, y * 11, z * 11), v = sstep(0.05, 0.0, abs(fbm(x * 1.4, y * 1.4 + seed, z * 1.4, 3))) * 0.5, li = sstep(0.18, 0.34, fbm(x * 2.6 + 9, y * 2.6, z * 2.6 + seed)) * sstep(0.0, 0.5, n[1]); let c = mix3(col[0], col[1], sat(0.5 + a * 1.2 + b * 0.25)); c = mix3(c, col[2], v); c = mix3(c, hex(0x8a8f5c), li * 0.75); return P(c, 0.86 - 0.08 * b, 0, 1); } }], { lods: [1, 0.25, 0.06, 0.02] });
};
function seed() { // 向日葵式条纹种子 + 油质体
  const f = (x, y, z) => { const t = (z + 1) / 2, r = 0.44 * pow(sin(PI * sat(0.06 + 0.9 * pow(sat(t), 1.25))), 0.75); return (hypot(x, y * 1.7, z - max(-1, min(1, z))) - r) * 0.62 + 0.008 * sin(atan2(y * 1.7, x) * 22) * sstep(0.1, 0.3, r); };
  return one('seed', 0.62, [{ f, bb: [-0.55, -0.4, -1.1, 0.55, 0.4, 1.1], res: 90, tris: 3000, mat: (x, y, z) => { const a = atan2(y * 1.7, x), st = sstep(-0.1, 0.35, sin(a * 7 + 0.6 * noise(z * 2, 1, 1))); return P(mix3(hex(0x2a211b), hex(0xc9b48c), st * 0.85), 0.42, 0.05, 0.6); } }, { f: sun(0.08, ell(0, 0, -1.08, 0.17, 0.13, 0.2), ell(0.03, 0.03, -1.2, 0.12, 0.11, 0.12)), bb: [-0.25, -0.2, -1.38, 0.25, 0.22, -0.85], res: 40, tris: 500, mat: () => P(hex(0xf0dca0), 0.3, 0.8, 0.1) }]);
}
function berry() { // 野树莓：小核果簇
  const pts = [], n = 74; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, y = 1 - 2 * t * 0.93, r = Math.sqrt(1 - y * y), a = i * 2.39996; pts.push([cos(a) * r * 0.80, y * 0.92, sin(a) * r * 0.80]); }
  const f = (x, y, z) => { let d = ell(0, 0, 0, 0.72, 0.84, 0.72)(x, y, z); for (const p of pts) { const e = hypot(x - p[0], y - p[1], z - p[2]) - 0.225; d = smin(d, e, 0.02); } return d; };
  return one('berry', 1, [{ f, bb: [-1.15, -1.25, -1.15, 1.15, 1.25, 1.15], res: 116, tris: 9000, aoR: 0.25, mat: (x, y, z, n, a) => { let m = 9, k = 0; pts.forEach((p, i) => { const d = hypot(x - p[0], y - p[1], z - p[2]); if (d < m) { m = d; k = i; } }); return P(mix3(hex(0x8c0a1c), hex(0xd8203a), sat(0.45 + 0.5 * noise(k * 3.3, 2, 1) + 0.3 * (y + 0.3))), 0.13, 0.85, 0); }, hair: [{ n: 70, len: [0.2, 0.36], r: 0.007, up: 1, back: 0.1, w: () => 1, color: () => hex(0xb06a3a) }] }]);
}
const crumb = () => one('crumb', 1, [{ f: (x, y, z) => { let d = ell(0, 0, 0, 1, 0.8, 0.9)(x, y, z) + 0.32 * fbm(x * 1.1 + 3, y * 1.1, z * 1.1, 4); const w = worley(x * 2.4, y * 2.4, z * 2.4), w2 = worley(x * 5.5, y * 5.5, z * 5.5); d = smax(d, 0.36 / 2.4 * 1.0 - w[0] / 2.4, 0.05); d = smax(d, 0.30 / 5.5 - w2[0] / 5.5, 0.03); return d * 0.8; }, bb: [-1.3, -1.1, -1.2, 1.3, 1.1, 1.2], res: 120, tris: 11000, aoR: 0.3, mat: (x, y, z, n, a) => { const cr = sstep(0.35, 0.65, y + 0.4 * fbm(x, y, z)); return P(mix3(mix3(hex(0xc89850), hex(0xeccb94), a), hex(0x8a4a18), cr * 0.85), 0.85, 0.2, 0.1); } }]);

function mushroom() { // 毒蝇伞
  const parts = [], R = 5, capY = 7.4;
  const prof = (r) => 2.3 * Math.sqrt(max(0, 1 - pow(r / R, 2.2)));
  const warts = []; const rn = s.rng(5); for (let i = 0; i < 74; i++) { const r = Math.sqrt(rn()) * R * 0.95, a = i * 2.4 + rn(); warts.push([cos(a) * r, r, sin(a) * r, (0.16 + 0.24 * rn()) * (1 - 0.4 * r / R)]); }
  const cp = (x, y, z) => { const r = hypot(x, z) * (1 + 0.03 * noise(x * 0.5, 1, z * 0.5)), Y = y - capY; const top = (Y - prof(r)) * 0.72, rr = R - r, bot = -(Y - (0.55 * pow(r / R, 2) * -0.3 + 0.10)); let d = smax(top, bot, 0.35); d = smax(d, -(rr) * 0.8, 0.3);
    return d + 0.014 * cos(atan2(z, x) * 110) * sstep(0.86, 0.97, r / R) * sstep(-0.2, 0.3, Y); };
  const capF = (x, y, z) => { let d = cp(x, y, z); for (const w of warts) { const dx = x - w[0], dz = z - w[2], q = hypot(dx, dz); if (q > 0.8) continue; const wy = capY + prof(w[1]); d = smin(d, hypot(dx, (y - wy) * 1.5, dz) - w[3] * (0.9 + 0.25 * noise(x * 6, y * 6, z * 6)), 0.10); } return d; };
  parts.push({ f: capF, bb: [-5.4, 6.9, -5.4, 5.4, 10.4, 5.4], res: 190, tris: 26000, aoR: 0.6, mat: (x, y, z, n) => { const r = hypot(x, z); let w = 0; for (const q of warts) { const d = hypot(x - q[0], (y - capY - prof(q[1])) * 1.5, z - q[2]) - q[3]; w = max(w, sstep(0.10, 0.02, d)); } const v = fbm(x * 0.6, y * 0.6, z * 0.6), c = mix3(mix3(hex(0xa80f06), hex(0xd8340c), sat(0.35 + v + 0.5 * r / R - 0.2)), hex(0xe88a2c), sstep(0.9, 1.02, r / R) * 0.6); return n[1] < -0.35 ? P(hex(0xe8dcc0), 0.7, 0.4) : P(mix3(c, hex(0xf0e6cc), w), mix(0.17, 0.75, w), mix(0.22, 0.4, w), 0.15); } });
  // 菌褶
  const gill = (x, y, z) => { const r = hypot(x, z), a = atan2(z, x), n = 96, sp = 2 * PI * r / n, q = a / (2 * PI) * n, d = (abs(q - Math.round(q))) * sp - 0.035; const Y = y - capY; return max(d * 0.8, r - R * 0.965, 0.75 - r, Y - 0.35, -(Y + 0.62 * sin(PI * sat((r - 0.6) / (R * 0.97 - 0.6))) + 0.02)); };
  parts.push({ f: gill, bb: [-4.95, 6.6, -4.95, 4.95, 7.8, 4.95], res: 230, tris: 26000, aoR: 0.4, mat: () => P(hex(0xf0e6d0), 0.6, 0.65) });
  const st = sun(0.5, (x, y, z) => { const t = sat(y / 7.6), bx = 0.35 * sin(t * 2.2), r = mix(1.02, 0.62, sstep(0, 0.9, t)) + 0.55 * gauss(t, 0.16); return (hypot(x - bx, y - t * 7.6, z) - r) * 0.9 + 0.02 * noise(x * 3, y * 1.2, z * 3) + 0.05 * pow(0.5 + 0.5 * cos(y * 5.2), 8) * sstep(1.9, 0.6, y); }, ell(0, 0.1, 0, 1.5, 0.75, 1.5));
  const ring = (x, y, z) => { const r = hypot(x - 0.32, z), a = atan2(z, x - 0.32), Y = y - (5.5 - 0.42 * (r - 0.6) - 0.10 * sin(a * 9) * sstep(0.7, 1.5, r)); return max(abs(Y) - 0.05, r - 1.55 - 0.08 * sin(a * 5)) * 0.7; };
  parts.push({ f: sun(0.1, st, ring), bb: [-2, -0.8, -2, 2.1, 7.8, 2], res: 150, tris: 9000, aoR: 0.6, mat: (x, y, z) => P(mix3(hex(0xf0e8d4), hex(0xb09a70), sat(sstep(2.4, 0, y) * 0.6 + 0.3 * noise(x * 2, y * 2, z * 2))), 0.72, 0.35, 0.15) });
  return one('mushroom', 1, parts, { lods: [1, 0.25, 0.06, 0.02] });
}
function mycena() { // 细长小菇：半透明钟形伞 + 条纹
  const H = 6, prof = (r) => 1.25 * pow(max(0, 1 - pow(r / 1.35, 2.4)), 0.7);
  const cp = (x, y, z) => { const r = hypot(x, z), a = atan2(z, x), Y = y - H; return smax((Y - prof(r)) * 0.6, -(Y - prof(r) * 0.86 + 0.13), 0.06) + 0.028 * (0.5 + 0.5 * cos(a * 34)) * sstep(0.35, 1.1, r); };
  const gl = (x, y, z) => { const r = hypot(x, z), q = atan2(z, x) / (2 * PI) * 34, Y = y - H; return max(abs(q - Math.round(q)) * 2 * PI * r / 34 - 0.018, r - 1.24, 0.12 - r, Y - prof(r) * 0.9, -(Y - prof(r) * 0.86 + 0.42)) * 0.8; };
  return one('mycena', 1, [{ f: uni(cp, gl), bb: [-1.5, H - 0.6, -1.5, 1.5, H + 1.4, 1.5], res: 150, tris: 14000, aoR: 0.25, mat: (x, y, z, n) => { const r = hypot(x, z); return P(mix3(hex(0xa07a50), hex(0xe8d4b0), sat(r / 1.3 + 0.2 * noise(x * 3, y * 3, z * 3))), 0.4, 0.95, 0.1); } },
    { f: (x, y, z) => { const t = sat(y / H), bx = 0.45 * sin(t * PI) * (1 - t); return hypot(x - bx, y - t * H, z) - mix(0.17, 0.10, t) - 0.12 * gauss(t, 0.05); }, bb: [-0.35, -0.3, -0.35, 0.6, H + 0.2, 0.35], res: 100, tris: 900, mat: (x, y) => P(mix3(hex(0x8a6038), hex(0xe0d0b0), y / H), 0.45, 0.8, 0.1) }]);
}
function acorn() {
  const nut = (x, y, z) => { const t = sat((y + 1.2) / 2.6), r = 0.98 * pow(sin(PI * sat(0.10 + 0.86 * pow(t, 1.15))), 0.62); return (hypot(x, z, y - max(-1.2, min(1.4, y))) - r * (t > 0.985 ? 0.4 : 1)) * 0.7 + 0.005 * sin(atan2(z, x) * 40); };
  const cp = (x, y, z) => { const b = max(ell(0, 0.55, 0, 1.2, 1.0, 1.2)(x, y, z), -(y - 0.42)), a = atan2(z, x), h = y * 5.5, row = floor(h), q = a / (2 * PI) * 22 + (row & 1) * 0.5, u = q - Math.round(q), v = h - row - 0.5; return b - 0.09 * sstep(0.62, 0.0, hypot(u * 1.1, v * 0.9)) * sstep(1.55, 1.3, y); };
  return one('acorn', 1, [{ f: nut, bb: [-1.1, -1.5, -1.1, 1.1, 1.5, 1.1], res: 90, tris: 3500, mat: (x, y, z) => P(mix3(hex(0x5a3210), hex(0xa8702c), sat(0.4 + 0.4 * sin(atan2(z, x) * 13 + noise(x, y, z)) * 0.4 + 0.3 * noise(x * 2, y, z * 2) - y * 0.2)), 0.22, 0.05, 0.3) }, { f: sun(0.08, cp, tube([[0, 1.45, 0, 0.17], [0.1, 1.8, 0.05, 0.12], [0.28, 2.1, 0.05, 0.13]], 0.05)), bb: [-1.35, 0.3, -1.35, 1.35, 2.3, 1.35], res: 120, tris: 9000, aoR: 0.2, mat: (x, y, z, n, a) => P(mix3(hex(0x4a3420), hex(0x9a7c54), a), 0.85, 0, 0.3) }]);
}
function pinecone() {
  const parts = [cap(0, -2.6, 0, 0, 2.4, 0, 0.55, 0.3)], sc = [], N = 88;
  for (let i = 0; i < N; i++) { const t = i / N, a = i * 2.39996, y = -2.5 + t * 5.0, L = 2.0 * pow(sin(PI * sat(0.12 + t * 0.80)), 0.7), up = mix(-0.15, 1.3, pow(t, 1.4)); sc.push({ a, y, L, up }); }
  const f = (x, y, z) => { let d = parts[0](x, y, z); const a = atan2(z, x), r = hypot(x, z); for (const q of sc) { if (abs(y - q.y - q.up * r * 0.4) > 1.1) continue; const ca = cos(q.a), sa = sin(q.a), rx = x * ca + z * sa, rz = -x * sa + z * ca, ry = y - q.y; if (rx < -0.2) continue; const cu = cos(q.up * 0.6), su = sin(q.up * 0.6), px = rx * cu + ry * su, py = -rx * su + ry * cu, w = 0.16 + 0.42 * sat(px / q.L); const e = max(hypot(max(px - q.L * 0.9, 0), max(abs(rz) - w, 0)) + (px < 0 ? -px : 0) - 0.08, abs(py - 0.10 * px * px / q.L) - 0.055 - 0.10 * gauss(px - q.L * 0.93, 0.16) * sstep(0.45, 0, abs(rz))); d = min(d, e * 0.75); } return d; };
  return one('pinecone', 1, [{ f, bb: [-2.4, -3, -2.4, 2.4, 3.6, 2.4], res: 190, tris: 30000, aoR: 0.6, mat: (x, y, z, n, a) => { const r = hypot(x, z); return P(mix3(mix3(hex(0x3a2212), hex(0x8a5a34), sat(a * 0.8 + 0.3 * noise(x * 4, y * 4, z * 4))), hex(0xc09a6c), sstep(1.4, 2.1, r) * 0.6), 0.7, 0.03, 0.3); } }], { lods: [1, 0.3, 0.08, 0.02] });
}
function shell() { // 蜗牛壳：对数螺旋
  const g = 1.0 / (2 * PI) * Math.log(1.9), f = (x, y, z) => { let d = 1e9; const r = hypot(x, z) || 1e-6, a = atan2(z, x); for (let k = -4; k <= 0; k++) { const th = a + 2 * PI * k; const R = 1.55 * Math.exp(g * th), cy = 1.7 * (1 - R / 1.55) * 0.9, tr = R * 0.56; d = min(d, (hypot(r - R, (y - cy) * 1.05) - tr) * 0.85); } return d + 0.008 * sin(a * 60); };
  const F = (x, y, z) => { const a = atan2(z, x), r = hypot(x, z); return f(x, y, z); };
  return one('shell', 1.1, [{ f: F, bb: [-2.7, -1.2, -2.7, 2.7, 2.2, 2.7], res: 130, tris: 9000, aoR: 0.4, mat: (x, y, z, n) => { const r = hypot(x, z), a = atan2(z, x), lr = (Math.log(max(r, 0.05) / 1.55) / g - a) / (2 * PI), q = lr - floor(lr); const b = sstep(0.05, 0.0, abs(q - 0.35)) + sstep(0.03, 0, abs(q - 0.62)); return P(mix3(mix3(hex(0xd8b880), hex(0xf0dcb0), 0.5 + 0.5 * noise(a * 6, r, 1)), hex(0x5a3018), sat(b) * 0.85), 0.25, 0.25, 0.2, 0.05); } }]);
}
function twig() { const pts = [[-7, 0, 0, 0.55], [-3.5, 0.25, 0.3, 0.52], [0, 0.05, -0.1, 0.47], [3.5, 0.3, 0.25, 0.42], [7, 0.15, 0, 0.34]], b = sun(0.2, tube(pts, 0.2), tube([[-1.2, 0.1, 0, 0.34], [-0.2, 0.9, 1.0, 0.24], [0.4, 1.2, 2.1, 0.17]], 0.15), tube([[3.6, 0.3, 0.2, 0.3], [4.6, 0.9, -0.7, 0.2]], 0.1));
  return one('twig', 1, [{ f: (x, y, z) => { const a = atan2(z, y), w = fbm(x * 0.9, a * 1.4, 2, 4), c = pow(abs(sin(a * 5 + x * 0.25 + 2.2 * noise(x * 0.8, y * 2, z * 2))), 0.5); return b(x, y, z) + 0.05 * (1 - c) + 0.05 * w; }, bb: [-7.7, -0.75, -1.1, 7.6, 1.6, 2.4], res: 230, tris: 13000, aoR: 0.3, mat: (x, y, z, n, a) => { const cut = sstep(7.0, 7.15, abs(x)), li = sstep(0.12, 0.3, fbm(x * 0.9 + 4, y * 1.5, z * 1.5)) * sstep(-0.1, 0.5, n[1]); return P(mix3(mix3(mix3(hex(0x3a281a), hex(0x8a6c4c), sat(a * 0.75 + 0.25 * noise(x * 3, y * 6, z * 6))), hex(0x93a070), li * 0.8), hex(0xc8a474), cut), 0.9, 0, 1 - cut); } }]); }
const amber = () => one('amber', 1, [{ f: (x, y, z) => ell(0, 0, 0, 0.9, 0.7, 0.8)(x, y, z) + 0.34 * fbm(x * 1.1 + 5, y * 1.1, z * 1.1, 3), bb: [-1.2, -1, -1.1, 1.2, 1, 1.1], res: 60, tris: 2600, mat: (x, y, z) => P(mix3(hex(0xe07a10), hex(0xffb838), sat(0.5 + noise(x * 2, y * 2, z * 2))), 0.08, 1, 0) }]);
const pellet = () => one('pellet', 1, [{ f: (x, y, z) => { const w = worley(x * 2.2, y * 2.2, z * 2.2); return ell(0, 0, 0, 1, 0.9, 0.95)(x, y, z) - 0.42 * (0.55 - w[0]) - 0.10 * (0.5 - worley(x * 4.6 + 3, y * 4.6, z * 4.6)[0]) + 0.40 * fbm(x * 1.3, y * 1.3, z * 1.3); }, bb: [-1.3, -1.2, -1.25, 1.3, 1.2, 1.25], res: 72, tris: 2400, aoR: 0.4, mat: (x, y, z, n, a) => { const w = worley(x * 2.2, y * 2.2, z * 2.2); return P(mix3(mix3(hex(0x2e2118), hex(0x5c4734), a * 0.7 + 0.4 * w[2] - 0.1), hex(0x84725a), w[2] > 0.92 ? 0.6 : 0), 0.95, 0, 1); } }], { lods: [1, 0.35, 0.13, 0.035] });
export const PROPS = {
  rock1: rock(1.7, [hex(0x5c5650), hex(0x9c948a), hex(0xd8d0c4)], 0.62, 1), rock2: rock(5.3, [hex(0x5a4636), hex(0x9a8066), hex(0xcab498)], 0.8, 0.6), rock3: rock(9.1, [hex(0x3c3e40), hex(0x74777a), hex(0xc4c4c0)], 0.5, 1.4), rock4: rock(14.4, [hex(0x7a5a48), hex(0xb89478), hex(0xe4d4c0)], 0.72, 0.3),
  seed, berry, crumb, mushroom, mycena, acorn, pinecone, shell, twig, amber, pellet,
};
