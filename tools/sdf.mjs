// 符号距离场（SDF）雕刻内核：图元、布尔、网格化、环境光遮蔽、刚毛
export const { sin, cos, abs, sqrt, min, max, exp, PI, pow, floor, atan2, hypot, acos } = Math;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const sstep = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const gauss = (x, w) => exp(-(x * x) / (w * w));
export const hex = (h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];

/* ------------------------------- 随机与噪声 ------------------------------- */
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const hash3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y, z) {
  const X = floor(x), Y = floor(y), Z = floor(z); let u = x - X, v = y - Y, w = z - Z;
  u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); w = w * w * w * (w * (w * 6 - 15) + 10);
  const a = mix(mix(hash3(X, Y, Z), hash3(X + 1, Y, Z), u), mix(hash3(X, Y + 1, Z), hash3(X + 1, Y + 1, Z), u), v);
  const b = mix(mix(hash3(X, Y, Z + 1), hash3(X + 1, Y, Z + 1), u), mix(hash3(X, Y + 1, Z + 1), hash3(X + 1, Y + 1, Z + 1), u), v);
  return mix(a, b, w) * 2 - 1;
}
export const fbm = (x, y, z, o = 4) => { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); x = x * 2.03 + 7.1; y = y * 2.01 + 3.7; z = z * 2.02 + 1.3; a *= 0.5; } return s; };
// 返回 [最近距离, 次近距离, 细胞随机值]
export function worley(x, y, z) {
  const X = floor(x), Y = floor(y), Z = floor(z); let d1 = 9, d2 = 9, id = 0;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
    const a = X + i, b = Y + j, c = Z + k;
    const dx = a + hash3(a, b, c) - x, dy = b + hash3(a + 57, b, c) - y, dz = c + hash3(a, b + 91, c) - z;
    const d = dx * dx + dy * dy + dz * dz;
    if (d < d1) { d2 = d1; d1 = d; id = hash3(a + 13, b + 7, c + 3); } else if (d < d2) d2 = d;
  }
  return [sqrt(d1), sqrt(d2), id];
}

/* --------------------------------- 图元 --------------------------------- */
export const ell = (cx, cy, cz, rx, ry, rz) => (x, y, z) => {
  x -= cx; y -= cy; z -= cz;
  const a = x / rx, b = y / ry, c = z / rz, k0 = sqrt(a * a + b * b + c * c);
  const d = a / rx, e = b / ry, f = c / rz, k1 = sqrt(d * d + e * e + f * f);
  return k1 < 1e-9 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1;
};
export const sph = (cx, cy, cz, r) => (x, y, z) => hypot(x - cx, y - cy, z - cz) - r;
// 变径胶囊
export const cap = (ax, ay, az, bx, by, bz, ra, rb = ra) => {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => {
    const px = x - ax, py = y - ay, pz = z - az, t = sat((px * dx + py * dy + pz * dz) / l2);
    const ex = px - dx * t, ey = py - dy * t, ez = pz - dz * t;
    return sqrt(ex * ex + ey * ey + ez * ez) - (ra + (rb - ra) * t);
  };
};
// 沿折线的变径管，点为 [x,y,z,r]
export const tube = (pts, k = 0.02) => { const c = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; c.push(cap(a[0], a[1], a[2], b[0], b[1], b[2], a[3], b[3])); } return sun(k, ...c); };
export const box = (cx, cy, cz, hx, hy, hz, r = 0) => (x, y, z) => {
  const a = abs(x - cx) - hx + r, b = abs(y - cy) - hy + r, c = abs(z - cz) - hz + r;
  return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - r;
};
export const plane = (nx, ny, nz, d) => (x, y, z) => x * nx + y * ny + z * nz - d;

/* ------------------------------ 布尔与变换 ------------------------------ */
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const sun = (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; };
export const uni = (...f) => (x, y, z) => { let d = 1e9; for (const g of f) d = min(d, g(x, y, z)); return d; };
export const sub = (a, b, k = 0.02) => (x, y, z) => smax(a(x, y, z), -b(x, y, z), k);
export const inter = (a, b, k = 0.02) => (x, y, z) => smax(a(x, y, z), b(x, y, z), k);
export const disp = (f, g) => (x, y, z) => f(x, y, z) + g(x, y, z);
export const symX = (f) => (x, y, z) => f(abs(x), y, z);
export const mirX = (f) => (x, y, z) => f(-x, y, z);
export const move = (f, a, b, c) => (x, y, z) => f(x - a, y - b, z - c);
export const scl = (f, sx, sy = sx, sz = sx) => { const m = min(sx, sy, sz); return (x, y, z) => f(x / sx, y / sy, z / sz) * m; };
export const rotX = (f, a) => { const c = cos(a), s = sin(a); return (x, y, z) => f(x, c * y + s * z, -s * y + c * z); };
export const rotY = (f, a) => { const c = cos(a), s = sin(a); return (x, y, z) => f(c * x - s * z, y, s * x + c * z); };
export const rotZ = (f, a) => { const c = cos(a), s = sin(a); return (x, y, z) => f(c * x + s * y, -s * x + c * y, z); };

