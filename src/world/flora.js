// 植被与散布：草叶、三叶草、落叶、枯针、苔芽、土粒（GPU 环绕散布），露珠与可攀爬大物件
import * as THREE from 'three';
import { patch, depthMat, GLSL_NOISE } from '../engine/core.js';
import { model, instanced } from '../engine/assets.js';
import { cuticleMat } from '../creatures/crowd.js';
import { GROUND_GLSL, PLACES } from './terrain.js';
import { rng, fb, sstep } from './rand.js';

const WIND = `uniform vec3 aeWind; uniform float aeTime; vec3 aeSway(vec3 w,float t,float seed){ float g=sin(dot(w.xz,vec2(.07,.05))-aeTime*1.1)*.5+.5; float a=aeWind.z*(.35+g*.9); return vec3(aeWind.x,0.,aeWind.y)*(a*(1.+.35*sin(aeTime*2.3+seed*20.)))+vec3(sin(aeTime*1.7+seed*40.),0.,cos(aeTime*1.4+seed*33.))*.12*aeWind.z; }`;
const inst = (geo, attrs, n) => { const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); for (const k in attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(attrs[k], attrs[k].length / n)); g.instanceCount = n; return g; };
const add = (scene, g, m, dm, cast = true) => { const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; me.castShadow = cast; if (dm) me.customDepthMaterial = dm; scene.add(me); return me; };
const gbuf = (p, u, ix, n) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); if (n) g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); else g.computeVertexNormals(); return g; };
const BM = 'mat4x3 BM=mat4x3(iA.x,iB.x,iC.x,iA.y,iB.y,iC.y,iA.z,iB.z,iC.z,iA.w,iB.w,iC.w);';
const BUMP = (h, k) => `{ float hh=${h}; vec3 p1=dFdx(-vViewPosition),p2=dFdy(-vViewPosition); vec3 r1=cross(p2,normal),r2=cross(normal,p1); float d=dot(p1,r1); vec3 g=(dFdx(hh)*r1+dFdy(hh)*r2)*sign(d); normal=normalize(abs(d)*normal+g*${k}); roughnessFactor=mix(roughnessFactor,.14,aeWet*.8); }`;

/* -------------------- 静态模型批次（带 LOD 的世界物件） -------------------- */
const PV = `attribute vec4 aCol,aPar,iTint,iA,iB,iC; attribute float aBone; uniform float uExt; varying vec3 vRest,vRestN; varying vec4 vCol,vPar,vTint;\n`;
export class PropBatch {
  constructor(scene, name, tex, cap, o = {}) {
    const m = model(name); this.items = []; this.cap = cap; this.lodDist = o.lod ?? [12, 32, 80]; this.geo = m.lods; this.ext = m.ext;
    const uni = { uExt: { value: m.ext }, tCut: { value: o.det ?? tex.cuticle.n }, uDet: { value: o.detail ?? 1.5 }, ...(o.alb ? { tAlb: { value: tex[o.alb[0]].a }, uAlb: { value: new THREE.Vector4(o.alb[1], o.detail, o.alb[2], o.alb[3]) } } : {}), vSense: { value: o.sense ?? new THREE.Vector4(0, 0, 0, 0) } };
    const mat = this.mat = cuticleMat(uni, { '#include <beginnormal_vertex>': `${BM} vec3 objectNormal=normalize(mat3(BM)*normal); vRestN=normalize(normal);`, '#include <begin_vertex>': `vec3 transformed=BM*vec4(position*uExt,1.); vRest=position*uExt; vCol=aCol; vPar=aPar; vTint=iTint;` }, PV, 'prop', true); if (o.coat !== undefined) mat.clearcoat = o.coat;
    const dm = depthMat({ uniforms: uni, vpars: PV, vert: { '#include <begin_vertex>': `${BM} vec3 transformed=BM*vec4(position*uExt,1.);` } });
    this.L = m.lods.map((g) => { const ig = instanced(g), at = {}; for (const k of ['iA', 'iB', 'iC', 'iTint']) { at[k] = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); at[k].setUsage(THREE.DynamicDrawUsage); ig.setAttribute(k, at[k]); } ig.instanceCount = 0; return { ig, at, me: add(scene, ig, mat, dm), k: 0 }; });
  }
  add(mat, tint = [1, 1, 1, 0]) { const it = { m: mat, t: tint, on: true }; this.items.push(it); return it; }
  remove(it) { const i = this.items.indexOf(it); if (i >= 0) this.items.splice(i, 1); }
  update(c) {
    for (const L of this.L) L.k = 0; const [a, b, d] = this.lodDist;
    for (const it of this.items) {
      if (!it.on) continue; const e = it.m.elements, r = Math.hypot(e[12] - c.x, e[13] - c.y, e[14] - c.z), L = this.L[r < a ? 0 : r < b ? 1 : r < d ? 2 : 3]; if (L.k >= this.cap) continue; const p = L.k++ * 4, { iA, iB, iC, iTint } = L.at;
      for (let q = 0; q < 4; q++) { iA.array[p + q] = e[q * 4]; iB.array[p + q] = e[q * 4 + 1]; iC.array[p + q] = e[q * 4 + 2]; iTint.array[p + q] = it.t[q]; }
    }
    for (const L of this.L) { L.ig.instanceCount = L.k; L.me.visible = L.k > 0; if (L.k) for (const k in L.at) { L.at[k].clearUpdateRanges(); L.at[k].addUpdateRange(0, L.k * 4); L.at[k].needsUpdate = true; } }
  }
  raster(T, it, thick = 0) { const g = this.geo[1], s = this.ext; T.raster(g.attributes.position, g.index, it.m.clone().multiply(new THREE.Matrix4().makeScale(s, s, s)), thick); }
}
export const mat4 = (x, y, z, s, yaw = 0, pitch = 0, roll = 0, sy = s) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), new THREE.Vector3(s, sy, s));

