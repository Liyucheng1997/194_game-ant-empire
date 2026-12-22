// 蚂蚁：按真实解剖结构雕刻（弓背蚁属比例），由参数派生出工蚁 / 兵蚁 / 蚁后 / 红蚁
import * as s from './sdf.mjs';
import { antParams, antJoints, ANT_BONES } from '../src/creatures/rigs.js';
const { ell, sph, cap, tube, sun, sub, symX, move, scl, rotX, disp, gauss, sstep, sat, mix, mix3, hex, noise, fbm, hypot, abs, min, max, cos, sin, PI } = s;

const PAL = {
  worker: { head: hex(0x23130d), face: hex(0x4c2413), thorax: hex(0x6a2f18), thoraxD: hex(0x331509), gaster: hex(0x1b100b), band: hex(0xa8743f), leg: hex(0x633019), legTip: hex(0x9a5a30), mand: hex(0x5c2714), tooth: hex(0x120705), ant: hex(0x5f301c), antTip: hex(0x9c6238), eye: hex(0x0b0909), hair: hex(0xc79a60) },
  red: { head: hex(0xa82a0c), face: hex(0xc9480f), thorax: hex(0xb8330c), thoraxD: hex(0x5e1408), gaster: hex(0x4a0f08), band: hex(0xe0862e), leg: hex(0xc24a12), legTip: hex(0xe08a34), mand: hex(0x8e1f08), tooth: hex(0x180503), ant: hex(0xc4501a), antTip: hex(0xe0883a), eye: hex(0x080505), hair: hex(0xffc27a) },
};
PAL.soldier = { ...PAL.worker, head: hex(0x1c0c08), face: hex(0x47190d), thorax: hex(0x6a2410) };
PAL.queen = { ...PAL.worker, head: hex(0x2c130b), thorax: hex(0x4e1c0e), thoraxD: hex(0x260d07), gaster: hex(0x241009), band: hex(0xc88a48) };
PAL.redqueen = { ...PAL.red, head: hex(0x7c1808), thorax: hex(0x86200a), gaster: hex(0x380a06), band: hex(0xd87a28) };

// 沿 +Z 的变径棒，r(t) 为半径剖面
const rod = (L, r, sq = 1) => (x, y, z) => { const t = sat(z / L), q = z - t * L; return hypot(x * sq, y, q) - r(t); };

