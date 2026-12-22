// 其他生物：狼蛛、锹甲、七星瓢虫、毛虫、蚜虫、卵 / 幼虫 / 茧
import * as s from './sdf.mjs';
import { SPIDER, STAG, LADY, CATER } from '../src/creatures/rigs.js';
const { ell, sph, cap, tube, sun, sub, uni, symX, move, scl, rotX, rotY, rotZ, disp, gauss, sstep, sat, mix, mix3, hex, noise, fbm, worley, hypot, abs, min, max, cos, sin, PI, atan2, floor, pow } = s;
const P = (c, rough, thin = 0, detail = 0.6, irid = 0) => ({ c, rough, thin, detail, irid });
const rod = (L, r, sq = 1) => (x, y, z) => { const t = sat(z / L), q = z - t * L; return hypot(x * sq, y, q) - r(t); };
const legSet = (legs, parts, mk) => legs.forEach((g, i) => mk(g, i).forEach(([b, d]) => parts.push({ bone: `${b}${i * 2}`, copy: `${b}${i * 2 + 1}`, ...d })));

function spider() {
  const parts = [], A = hex(0x5e4630), D = hex(0x20160e), Lt = hex(0xb09670), grey = hex(0x8a7a62);
  // 头胸部：抬高的头区、中窝与放射沟
  let c = sun(0.35, ell(0, -0.05, -0.15, 1.0, 0.52, 1.18), ell(0, 0.20, 0.78, 0.56, 0.46, 0.62), ell(0, -0.25, 0.2, 0.7, 0.35, 0.95));
  const c0 = c; c = (x, y, z) => { const a = atan2(x, z + 0.2), r = hypot(x, z + 0.2); return c0(x, y, z) + (0.05 * gauss(x, 0.05) * gauss(z + 0.25, 0.28) + 0.03 * pow(abs(cos(a * 4.0)), 14) * sstep(0.2, 0.4, r) * sstep(1.0, 0.7, r) * sstep(0.6, 0.3, z)) * sstep(0, 0.2, y) + 0.01 * noise(x * 6, y * 6, z * 6); };
  parts.push({ bone: 'body', f: c, bb: [-1.15, -0.75, -1.5, 1.15, 0.8, 1.55], res: 120, tris: 9000,
    mat: (x, y, z) => { const band = gauss(x, 0.20 + 0.06 * noise(z * 4, 1, 1)) * sstep(0, 0.3, y), a = atan2(x, z + 0.2), rad = pow(abs(cos(a * 4)), 6) * 0.6; return P(mix3(mix3(A, D, sat(0.35 + rad * 0.6 + 0.4 * noise(x * 3, y * 3, z * 3))), Lt, band * 0.85), 0.55, 0.05, 0.4); },
    hair: [{ n: 3200, len: [0.10, 0.20], r: 0.007, up: 0.35, back: 1, w: () => 1, color: (p) => { const b = gauss(p[0], 0.2) * sstep(0, 0.3, p[1]); return mix3(hex(0x6e563c), hex(0xd8c09a), b + 0.15 * noise(p[0] * 5, 1, p[2] * 5)); } }, { n: 260, len: [0.3, 0.5], r: 0.008, up: 1, back: 0.4, w: () => 1, color: () => hex(0x2a1e14) }] });
  // 八只眼：前排 4 小，中间 2 大，后侧 2 中
  const eyes = [[0.10, 0.10, 1.37, 0.055], [0.26, 0.09, 1.31, 0.05], [0.20, 0.36, 1.27, 0.155], [0.40, 0.52, 0.80, 0.115]];
  for (const [x, y, z, r] of eyes) parts.push({ bone: 'body', mirror: 'body', f: sph(x, y, z, r), bb: [x - r, y - r, z - r, x + r, y + r, z + r], res: 26, tris: 700, mat: () => P([0.03, 0.03, 0.035], 0.05, 0, 0, 0.35) });
  // 腹部：心形斑与人字纹
  let ab = sun(0.25, ell(0, 0.08, -1.55, 1.12, 0.98, 1.55), ell(0, -0.1, -1.0, 0.8, 0.7, 1.0)); ab = sun(0.08, ab, symX(cap(0.14, -0.35, -3.02, 0.16, -0.42, -3.32, 0.11, 0.05)), cap(0, 0, 0.05, 0, 0, -0.4, 0.16, 0.24));
  parts.push({ bone: 'abdomen', f: disp(ab, (x, y, z) => 0.02 * noise(x * 3, y * 3, z * 3)), bb: [-1.25, -1.05, -3.45, 1.25, 1.2, 0.2], res: 100, tris: 8000, mat: () => P(A, 0.7, 0.05, 0.3),
    hair: [{ n: 6200, len: [0.13, 0.25], r: 0.0078, up: 0.30, back: 1, w: () => 1, color: (p) => { const [x, y, z] = p, t = -z, ax = abs(x), top = sstep(0.1, 0.5, y), heart = sstep(0.05, -0.05, ax - 0.20 * (1 - (t - 0.9) / 0.9)) * sstep(0.2, 0.4, t) * sstep(1.8, 1.6, t), chev = sstep(0.55, 0.85, cos((t - ax * 0.75) * 9)) * sstep(1.4, 1.7, t) * sstep(0.75, 0.3, ax), side = sstep(0.55, 0.75, ax); return mix3(mix3(mix3(hex(0x7d6446), hex(0x2a1c12), top * max(heart, sstep(0.3, 0.6, ax) * sstep(0.8, 0.6, ax) * 0.8)), hex(0xdcc8a4), top * chev), hex(0xa08a68), side * 0.7); } }, { n: 420, len: [0.35, 0.6], r: 0.0085, up: 1, back: 0.5, w: () => 1, color: () => hex(0x3a2a1c) }] });
  // 螯肢与毒牙
  const ch = sun(0.05, ell(0, 0, 0.42, 0.23, 0.25, 0.52), ell(0, 0.02, 0.1, 0.2, 0.22, 0.25)), fang = tube([[0, -0.02, 0.86, 0.095], [-0.03, -0.13, 1.10, 0.07], [-0.07, -0.32, 1.18, 0.04], [-0.10, -0.46, 1.12, 0.008]], 0.05);
  parts.push({ bone: 'chelL', mirror: 'chelR', f: sun(0.03, ch, fang), bb: [-0.3, -0.52, -0.2, 0.3, 0.32, 1.3], res: 90, tris: 2600, mat: (x, y, z) => { const f = sstep(0.82, 0.92, z); return P(mix3(hex(0x3a2417), [0.02, 0.012, 0.01], f), mix(0.4, 0.12, f), 0, 0.4 * (1 - f)); }, hair: [{ n: 380, len: [0.12, 0.26], r: 0.0075, up: 0.6, back: -1, w: (p) => (p[2] < 0.75 ? 1 : 0), color: () => hex(0xa08058) }] });
  parts.push({ bone: 'palpL', mirror: 'palpR', f: tube([[0, 0, 0, 0.13], [0.12, 0.28, 0.42, 0.12], [0.16, 0.22, 0.85, 0.10], [0.10, -0.22, 1.18, 0.10], [0.06, -0.48, 1.30, 0.07]], 0.05), bb: [-0.2, -0.6, -0.16, 0.34, 0.45, 1.42], res: 80, tris: 1500, mat: () => P(A, 0.55, 0.1, 0.3), hair: [{ n: 460, len: [0.10, 0.22], r: 0.0068, up: 0.7, back: -0.7, w: () => 1, color: () => hex(0x8a7050) }] });
  const lm = (L) => (x, y, z) => { const b = sstep(0.2, 0.7, sin(z / L * 16 + 1)); return P(mix3(A, D, b * 0.75), 0.5, 0.12, 0.3); }, lc = (L) => (p) => mix3(hex(0x9a8260), hex(0x33241a), sstep(0.2, 0.7, sin(p[2] / L * 16 + 1)));
  legSet(SPIDER.legs, parts, (g, i) => {
    const mk = (L, r, n, rm) => ({ f: rod(L, r), bb: [-rm, -rm, -rm, rm, rm, L + rm], res: 100, tris: 1100, mat: lm(L), hair: [{ n, len: [0.10, 0.22], r: 0.0074, up: 0.45, back: -1, w: () => 1, color: lc(L) }, { n: n * 0.06, len: [0.3, 0.42], r: 0.009, up: 0.9, back: -0.6, w: () => 1, color: () => hex(0x1c130c) }] });
    return [['coxa', { f: rod(g.coxa, (t) => 0.24 - 0.02 * t), bb: [-0.3, -0.3, -0.3, 0.3, 0.3, g.coxa + 0.3], res: 40, tris: 500, mat: lm(1), hair: [{ n: 160, len: [0.1, 0.2], r: 0.0064, up: 0.5, back: -1, w: () => 1, color: () => hex(0x8a7050) }] }],
      ['femur', mk(g.femur, (t) => 0.155 + 0.055 * sin(PI * sat(t * 0.9 + 0.08)) - 0.015 * t, 620, 0.26)], ['tibia', mk(g.tibia, (t) => 0.15 + 0.035 * gauss(t - 0.14, 0.13) - 0.03 * gauss(t - 0.30, 0.05) - 0.05 * t, 620, 0.22)], ['tarsus', mk(g.tarsus, (t) => 0.098 - 0.045 * t + 0.012 * gauss(t - 0.62, 0.04), 520, 0.14)]];
  });
  return { name: 'spider', scale: SPIDER.scale, bones: SPIDER.bones, parts, hairColor: hex(0x8a7050) };
}