/* ------------------------------ 几何模板 ------------------------------ */
function bladeGeo(seg = 14) { const p = [], u = [], ix = []; for (let i = 0; i <= seg; i++) for (let j = 0; j < 5; j++) { p.push(0, 0, 0); u.push(j / 4, i / seg); } for (let i = 0; i < seg; i++) for (let j = 0; j < 4; j++) { const a = i * 5 + j; ix.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); } return gbuf(p, u, ix, p); }
// 落叶：按轮廓函数生成带翘曲的叶片网格（u 横向，v 沿主脉）
function leafGeo(kind, curl, seed, nx = 14, ny = 26) {
  const R = rng(seed), p = [], u = [], ix = [], PI = Math.PI;
  const w = (v) => (kind === 0 ? 0.36 * Math.pow(Math.sin(PI * Math.pow(v, 0.78)), 0.85) * (1 + 0.03 * Math.sin(v * 90)) : kind === 1 ? 0.40 * Math.pow(Math.sin(PI * Math.min(1, Math.pow(v, 1.25) * 0.97 + 0.02)), 0.7) * (0.74 + 0.28 * Math.cos(v * 31 + 0.6)) : 0.46 * Math.pow(Math.sin(PI * Math.pow(v, 0.55)), 0.9));
  const a1 = R.r(-1, 1), a2 = R.r(-1, 1);
  for (let i = 0; i <= ny; i++) { const v = i / ny; for (let j = 0; j <= nx; j++) { const s = j / nx * 2 - 1, W = Math.max(0.006, w(v) || 0), x = s * W, z = v - 0.5; let y = curl * (x * x * 2.2 + z * z * 0.9) + 0.05 * Math.sin(v * 9 + a1 * 3) * Math.abs(s) * W * 2 + 0.035 * Math.sin(x * 14 + v * 7 + a2 * 4) + a1 * 0.3 * x * z - 0.018 * Math.exp(-s * s * 60); y += Math.max(0, Math.abs(s) - 0.7) * curl * 0.15; p.push(x, y, z); u.push(s * 0.5 + 0.5, v); } }
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) { const a = i * (nx + 1) + j; ix.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
  const st = p.length / 3; for (let i = 0; i <= 5; i++) for (let j = 0; j < 4; j++) { const t = i / 5, an = j * PI / 2, r = 0.012; p.push(Math.cos(an) * r + 0.05 * t * t * a1, Math.sin(an) * r + 0.05 * t * t + curl * 0.22, -0.5 - t * 0.30); u.push(0.5, -0.1); }
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const a = st + i * 4 + j, b = st + i * 4 + (j + 1) % 4; ix.push(a, b, a + 4, b, b + 4, a + 4); } return gbuf(p, u, ix);
}
function cloverGeo() {
  const p = [], u = [], ix = []; for (let i = 0; i <= 8; i++) for (let j = 0; j < 5; j++) { const t = i / 8, a = j / 5 * 6.283; p.push(Math.cos(a) * 0.018, t, Math.sin(a) * 0.018); u.push(-1, t); } for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) { const a = i * 5 + j, b = i * 5 + (j + 1) % 5; ix.push(a, a + 5, b, b, a + 5, b + 5); }
  for (let L = 0; L < 3; L++) {
    const st = p.length / 3, an = L / 3 * 6.283, c = Math.cos(an), s = Math.sin(an), nx = 8, ny = 9;
    for (let i = 0; i <= ny; i++) for (let j = 0; j <= nx; j++) { const v = i / ny, q = j / nx * 2 - 1, W = 0.235 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.04 + v * 0.80)), 0.72), l = v * 0.44 - 0.06 * Math.exp(-q * q * 9) * sstep(0.7, 1, v), x = q * W, y = 1 + 0.10 * Math.sin(v * 2.0) - v * v * 0.13 + Math.abs(q) * 0.055 * Math.sin(v * 3.1); p.push(l * c - x * s, y, l * s + x * c); u.push(q * 0.5 + 0.5, v); }
    for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) { const a = st + i * (nx + 1) + j; ix.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
  } return gbuf(p, u, ix);
}
function sprigGeo() {
  const p = [], u = [], ix = []; for (let k = 0; k < 11; k++) { const a = k * 2.4, up = 0.2 + 0.8 * (k / 11), r = 0.42 * (1 - up * 0.55), y0 = up * 0.75, c = Math.cos(a), s = Math.sin(a), st = p.length / 3; for (let i = 0; i <= 3; i++) { const t = i / 3, w = 0.055 * Math.sin(Math.PI * (0.15 + t * 0.85)), x = r * t, y = y0 + 0.30 * t - 0.12 * t * t; p.push(x * c - w * s, y, x * s + w * c, x * c + w * s, y, x * s - w * c); u.push(0, y, 1, y); } for (let i = 0; i < 3; i++) { const b = st + i * 2; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } } return gbuf(p, u, ix);
}