// 六边形铺排的球面点（二十面体细分），用于复眼小眼面
export function icoPoints(n) {
  const t = (1 + sqrt(5)) / 2;
  const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const m = new Map();
  for (const f of F) for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
    const a = i / n, b = j / n, c = 1 - a - b, p = [0, 1, 2].map((q) => v[f[0]][q] * a + v[f[1]][q] * b + v[f[2]][q] * c), l = hypot(...p);
    const q = p.map((e) => e / l); m.set(q.map((e) => e.toFixed(4)).join(), q);
  }
  return [...m.values()];
}
// 复眼：椭球 + 小眼面凸起
export function eyeSdf(cx, cy, cz, rx, ry, rz, n = 12, amp = 0.06) {
  const base = ell(cx, cy, cz, rx, ry, rz), P = icoPoints(n), R = min(rx, ry, rz), w = 1.1 / n;
  return (x, y, z) => {
    const d = base(x, y, z); if (abs(d) > R * 0.35) return d;
    let a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz; const l = hypot(a, b, c) || 1; a /= l; b /= l; c /= l;
    let m = 9; for (const p of P) { const e = (p[0] - a) ** 2 + (p[1] - b) ** 2 + (p[2] - c) ** 2; if (e < m) m = e; }
    return d + R * amp * sat(m / (w * w * 0.42));
  };
}

/* --------------------------- 网格化（Surface Nets） --------------------------- */
export function mesh(f, bb, res) {
  const [x0, y0, z0, x1, y1, z1] = bb, h = max(x1 - x0, y1 - y0, z1 - z0) / res;
  const nx = Math.ceil((x1 - x0) / h) + 3, ny = Math.ceil((y1 - y0) / h) + 3, nz = Math.ceil((z1 - z0) / h) + 3;
  const ox = x0 - h, oy = y0 - h, oz = z0 - h, D = new Float32Array(nx * ny * nz), sx = 1, sy = nx, sz = nx * ny;
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let l = 0; l < nx; l++, i++) D[i] = f(ox + l * h, oy + j * h, oz + k * h);
  const id = new Int32Array(nx * ny * nz).fill(-1), P = [];
  const C = [0, sx, sy, sx + sy, sz, sz + sx, sz + sy, sz + sx + sy];
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let l = 0; l < nx - 1; l++) {
    const i = l + j * sy + k * sz; let m = 0; for (let c = 0; c < 8; c++) if (D[i + C[c]] < 0) m |= 1 << c;
    if (m === 0 || m === 255) continue;
    let ax = 0, ay = 0, az = 0, n = 0;
    for (const [a, b] of E) {
      const da = D[i + C[a]], db = D[i + C[b]]; if ((da < 0) === (db < 0)) continue;
      const t = da / (da - db); ax += mix(a & 1, b & 1, t); ay += mix(a >> 1 & 1, b >> 1 & 1, t); az += mix(a >> 2 & 1, b >> 2 & 1, t); n++;
    }
    id[i] = P.length / 3; P.push(ox + (l + ax / n) * h, oy + (j + ay / n) * h, oz + (k + az / n) * h);
  }
  const I = [];
  const quad = (a, b, c, d, fl) => { if (fl) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let l = 1; l < nx - 1; l++) {
    const i = l + j * sy + k * sz, d = D[i] < 0;
    if (d !== D[i + sx] < 0) quad(id[i - sy - sz], id[i - sz], id[i], id[i - sy], d);
    if (d !== D[i + sy] < 0) quad(id[i - sx - sz], id[i - sx], id[i], id[i - sz], d);
    if (d !== D[i + sz] < 0) quad(id[i - sx - sy], id[i - sy], id[i], id[i - sx], d);
  }
  // 牛顿投影回真实曲面 + 解析法线
  const e = h * 0.5, N = new Float32Array(P.length), pos = new Float32Array(P);
  const grad = (x, y, z) => [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)];
  for (let v = 0; v < pos.length; v += 3) {
    let x = pos[v], y = pos[v + 1], z = pos[v + 2], g;
    for (let it = 0; it < 2; it++) {
      g = grad(x, y, z); const l = hypot(...g) || 1, s = clamp(f(x, y, z) / (l / (2 * e)), -h * 0.4, h * 0.4) / l; x -= g[0] * s; y -= g[1] * s; z -= g[2] * s;
    }
    g = grad(x, y, z); const l = hypot(...g) || 1;
    pos[v] = x; pos[v + 1] = y; pos[v + 2] = z; N[v] = g[0] / l; N[v + 1] = g[1] / l; N[v + 2] = g[2] / l;
  }
  return { pos, nor: N, idx: new Uint32Array(I), h };
}

// 环境光遮蔽：沿法线步进采样距离场
export function ao(f, x, y, z, nx, ny, nz, r) {
  let o = 0, w = 1, W = 0;
  for (let i = 1; i <= 5; i++) { const d = r * i * i / 25; o += w * sat((d - f(x + nx * d, y + ny * d, z + nz * d)) / d); W += w; w *= 0.8; }
  return sat(1 - o / W * 1.15);
}