function stag() {
  const parts = [], K = hex(0x1a0c08), R = hex(0x4a1a10), shell = (x, y, z, n) => { const v = 0.5 + 0.5 * noise(x * 3, y * 3, z * 3); return P(mix3(K, R, sat(0.25 + v * 0.3)), 0.20 + 0.08 * v, 0, 0.55, 0.13); };
  // 鞘翅：中缝、纵沟与刻点
  const el0 = sun(0.12, ell(0, 0.0, -1.0, 1.02, 0.62, 1.58), ell(0, 0.02, 0.0, 0.95, 0.55, 0.7));
  const el = (x, y, z) => { const ax = abs(x), up = sstep(-0.1, 0.15, y); let d = el0(x, y, z); const st = ax * 9.5 + 0.35 * z * ax; d += up * (0.035 * gauss(x, 0.018) + 0.010 * pow(abs(sin(st * PI * 0.5)), 10) * sstep(0.1, 0.2, ax) + 0.0) - 0.05 * gauss(y + 0.16, 0.05) * sstep(0.7, 0.95, ax); const w = worley(x * 9, y * 9, z * 9); return d + 0.012 * sstep(0.22, 0.1, w[0]) * up; };
  parts.push({ bone: 'body', f: el, bb: [-1.15, -0.75, -2.7, 1.15, 0.75, 0.75], res: 150, tris: 12000, mat: shell });
  const pr0 = sun(0.10, ell(0, 0.02, 0.98, 1.0, 0.50, 0.62), symX(ell(0.72, -0.06, 0.95, 0.38, 0.22, 0.48)), ell(0, -0.18, 0.9, 0.75, 0.38, 0.6));
  parts.push({ bone: 'body', f: (x, y, z) => pr0(x, y, z) + 0.02 * gauss(x, 0.03) * sstep(0.1, 0.3, y) + 0.05 * gauss(z - 0.42, 0.04) + 0.006 * sstep(0.2, 0.1, worley(x * 14, y * 14, z * 14)[0]), bb: [-1.2, -0.7, 0.2, 1.2, 0.65, 1.7], res: 110, tris: 6000, mat: shell, hair: [{ n: 260, len: [0.08, 0.16], r: 0.006, up: 0.5, back: -1, w: (p) => sstep(1.35, 1.5, p[2]) + sstep(-0.3, -0.5, p[1]), color: () => hex(0xc08a48) }] });
  const hd0 = sun(0.12, ell(0, 0, 0.35, 0.78, 0.36, 0.52), symX(ell(0.52, 0.02, 0.38, 0.30, 0.24, 0.34)), symX(cap(0.25, 0.28, 0.12, 0.55, 0.26, 0.30, 0.08, 0.05)));
  parts.push({ bone: 'head', f: (x, y, z) => hd0(x, y, z) + 0.008 * sstep(0.2, 0.1, worley(x * 16, y * 16, z * 16)[0]), bb: [-0.95, -0.45, -0.3, 0.95, 0.5, 0.95], res: 100, tris: 4500, mat: shell });
  parts.push({ bone: 'head', mirror: 'head', f: s.eyeSdf(0.74, 0.02, 0.42, 0.13, 0.14, 0.17, 8, 0.06), bb: [0.6, -0.14, 0.24, 0.9, 0.18, 0.6], res: 70, tris: 4000, aoR: 0.04, mat: () => P([0.03, 0.03, 0.03], 0.14, 0, 0, 0.1) });
  // 鹿角状上颚
  const m = sun(0.05, tube([[0, 0, 0, 0.21], [0.26, 0.02, 0.45, 0.16], [0.42, 0.06, 0.95, 0.125], [0.36, 0.10, 1.45, 0.105], [0.10, 0.12, 1.86, 0.075], [-0.12, 0.10, 2.02, 0.02]], 0.12), tube([[0.40, 0.06, 1.10, 0.10], [0.18, 0.08, 1.24, 0.065], [0.02, 0.08, 1.28, 0.012]], 0.05), tube([[0.30, 0.10, 1.58, 0.08], [0.32, 0.14, 1.84, 0.055], [0.26, 0.15, 2.02, 0.012]], 0.05), tube([[0.40, 0.05, 0.80, 0.08], [0.24, 0.05, 0.84, 0.04], [0.14, 0.05, 0.84, 0.01]], 0.04));
  parts.push({ bone: 'mandL', mirror: 'mandR', f: m, bb: [-0.25, -0.24, -0.24, 0.62, 0.28, 2.1], res: 130, tris: 3600, mat: (x, y, z) => P(mix3(R, K, sat(z * 0.55)), 0.18, 0, 0.35, 0.1) });
  parts.push({ bone: 'antL', mirror: 'antR', f: sun(0.03, tube([[0, 0, 0, 0.05], [0, 0.03, 0.62, 0.042]]), tube([[0, 0.03, 0.62, 0.05], [0.16, 0.0, 0.98, 0.045]]), ...[0, 1, 2, 3].map((i) => ell(0.20 + i * 0.03, -0.09, 0.99 + i * 0.10, 0.045, 0.13, 0.035))), bb: [-0.1, -0.26, -0.08, 0.4, 0.1, 1.4], res: 90, tris: 1300, mat: () => P(hex(0x3a1c10), 0.35, 0.1, 0.4) });
  const lm = () => P(mix3(K, R, 0.35), 0.24, 0, 0.5, 0.15);
  legSet(STAG.legs, parts, (g, i) => [['coxa', { f: rod(g.coxa, (t) => 0.23 - 0.05 * t), bb: [-0.26, -0.26, -0.26, 0.26, 0.26, g.coxa + 0.22], res: 40, tris: 500, mat: lm }], ['femur', { f: rod(g.femur, (t) => 0.11 + 0.07 * sin(PI * sat(t * 0.9 + 0.06)), 1.3), bb: [-0.2, -0.2, -0.13, 0.2, 0.2, g.femur + 0.14], res: 80, tris: 900, mat: lm }],
    ['tibia', { f: sun(0.03, rod(g.tibia, (t) => 0.075 + 0.055 * t, 1.2), ...[0.35, 0.55, 0.75].map((t, k) => cap(0, 0.05, g.tibia * t, 0.04, 0.24, g.tibia * t + 0.10, 0.05, 0.008)), cap(0, -0.05, g.tibia * 0.95, 0.03, -0.2, g.tibia + 0.16, 0.05, 0.008)), bb: [-0.16, -0.24, -0.1, 0.16, 0.28, g.tibia + 0.2], res: 90, tris: 1300, mat: lm }],
    ['tarsus', { f: sun(0.012, (x, y, z) => { const t = sat(z / g.tarsus), q = (t * 5) % 1; return hypot(x, y, z - t * g.tarsus) - (0.036 + 0.034 * q * q * (t < 0.99 ? 1 : 0)); }, symX(tube([[0.01, 0.01, g.tarsus - 0.02, 0.035], [0.10, 0.0, g.tarsus + 0.10, 0.026], [0.13, -0.09, g.tarsus + 0.14, 0.005]]))), bb: [-0.16, -0.12, -0.06, 0.16, 0.09, g.tarsus + 0.17], res: 100, tris: 1000, mat: lm, hair: [{ n: 60, len: [0.06, 0.12], r: 0.005, up: 0.4, back: -1, w: () => 1 }] }]]);
  return { name: 'stag', scale: STAG.scale, bones: STAG.bones, parts, hairColor: hex(0xb07838) };
}

