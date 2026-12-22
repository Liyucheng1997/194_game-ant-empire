// 地形：256×256 世界，几何裁剪图 + 贴图微位移；CPU 与 GPU 使用同一套高度，蚂蚁足尖能踩准每颗土粒
import * as THREE from 'three';
import { patch, depthMat, U } from '../engine/core.js';
import { fb, vn, sstep, lerp } from './rand.js';

export const SIZE = 256, HALF = 128, N = 1024, MN = 512;
export const PLACES = { home: [0, 0], red: [76, -68], puddle: [44, 40], log: [-34, 30], ring: [-58, -44], aphid: [-26, -20], lair: [-78, 62], arena: [14, -82], picnic: [74, 14], rocks: [30, -34] };
export const GROUND_GLSL = /* glsl */`
uniform sampler2D tH,tM,tSa,tMa,tGa;
vec2 guv(vec2 p){ return p/${SIZE}.+.5; }
float aeDet(vec2 p,vec4 m,float l){ float s=textureLod(tSa,p/9.,l).a*.62-.10, o=textureLod(tMa,p/5.,max(0.,l-.2)).a*.55+.02, g=textureLod(tGa,p/6.,l).a*.50-.06; return mix(mix(s,g,m.y),o,m.x)*(1.-m.z*.55); }
float aeGround(vec2 p,float l){ return texture2D(tH,guv(p)).x+aeDet(p,texture2D(tM,guv(p)),l); }
`;
export class Terrain {
  constructor(scene, tex, q) {
    this.tex = tex; const H = this.H = new Float32Array(N * N), M = this.M = new Uint8Array(MN * MN * 4); this.P = new Float32Array(N * N); // P: 可攀爬物件的附加高度
    const s = SIZE / N; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = this.macro((i + 0.5) * s - HALF, (j + 0.5) * s - HALF);
    const ms = SIZE / MN; for (let j = 0, k = 0; j < MN; j++) for (let i = 0; i < MN; i++, k += 4) { const m = this.maskAt((i + 0.5) * ms - HALF, (j + 0.5) * ms - HALF); for (let c = 0; c < 4; c++) M[k + c] = m[c] * 255; }
    const T = new Float32Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const g = (a, b) => H[Math.min(N - 1, Math.max(0, b)) * N + Math.min(N - 1, Math.max(0, a))], k = (j * N + i) * 4; T[k] = H[j * N + i]; T[k + 1] = (g(i + 1, j) - g(i - 1, j)) / (2 * s); T[k + 2] = (g(i, j + 1) - g(i, j - 1)) / (2 * s); T[k + 3] = 1; }
    this.tH = new THREE.DataTexture(T, N, N, THREE.RGBAFormat, THREE.FloatType); this.tM = new THREE.DataTexture(M, MN, MN, THREE.RGBAFormat); for (const t of [this.tH, this.tM]) { t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; }
    this.uni = { tH: { value: this.tH }, tM: { value: this.tM }, tSa: { value: tex.soil.a }, tSn: { value: tex.soil.n }, tMa: { value: tex.moss.a }, tMn: { value: tex.moss.n }, tGa: { value: tex.gravel.a }, tGn: { value: tex.gravel.n }, tPh: { value: null } };
    this.build(scene, q);
  }
  macro(x, z) {
    let h = (fb(x * 0.018 + 3, z * 0.018 + 7, 3) - 0.45) * 13 + (fb(x * 0.07 + 11, z * 0.07, 3) - 0.45) * 2.6 + (vn(x * 0.33, z * 0.33 + 9) - 0.5) * 0.42;
    const r = Math.hypot(x, z); h += Math.pow(Math.max(0, r - 98) / 14, 2) * 5;                                         // 世界边缘抬升
    const flat = (p, R, y) => { const d = Math.hypot(x - p[0], z - p[1]); h = lerp(h, y + (h - y) * 0.15, sstep(R, R * 0.4, d)); };
    flat(PLACES.home, 24, 0.5); flat(PLACES.red, 22, 1.5); flat(PLACES.arena, 17, 0.4); flat(PLACES.lair, 14, -0.6);
    const mound = (p, R, A, c) => { const d = Math.hypot(x - p[0], z - p[1]) * (1 + 0.10 * (vn(Math.atan2(z - p[1], x - p[0]) * 2.2 + 9, 3) - 0.5)); if (d < R * 1.5) { h += A * Math.exp(-Math.pow(d / (R * 0.52), 2)) + (vn(x * 0.9, z * 0.9) - 0.5) * 0.7 * sstep(R, R * 0.3, d); h -= (A * 0.55 + 3.2) * Math.exp(-Math.pow(d / c, 4)); } };
    mound(PLACES.home, 13, 3.6, 1.55); mound(PLACES.red, 17, 6.4, 1.9);
    const pd = Math.hypot(x - PLACES.puddle[0], (z - PLACES.puddle[1]) * 1.25) + (vn(x * 0.12, z * 0.12) - 0.5) * 9; h = lerp(h, -2.6 - 1.2 * sstep(13, 2, pd), sstep(20, 9, pd)); this.water = -2.55;
    return h;
  }
  maskAt(x, z) {
    const n = fb(x * 0.045 + 31, z * 0.045 + 3, 4), g = fb(x * 0.05 + 71, z * 0.05 + 43, 4), dh = Math.hypot(x, z), dr = Math.hypot(x - PLACES.red[0], z - PLACES.red[1]), pd = Math.hypot(x - PLACES.puddle[0], (z - PLACES.puddle[1]) * 1.25);
    const bare = Math.max(sstep(15, 8, dh), sstep(19, 10, dr)), moss = sstep(0.50, 0.60, n) * (1 - bare), grav = Math.max(sstep(0.55, 0.63, g), sstep(12, 6, dh) * 0.55 * vn(x, z), sstep(24, 15, pd) * 0.9) * (1 - moss);
    const trail = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return sstep(1.5, 0.5, Math.hypot(x - a[0] - dx * t + Math.sin(t * 9) * 3, z - a[1] - dz * t + Math.cos(t * 7) * 2.5 - 2.5)); };
    const path = Math.max(trail(PLACES.home, PLACES.aphid), trail(PLACES.home, PLACES.rocks), trail(PLACES.home, PLACES.log), sstep(6, 2.5, dh)) * (1 - 0.0 * moss);
    return [moss * (1 - path * 0.9), grav, Math.min(1, path), sstep(20, 13, pd)];
  }
  build(scene, q) {
    const n = 128, half = n / 2, ps = [], idx = [], V = (i, j) => j * (n + 1) + i; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) ps.push(i - half, 0, j - half);
    const full = [], ring = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const t = (i ^ j) & 1 ? [V(i, j), V(i, j + 1), V(i + 1, j), V(i + 1, j), V(i, j + 1), V(i + 1, j + 1)] : [V(i, j), V(i, j + 1), V(i + 1, j + 1), V(i, j), V(i + 1, j + 1), V(i + 1, j)]; full.push(...t); if (i < n / 4 + 1 || i >= n * 3 / 4 - 1 || j < n / 4 + 1 || j >= n * 3 / 4 - 1) ring.push(...t); }
    const pos = new THREE.Float32BufferAttribute(ps, 3), g0 = new THREE.BufferGeometry(), g1 = new THREE.BufferGeometry(); g0.setAttribute('position', pos); g0.setAttribute('normal', pos); g0.setIndex(full); g1.setAttribute('position', pos); g1.setAttribute('normal', pos); g1.setIndex(ring);
    const vert = { '#include <beginnormal_vertex>': `vec2 gp=position.xz*uLv.x+uLv.yz; { vec2 e=abs(position.xz)/${half}.; float k=smoothstep(.72,.96,max(e.x,e.y)); vec2 od=mod(position.xz,2.)*uLv.x; gp-=od*k; } vec2 gu=guv(gp); vec4 gh=texture2D(tH,gu); vec3 objectNormal=normalize(vec3(-gh.y,1.,-gh.z));`, '#include <begin_vertex>': `float lod=max(0.,log2(uLv.x*2048./9.)-.5); vec3 transformed=vec3(gp.x,gh.x+aeDet(gp,texture2D(tM,gu),lod)-uLv.w,gp.y);` };
    const vpars = `uniform vec4 uLv; ${GROUND_GLSL}`; this.levels = [];
    for (let l = 0; l < 6; l++) {
      const uni = { ...this.uni, uLv: { value: new THREE.Vector4(0.0625 * 2 ** l, 0, 0, l * 0.006) } };
      const m = patch(new THREE.MeshStandardMaterial({ roughness: 0.95 }), { key: 'terrain', uniforms: uni, vpars, vert, fpars: `${GROUND_GLSL} uniform sampler2D tSn,tMn,tGn,tPh; uniform float aeWet; vec3 gN; float gR,gO; 
        vec4 hs(sampler2D a,vec2 u){ return texture2D(a,u); }`, frag: {
        '#include <map_fragment>': `{ vec2 p=vAeW.xz; vec2 gu=guv(p); vec4 m=texture2D(tM,gu); vec4 h=texture2D(tH,gu); float far=smoothstep(14.,60.,length(vAeW-cameraPosition));
          vec2 us=p/9., um=p/5., ug=p/6.; vec4 sa=texture2D(tSa,us), sn=texture2D(tSn,us); vec4 sa2=texture2D(tSa,p.yx/23.+.37), sn2=texture2D(tSn,p/2.7+.21), sa3=texture2D(tSa,p/2.7+.21);
          sa.rgb=mix(sa.rgb,sa2.rgb,.30+.3*far)*(.75+.7*sa3.a); sn.xy=mix(sn.xy,sn.xy+(sn2.xy-.5)*.55,1.-far);
          vec4 ma=texture2D(tMa,um), mn=texture2D(tMn,um), ga=texture2D(tGa,ug), gn=texture2D(tGn,ug); ma.rgb=mix(ma.rgb,texture2D(tMa,p/13.+.3).rgb,.35)*(.8+.7*aeF(p*.35));
          float kg=smoothstep(-.12,.12,m.y*1.5-.75+(ga.a-sa.a)*.7), km=smoothstep(-.10,.10,m.x*1.6-.8+(ma.a-sa.a)*.6);
          vec3 c=mix(mix(sa.rgb,ga.rgb,kg),ma.rgb,km); vec4 nn=mix(mix(sn,gn,kg),mn,km); vec2 dn=(nn.xy*2.-1.)*mix(1.15,.75,far); float hgt=mix(mix(sa.a,ga.a,kg),ma.a,km);
          c*=mix(vec3(1.),vec3(.80,.86,.92),aeF(p*.021)*.8)*(.70+.65*aeF(p*.09+3.)); c=mix(c,c*vec3(1.12,1.0,.86),m.z*.6); gR=nn.z; gO=mix(nn.w,1.,far*.5); 
          float wet=max(m.w*.9*smoothstep(1.4,-.2,vAeW.y+2.2),aeWet); c*=mix(1.,.50,wet); gR=mix(gR,.30,wet*.85); float pud=aeWet*smoothstep(.26,.12,hgt)*smoothstep(.45,.62,aeF(p*.18)); gR=mix(gR,.04,pud); dn*=1.-pud; aeTrans=vec3(ma.rgb)*km*.55;
          vec3 up=normalize(vec3(-h.y,1.,-h.z)), T=normalize(vec3(1.,h.y,0.)), B=normalize(vec3(0.,h.z,1.)); gN=normalize(up+T*dn.x*1.0+B*dn.y*1.0); diffuseColor.rgb=c*mix(.35,1.,gO); float ph=texture2D(tPh,guv(p)).x; aeGlow=vec3(1.3,.62,.10)*ph*(.25+.75*pow(.5+.5*sin(length(p)*3.+aeTime*5.),2.))*(.4+hgt); }`,
        '#include <roughnessmap_fragment>': 'float roughnessFactor=gR;', '#include <normal_fragment_maps>': 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);', '+#include <aomap_fragment>': 'reflectedLight.indirectDiffuse*=gO; reflectedLight.indirectSpecular*=gO*.8;' } });
      const me = new THREE.Mesh(l ? g1 : g0, m); me.frustumCulled = false; me.receiveShadow = true; me.castShadow = l < 5; me.customDepthMaterial = depthMat({ uniforms: uni, vpars, vert: { '#include <begin_vertex>': vert['#include <beginnormal_vertex>'] + vert['#include <begin_vertex>'] } }); scene.add(me); this.levels.push({ me, uni });
    }
    // 积水潭
    this.waterMat = patch(new THREE.MeshPhysicalMaterial({ color: 0x0d1208, roughness: 0.03, metalness: 0, specularIntensity: 1, ior: 1.33, transparent: true, opacity: 0.80 }), { uniforms: this.uni, fpars: `uniform float aeWet; ${GROUND_GLSL}`, frag: { '#include <normal_fragment_maps>': `{ vec2 p=vAeW.xz; vec2 g=vec2(0.); for(int i=0;i<3;i++){ float f=1.1+float(i)*1.7; vec2 q=p*f*.5+aeTime*vec2(.13,.09)*(1.+float(i)); float e=.05; g+=vec2(aeN(q+vec2(e,0.))-aeN(q-vec2(e,0.)),aeN(q+vec2(0.,e))-aeN(q-vec2(0.,e)))*.10/float(i+1); }
        if(aeWet>.2) for(int i=0;i<5;i++){ float T=aeTime*1.3+float(i)*.37; vec2 c=(aeH2(vec2(floor(T),float(i)*7.))+floor(p/7.))*7.; vec2 d=p-c; float l=length(d), a=fract(T), w=sin((l-a*4.)*7.)*exp(-pow((l-a*4.)*2.2,2.))*(1.-a); g+=d/max(l,.05)*w*.30*aeWet; }
        normal=normalize((viewMatrix*vec4(normalize(vec3(-g.x,1.,-g.y)),0.)).xyz); }`, '+#include <map_fragment>': `{ float d=vAeW.y-aeGround(vAeW.xz,2.); diffuseColor.a=smoothstep(-.02,.9,d)*.72+.12; diffuseColor.a*=smoothstep(-.02,.03,d); }` } });
    const w = this.waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(56, 52).rotateX(-Math.PI / 2), this.waterMat); w.position.set(PLACES.puddle[0], this.water, PLACES.puddle[1]); w.receiveShadow = true; scene.add(w);
  }
  update(c) { for (const { uni } of this.levels) { const v = uni.uLv.value, s = v.x * 2; v.y = Math.round(c.x / s) * s; v.z = Math.round(c.z / s) * s; } }
  bil(A, n, x, z, c = 1, o = 0) { let u = (x + HALF) / SIZE * n - 0.5, v = (z + HALF) / SIZE * n - 0.5; u = u < 0 ? 0 : u > n - 1.001 ? n - 1.001 : u; v = v < 0 ? 0 : v > n - 1.001 ? n - 1.001 : v; const i = u | 0, j = v | 0; u -= i; v -= j; const k = (j * n + i) * c + o, w = n * c; return (A[k] * (1 - u) + A[k + c] * u) * (1 - v) + (A[k + w] * (1 - u) + A[k + w + c] * u) * v; }
  wrap(A, x, z, s) { const n = 512; let u = (x / s) % 1, v = (z / s) % 1; if (u < 0) u += 1; if (v < 0) v += 1; u = u * n - 0.5; v = v * n - 0.5; const i = Math.floor(u), j = Math.floor(v); u -= i; v -= j; const a = i & 511, b = (i + 1) & 511, c = (j & 511) * n, d = ((j + 1) & 511) * n; return (A[c + a] * (1 - u) + A[c + b] * u) * (1 - v) + (A[d + a] * (1 - u) + A[d + b] * u) * v; }
  mask(x, z, c) { return this.bil(this.M, MN, x, z, 4, c) / 255; }
  // 裸地高度（含贴图微位移）
  bare(x, z) { const t = this.tex, mx = this.mask(x, z, 0), my = this.mask(x, z, 1), mz = this.mask(x, z, 2); const s = this.wrap(t.soil.h, x, z, 9) * 0.62 - 0.10, g = my > 0.01 ? this.wrap(t.gravel.h, x, z, 6) * 0.5 - 0.06 : 0, o = mx > 0.01 ? this.wrap(t.moss.h, x, z, 5) * 0.55 + 0.02 : 0; let d = s + (g - s) * my; d += (o - d) * mx; return this.bil(this.H, N, x, z) + d * (1 - mz * 0.55); }
  // 可行走高度 = max(裸地, 物件顶面)
  ground = (x, z) => { const p = this.bil(this.P, N, x, z), b = this.bare(x, z); return p > 0 ? Math.max(b, this.bil(this.H, N, x, z) + p) : b; };
  // 把网格顶面栅格化进行走高度场
  raster(pos, idx, mat, thick = 0) {
    const v = new THREE.Vector3(), n = pos.count, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), k = N / SIZE; for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(mat); X[i] = (v.x + HALF) * k - 0.5; Y[i] = v.y + thick; Z[i] = (v.z + HALF) * k - 0.5; }
    for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2), d = (X[b] - X[a]) * (Z[c] - Z[a]) - (X[c] - X[a]) * (Z[b] - Z[a]); if (Math.abs(d) < 1e-9) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(X[a], X[b], X[c]))), x1 = Math.min(N - 1, Math.floor(Math.max(X[a], X[b], X[c]))), z0 = Math.max(0, Math.ceil(Math.min(Z[a], Z[b], Z[c]))), z1 = Math.min(N - 1, Math.floor(Math.max(Z[a], Z[b], Z[c])));
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const w1 = ((i - X[a]) * (Z[c] - Z[a]) - (X[c] - X[a]) * (j - Z[a])) / d, w2 = ((X[b] - X[a]) * (j - Z[a]) - (i - X[a]) * (Z[b] - Z[a])) / d; if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue; const y = Y[a] + (Y[b] - Y[a]) * w1 + (Y[c] - Y[a]) * w2 - this.H[j * N + i]; if (y > this.P[j * N + i]) this.P[j * N + i] = y; } }
  }
}
