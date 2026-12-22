// 烘焙：SDF → 高密网格 → 投影/法线/AO → 刚毛 → 简化出 4 级 LOD → 量化压缩
// 用法：node tools/bake.mjs [模型名 ...]   不带参数则全部重烘
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { MeshoptSimplifier as Simp, MeshoptEncoder as Enc } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { mesh, ao, rng, mix } from './sdf.mjs';
import { ant } from './ant.mjs';
import { CREATURES } from './creatures.mjs';
import { PROPS } from './props.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), CACHE = path.join(ROOT, '.bake');
const MODELS = { ...Object.fromEntries(['worker', 'soldier', 'queen', 'red', 'redqueen'].map((k) => [k, () => ant(k)])), ...CREATURES, ...PROPS };

if (isMainThread) {
  fs.mkdirSync(CACHE, { recursive: true });
  const want = process.argv.slice(2), names = want.length ? want : Object.keys(MODELS), q = [...names], t0 = Date.now();
  await Promise.all(Array.from({ length: Math.min(q.length, Math.max(2, os.cpus().length - 4)) }, async () => {
    while (q.length) { const name = q.shift(); await new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: name }); w.on('message', (m) => console.log(m)); w.on('error', no); w.on('exit', (c) => (c ? no(new Error(name)) : ok())); }); }
  }));
  // 合并为单个二进制，再写成可离线加载的脚本
  const head = {}, bufs = []; let off = 0;
  for (const n of Object.keys(MODELS)) { const j = path.join(CACHE, n + '.json'); if (!fs.existsSync(j)) continue; const m = JSON.parse(fs.readFileSync(j)), b = fs.readFileSync(path.join(CACHE, n + '.bin')); m.off = off; head[n] = m; bufs.push(b); off += b.length; }
  const bin = Buffer.concat(bufs);
  fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'dist', 'models.js'), `window.AE_MODELS={head:${JSON.stringify(head)},data:"${bin.toString('base64')}"};`);
  console.log(`共 ${Object.keys(head).length} 个模型，${(bin.length / 1e6).toFixed(2)} MB，用时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
} else {
  await Simp.ready; await Enc.ready; Simp.useExperimentalFeatures = true;
  const name = workerData, M = MODELS[name](), sc = M.scale ?? 1, bones = [...(M.bones ?? [])], V = [[], [], [], []], R = rng(name.length * 7919 + 13);
  const boneId = (b) => { let i = bones.indexOf(b); if (i < 0) i = bones.push(b) - 1; return i; };
  const ratios = M.lods ?? [1, 0.26, 0.07, 0.018]; let dense = 0;
  const srgb = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255);
  const emit = (L, pos, nor, attr, idx, bone, mirror) => {
    const map = new Map(), out = V[L]; const base = [];
    const tri = [];
    for (const i of idx) { let k = map.get(i); if (k === undefined) { k = base.length; base.push(i); map.set(i, k); } tri.push(k); }
    const verts = base.map((i) => ({ p: [(mirror ? -1 : 1) * pos[i * 3] * sc, pos[i * 3 + 1] * sc, pos[i * 3 + 2] * sc], n: [(mirror ? -1 : 1) * nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], a: attr[i], b: bone }));
    if (mirror) for (let i = 0; i < tri.length; i += 3) { const t = tri[i + 1]; tri[i + 1] = tri[i + 2]; tri[i + 2] = t; }
    out.push({ verts, tri });
  };
  for (const P of M.parts) {
    const g = mesh(P.f, P.bb, P.res); dense += g.idx.length / 3; if (!g.idx.length) throw new Error(name + ' 空部件 ' + P.bone);
    const n = g.pos.length / 3, attr = new Array(n), aoR = P.aoR ?? 0.42;
    const flat = new Float32Array(n * 5);
    for (let i = 0; i < n; i++) {
      const x = g.pos[i * 3], y = g.pos[i * 3 + 1], z = g.pos[i * 3 + 2], N = [g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]], a = ao(P.f, x, y, z, ...N, aoR), m = P.mat(x, y, z, N, a);
      attr[i] = [...m.c, 0.25 + 0.75 * a, m.rough, m.thin, m.detail, m.irid];
      flat.set([...N.map((v) => v * 0.6), (m.c[0] + m.c[1]) * 0.9, a * 0.4], i * 5);
    }
    const targets = [boneId(P.bone)]; const mir = P.mirror !== undefined ? boneId(P.mirror) : -1, cp = P.copy !== undefined ? boneId(P.copy) : -1;
    for (let L = 0; L < 4; L++) {
      const want = Math.max(L === 3 ? 12 : 24, Math.round((P.tris ?? 2000) * ratios[L])) * 3;
      let idx = g.idx;
      if (want < idx.length) { [idx] = Simp.simplifyWithAttributes(g.idx, g.pos, 3, flat, 5, [0.5, 0.5, 0.5, 0.4, 0.3], null, want, 1.0, []); if (idx.length > want * 1.5) [idx] = Simp.simplifySloppy(g.idx, g.pos, 3, null, want, 1.0); }
      emit(L, g.pos, g.nor, attr, idx, targets[0], false); if (mir >= 0) emit(L, g.pos, g.nor, attr, idx, mir, true); if (cp >= 0) emit(L, g.pos, g.nor, attr, idx, cp, false);
    }
    // 刚毛
    for (const H of P.hair ?? []) {
      const T = g.idx.length / 3, cum = new Float64Array(T); let s = 0;
      for (let t = 0; t < T; t++) {
        const [a, b, c] = [g.idx[t * 3] * 3, g.idx[t * 3 + 1] * 3, g.idx[t * 3 + 2] * 3], p = g.pos;
        const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
        s += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) * H.w([p[a], p[a + 1], p[a + 2]], [g.nor[a], g.nor[a + 1], g.nor[a + 2]]); cum[t] = s;
      }
      if (!(s > 0)) continue;
      const hp = [[], []], hn = [[], []], ha = [[], []], hi = [[], []];
      const N = Math.round(H.n);
      for (let k = 0; k < N; k++) {
        const r = R() * s; let lo = 0, hiT = T - 1; while (lo < hiT) { const m = lo + hiT >> 1; if (cum[m] < r) lo = m + 1; else hiT = m; }
        const v = g.idx[lo * 3 + Math.floor(R() * 3)] * 3, p = [g.pos[v], g.pos[v + 1], g.pos[v + 2]], n3 = [g.nor[v], g.nor[v + 1], g.nor[v + 2]];
        const bk = H.dir ? H.dir(p, n3) : [0, 0, -1], dt = bk[0] * n3[0] + bk[1] * n3[1] + bk[2] * n3[2]; let d = [0, 1, 2].map((q) => n3[q] * H.up + (bk[q] - n3[q] * dt) * H.back + (R() - 0.5) * (H.jit ?? (H.up < 0.3 ? 0.10 : 0.26))); let l = Math.hypot(...d); d = d.map((e) => e / l);
        const len = mix(H.len[0], H.len[1], R()), rad = H.r; let sd = [d[1] * n3[2] - d[2] * n3[1], d[2] * n3[0] - d[0] * n3[2], d[0] * n3[1] - d[1] * n3[0]]; l = Math.hypot(...sd); if (l < 1e-3) { sd = [1, 0, 0]; l = 1; } sd = sd.map((e) => e / l);
        const up = [sd[1] * d[2] - sd[2] * d[1], sd[2] * d[0] - sd[0] * d[2], sd[0] * d[1] - sd[1] * d[0]], bend = (H.bend ?? -0.18) * len, hc = H.color ? H.color(p, n3) : M.hairColor, tone = 0.7 + 0.5 * R();
        for (const lod of [0, 1]) {
          if (lod === 1 && k % 4) continue; const rr = rad * (lod ? 1.9 : 1), b0 = hp[lod].length / 3;
          for (let q = 0; q < 3; q++) for (let ring = 0; ring < 2; ring++) {
            const an = q / 3 * 6.2832, ca = Math.cos(an), sa = Math.sin(an), t = ring * 0.55, w = rr * (ring ? 0.62 : 1), bb = bend * t * t;
            hp[lod].push(...[0, 1, 2].map((e) => p[e] - n3[e] * rad * (ring ? 0 : 1.5) + d[e] * len * t - up[e] * -bb + (sd[e] * ca + up[e] * sa) * w)); hn[lod].push(...[0, 1, 2].map((e) => sd[e] * ca + up[e] * sa)); ha[lod].push([hc[0] * tone, hc[1] * tone, hc[2] * tone, ring ? 1 : 0.55, 0.42, 1, 0, 0]);
          }
          hp[lod].push(...[0, 1, 2].map((e) => p[e] + d[e] * len + up[e] * bend)); hn[lod].push(...up); ha[lod].push([hc[0] * tone * 1.15, hc[1] * tone * 1.15, hc[2] * tone * 1.15, 1, 0.42, 1, 0, 0]);
          for (let q = 0; q < 3; q++) { const a = b0 + q * 2, b = b0 + (q + 1) % 3 * 2; hi[lod].push(a, b, b + 1, a, b + 1, a + 1, a + 1, b + 1, b0 + 6); }
        }
      }
      for (const lod of [0, 1]) if (hi[lod].length) { emit(lod, hp[lod], hn[lod], ha[lod], hi[lod], targets[0], false); if (mir >= 0) emit(lod, hp[lod], hn[lod], ha[lod], hi[lod], mir, true); if (cp >= 0) emit(lod, hp[lod], hn[lod], ha[lod], hi[lod], cp, false); }
    }
  }
  // 量化与编码
  let ext = 0; for (const L of V) for (const g of L) for (const v of g.verts) for (const c of v.p) ext = Math.max(ext, Math.abs(c));
  const chunks = [], lods = []; let off = 0; const info = [];
  for (const L of V) {
    let nv = 0, ni = 0; for (const g of L) { nv += g.verts.length; ni += g.tri.length; }
    let vb = new Uint8Array(nv * 24); const dv = new DataView(vb.buffer), ib = new Uint32Array(ni); let o = 0, q = 0, base = 0;
    const s16 = (v) => Math.max(-32767, Math.min(32767, Math.round(v * 32767)));
    for (const g of L) {
      for (const v of g.verts) {
        dv.setInt16(o, s16(v.p[0] / ext), true); dv.setInt16(o + 2, s16(v.p[1] / ext), true); dv.setInt16(o + 4, s16(v.p[2] / ext), true); dv.setInt16(o + 6, v.b, true);
        for (let k = 0; k < 3; k++) dv.setInt16(o + 8 + k * 2, s16(v.n[k]), true);
        for (let k = 0; k < 8; k++) vb[o + 16 + k] = srgb(v.a[k]); o += 24;
      }
      for (const t of g.tri) ib[q++] = t + base; base += g.verts.length;
    }
    const [remap, uniq] = Enc.reorderMesh(ib, true, true); const rv = new Uint8Array(uniq * 24); for (let i = 0; i < nv; i++) if (remap[i] !== 0xffffffff) rv.set(vb.subarray(i * 24, i * 24 + 24), remap[i] * 24);
    const ev = Enc.encodeVertexBuffer(rv, uniq, 24), ei = Enc.encodeIndexBuffer(new Uint8Array(ib.buffer), ni, 4);
    lods.push({ nv: uniq, ni, vo: off, vl: ev.length, io: off + ev.length, il: ei.length }); off += ev.length + ei.length; chunks.push(ev, ei); info.push((ni / 3 / 1000).toFixed(1) + 'k');
  }
  fs.writeFileSync(path.join(CACHE, name + '.bin'), Buffer.concat(chunks)); fs.writeFileSync(path.join(CACHE, name + '.json'), JSON.stringify({ ext, bones, lods }));
  parentPort.postMessage(`${name.padEnd(12)} 雕刻 ${(dense / 1000).toFixed(0)}k 面 → LOD ${info.join(' / ')}   ${(off / 1024).toFixed(0)} KB`);
}