function lady() {
  const parts = [], red = hex(0x9e1206), blk = hex(0x0c0a0a), wht = hex(0xeee2c8), leg = () => P(hex(0x120d0b), 0.3, 0.05, 0.5);
  const sp = [[0, 0.62, 0.16], [0.42, 0.22, 0.17], [0.40, -0.52, 0.19], [0.74, -0.18, 0.15]];
  const dome = (x, y, z) => max(ell(0, -0.12, -0.10, 0.98, 0.94, 1.12)(x, y, z), -(y + 0.16));
  const el = (x, y, z) => s.smax(ell(0, -0.12, -0.10, 0.98, 0.94, 1.12)(x, y, z), -(y + 0.18), 0.05) + 0.03 * gauss(x, 0.012) * sstep(0.62, 0.5, z);
  parts.push({ bone: 'body', f: el, bb: [-1.02, -0.22, -1.25, 1.02, 0.86, 1.05], res: 150, tris: 20000, mat: (x, y, z) => { let k = 0; const a = abs(x); sp.forEach(([sx, sz, r], i) => { const X = i ? a : x; k = max(k, sstep(r + 0.02, r - 0.02, hypot(X - sx, (z - sz) * 0.92) + 0.015 * noise(x * 8, 1, z * 8))); }); const w = sstep(0.09, 0.05, hypot(a - 0.17, (z - 0.78) * 0.8)); return P(mix3(mix3(red, blk, k), wht, w * (1 - k)), 0.13, 0.03, 0.12); } });
  parts.push({ bone: 'body', f: sun(0.1, ell(0, -0.18, -0.1, 0.80, 0.18, 0.95), ell(0, -0.12, 0.75, 0.5, 0.2, 0.3)), bb: [-0.85, -0.4, -1.1, 0.85, 0.1, 1.1], res: 70, tris: 1500, mat: leg });
  parts.push({ bone: 'body', f: sun(0.06, ell(0, 0.02, 0.86, 0.60, 0.32, 0.30), ell(0, -0.05, 0.8, 0.5, 0.25, 0.3)), bb: [-0.65, -0.35, 0.45, 0.65, 0.4, 1.22], res: 90, tris: 2600, mat: (x, y, z) => P(mix3(blk, wht, sstep(0.40, 0.45, abs(x)) * sstep(-0.12, -0.05, y)), 0.16, 0, 0.12) });
  parts.push({ bone: 'head', f: sun(0.05, ell(0, 0, 0.12, 0.30, 0.20, 0.24), symX(cap(0.08, -0.08, 0.28, 0.05, -0.12, 0.40, 0.05, 0.03))), bb: [-0.36, -0.26, -0.15, 0.36, 0.26, 0.46], res: 70, tris: 1800, mat: (x, y, z) => P(mix3(blk, wht, sstep(0.07, 0.04, hypot(abs(x) - 0.14, y - 0.13))), 0.2, 0, 0.2) });
  parts.push({ bone: 'head', mirror: 'head', f: s.eyeSdf(0.26, 0.03, 0.14, 0.075, 0.09, 0.10, 6, 0.07), bb: [0.16, -0.07, 0.03, 0.35, 0.13, 0.25], res: 50, tris: 2000, aoR: 0.03, mat: () => P([0.025, 0.025, 0.025], 0.12, 0, 0, 0.1) });
  parts.push({ bone: 'antL', mirror: 'antR', f: tube([[0, 0, 0, 0.028], [0.05, 0.04, 0.18, 0.02], [0.10, 0.02, 0.34, 0.024], [0.11, 0.0, 0.42, 0.045]], 0.02), bb: [-0.04, -0.06, -0.04, 0.17, 0.08, 0.48], res: 60, tris: 500, mat: () => P(hex(0x6a4020), 0.4, 0.3, 0.2) });
  legSet(LADY.legs, parts, (g) => [['coxa', { r: 0.12 }], ['femur', { r: 0.095 }], ['tibia', { r: 0.062 }], ['tarsus', { r: 0.042 }]].map(([b, d]) => { const L = g[b]; return [b, { f: rod(L, (t) => d.r * (b === 'femur' ? 0.75 + 0.4 * sin(PI * sat(t)) : b === 'tarsus' ? 0.75 + 0.5 * ((t * 3) % 1) : 1 - 0.1 * t)), bb: [-0.14, -0.14, -0.14, 0.14, 0.14, L + 0.14], res: 50, tris: 500, mat: leg, hair: [{ n: 24, len: [0.05, 0.1], r: 0.005, up: 0.5, back: -1, w: () => 1 }] }]; }));
  return { name: 'lady', scale: LADY.scale, bones: LADY.bones, parts, hairColor: hex(0x8a6a40) };
}

