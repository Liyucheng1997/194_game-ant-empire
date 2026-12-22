// 3×4 行主序矩阵工具（直接对应骨骼纹理的三个纹素）
export const mul = (a, ao, b, bo, o, oo) => {
  for (let r = 0; r < 3; r++) { const i = ao + r * 4, x = a[i], y = a[i + 1], z = a[i + 2], k = oo + r * 4;
    const v0 = x * b[bo] + y * b[bo + 4] + z * b[bo + 8], v1 = x * b[bo + 1] + y * b[bo + 5] + z * b[bo + 9], v2 = x * b[bo + 2] + y * b[bo + 6] + z * b[bo + 10], v3 = x * b[bo + 3] + y * b[bo + 7] + z * b[bo + 11] + a[i + 3];
    o[k] = v0; o[k + 1] = v1; o[k + 2] = v2; o[k + 3] = v3; }
};
const T = new Float32Array(12);
// o = 父(a) × 平移(t) × 旋转(YXZ 欧拉)
export const joint = (a, ao, tx, ty, tz, rx, ry, rz, o, oo) => {
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  T[0] = cy * cz + sy * sx * sz; T[1] = sy * sx * cz - cy * sz; T[2] = cx * sy; T[3] = tx; T[4] = cx * sz; T[5] = cx * cz; T[6] = -sx; T[7] = ty; T[8] = cy * sx * sz - sy * cz; T[9] = sy * sz + cy * sx * cz; T[10] = cx * cy; T[11] = tz; mul(a, ao, T, 0, o, oo);
};
// 由起点、+Z 朝向、上方提示构造；缩放 s
export const aim = (px, py, pz, zx, zy, zz, ux, uy, uz, o, oo, s = 1) => {
  let l = 1 / (Math.hypot(zx, zy, zz) || 1); zx *= l; zy *= l; zz *= l; let xx = uy * zz - uz * zy, xy = uz * zx - ux * zz, xz = ux * zy - uy * zx; l = Math.hypot(xx, xy, xz); if (l < 1e-5) { xx = 1; xy = 0; xz = 0; l = 1; } l = 1 / l; xx *= l; xy *= l; xz *= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  o[oo] = xx * s; o[oo + 1] = yx * s; o[oo + 2] = zx * s; o[oo + 3] = px; o[oo + 4] = xy * s; o[oo + 5] = yy * s; o[oo + 6] = zy * s; o[oo + 7] = py; o[oo + 8] = xz * s; o[oo + 9] = yz * s; o[oo + 10] = zz * s; o[oo + 11] = pz;
};
export const ptx = (m, o, x, y, z) => m[o] * x + m[o + 1] * y + m[o + 2] * z + m[o + 3];
export const pty = (m, o, x, y, z) => m[o + 4] * x + m[o + 5] * y + m[o + 6] * z + m[o + 7];
export const ptz = (m, o, x, y, z) => m[o + 8] * x + m[o + 9] * y + m[o + 10] * z + m[o + 11];