export class Flora {
  constructor(scene, T, tex, q) {
    this.scene = scene; this.T = T; this.tex = tex; this.batches = []; this.stems = []; this.D = q.scatter; const R = this.R = rng(20261222);
    this.props(R); this.leaves(R); this.grass(R); this.clover(R); this.scatter(); this.dew(R);
  }
  batch(name, cap, o) { const b = new PropBatch(this.scene, name, this.tex, cap, o); this.batches.push(b); return b; }
  free(x, z, r) { for (const k in PLACES) { const p = PLACES[k], R = { home: 15, red: 19, arena: 13, lair: 9, puddle: 13, aphid: 4 }[k] ?? 0; if (Math.hypot(x - p[0], z - p[1]) < R + r) return false; } return true; }
  props(R) {
    const T = this.T, put = (b, x, z, s, o = {}) => { const it = b.add(mat4(x, T.macro(x, z) + (o.y ?? 0) * s, z, s, o.yaw ?? R() * 6.28, o.pitch ?? 0, o.roll ?? 0, s * (o.sy ?? 1)), o.t); if (o.walk !== false) b.raster(T, it, 0.02); return it; };
    const rocks = ['rock1', 'rock2', 'rock3', 'rock4'].map((n) => this.batch(n, 420, { coat: 0, detail: 0.42, det: this.tex.stone.n, alb: ['stone', 0.9, 1.55, 2.4] }));
    for (let i = 0; i < 900; i++) { const x = R.r(-118, 118), z = R.r(-118, 118), s = 0.35 + Math.pow(R(), 5) * 3.6; if (!this.free(x, z, s)) continue; const v = R.r(0.8, 1.15); put(R.pick(rocks), x, z, s, { y: R.r(-0.15, 0.15), pitch: R.r(-0.4, 0.4), roll: R.r(-0.4, 0.4), t: [v, v * R.r(0.95, 1.02), v * R.r(0.88, 1), 0] }); }
    const [rx, rz] = PLACES.rocks; put(rocks[0], rx, rz, 7.5, { y: 0.05, yaw: 0.6 }); put(rocks[2], rx + 9, rz + 4, 5, { yaw: 2 }); put(rocks[1], rx - 5, rz - 9, 4, { yaw: 1 }); put(rocks[3], rx + 3, rz + 9, 2.6);
    for (let i = 0; i < 10; i++) put(R.pick(rocks), PLACES.puddle[0] + Math.cos(i * 0.7) * R.r(15, 19), PLACES.puddle[1] + Math.sin(i * 0.7) * R.r(12, 15), R.r(0.8, 2.4));
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + R() * 0.2, r = R.r(14, 18); put(R.pick(rocks), PLACES.arena[0] + Math.cos(a) * r, PLACES.arena[1] + Math.sin(a) * r, R.r(1, 3.2)); }
    const tw = this.batch('twig', 60, { coat: 0, detail: 0.35, det: this.tex.bark.n, alb: ['bark', 0.75, 7.0, 2.2], lod: [16, 45, 110] }), [lx, lz] = PLACES.log; put(tw, lx, lz, 3.6, { yaw: 0.7, y: 0.35 }); put(tw, PLACES.lair[0] + 6, PLACES.lair[1] - 6, 3.0, { yaw: 2.2, y: 0.4 }); put(tw, 34, -4, 1.5, { yaw: 1.2, y: 0.3 }); put(tw, -14, 44, 1.9, { yaw: 2.6, y: 0.3 });
    for (let i = 0; i < 42; i++) { const x = R.r(-110, 110), z = R.r(-110, 110); if (this.free(x, z, 5)) put(tw, x, z, R.r(0.35, 1.0), { y: 0.35, pitch: R.r(-0.05, 0.05), roll: R.r(-0.08, 0.08) }); }
    const mu = this.batch('mushroom', 20, { coat: 0.6, detail: 0.6, lod: [22, 60, 120] }), my = this.batch('mycena', 90, { coat: 0.3, detail: 1, lod: [14, 40, 90] }), stem = (x, z, r) => this.stems.push([x, z, r]), [gx, gz] = PLACES.ring;
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, r = R.r(11, 14), s = R.r(0.7, 1.9), x = gx + Math.cos(a) * r, z = gz + Math.sin(a) * r; put(mu, x, z, s, { walk: false, pitch: R.r(-0.12, 0.12), roll: R.r(-0.12, 0.12) }); stem(x, z, 1.25 * s); }
    for (const [x, z, s] of [[20, 17, 1.35], [23.5, 20.5, 0.8], [-20, -46, 1.6], [58, -20, 1.5], [-70, 20, 1.7], [-12, 66, 1.4]]) { put(mu, x, z, s, { walk: false, pitch: R.r(-0.1, 0.1), roll: R.r(-0.1, 0.1) }); stem(x, z, 1.25 * s); }
    for (let c = 0; c < 15; c++) { let x, z; do { x = R.r(-100, 100); z = R.r(-100, 100); } while (!this.free(x, z, 3)); if (c === 0) { x = -13; z = 13.5; } if (c === 1) { x = lx + 5; z = lz - 6; } for (let i = 0; i < 5; i++) { const a = x + R.r(-3, 3), b = z + R.r(-3, 3), s = R.r(0.55, 1.35); put(my, a, b, s, { walk: false, pitch: R.r(-0.2, 0.2), roll: R.r(-0.2, 0.2) }); stem(a, b, 0.22 * s); } }
    const ac = this.batch('acorn', 26, { coat: 0.5 }), pc = this.batch('pinecone', 12, { coat: 0, lod: [20, 50, 100] }), sh = this.batch('shell', 10, { coat: 0.8 });
    for (let i = 0; i < 20; i++) { const x = R.r(-100, 100), z = R.r(-100, 100); if (this.free(x, z, 2)) put(ac, x, z, R.r(1.0, 1.5), { y: 0.75, pitch: R.r(1.1, 1.9) }); } put(ac, 12, -17, 1.4, { y: 0.8, pitch: 1.5, yaw: 1 });
    for (const [x, z] of [[-2, -100], [32, -92], [-90, -20], [90, 60], [-40, 88], [52, 78], [-30, -70]]) put(pc, x, z, R.r(1.3, 1.9), { y: 1.1, pitch: R.r(1.2, 1.8) });
    for (const [x, z] of [[17, 30], [-52, 6], [60, -45], [-20, 90], [-95, -60]]) put(sh, x, z, R.r(0.9, 1.4), { y: 0.55, pitch: R.r(-0.5, 0.5), roll: R.r(0.5, 1.1) });
    this.artifacts();
  }
  artifacts() { // 野餐遗落：瓶盖、玻璃弹珠、硬糖、铅笔
    const T = this.T, [px, pz] = PLACES.picnic, mk = (g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const me = new THREE.Mesh(g, patch(m)); me.position.set(x, T.macro(x, z) + y, z); me.rotation.set(rx, ry, rz); me.castShadow = me.receiveShadow = true; me.updateMatrixWorld(); this.scene.add(me); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); T.raster(g.attributes.position, g.index, me.matrixWorld, 0.02); return me; };
    const prof = [[0, 0.72], [1.5, 0.74], [2.1, 0.68], [2.45, 0.45], [2.62, 0.08], [2.75, 0.0], [2.68, 0.0], [2.5, 0.10], [2.36, 0.42], [2.0, 0.60], [0, 0.64]], cap = new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(p[0] + 1e-4, p[1])), 168), P = cap.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), y = P.getY(i), r = Math.hypot(x, z), k = 1 + 0.045 * Math.cos(Math.atan2(z, x) * 21) * sstep(0.62, 0.05, y) * sstep(1.9, 2.4, r); P.setX(i, x * k); P.setZ(i, z * k); } cap.computeVertexNormals();
    const metal = (c, r) => new THREE.MeshStandardMaterial({ color: c, metalness: 1, roughness: r, side: THREE.DoubleSide }); mk(cap, metal(0xb82a1a, 0.32), px, 0.25, pz, 0.12, 0, 0.08); mk(cap.clone(), metal(0xc8a868, 0.38), -22, 1.3, -33, Math.PI + 0.25, 0, 0.1);
    mk(new THREE.SphereGeometry(2.6, 64, 48), new THREE.MeshPhysicalMaterial({ color: 0x1a5c8a, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6 }), px + 8, 2.2, pz - 5);
    const sugar = (c, x, z, r, tilt) => { const g = new THREE.IcosahedronGeometry(1, 20), Q = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < Q.count; i++) { v.fromBufferAttribute(Q, i); const k = 1 + 0.03 * Math.cos(Math.atan2(v.z, v.x) * 12); Q.setXYZ(i, v.x * r * k, v.y * r * 0.62, v.z * r * k); } g.computeVertexNormals(); const me = mk(g, new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }), x, r * 0.45, z, tilt, 0.4, 0.1), old = me.material; // 半透明硬糖：旋纹、气泡与糖霜颗粒
      me.material = patch(new THREE.MeshPhysicalMaterial({ color: old.color, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }), { key: 'candy', vpars: 'varying vec3 vO;', vert: { '+#include <begin_vertex>': 'vO=position;' }, fpars: 'varying vec3 vO; float cH;', frag: { '#include <map_fragment>': `{ float a=atan(vO.z,vO.x), l=length(vO.xz); float sw=smoothstep(.35,.65,.5+.5*sin(a*6.+l*2.6)); vec3 b=diffuseColor.rgb*diffuseColor.rgb*.75; vec3 q=vO*9.; float g=aeN(q.xz*2.2+q.y*3.1)*.6+aeN(q.xy*4.7+q.z)*.4; float fr=smoothstep(.62,.72,g); diffuseColor.rgb=mix(mix(b,b*.45+vec3(.50,.44,.38),sw*.55),vec3(.80,.76,.70),fr*.55); aeTrans=diffuseColor.rgb*1.2; cH=g; }`, '#include <roughnessmap_fragment>': 'float roughnessFactor=mix(.16,.6,smoothstep(.6,.72,cH));', '#include <normal_fragment_maps>': `{ vec3 p1=dFdx(-vViewPosition),p2=dFdy(-vViewPosition); vec3 r1=cross(p2,normal),r2=cross(normal,p1); float d=dot(p1,r1); normal=normalize(abs(d)*normal+(dFdx(cH)*r1+dFdy(cH)*r2)*sign(d)*-.05); }` } }); old.dispose(); };
    sugar(0xe0301c, px - 7, pz + 6, 2.2, 0.1); sugar(0xe89a14, px - 11, pz + 2, 1.9, -0.2); sugar(0x3c9a2c, px - 3, pz + 10, 1.8, 0.2); this.sugar = [[px - 7, pz + 6], [px - 11, pz + 2], [px - 3, pz + 10]];
    const hx = new THREE.CylinderGeometry(1.35, 1.35, 34, 6, 1).toNonIndexed(); hx.computeVertexNormals(); mk(hx, new THREE.MeshPhysicalMaterial({ color: 0xd8920c, roughness: 0.4, clearcoat: 0.6 }), px + 6, 1.0, pz + 20, Math.PI / 2, 0, 1.1);
  }
  leaves(R) {
    const T = this.T, kinds = [[0, 0.35, 1], [1, 0.45, 2], [2, 0.30, 3], [0, 0.75, 4], [1, -0.35, 5]];
    const vpars = `attribute vec4 iA,iB,iC,iTint; varying vec2 vU; varying vec3 vT;`, vert = { '#include <beginnormal_vertex>': `${BM} vec3 objectNormal=normalize(mat3(BM)*normal);`, '#include <begin_vertex>': `vec3 transformed=BM*vec4(position,1.); vU=uv; vT=iTint.rgb;` };
    const mat = patch(new THREE.MeshPhysicalMaterial({ roughness: 0.55, side: THREE.DoubleSide, clearcoat: 0.25, clearcoatRoughness: 0.35 }), { vpars, vert, fpars: `uniform float aeWet; varying vec2 vU; varying vec3 vT; float lV;`, frag: { '#include <map_fragment>': `{ aeClip(); float s=vU.x*2.-1., v=vU.y; float mid=exp(-pow(s*22.,2.)); float a=v*13.-abs(s)*3.2; float sv=exp(-pow((fract(a)-.5)*11.,2.))*smoothstep(1.,.75,abs(s)); vec2 q=vec2(s*9.,v*22.); float net=abs(aeN(q*2.1)-.5)+abs(aeN(q*4.7+3.)-.5)*.7; net=smoothstep(.20,.02,net*.6); float b=aeF(vec2(s*2.,v*4.)+vT.xy*40.); float sp=smoothstep(.60,.70,aeN(q*.9+vT.yz*90.))*smoothstep(.4,.65,b);
        vec3 c=vT*(.60+.75*b); c=mix(c,vT*vec3(.55,.42,.35),smoothstep(.55,1.,abs(s))*.6*b); c=mix(c,c*1.55+.03,max(mid,sv*.75)); c=mix(c,vec3(.045,.028,.016),sp*.85); lV=max(mid*1.3,sv)+net*.25; if(v<0.) c=vT*.5; diffuseColor.rgb=c; aeTrans=c*(1.-lV*.5)*(1.-sp*.8)*1.25; }`, '#include <normal_fragment_maps>': BUMP('lV+.25*aeN(vU*vec2(60.,90.))', '.045') } });
    const dm = depthMat({ vpars, vert: { '#include <begin_vertex>': `${BM} vec3 transformed=BM*vec4(position,1.);` } }, THREE.DoubleSide), cols = [[0.42, 0.155, 0.035], [0.50, 0.26, 0.05], [0.30, 0.13, 0.05], [0.36, 0.07, 0.025], [0.52, 0.34, 0.08], [0.23, 0.125, 0.062], [0.27, 0.16, 0.08]], n = 105;
    for (const [k, c, sd] of kinds) {
      const g = leafGeo(k, c, sd), A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n * 4), I = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        let x, z, t = 0; do { x = R.r(-114, 114); z = R.r(-114, 114); t++; } while (!(this.free(x, z, 3) && fb(x * 0.03 + 9, z * 0.03, 3) > 0.40) && t < 60); const s = R.r(4.5, 10.5), h = 1.2, gx = (T.macro(x + h, z) - T.macro(x - h, z)) / (2 * h), gz = (T.macro(x, z + h) - T.macro(x, z - h)) / (2 * h);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-gx + R.r(-0.18, 0.18), 1, -gz + R.r(-0.18, 0.18)).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28)), m = new THREE.Matrix4().compose(new THREE.Vector3(x, T.macro(x, z) + 0.34 + (c < 0 ? 0.10 * s : 0) + R() * 0.25, z), q, new THREE.Vector3(s, s, s)), e = m.elements;
        A.set([e[0], e[4], e[8], e[12]], i * 4); B.set([e[1], e[5], e[9], e[13]], i * 4); C.set([e[2], e[6], e[10], e[14]], i * 4); const cc = R.pick(cols), v = R.r(0.75, 1.2); I.set([cc[0] * v, cc[1] * v * R.r(0.9, 1.1), cc[2] * v, 0], i * 4); T.raster(g.attributes.position, g.index, m, 0.02);
      }
      add(this.scene, inst(g, { iA: A, iB: B, iC: C, iTint: I }, n), mat, dm);
    }
  }
  grass(R) {
    const T = this.T, spots = [], clump = (x, z, n, r, hh) => { for (let i = 0; i < n; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (Math.hypot(px, pz) < 13 || Math.hypot(px - PLACES.red[0], pz - PLACES.red[1]) < 15 || Math.hypot(px - PLACES.arena[0], pz - PLACES.arena[1]) < 12) continue; spots.push([px, pz, a, hh * R.r(0.55, 1.15), R.r(0.4, 0.95), R.r(0.15, 0.95)]); } };
    for (let i = 0; i < 330; i++) { const x = R.r(-120, 120), z = R.r(-120, 120); if (Math.hypot(x - PLACES.puddle[0], z - PLACES.puddle[1]) < 14) continue; if (fb(x * 0.026 + 51, z * 0.026 + 13, 3) > 0.42 || i % 5 === 0) clump(x, z, 7 + R() * 9 | 0, R.r(0.9, 2.6), R.r(12, 27)); }
    for (let i = 0; i < 260; i++) { const a = i / 260 * 6.283, r = R.r(108, 124); clump(Math.cos(a) * r, Math.sin(a) * r, 11, 3.5, R.r(20, 34)); }
    const n = spots.length, A = this.bA = new Float32Array(n * 4), B = this.bB = new Float32Array(n * 4); this.blades = spots;
    spots.forEach((s, i) => { A.set([s[0], T.macro(s[0], s[1]) - 0.25, s[1], s[2]], i * 4); B.set([s[3], s[4], s[5], R()], i * 4); if (s[4] > 0.75) this.stems.push([s[0], s[1], 0.16]); });
    const vpars = this.bladeV = `attribute vec4 iA,iB; varying vec2 vU; varying float vS; ${WIND}
      vec3 aeBlade(float t,float s,out vec3 N,out vec3 Tn){ float H=iB.x,W=iB.y,bend=iB.z,sd=iB.w; vec3 dir=vec3(cos(iA.w),0.,sin(iA.w)), sd3=vec3(-dir.z,0.,dir.x); vec3 sw=aeSway(iA.xyz,t,sd)*H*.16; vec3 c=iA.xyz+vec3(0.,1.,0.)*H*(t-.32*bend*t*t*t)+dir*H*bend*.62*t*t*(1.-.15*t)+sw*t*t; c.y-=length(sw)*t*t*.25;
        float w=W*.5*pow(1.-t,.62)*(.62+1.44*t*(1.-t)+.25*smoothstep(.12,.0,t)); Tn=normalize(vec3(0.,1.-.96*bend*t*t,0.)+dir*bend*1.3*t+sw*2.*t/H); float tw=(sd-.5)*1.6*t; vec3 side=normalize(sd3*cos(tw)+dir*sin(tw)); N=normalize(cross(side,Tn)); float x=s*2.-1.; vec3 p=c+side*x*w-N*(1.-x*x)*w*.34; N=normalize(N+side*x*.55); return p; }`;
    const vert = { '#include <beginnormal_vertex>': `vec3 bN,bT; vec3 bP=aeBlade(uv.y,uv.x,bN,bT); vec3 objectNormal=bN; vU=uv; vS=iB.w;`, '#include <begin_vertex>': 'vec3 transformed=bP;' };
    const mat = patch(new THREE.MeshPhysicalMaterial({ roughness: 0.42, side: THREE.DoubleSide, clearcoat: 0.18, clearcoatRoughness: 0.3, specularIntensity: 0.7 }), { vpars, vert, fpars: `uniform float aeWet; varying vec2 vU; varying float vS; float gV;`, frag: { '#include <map_fragment>': `{ aeClip(); float x=vU.x*2.-1.,t=vU.y; float ve=.5+.5*cos(vU.x*6.2832*9.); float mid=exp(-pow(x*9.,2.)); float n=aeF(vec2(vU.x*5.+vS*30.,t*26.+vS*70.)); vec3 a=mix(vec3(.050,.105,.014),vec3(.115,.205,.026),n); a=mix(a,vec3(.21,.24,.045),smoothstep(.55,1.,t)*.55*fract(vS*7.)); a=mix(vec3(.20,.20,.085),a,smoothstep(.0,.16,t)); float dry=step(.86,fract(vS*13.7)); a=mix(a,mix(vec3(.24,.165,.07),vec3(.34,.25,.11),n),dry); float tip=smoothstep(.90,1.,t+.05*n); a=mix(a,vec3(.20,.12,.05),tip*.8); a*=.86+.18*ve; a=mix(a,a*1.25+vec3(.012,.018,.004),mid); float bl=smoothstep(.70,.74,aeN(vec2(vU.x*4.,t*30.)+vS*90.))*step(.5,fract(vS*3.3)); a=mix(a,vec3(.17,.11,.045),bl*.7); gV=ve*.6+mid; diffuseColor.rgb=a; aeTrans=a*vec3(1.35,1.45,.75)*(1.10-.35*ve-.55*mid)*1.5; }`, '#include <normal_fragment_maps>': BUMP('gV', '.012') } });
    this.bladeMesh = add(this.scene, inst(bladeGeo(), { iA: A, iB: B }, n), mat, depthMat({ vpars, vert: { '#include <begin_vertex>': 'vec3 bN,bT; vec3 transformed=aeBlade(uv.y,uv.x,bN,bT);' } }, THREE.DoubleSide));
  }
  clover(R) {
    const T = this.T, sp = this.clovers = [], cl = (x, z, n, r, lo, hi) => { for (let i = 0; i < n; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (this.free(px, pz, -3)) sp.push([px, pz, R.r(lo, hi)]); } };
    cl(...PLACES.aphid, 26, 8.5, 6.5, 11); for (let i = 0; i < 34; i++) cl(R.r(-105, 105), R.r(-105, 105), 14, 7, 3.5, 9.5); cl(17, 8, 9, 5, 4, 8); cl(-16, 4, 7, 4, 4, 7.5); cl(4, 22, 9, 5, 4, 8); const n = sp.length, A = new Float32Array(n * 4), B = new Float32Array(n * 4);
    sp.forEach((s, i) => { A.set([s[0], T.macro(s[0], s[1]) - 0.1, s[1], R() * 6.28], i * 4); B.set([s[2], R.r(-0.3, 0.3), R.r(-0.3, 0.3), R()], i * 4); });
    const vpars = `attribute vec4 iA,iB; varying vec2 vU; varying float vS; ${WIND} vec3 aeClo(vec3 p,inout vec3 n){ float c=cos(iA.w),s=sin(iA.w); mat3 r=mat3(c,0.,-s,0.,1.,0.,s,0.,c); p=r*p; n=r*n; float t=min(p.y,1.); vec2 ln=iB.yz*t*t+aeSway(iA.xyz,1.,iB.w).xz*.14*t*t; vec2 o=p.xz; p.xz+=ln; p.y-=dot(ln,o)*.7*step(.98,t); return iA.xyz+p*iB.x; }`;
    const vert = { '#include <beginnormal_vertex>': 'vec3 objectNormal=normal; vec3 cP=aeClo(position,objectNormal); vU=uv; vS=iB.w;', '#include <begin_vertex>': 'vec3 transformed=cP;' };
    const mat = patch(new THREE.MeshPhysicalMaterial({ roughness: 0.5, side: THREE.DoubleSide, clearcoat: 0.12, clearcoatRoughness: 0.4, specularIntensity: 0.6 }), { vpars, vert, fpars: `uniform float aeWet; varying vec2 vU; varying float vS; float cV;`, frag: { '#include <map_fragment>': `{ aeClip(); float s=vU.x*2.-1.,v=vU.y; vec3 a=mix(vec3(.040,.098,.016),vec3(.085,.175,.026),aeF(vU*vec2(4.,6.)+vS*50.)); cV=0.; if(vU.x>=0.){ float mid=exp(-pow(s*20.,2.)); float q=v*15.-abs(s)*5.; float sv=exp(-pow((fract(q)-.5)*7.,2.)); float chev=smoothstep(.10,.0,abs(v-.52+abs(s)*.30)-.055)*.6; a=mix(a,vec3(.22,.32,.15),chev*.75); a=mix(a,a*1.45,mid*.8+sv*.25); cV=mid+sv*.5; aeTrans=a*vec3(1.35,1.5,.7)*(1.05-.35*sv)*1.45; } else { a=mix(vec3(.18,.10,.05),vec3(.10,.12,.03),v); aeTrans=a*.6; } diffuseColor.rgb=a; }`, '#include <normal_fragment_maps>': BUMP('cV', '.02') } });
    add(this.scene, inst(cloverGeo(), { iA: A, iB: B }, n), mat, depthMat({ vpars, vert: { '#include <begin_vertex>': 'vec3 nn=normal; vec3 transformed=aeClo(position,nn);' } }, THREE.DoubleSide));
  }
  // GPU 环绕散布：实例在相机周围取模循环，位置哈希稳定，无需 CPU 更新
  scatter() {
    const T = this.T, ring = (geo, ext, n, W, opt) => {
      n = Math.round(n * this.D); const rnd = new Float32Array(n * 4), R = rng(n + W * 7 | 0); for (let i = 0; i < rnd.length; i++) rnd[i] = R(); const uni = { ...T.uni, uW: { value: W }, uExt: { value: ext } };
      const vpars = `attribute vec4 iR; attribute vec4 aCol,aPar; uniform float uW,uExt; varying vec4 vCol,vPar,vTint; varying vec3 vRest,vRestN; varying vec2 vU; ${GLSL_NOISE} ${GROUND_GLSL} uniform vec3 aeCenter;
        void aeScat(out vec3 P,out mat3 M,out vec3 rn){ vec2 b=iR.xy*uW, c=aeCenter.xz; vec2 q=b-c+uW*.5; vec2 cell=floor(q/uW); vec2 p=q-cell*uW-uW*.5+c; rn=aeH3(cell*17.3+iR.zw*431.); vec4 m=texture2D(tM,guv(p)); float d=length(p-c)/(uW*.5); float s=0.; ${opt.scale} s*=smoothstep(1.,.80,d); { float nd=length(p-c); s=min(s,mix(${opt.near ?? '.10'},9.,smoothstep(.5,2.6,nd))); } float a=rn.z*6.2832+iR.w*20.; vec3 up=normalize(vec3((rn.xy-.5)*${opt.tilt ?? '1.2'},1.).xzy); vec3 X=normalize(cross(vec3(cos(a),0.,sin(a)),up)); M=mat3(X,up,cross(X,up))*s; P=vec3(p.x,aeGround(p,1.)+s*${opt.lift ?? '0.'},p.y); if(m.z>.05) M*=1.-.5*m.z; if(texture2D(tH,guv(p)).x<${T.water.toFixed(2)}) M*=${opt.water ?? '0.'}; }`;
      const vert = { '#include <beginnormal_vertex>': `vec3 sP,sR; mat3 sM; aeScat(sP,sM,sR); vec3 objectNormal=normalize(sM*normal+vec3(0.,1e-6,0.)); vRestN=normalize(normal);`, '#include <begin_vertex>': `vRest=position*uExt; vec3 transformed=sP+sM*vRest; ${opt.vary}` };
      return { g: inst(geo, { iR: rnd }, n), uni, vpars, vert, dm: depthMat({ uniforms: uni, vpars, vert: { '#include <begin_vertex>': 'vec3 sP,sR; mat3 sM; aeScat(sP,sM,sR); vec3 transformed=sP+sM*(position*uExt);' } }, THREE.DoubleSide) };
    };
    const prop = (name, lod, n, W, opt) => { const m = model(name), r = ring(m.lods[lod], m.ext, n, W, { vary: `vCol=aCol; vPar=aPar; float tv=.65+.7*sR.y; vTint=vec4(vec3(tv,tv*(.97+.08*sR.x),tv*(.94+.16*sR.z)),0.);`, ...opt }), mat = cuticleMat({ ...r.uni, tCut: { value: this.tex[opt.t ?? 'stone'].n }, uDet: { value: opt.d ?? 0.35 }, tAlb: { value: this.tex[opt.t ?? 'stone'].a }, uAlb: { value: new THREE.Vector4(0.95, opt.d ?? 0.35, opt.am ?? 1.35, 1.9) }, vSense: { value: new THREE.Vector4() } }, r.vert, r.vpars, 'scat' + name + lod + W, true); mat.clearcoat = 0; mat.specularIntensity = 0.35; add(this.scene, r.g, mat, r.dm, W < 45).layers.set(3); };
    const soilS = (lo, hi, pw) => `s=mix(${lo},${hi},pow(rn.x*.5+iR.z*.5,${pw}))*(1.-m.x*.85)*(1.-m.z*.45)*step(iR.w,.95-m.y*.45);`, gravS = (lo, hi, pw) => `s=mix(${lo},${hi},pow(iR.z,${pw}))*step(iR.w,.10+m.y*.9)*(1.-m.x*.8);`;
    prop('pellet', 2, 5200, 17, { scale: soilS('.03', '.20', '3.5'), lift: '.2', d: 0.3, am: 1.15 }); prop('pellet', 3, 15000, 58, { scale: soilS('.05', '.36', '6.'), lift: '.2', d: 0.3, am: 1.15 });
    prop('rock2', 2, 1500, 17, { scale: gravS('.03', '.22', '3.'), lift: '.2', water: '1.' }); prop('rock4', 3, 7000, 58, { scale: gravS('.06', '.42', '4.'), lift: '.2', water: '1.' }); prop('rock1', 2, 1300, 40, { scale: gravS('.08', '.50', '4.'), lift: '.15', water: '1.' });
    const simple = (geo, n, W, opt, frag, matO = {}) => { const r = ring(geo, 1, n, W, { vary: 'vU=uv; vTint=vec4(sR,iR.w); vCol=vec4(1.); vPar=vec4(0.);', ...opt }); add(this.scene, r.g, patch(new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide, ...matO }), { uniforms: r.uni, vpars: r.vpars, vert: r.vert, fpars: 'uniform float aeWet; varying vec4 vTint; varying vec2 vU; varying vec3 vRest;', frag }), r.dm).layers.set(3); };
    // 松针
    const needle = new THREE.CylinderGeometry(0.0095, 0.005, 1, 5, 6).rotateZ(Math.PI / 2); { const P = needle.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) + 0.05 * Math.cos(P.getX(i) * 3) - 0.03); needle.computeVertexNormals(); }
    simple(needle, 2000, 46, { scale: `s=mix(1.2,4.2,iR.z)*step(.45,aeF(p*.07+4.))*(1.-m.z);`, tilt: '.22', lift: '.035', near: '1.5' }, { '#include <map_fragment>': `{ aeClip(); vec3 a=mix(vec3(.085,.040,.017),vec3(.25,.14,.055),vTint.x)*(.5+.9*aeN(vec2(vRest.x*30.,vTint.y*90.)))*mix(1.,.4,smoothstep(.44,.5,abs(vRest.x))); diffuseColor.rgb=a; aeTrans=a*.3; }` });
    // 苔芽
    simple(sprigGeo(), 15000, 34, { scale: `s=mix(.28,.80,iR.z*rn.x)*smoothstep(.55,.8,m.x+rn.y*.25);`, tilt: '.5', lift: '-.05', near: '.22' }, { '#include <map_fragment>': `{ aeClip(); float h=saturate(vU.y); vec3 a=mix(vec3(.022,.040,.006),mix(vec3(.13,.21,.022),vec3(.24,.25,.040),vTint.x),h*h); diffuseColor.rgb=a; aeTrans=a*1.7; }` }, { roughness: 0.6 });
    // 碎叶片
    const bit = leafGeo(0, 0.5, 9, 6, 9);
    simple(bit, 1100, 44, { scale: `s=mix(.30,1.5,iR.z*iR.z)*step(.45,aeF(p*.05+14.))*(1.-m.z*.8);`, tilt: '.5', lift: '.03', near: '.30' }, { '#include <map_fragment>': `{ aeClip(); float s=vU.x*2.-1.,v=vU.y; vec3 a=mix(vec3(.10,.050,.022),vec3(.27,.145,.055),vTint.x)*(.45+1.0*aeF(vRest.xz*7.+vTint.zw*20.)); float ln=exp(-pow(s*14.,2.))+.6*exp(-pow((fract(v*9.-abs(s)*2.6)-.5)*8.,2.)); a*=1.+.55*ln; a=mix(a,a*.35,smoothstep(.56,.64,aeN(vRest.xz*11.+vTint.xy*50.))); diffuseColor.rgb=a; aeTrans=a*.8; }` });
  }
  dew(R) { // 露珠：贴在草叶上（与叶片同一形变），假折射 + 高光
    const n = Math.round(5200 * this.D), A = new Float32Array(n * 4), B = new Float32Array(n * 4), D = new Float32Array(n * 4), m = this.blades.length; for (let i = 0; i < n; i++) { const k = (R() * m | 0) * 4; A.set(this.bA.subarray(k, k + 4), i * 4); B.set(this.bB.subarray(k, k + 4), i * 4); D.set([R.r(0.06, 0.94), R.r(0.12, 0.88), 0.045 + R() ** 5 * 0.26, R()], i * 4); }
    this.dewU = { uDew: { value: 1 } }; const vpars = this.bladeV.replace('attribute vec4 iA,iB;', 'attribute vec4 iA,iB,iD; uniform float uDew;');
    const mat = patch(new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.0, transparent: true, ior: 1.33 }), { uniforms: this.dewU, vpars, vert: { '#include <beginnormal_vertex>': 'vec3 bN,bT; vec3 bP=aeBlade(iD.x,iD.y,bN,bT); vec3 objectNormal=normal; vU=uv; vS=iB.w; float dr=iD.z*uDew*smoothstep(0.,.3,uDew*1.3-iD.w);', '#include <begin_vertex>': 'float sg=iD.w>.5?1.:-1.; vec3 transformed=bP+bN*sg*dr*.55+position*dr*vec3(1.,1.08,1.)-vec3(0.,dr*.25,0.);' }, frag: { '+#include <aomap_fragment>': DROP_FRAG } });
    this.dewMesh = add(this.scene, inst(new THREE.IcosahedronGeometry(1, 1), { iA: A, iB: B, iD: D }, n), mat, null, false); this.dewMesh.renderOrder = 5;
  }
  update(cam, center, dew) { if ((this.tick = (this.tick ?? 0) + 1) % 6 === 1) for (const b of this.batches) b.update(cam.position); this.dewU.uDew.value = dew; this.dewMesh.visible = dew > 0.01; }
}
// 水滴：倒像折射 + 焦散亮斑
export const DROP_FRAG = `{ vec3 V=normalize(vViewPosition); float nv=saturate(dot(normal,V)); vec3 rf=refract(-V,normal,.72); vec3 wr=(vec4(rf,0.)*viewMatrix).xyz; vec3 e=aeFogCol;
#ifdef ENVMAP_TYPE_CUBE_UV
 e=textureCubeUV(envMap,normalize(vec3(-wr.x,-wr.y*.6+.15,-wr.z)),.08).rgb;
#endif
 vec3 L=(viewMatrix*vec4(aeSunDir,0.)).xyz; float ca=pow(saturate(dot(rf,-L)*.5+.5),6.); totalEmissiveRadiance+=e*(.55+.4*nv)+aeSunCol*aeSh*(ca*.10+pow(saturate(dot(reflect(-V,normal),L)),900.)*9.); diffuseColor.a=mix(.95,.42,nv); }`;