function cater() {
  const parts = [], g1 = hex(0x7ea836), g2 = hex(0x4d7a1e), yel = hex(0xe8d060), blk = hex(0x1a1a12);
  const body = (i) => { const t = i / 11, R = 0.60 * (0.80 + 0.28 * sin(PI * sat(0.12 + t * 0.86))); // 每个体节：环形褶皱 + 足
    let f = ell(0, 0, -0.42, R, R * 0.96, 0.62); const b = f; f = (x, y, z) => b(x, y, z) + 0.035 * gauss(z + 0.20, 0.035) + 0.025 * gauss(z + 0.62, 0.04) + 0.012 * noise(x * 7, y * 7, z * 7) + 0.03 * gauss(y + 0.1, 0.05) * sstep(0.4, 0.5, abs(x));
    if (i < 3) f = sun(0.06, f, symX(tube([[0.24, -0.42, -0.35, 0.12], [0.34, -0.72, -0.25, 0.07], [0.28, -0.92, -0.18, 0.015]], 0.04))); if ((i > 4 && i < 9) || i === 11) f = sun(0.12, f, symX(cap(0.28, -0.40, -0.42, 0.32, -0.86, -0.42, 0.17, 0.13))); return [f, R]; };
  for (let i = 0; i < 12; i++) { const [f, R] = body(i); parts.push({ bone: 'seg' + i, f, bb: [-0.72, -1.02, -1.1, 0.72, 0.72, 0.25], res: 60, tris: 1500, mat: (x, y, z) => { const st = gauss(y - 0.12, 0.05) * sstep(0.35, 0.5, abs(x)), sp = sstep(0.075, 0.05, hypot(y + 0.06, z + 0.42)) * sstep(0.4, 0.5, abs(x)), dt = sstep(0.06, 0.035, hypot(abs(x) - 0.24, z + 0.42)) * sstep(0.3, 0.4, y), v = noise(x * 4, y * 4, z * 4 + i); return P(mix3(mix3(mix3(g1, g2, sat(0.45 - y * 0.7 + v * 0.3)), yel, st * 0.9), mix3(yel, blk, sp), max(sp, dt * 0.9)), 0.42, 0.75, 0.25); }, hair: [{ n: 46, len: [0.25, 0.6], r: 0.0085, up: 1, back: 0.1, w: (p) => sstep(-0.2, 0.2, p[1]) }] }); }
  parts.push({ bone: 'head', f: sun(0.06, symX(ell(0.17, 0.05, 0.10, 0.34, 0.42, 0.36)), ell(0, -0.22, 0.28, 0.2, 0.16, 0.2), symX(cap(0.16, -0.25, 0.35, 0.05, -0.34, 0.50, 0.08, 0.04))), bb: [-0.58, -0.46, -0.35, 0.58, 0.52, 0.6], res: 80, tris: 2800, mat: (x, y, z) => { const e = sstep(0.05, 0.035, min(hypot(abs(x) - 0.36, y + 0.12, z - 0.30), hypot(abs(x) - 0.30, y + 0.20, z - 0.36), hypot(abs(x) - 0.42, y + 0.02, z - 0.22))); return P(mix3(hex(0x9a5a20), blk, e), 0.22, 0.3, 0.4); }, hair: [{ n: 50, len: [0.15, 0.35], r: 0.007, up: 1, back: -0.2, w: () => 1 }] });
  return { name: 'cater', scale: CATER.scale, bones: CATER.bones, parts, hairColor: hex(0xe8e0c0) };
}

