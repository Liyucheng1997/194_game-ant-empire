// 多足动物通用动画：足端锁定地面的步态 + 解析 IK；蚂蚁专属的触角、上颚、腹部姿态
import { mul, joint, aim, ptx, pty, ptz } from './m34.js';
import { antParams, antJoints, ANT_BONES, SPIDER, STAG, LADY } from './rigs.js';
const { sin, cos, hypot, min, max, PI, abs } = Math;
const lerp = (a, b, t) => a + (b - a) * t, sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), ss = (t) => t * t * (3 - 2 * t);

// 足的休息位（体坐标，单位同 rig）
const HOMES = {
  ant: [[2.75, 3.75], [4.05, 0.15], [3.35, -4.35]],
  spider: [[3.3, 5.3], [5.9, 2.3], [5.6, -1.6], [3.5, -6.2]], stag: [[1.9, 2.3], [2.35, 0.0], [1.9, -2.1]], lady: [[0.95, 1.05], [1.2, 0.08], [1.0, -0.9]],
};
export function makeRig(kind) {
  if (kind === 'spider' || kind === 'stag' || kind === 'lady') { const R = { spider: SPIDER, stag: STAG, lady: LADY }[kind]; return { kind, type: kind, S: R.scale, legs: R.legs, coxa: R.coxa, home: HOMES[kind], n: R.legs.length * 2, stand: R.stand, bones: R.bones, J: R, leg0: R.bones.indexOf('coxa0'), stride: kind === 'spider' ? 3.4 : kind === 'stag' ? 1.5 : 0.7, tar: kind === 'spider' ? 0.42 : 0.12 }; }
  const P = antParams(kind); return { kind, type: 'ant', P, S: P.scale, legs: P.legs, coxa: antJoints(P).coxa, J: antJoints(P), home: HOMES.ant, n: 6, stand: P.stand, bones: ANT_BONES, leg0: 14, stride: 3.6, tar: 0.13 };
}
let sid = 1;
export function makeState(rig, x = 0, y = 0, z = 0, yaw = 0) {
  return { rig, x, y, z, yaw, vx: 0, vz: 0, spd: 0, turn: 0, ph: Math.random(), up: [0, 1, 0], feet: new Float32Array(rig.n * 3), from: new Float32Array(rig.n * 3), sw: new Float32Array(rig.n).fill(1), init: false, seed: (sid++ * 0.618) % 1 * 100,
    mand: 0.15, headY: 0, headP: 0, gas: 0, pitch: 0, roll: 0, lift: 0, alert: 0.4, dead: 0, carry: 0, scale: 1, lunge: 0, spin: 0, rear: 0, fat: 0 };
}
const B = new Float32Array(12), L = new Float32Array(12);
// ground(x,z) -> 高度；把整只动物的骨骼矩阵写入 out[o..]
export function animate(s, dt, t, ground, out, o) {
  const R = s.rig, S = R.S * s.scale, n = R.n, sd = s.seed;
  /* ---- 躯干贴合地形 ---- */
  const fx = sin(s.yaw), fz = cos(s.yaw), rx = fz, rz = -fx, b = R.home[1][0] * S * 0.6, f = R.home[0][1] * S * 0.65;
  const hF = ground(s.x + fx * f, s.z + fz * f), hB = ground(s.x - fx * f, s.z - fz * f), hL = ground(s.x + rx * b, s.z + rz * b), hR = ground(s.x - rx * b, s.z - rz * b), hC = ground(s.x, s.z);
  const kk = s.init ? 1 - Math.exp(-dt * 11) : 1; { const df = (hF - hB) / (2 * f), dr = (hL - hR) / (2 * b); let ux = -(fx * df + rx * dr), uy = 1, uz = -(fz * df + rz * dr); const l = 1 / hypot(ux, uy, uz); s.up[0] = lerp(s.up[0], ux * l, kk); s.up[1] = lerp(s.up[1], uy * l, kk); s.up[2] = lerp(s.up[2], uz * l, kk); }
  const base = max(hC, (hF + hB + hL + hR) / 4 - 0.02 * S * 10); s.y = s.init ? lerp(s.y, base, 1 - Math.exp(-dt * 14)) : base;
  const [ux, uy, uz] = s.up, dt2 = max(dt, 1e-4), alive = 1 - s.dead;
  const bob = sin(s.ph * 4 * PI) * 0.045 * sat(s.spd / (4 * S)) + sin(t * 1.7 + sd) * 0.018, H = (R.stand * lerp(1, R.type === 'ant' ? 0.36 : 0.3, s.dead) + (bob + s.lift) * alive) * S;
  aim(s.x + ux * H, s.y + uy * H, s.z + uz * H, fx - ux * (fx * ux + fz * uz), -uy * (fx * ux + fz * uz), fz - uz * (fx * ux + fz * uz), ux, uy, uz, B, 0, s.scale);
  // 躯干附加姿态：前冲、抬身、翻滚（死亡侧翻）
  joint(B, 0, sin(s.ph * 2 * PI) * 0.05 * S * sat(s.spd / (3 * S)), 0, s.lunge * 1.5 * S, -s.pitch - s.rear, 0, s.roll + s.dead * (sd % 1 > 0.5 ? 2.2 : -2.2), out, o);
  const ob = o, bn = (i) => o + i * 12;
  /* ---- 步态 ---- */
  const hy = 0.55 * S, moving = s.spd > 0.25 * S || abs(s.turn) > 0.35, stride = R.stride * S; if (moving) s.ph = (s.ph + dt * (s.spd / stride + abs(s.turn) * 0.33)) % 1;
  const duty = lerp(0.42, 0.5, sat(s.spd / (stride * 4))), lead = s.spd > 1e-3 ? min(s.spd * 0.5 * (1 - duty) / max(s.spd / stride + abs(s.turn) * 0.33, 1e-3), stride * 0.55) : 0, sp = max(s.spd, 1e-3), dx = s.vx / sp, dz = s.vz / sp;
  for (let i = 0; i < n; i++) {
    const p = i >> 1, side = i & 1 ? -1 : 1, g = R.legs[p], hm = R.home[p], q = i * 3, c0 = bn(R.leg0 + i * 4);
    const wob = 1 + 0.05 * sin(sd * 7 + i * 2.1), hx = s.x + (rx * side * hm[0] * wob + fx * hm[1]) * S, hz = s.z + (rz * side * hm[0] * wob + fz * hm[1]) * S;
    if (!s.init) { s.feet[q] = hx; s.feet[q + 2] = hz; s.feet[q + 1] = ground(hx, hz); s.sw[i] = 1; }
    let X = s.feet[q], Y = s.feet[q + 1], Z = s.feet[q + 2];
    if (s.dead < 0.02) {
      const grp = (p + (i & 1)) & 1, ph = (s.ph + grp * 0.5 + p * 0.03) % 1, far = hypot(X - hx, Z - hz);
      if (s.sw[i] >= 1 && ((moving && ph < duty * 0.8) || (!moving && far > 0.55 * S && s.sw[i ^ 1] >= 1) || far > stride * 1.15)) { s.sw[i] = 0; s.from[q] = X; s.from[q + 1] = Y; s.from[q + 2] = Z; if (far > stride * 4) { s.from[q] = hx; s.from[q + 1] = ground(hx, hz); s.from[q + 2] = hz; } }
      if (s.sw[i] < 1) {
        const rate = moving ? max((s.spd / stride + abs(s.turn) * 0.33) / duty, 2.5) : 5; s.sw[i] = min(1, s.sw[i] + dt * rate); const k = ss(s.sw[i]), tx = hx + dx * lead * 1.0, tz = hz + dz * lead * 1.0, ty = ground(tx, tz);
        X = lerp(s.from[q], tx, k); Z = lerp(s.from[q + 2], tz, k); Y = lerp(s.from[q + 1], ty, k) + sin(k * PI) * (R.type === 'spider' ? 1.1 : 0.75) * S; const gy = ground(X, Z); if (Y < gy) Y = gy; s.feet[q] = X; s.feet[q + 1] = Y; s.feet[q + 2] = Z;
      }
      if (s.rear > 0.05 && p === 0) { const w = s.rear * 1.1; X += (fx * 1.0 + ux) * S * w; Y += (2.6 + sin(t * 9 + i * 2) * 0.7) * S * w; Z += (fz * 1.0 + uz) * S * w; }
    } else { // 死亡：足向腹面蜷缩
      const k = s.dead, cx = side * lerp(hm[0], 0.9 + 0.3 * p, k), cz = lerp(hm[1], R.coxa[p][2] * 1.05, k), cy = lerp(-R.stand, -1.9, k); const wx = ptx(out, ob, cx * R.S, cy * R.S, cz * R.S), wy = pty(out, ob, cx * R.S, cy * R.S, cz * R.S), wz = ptz(out, ob, cx * R.S, cy * R.S, cz * R.S); X = lerp(X, wx, k); Y = lerp(Y, max(wy, ground(wx, wz) + 0.02), k); Z = lerp(Z, wz, k);
    }
    /* ---- IK：基节 → 转节 → 膝 → 踝 → 足尖 ---- */
    const cj = R.coxa[p], jx = cj[0] * side * R.S, jy = cj[1] * R.S, jz = cj[2] * R.S; const Cx = ptx(out, ob, jx, jy, jz), Cy = pty(out, ob, jx, jy, jz), Cz = ptz(out, ob, jx, jy, jz);
    const bux = out[ob + 1], buy = out[ob + 5], buz = out[ob + 9]; let ox = X - Cx, oy = Y - Cy, oz = Z - Cz; let od = ox * bux + oy * buy + oz * buz; ox -= bux * od; oy -= buy * od; oz -= buz * od; let ol = hypot(ox, oy, oz) || 1; ox /= ol; oy /= ol; oz /= ol;
    const cl = g.coxa * S, dn = R.type === 'spider' ? 0.35 : 0.75; let kx = ox - bux * dn, ky = oy - buy * dn, kz = oz - buz * dn; ol = 1 / hypot(kx, ky, kz); kx *= ol; ky *= ol; kz *= ol; aim(Cx, Cy, Cz, kx, ky, kz, bux, buy, buz, out, c0, s.scale);
    const Ax = Cx + kx * cl, Ay = Cy + ky * cl, Az = Cz + kz * cl, tl = g.tarsus * S, a = R.tar + (s.sw[i] < 1 ? 0.35 * sin(s.sw[i] * PI) : 0);
    let Kx = X - ox * tl * cos(a) + bux * tl * sin(a), Ky = Y - oy * tl * cos(a) + buy * tl * sin(a) + 0.055 * S * 1.2, Kz = Z - oz * tl * cos(a) + buz * tl * sin(a);
    const l1 = g.femur * S, l2 = g.tibia * S; let vx = Kx - Ax, vy = Ky - Ay, vz = Kz - Az, d = hypot(vx, vy, vz); const mx = (l1 + l2) * 0.985, mn = abs(l1 - l2) + 0.12 * (l1 + l2); if (d > mx || d < mn) { const k = (d > mx ? mx : mn) / (d || 1); vx *= k; vy *= k; vz *= k; d *= k; Kx = Ax + vx; Ky = Ay + vy; Kz = Az + vz; }
    const ex = vx / d, ey = vy / d, ez = vz / d, ca = min(1, max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))), sa = Math.sqrt(1 - ca * ca); let hxv = bux + ox * 0.25, hyv = buy + oy * 0.25, hzv = buz + oz * 0.25; const hd = hxv * ex + hyv * ey + hzv * ez; hxv -= ex * hd; hyv -= ey * hd; hzv -= ez * hd; const hl = 1 / (hypot(hxv, hyv, hzv) || 1); hxv *= hl; hyv *= hl; hzv *= hl;
    const Nx = Ax + (ex * ca + hxv * sa) * l1, Ny = Ay + (ey * ca + hyv * sa) * l1, Nz = Az + (ez * ca + hzv * sa) * l1;
    aim(Ax, Ay, Az, Nx - Ax, Ny - Ay, Nz - Az, hxv, hyv, hzv, out, c0 + 12, s.scale); aim(Nx, Ny, Nz, Kx - Nx, Ky - Ny, Kz - Nz, hxv + ox, hyv + oy, hzv + oz, out, c0 + 24, s.scale); aim(Kx, Ky, Kz, X - Kx, Y + 0.05 * S - Ky, Z - Kz, bux, buy, buz, out, c0 + 36, s.scale);
  }
  s.init = true;
  /* ---- 头、触角、上颚、腹部 ---- */
  const J = R.J, q = R.S; if (R.type === 'ant') {
    const h = R.P.head, w = (a, b2) => sin(t * a + sd * b2), al = s.alert * alive;
    joint(out, ob, J.neck[0] * q, J.neck[1] * q, J.neck[2] * q, 0.62 - s.headP + 0.05 * w(0.9, 1.3) - s.carry * 0.30 - s.dead * 0.4, s.headY + 0.10 * w(0.6, 2.1) * alive, 0.05 * w(0.7, 3), out, bn(3));
    const m = 0.06 + s.mand * 0.75 + 0.03 * max(0, w(3.1, 1)) * alive; joint(out, bn(3), J.mand[0] * q, J.mand[1] * q, J.mand[2] * q, 0.05, m, 0, out, bn(4)); joint(out, bn(3), -J.mand[0] * q, J.mand[1] * q, J.mand[2] * q, 0.02, -m, 0, out, bn(5));
    for (const k of [0, 1]) {
      const sg = k ? -1 : 1, a = w(1.9 + k * 0.23, 3 + k), c = w(2.7 - k * 0.31, 5 + k * 2), e = w(5.3 + k * 0.4, 7 + k), yaw = 0.92 + 0.20 * a - 0.25 * al, pit = -0.72 + 0.16 * c - 0.18 * al + s.dead * 0.9;
      joint(out, bn(3), J.scape[0] * sg * q, J.scape[1] * q, J.scape[2] * q, pit, yaw * sg, 0, out, bn(6 + k)); const f = R.P.fun;
      joint(out, bn(6 + k), 0, 0, R.P.scape * q, 0.95 + 0.20 * c + 0.10 * e * al, (-0.62 + 0.18 * a) * sg, 0, out, bn(8 + k)); joint(out, bn(8 + k), 0, 0, f[0] * q, 0.13 + 0.08 * e, -0.10 * sg, 0, out, bn(10 + k)); joint(out, bn(10 + k), 0, 0, f[1] * q, 0.12 + 0.10 * e, -0.08 * sg + 0.06 * c, 0, out, bn(12 + k));
    }
    joint(out, ob, J.petiole[0] * q, J.petiole[1] * q, J.petiole[2] * q, -0.06 - s.gas * 0.55 + 0.02 * w(1.1, 2), 0.05 * w(0.5, 4) * alive - s.turn * 0.04, 0, out, bn(1));
    const gb = bn(2), br = 1 + 0.012 * w(2.2, 1) * alive + s.fat * 0.30; joint(out, bn(1), J.gaster[0] * q, J.gaster[1] * q, J.gaster[2] * q, -0.10 - s.gas * 1.15 + 0.03 * w(1.3, 6), -s.turn * 0.05, 0, out, gb);
    for (const e of [0, 4, 8]) { out[gb + e] *= br; out[gb + e + 1] *= br; out[gb + e + 2] *= 1 + s.fat * 0.16; }
  } else if (R.type === 'spider') {
    joint(out, ob, J.abdomen[0] * q, J.abdomen[1] * q, J.abdomen[2] * q, 0.10 + 0.04 * sin(t * 1.3 + sd) + s.rear * 0.5, -s.turn * 0.08, 0, out, bn(1));
    for (const k of [0, 1]) { const sg = k ? -1 : 1; joint(out, ob, J.chel[0] * sg * q, J.chel[1] * q, J.chel[2] * q, 0.95 - s.mand * 0.85 + 0.05 * sin(t * 3 + k * 2), (0.05 + s.mand * 0.35) * sg, 0, out, bn(2 + k)); joint(out, ob, J.palp[0] * sg * q, J.palp[1] * q, J.palp[2] * q, 0.05 + 0.18 * sin(t * 3.4 + k * 1.7 + sd) - s.rear * 0.6, 0.35 * sg, 0, out, bn(4 + k)); }
  } else {
    joint(out, ob, J.head[0] * q, J.head[1] * q, J.head[2] * q, 0.12 - s.headP + 0.03 * sin(t + sd), s.headY, 0, out, bn(1)); let c = 2;
    if (R.type === 'stag') { for (const k of [0, 1]) { const sg = k ? -1 : 1; joint(out, bn(1), J.mand[0] * sg * q, J.mand[1] * q, J.mand[2] * q, -0.06 - s.mand * 0.1, (0.12 + s.mand * 0.5) * sg, 0, out, bn(c + k)); } c = 4; }
    for (const k of [0, 1]) { const sg = k ? -1 : 1; joint(out, bn(1), J.ant[0] * sg * q, J.ant[1] * q, J.ant[2] * q, -0.2 + 0.15 * sin(t * 2.3 + k * 2 + sd), (0.85 + 0.15 * sin(t * 1.7 + k)) * sg, 0, out, bn(c + k)); }
  }
}