export function ant(kind) {
  const P = antParams(kind), J = antJoints(P), C = PAL[kind], [tx, ty, tz] = P.thorax, h = P.head, parts = [];
  const cut = (c, rough = 0.3, thin = 0, detail = 1, irid = 0) => ({ c, rough, thin, detail, irid });

  /* ---- 胸部 ---- */
  let th = sun(0.28,
    ell(0, 0.26, 0.92, 0.70, 0.66, 0.86), ell(0, 0.34, 0.02, 0.52, 0.50, 0.72), ell(0, 0.10, -0.92, 0.50, 0.60, 0.78),
    ell(0, -0.28, 0.75, 0.46, 0.40, 0.75), ell(0, -0.30, -0.35, 0.50, 0.42, 1.05), cap(0, 0.16, 1.45, 0, 0.22, 1.95, 0.30, 0.17), cap(0, -0.02, -1.4, 0, -0.10, -1.72, 0.26, 0.17));
  // 足基节窝的隆起
  th = sun(0.16, th, symX(ell(0.33, -0.40, 1.02, 0.26, 0.26, 0.30)), symX(ell(0.35, -0.50, -0.08, 0.24, 0.24, 0.27)), symX(ell(0.33, -0.46, -1.02, 0.26, 0.26, 0.30)));
  // 前胸背板后缘的薄片边（略微盖住中胸）
  const thF0 = th;
  th = (x, y, z) => {
    let d = thF0(x, y, z); const ax = abs(x);
    const e1 = z - (0.34 + 0.30 * y - 0.42 * ax), e2 = z + 0.52 + 0.10 * y - 0.1 * ax;         // 前中胸缝、后胸沟
    const up = sstep(-0.35, 0.05, y);
    d += up * (0.045 * gauss(e1 + 0.035, 0.035) - 0.030 * sstep(0.22, 0.0, e1) * sstep(-0.005, 0.02, e1));
    d += up * 0.075 * gauss(e2, 0.055);
    const e3 = y + 0.10 + 0.32 * (z - 0.1), sd = sstep(0.25, 0.42, ax);                           // 侧板斜缝
    d += sd * 0.030 * gauss(e3, 0.028) * sstep(1.1, 0.7, abs(z + 0.1));
    d += sd * 0.030 * gauss(z + 0.02 - 0.55 * (y + 0.2), 0.026) * sstep(0.1, -0.05, y);
    const sp = hypot(y - 0.10, z + 1.12);                                                          // 并胸腹节气门
    if (ax > 0.2) d += 0.05 * gauss(sp, 0.045) - 0.032 * gauss(sp - 0.085, 0.03);
    d += 0.010 * sin((x * 3 + y * 9 + 3 * noise(x * 3, y * 3, z * 3)) * 5) * sstep(-0.3, -0.8, z) * sstep(-0.1, 0.3, y + 0.2);  // 横向皱纹
    return d + 0.012 * noise(x * 6, y * 6, z * 6);
  };
  if (P.wingScars) { const b = th; th = sun(0.10, b, ell(0, 0.62, -0.42, 0.34, 0.20, 0.30), ell(0, 0.50, 0.30, 0.55, 0.34, 0.75)); const c = th; th = (x, y, z) => { const p = hypot(abs(x) - 0.52, y - 0.36, z + 0.05); const p2 = hypot(abs(x) - 0.48, y - 0.30, z + 0.55); return c(x, y, z) + 0.06 * gauss(p, 0.09) - 0.04 * gauss(p - 0.14, 0.05) + 0.04 * gauss(p2, 0.06) + 0.02 * gauss(abs(x) - 0.22, 0.02) * sstep(0.3, 0.6, y) * sstep(-0.3, 0, z); }; }
  if (P.spines) { const q = P.spines; th = sun(0.10, th, symX(tube([[0.24, 0.38, -1.15, 0.13], [0.36, 0.66, -1.62, 0.075], [0.44, 0.92 * q, -2.02, 0.012]], 0.05))); }
  const thS = scl(th, tx, ty, tz);
  parts.push({ bone: 'body', f: thS, bb: [-0.85 * tx, -0.85 * ty, -2.35 * tz, 0.85 * tx, 1.15 * ty, 2.1 * tz], res: 128, tris: 9000,
    mat: (x, y, z, n) => { const v = 0.5 + 0.5 * noise(x * 2.4, y * 2.4, z * 2.4), top = sstep(-0.2, 0.9, n[1]); return cut(mix3(C.thorax, C.thoraxD, sat(top * 0.45 + v * 0.35 - 0.05)), 0.34 + 0.1 * v, 0.12, 1); },
    hair: [{ n: 120, len: [0.28, 0.56], r: 0.0065, up: 0.95, back: 0.45, w: (p, n) => sstep(-0.1, 0.5, n[1]) }, { n: 1100, len: [0.12, 0.2], r: 0.0042, up: 0.12, back: 1, w: () => 1 }] });

  /* ---- 腹柄（结节） ---- */
  let pe = sun(0.12, cap(0, 0, 0.14, 0, 0.0, -0.86, 0.17, 0.16), ell(0, 0.34, -0.40, 0.33 * P.node, 0.52 * P.node, 0.20 * P.node), ell(0, -0.08, -0.42, 0.2, 0.18, 0.32));
  if (P.spines) { const b = pe; pe = sun(0.12, b, ell(0, 0.14, -0.78, 0.32, 0.28, 0.2)); }
  { const b = pe; pe = (x, y, z) => b(x, y, z) + 0.014 * noise(x * 7, y * 7, z * 7) + 0.03 * gauss(x, 0.05) * sstep(0.7, 0.86, y); }
  parts.push({ bone: 'petiole', f: pe, bb: [-0.48, -0.42, -1.1, 0.48, 1.02, 0.36], res: 72, tris: 1800, mat: (x, y, z) => cut(mix3(C.thorax, C.thoraxD, 0.3 + 0.3 * noise(x * 3, y * 3, z * 3)), 0.32, 0.2, 1),
    hair: [{ n: 22, len: [0.25, 0.45], r: 0.0065, up: 1, back: 0.3, w: (p) => sstep(0.4, 0.8, p[1]) }] });

  /* ---- 腹部（覆瓦状腹板） ---- */
  const [gx, gy, gL] = P.gaster, ti = [-0.2, 0.335, 0.575, 0.755, 0.895, 1.2], amp = 0.052 * (gx / 1.18);
  const gz = (z, y, x) => -z / gL + 0.03 * (y / gy) - 0.018 * (x / gx) * (x / gx);
  const gBase = (x, y, z) => { const u = (z + gL / 2) / (gL / 2), k = 1 + 0.20 * u - 0.10 * u * u; return ell(0, 0, -gL / 2, gx, gy, gL / 2)(x / k, (y + 0.10 * gy * (1 - u * u) * 0) / k, z) * 0.85; };
  const gSeg = (t) => { let i = 0; while (i < 4 && t > ti[i + 1]) i++; return [i, (t - ti[i]) / (ti[i + 1] - ti[i]), t - ti[i], ti[i + 1] - t]; };
  const ga0 = (x, y, z) => {
    const t = gz(z, y, x), [i, q, after, before] = gSeg(t);
    let d = gBase(x, y, z) - amp * (0.15 + 0.85 * q * q) * (i < 4 ? 1 : 0.2);
    if (i > 0) d += amp * 0.9 * (1 - sstep(0, 0.018, after)) - amp * (1 - sstep(0, 0.012, after));
    d += 0.05 * gauss(y + 0.40 * gy - 0.06 * gx * sin(t * 9), 0.035) * sstep(0.06, 0.2, t) * sstep(1, 0.85, t) * sstep(0.3, 0.6, abs(x) / gx);  // 背腹板侧缝
    return d + 0.006 * noise(x * 8, y * 8, z * 8);
  };
  const tip = -gL * 0.985;
  const ga = sun(0.1, ga0, cap(0, 0, 0.08, 0, 0, -0.35, 0.15, 0.25), cap(0, -0.05, tip + 0.25, 0, -0.10, tip - 0.10, 0.16, 0.07));
  parts.push({ bone: 'gaster', f: ga, bb: [-gx * 1.22, -gy * 1.22, -gL * 1.08, gx * 1.22, gy * 1.22, 0.2], res: 150, tris: 11000,
    mat: (x, y, z) => {
      const t = gz(z, y, x), [i, q, after, before] = gSeg(t), v = noise(x * 1.6, y * 1.6, z * 1.6) * 0.5 + 0.5;
      const m = sat((i > 0 ? 1 - sstep(0.006, 0.030 + 0.02 * (P.wingScars), after) : 0)), rim = i < 4 ? sstep(0.045, 0.0, before) : 0;
      let c = mix3(C.gaster, mix3(C.gaster, C.band, 0.35), sat(rim * 0.8 + v * 0.10)); c = mix3(c, C.band, m * 0.85);
      return cut(c, mix(0.24 + 0.08 * v, 0.5, m), m * 0.6, 1 - m);
    },
    hair: [{ n: 1900 * (gL > 5 ? 1.8 : 1), len: [0.18, 0.30], r: 0.005, up: 0.07, back: 1, w: () => 1 },
      { n: 230 * (gL > 5 ? 1.8 : 1), len: [0.35, 0.66], r: 0.0068, up: 0.7, back: 0.8, w: (p) => { const b = gSeg(gz(p[2], p[1], p[0])); return 0.12 + gauss(b[3], 0.03) * 3; } }] });

  /* ---- 头部 ---- */
  let hd = sun(0.26, ell(0, 0, 0.98, 0.78, 0.52, 1.0), symX(ell(0.36, 0.0, 0.58, 0.46, 0.46, 0.62)), ell(0, -0.04, 1.45, 0.62, 0.43, 0.52));
  hd = sun(0.09, hd, ell(0, 0.06, 1.74, 0.42, 0.30, 0.28));                                            // 唇基
  hd = sun(0.07, hd, cap(0, 0.40, 1.52, 0, 0.18, 2.0, 0.035, 0.03), symX(tube([[0.17, 0.47, 1.48, 0.06], [0.20, 0.55, 1.2, 0.055], [0.28, 0.54, 0.82, 0.015]])));  // 唇基脊、额脊
  hd = sun(0.10, hd, cap(0, 0.02, 0.15, 0, 0.0, -0.22, 0.24, 0.17));                                   // 后头孔颈
  hd = sun(0.05, hd, symX(ell(0.36, -0.10, 1.80, 0.16, 0.15, 0.14)));                                  // 上颚基
  hd = sub(hd, symX(sph(0.30, 0.52, 1.42, 0.115)), 0.05);                                              // 触角窝
  hd = sub(hd, ell(0, -0.42, 2.0, 0.34, 0.24, 0.42), 0.08);                                            // 口腔
  const hd0 = hd;
  hd = (x, y, z) => {
    let d = hd0(x, y, z); const ax = abs(x);
    d += 0.022 * gauss(x, 0.022) * sstep(0.1, 0.3, y) * sstep(0.45, 0.65, z) * sstep(1.45, 1.3, z);
    d += 0.026 * gauss(z - (1.50 + 0.25 * ax), 0.028) * sstep(0.05, 0.25, y) * sstep(0.44, 0.36, ax);
    d += 0.05 * gauss(hypot(ax - 0.72, (y - 0.16) * 0.85, z - 0.80) - 0.29, 0.03);                      // 眼眶沟
    d += 0.02 * gauss(y + 0.22 + 0.1 * (z - 1), 0.03) * sstep(0.4, 0.6, ax);                            // 颊下脊
    return d + 0.008 * noise(x * 6, y * 6, z * 6);
  };
  hd = sun(0.02, hd, symX(tube([[0.14, -0.30, 1.78, 0.045], [0.24, -0.50, 1.95, 0.040], [0.22, -0.72, 1.80, 0.034], [0.16, -0.86, 1.55, 0.02]])), symX(tube([[0.06, -0.30, 1.86, 0.04], [0.09, -0.52, 2.06, 0.034], [0.08, -0.66, 1.98, 0.018]])));  // 须
  if (P.ocelli) hd = sun(0.03, hd, sph(0, 0.55, 0.72, 0.075), symX(sph(0.17, 0.50, 0.50, 0.07)));
  const HS = [h * P.headW, h, h];
  const inv = (x, y, z) => [x / HS[0], y / HS[1], z / HS[2]];
  parts.push({ bone: 'head', f: scl(hd, ...HS), bb: [-0.98 * HS[0], -0.95 * h, -0.3 * h, 0.98 * HS[0], 0.78 * h, 2.25 * h], res: 132, tris: 10500,
    mat: (x, y, z, n) => {
      [x, y, z] = inv(x, y, z); const v = noise(x * 3, y * 3, z * 3) * 0.5 + 0.5, f = sstep(1.05, 1.75, z + 0.2 * abs(x));
      if (P.ocelli && y > 0.4 && (hypot(x, y - 0.55, z - 0.72) < 0.085 || hypot(abs(x) - 0.17, y - 0.5, z - 0.5) < 0.08)) return cut([0.5, 0.32, 0.12], 0.05, 0.5, 0);
      let c = mix3(C.head, C.face, sat(f * 0.95 + v * 0.18)); const palp = sstep(-0.42, -0.5, y); c = mix3(c, C.antTip, palp * 0.8);
      return cut(c, 0.30 + 0.12 * v, palp * 0.5 + f * 0.12, 1 - palp);
    },
    hair: [{ n: 110, len: [0.2, 0.46], r: 0.0062, up: 1, back: -0.25, w: (p, n) => 0.25 + sstep(1.2, 1.9, p[2] / h) * 2 }, { n: 1000, len: [0.10, 0.17], r: 0.004, up: 0.1, back: -1, w: () => 1 }] });
  // 复眼
  for (const sd of [1]) {
    const ex = 0.665, ey = 0.17, ez = 0.80, eye = s.eyeSdf(0, 0, 0, 0.20, 0.235, 0.275, 8, 0.07);
    parts.push({ bone: 'head', mirror: 'head', f: move(scl(eye, h, h, h), ex * HS[0], ey * h, ez * h), bb: [(ex * HS[0] - 0.05 * h), (ey - 0.26) * h, (ez - 0.3) * h, ex * HS[0] + 0.24 * h, (ey + 0.26) * h, (ez + 0.3) * h], res: 110, tris: 9000,
      mat: (x, y, z, n, a) => cut(mix3(C.eye, [0.09, 0.05, 0.04], 1 - a), 0.14, 0, 0, 0.12), aoR: 0.05 });
  }

  /* ---- 上颚 ---- */
  let md = scl(tube([[0, 0, 0, 0.19], [0.10, 0, 0.32, 0.175], [0.04, -0.02, 0.68, 0.15], [-0.20, -0.04, 0.96, 0.075], [-0.33, -0.05, 1.08, 0.03]], 0.12), 1, 0.66, 1);
  md = sun(0.06, md, ell(-0.03, -0.01, 0.62, 0.20, 0.075, 0.34));
  const teeth = [];
  for (let i = 0; i < 6; i++) { const t = i / 5, bx = mix(-0.14, -0.26, t), bz = mix(0.44, 1.0, t), L = i === 5 ? 0.2 : 0.13 + 0.03 * (i % 2); teeth.push(cap(bx + 0.05, -0.02, bz, bx - L * 0.92, -0.045, bz + L * 0.45, 0.062, 0.010)); }
  md = sun(0.03, md, ...teeth);
  { const b = md; md = (x, y, z) => b(x, y, z) + 0.008 * sin((x * 1.0 + y * 3 + z * 0.35) * 42) * sstep(0.1, 0.3, z) * sstep(0.95, 0.6, z); }
  const M = h * P.mand;
  parts.push({ bone: 'mandL', mirror: 'mandR', f: scl(md, M), bb: [-0.52 * M, -0.2 * M, -0.2 * M, 0.34 * M, 0.2 * M, 1.22 * M], res: 100, tris: 2600,
    mat: (x, y, z) => { const e = sstep(-0.10, -0.24, x / M + 0.10 * (z / M - 0.6)); return cut(mix3(C.mand, C.tooth, sat(e + sstep(0.7, 1.05, z / M))), 0.22, 0.15 * (1 - e), 0.5); },
    hair: [{ n: 34, len: [0.14, 0.3], r: 0.006, up: 0.8, back: -0.8, w: () => 1 }] });

  /* ---- 触角（柄节 + 11 节鞭节） ---- */
  const aS = Math.sqrt(h), sL = P.scape;
  const amat = (u0, u1, L) => (x, y, z) => cut(mix3(C.ant, C.antTip, mix(u0, u1, sat(z / L))), 0.42, 0.35, 0.6);
  parts.push({ bone: 'scapeL', mirror: 'scapeR', f: sun(0.05, sph(0, 0, 0, 0.095 * aS), rod(sL, (t) => (0.052 + 0.040 * t + 0.022 * gauss(t - 0.03, 0.02)) * aS)), bb: [-0.13 * aS, -0.13 * aS, -0.13, 0.13 * aS, 0.13 * aS, sL + 0.13], res: 100, tris: 900, mat: amat(0, 0.3, sL),
    hair: [{ n: 60, len: [0.09, 0.18], r: 0.0045, up: 0.8, back: -0.7, w: () => 1 }] });
  const segs = [4, 4, 3];
  P.fun.forEach((L, i) => {
    const n = segs[i], r = (0.060 + i * 0.013) * aS, last = i === 2;
    const f = (x, y, z) => { const t = z / L * n, k = min(n - 1, max(0, s.floor(t))), q = sat(t - k); const w = Math.pow(sin(PI * sat(0.10 + 0.80 * q)), 0.35) * (last && k === n - 1 ? mix(1.06, 0.55, q * q) : 1); const zc = sat(z / L) * L; return (hypot(x, y, z - zc) - r * w * (0.90 + 0.14 * q)) * 0.8; };
    parts.push({ bone: `fun${i + 1}L`, mirror: `fun${i + 1}R`, f, bb: [-r * 1.4, -r * 1.4, -r * 1.3, r * 1.4, r * 1.4, L + r * 1.3], res: 84, tris: 1000, mat: amat(0.3 + i * 0.23, 0.53 + i * 0.23, L),
      hair: [{ n: 110, len: [0.05, 0.11], r: 0.0045, up: 0.7, back: -0.9, w: () => 1 }] });
  });

  /* ---- 足 ---- */
  const T = P.legThick;
  P.legs.forEach((g, i) => {
    const lm = (u0, u1, L, d = 0.8) => (x, y, z) => { const v = noise(x * 5, y * 5, z * 2 + i); return cut(mix3(C.leg, C.legTip, sat(mix(u0, u1, sat(z / L)) + v * 0.12)), 0.32, 0.45, d); };
    const cr = [0.30, 0.25, 0.27][i] * T;
    const cx = sun(0.05, rod(g.coxa * 0.86, (t) => cr * mix(0.92, 0.52, t) * (1 - 0.25 * gauss(t, 0.12)), 1.08), ell(0, 0, g.coxa, 0.135 * T, 0.135 * T, 0.15 * T));
    parts.push({ bone: `coxa${i * 2}`, copy: `coxa${i * 2 + 1}`, f: disp(cx, (x, y, z) => 0.02 * gauss(z - g.coxa * 0.84, 0.03) + 0.005 * noise(x * 8, y * 8, z * 8)), bb: [-cr * 1.1, -cr * 1.1, -cr * 1.05, cr * 1.1, cr * 1.1, g.coxa + 0.18 * T], res: 60, tris: 900, mat: lm(-0.25, 0.1, g.coxa),
      hair: [{ n: 30, len: [0.12, 0.26], r: 0.0055, up: 0.8, back: -0.6, w: () => 1 }] });
    const fr = (t) => (0.088 + 0.088 * Math.pow(sin(PI * sat(Math.pow(t, 0.7) * 0.96 + 0.04)), 1.1) + 0.02 * gauss(t - 1, 0.03)) * T;
    parts.push({ bone: `femur${i * 2}`, copy: `femur${i * 2 + 1}`, f: rod(g.femur, fr, 1.12), bb: [-0.21 * T, -0.21 * T, -0.14 * T, 0.21 * T, 0.21 * T, g.femur + 0.15 * T], res: 104, tris: 1200, mat: lm(0, 0.25, g.femur),
      hair: [{ n: 80, len: [0.10, 0.22], r: 0.005, up: 0.5, back: -0.8, w: () => 1 }] });
    const spur = cap(0, -0.05 * T, g.tibia - 0.05, 0.05, -0.17 * T, g.tibia + 0.30, 0.032 * T, 0.006), spur2 = cap(0.05, -0.05 * T, g.tibia - 0.05, 0.13, -0.10 * T, g.tibia + 0.2, 0.024 * T, 0.005);
    parts.push({ bone: `tibia${i * 2}`, copy: `tibia${i * 2 + 1}`, f: sun(0.02, rod(g.tibia, (t) => (0.072 + 0.050 * sstep(0.02, 0.35, t) + 0.016 * t + 0.024 * gauss(t - 0.015, 0.03)) * T, 1.1), spur, spur2), bb: [-0.17 * T, -0.24 * T, -0.12 * T, 0.18 * T, 0.17 * T, g.tibia + 0.34], res: 104, tris: 1100, mat: lm(0.2, 0.5, g.tibia),
      hair: [{ n: 130, len: [0.12, 0.26], r: 0.0055, up: 0.4, back: -1, w: (p) => 0.4 + sstep(0, g.tibia, p[2]) }] });
    // 跗节：1 长 + 4 短 + 双爪 + 爪垫
    const e = [0, 0.50, 0.66, 0.78, 0.88, 0.985], L = g.tarsus;
    const tf0 = (x, y, z) => { const t = sat(z / L * 1.0), k = t < e[1] ? 0 : t < e[2] ? 1 : t < e[3] ? 2 : t < e[4] ? 3 : 4, q = sat((t - e[k]) / (e[k + 1] - e[k])); const zc = sat(z / (L * 0.985)) * L * 0.985; return hypot(x, y, z - zc) - (k === 0 ? 0.050 + 0.020 * q : 0.036 + 0.036 * q * q) * T; };
    const claw = symX(tube([[0.02, 0.01, L * 0.975, 0.036 * T], [0.10, 0.03, L * 1.02, 0.030 * T], [0.15, -0.02, L * 1.055, 0.018 * T], [0.155, -0.09, L * 1.06, 0.005]], 0.02));
    parts.push({ bone: `tarsus${i * 2}`, copy: `tarsus${i * 2 + 1}`, f: sun(0.015, tf0, claw, ell(0, -0.045, L * 1.0, 0.05 * T, 0.03 * T, 0.055 * T)), bb: [-0.21, -0.13 * T, -0.08 * T, 0.21, 0.1 * T, L * 1.1], res: 120, tris: 1500, mat: lm(0.5, 0.9, L, 0.5),
      hair: [{ n: 130, len: [0.07, 0.15], r: 0.0048, up: 0.45, back: -1, w: () => 1 }] });
  });
  return { name: kind, scale: P.scale, bones: ANT_BONES, parts, hairColor: C.hair };
}