const one = (name, scale, parts, hairColor = [1, 0.9, 0.7], lods) => ({ name, scale, bones: ['root'], parts: parts.map((p) => ({ bone: 'root', ...p })), hairColor, lods });
function aphid() {
  const G = hex(0xa8cc52), D = hex(0x6a9428), legs = []; for (const [z, zo] of [[0.30, 0.62], [0.05, 0.05], [-0.2, -0.75]]) legs.push(symX(tube([[0.25, -0.18, z, 0.05], [0.62, 0.10, mix(z, zo, 0.5), 0.04], [0.95, -0.50, zo, 0.026], [1.08, -0.52, zo * 1.12, 0.016]], 0.02)));
  const b = sun(0.10, ell(0, 0, -0.18, 0.50, 0.44, 0.66), ell(0, -0.02, 0.42, 0.30, 0.25, 0.26), cap(0, -0.02, -0.78, 0, 0.02, -0.98, 0.10, 0.05));
  const f = sun(0.04, (x, y, z) => b(x, y, z) + 0.012 * sstep(0.7, 1, cos(z * 26)) * sstep(0.4, -0.1, z), symX(cap(0.24, 0.22, -0.55, 0.32, 0.46, -0.86, 0.045, 0.036)), symX(tube([[0.12, 0.12, 0.60, 0.035], [0.34, 0.24, 0.72, 0.022], [0.62, 0.30, 0.20, 0.016], [0.80, 0.30, -0.35, 0.010]], 0.02)), ...legs);
  return one('aphid', 0.30, [{ f, bb: [-1.15, -0.58, -1.05, 1.15, 0.55, 0.85], res: 130, tris: 5000, mat: (x, y, z) => { const e = sstep(0.09, 0.07, hypot(abs(x) - 0.25, y - 0.06, z - 0.48)), l = sstep(0.48, 0.7, abs(x)), v = noise(x * 5, y * 5, z * 5); return P(mix3(mix3(mix3(G, D, sat(0.3 + v * 0.4)), hex(0x7a6a30), l * 0.6), hex(0x5a0c08), e), 0.35, 0.85 * (1 - e), 0.2); }, hair: [{ n: 60, len: [0.06, 0.12], r: 0.004, up: 1, back: 0.3, w: () => 1 }] }], hex(0xe8f0c0));
}
const egg = () => one('egg', 0.16, [{ f: ell(0, 0, 0, 0.55, 0.52, 0.9), bb: [-0.6, -0.6, -1, 0.6, 0.6, 1], res: 36, tris: 900, mat: (x, y, z) => P(hex(0xf0dcb8), 0.2, 0.7, 0) }], undefined, [1, 0.4, 0.12, 0.05]);
function larva() {
  const spine = (t) => { const a = -0.9 + t * 2.7; return [0, 0.62 - 0.72 * cos(a), 0.80 * sin(a)]; }, pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14, p = spine(t); pts.push([...p, 0.40 * pow(sin(PI * sat(0.10 + 0.80 * pow(1 - t, 0.75) * 1.0)), 0.7) * (t > 0.85 ? 0.75 : 1)]); }
  const tb = tube(pts, 0.10), f = (x, y, z) => { const a = atan2(z / 0.8, -(y - 0.62) / 0.72); return tb(x, y, z) + 0.030 * pow(0.5 + 0.5 * cos((a + 0.9) / 2.7 * 13 * 2 * PI), 6); };
  return one('larva', 0.36, [{ f, bb: [-0.5, -0.65, -1.15, 0.5, 1.25, 1.2], res: 100, tris: 5000, mat: (x, y, z) => { const h = sstep(0.78, 0.95, atan2(z / 0.8, -(y - 0.62) / 0.72) / 1.8); return P(mix3(hex(0xf0dfba), hex(0xc89850), h * 0.6 + 0.12 * noise(x * 4, y * 4, z * 4)), 0.30, 0.95, 0.1); }, hair: [{ n: 140, len: [0.08, 0.18], r: 0.0045, up: 1, back: 0.2, w: () => 1 }] }], hex(0xfff0d0));
}
const pupa = () => one('pupa', 0.44, [{ f: (x, y, z) => ell(0, 0, 0, 0.42, 0.40, 1.02)(x, y, z) + 0.02 * noise(x * 6, y * 6, z * 3) + 0.006 * sin((x + y * 0.7 + z * 0.8 + 0.3 * noise(x * 4, y * 4, z * 4)) * 60), bb: [-0.5, -0.5, -1.1, 0.5, 0.5, 1.1], res: 90, tris: 2600, mat: (x, y, z) => P(mix3(hex(0xcfa468), hex(0x6a4420), sat(sstep(-0.82, -0.98, z) + 0.35 * noise(x * 5, y * 5, z * 5))), 0.62, 0.55, 0.15), hair: [{ n: 160, len: [0.1, 0.24], r: 0.003, up: 0.3, back: 1, w: () => 1 }] }], hex(0xe8cc98));
export const CREATURES = { spider, stag, lady, cater, aphid, egg, larva, pupa };
