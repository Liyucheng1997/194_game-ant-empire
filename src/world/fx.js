// 特效：CPU 粒子（尘土 / 蚁酸 / 水花 / 碎屑）、空气微尘、暴雨、信息素场、地面标记
import * as THREE from 'three';
import { patch, U, GLSL_NOISE } from '../engine/core.js';
import { DROP_FRAG } from './flora.js';
import { SIZE, HALF } from './terrain.js';

const CAP = 1400;
export class Fx {
  constructor(scene, terrain, Q) {
    this.T = terrain; this.p = []; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); this.k = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 2), 2); g.setAttribute('iP', this.a); g.setAttribute('iC', this.c); g.setAttribute('iK', this.k); g.instanceCount = 0; this.g = g;
    const base = { transparent: true, depthWrite: false, fog: false, uniforms: { ...U } };
    const m = new THREE.ShaderMaterial({ ...base, vertexShader: `attribute vec4 iP,iC; attribute vec2 iK; varying vec2 v; varying vec4 c; varying float kk; varying vec3 w; void main(){ v=position.xy; c=iC; kk=iK.y; float s=sin(iK.x),q=cos(iK.x); vec4 p=viewMatrix*vec4(iP.xyz,1.); w=iP.xyz; p.xy+=mat2(q,s,-s,q)*position.xy*iP.w; gl_Position=projectionMatrix*p; }`,
      fragmentShader: `varying vec2 v; varying vec4 c; varying float kk; varying vec3 w; uniform vec3 aeSunCol,aeFogCol,aeSunDir; ${GLSL_NOISE} void main(){ float r=length(v); if(r>1.) discard; float a; vec3 col; vec3 amb=aeFogCol*1.1+aeSunCol*.12;
        if(kk<.5){ float n=aeF(v*1.7+c.xy*40.); a=smoothstep(1.,.15,r+n*.5-.2)*c.a; col=c.rgb*amb; }
        else if(kk<1.5){ vec3 n=vec3(v,sqrt(1.-r*r)); float f=pow(1.-n.z,3.); float h=pow(max(dot(n,normalize(vec3(.4,.8,.5))),0.),40.); a=(.35+.65*f+h)*c.a; col=c.rgb*(amb*1.6)+aeSunCol*h*.6; }
        else if(kk<2.5){ a=c.a*smoothstep(1.,.0,r)*smoothstep(1.,.0,r); col=c.rgb; }
        else { a=c.a*smoothstep(.06,.0,abs(r-.86))*1.; col=c.rgb; }
        gl_FragColor=vec4(col,a); }` });
    this.me = new THREE.Mesh(g, m); this.me.frustumCulled = false; this.me.renderOrder = 20; scene.add(this.me);
    // 空气微尘与花粉：GPU 环绕，逆光时闪亮
    const N = Math.round(1700 * Q.scatter), rnd = new Float32Array(N * 4); for (let i = 0; i < rnd.length; i++) rnd[i] = Math.random(); const dg = new THREE.InstancedBufferGeometry(); dg.setAttribute('position', g.attributes.position); dg.setIndex(g.index); dg.setAttribute('iR', new THREE.InstancedBufferAttribute(rnd, 4)); dg.instanceCount = N;
    this.dust = new THREE.Mesh(dg, new THREE.ShaderMaterial({ ...base, uniforms: { ...U, uNight: (this.uNight = { value: 0 }) }, blending: THREE.AdditiveBlending, vertexShader: `attribute vec4 iR; varying vec2 v; varying float a; uniform float aeTime,uNight; uniform vec3 aeWind,aeSunDir; varying float fl; void main(){ v=position.xy; vec3 S=vec3(38.,16.,38.); vec3 p=iR.xyz*S+vec3(aeWind.x,0.,aeWind.y)*aeTime*aeWind.z*(.8+iR.w)+vec3(sin(aeTime*.5+iR.w*40.),sin(aeTime*.37+iR.x*50.)*1.2,cos(aeTime*.43+iR.y*40.))*.8+vec3(0.,aeTime*.08*(iR.w-.4),0.); p=mod(p-cameraPosition+S*.5,S)-S*.5; float d=length(p); vec3 w=cameraPosition+p; vec4 q=viewMatrix*vec4(w,1.); fl=step(.955,iR.w)*uNight; float sz=mix(.010+.022*pow(iR.x,4.),.07,fl); q.xy+=position.xy*sz; gl_Position=projectionMatrix*q; float mu=max(dot(normalize(p),aeSunDir),0.); a=smoothstep(.8,2.5,d)*smoothstep(18.,9.,d)*(.018+1.5*pow(mu,3.)); a=mix(a,smoothstep(1.,2.,d)*pow(.5+.5*sin(aeTime*1.4+iR.x*60.),6.)*2.5,fl); }`,
      fragmentShader: `varying vec2 v; varying float a,fl; uniform vec3 aeSunCol; void main(){ float r=length(v); float k=smoothstep(1.,.1,r); gl_FragColor=vec4(mix(aeSunCol*.55,vec3(1.4,1.9,.35),fl)*a*k*mix(1.,k*k,fl),1.); }` })); this.dust.frustumCulled = false; this.dust.renderOrder = 21; scene.add(this.dust);
    // 雨：巨大的水滴
    const RN = Math.round(1500 * Q.scatter), rr = new Float32Array(RN * 4); for (let i = 0; i < rr.length; i++) rr[i] = Math.random(); const rg = new THREE.InstancedBufferGeometry(), ico = new THREE.IcosahedronGeometry(1, 1); rg.setAttribute('position', ico.attributes.position); rg.setAttribute('normal', ico.attributes.normal); rg.setAttribute('iR', new THREE.InstancedBufferAttribute(rr, 4)); rg.instanceCount = RN; this.uRain = { value: 0 };
    this.rain = new THREE.Mesh(rg, patch(new THREE.MeshPhysicalMaterial({ color: 0, roughness: 0, transparent: true, ior: 1.33 }), { uniforms: { uRain: this.uRain }, vpars: 'attribute vec4 iR; uniform float uRain,aeTime; uniform vec3 aeWind;', vert: { '#include <begin_vertex>': `vec3 S=vec3(46.,40.,46.); vec3 q=iR.xyz*S; q.y-=aeTime*(26.+iR.w*12.); q.xz+=aeWind.xy*aeTime*1.5; q=mod(q-cameraPosition+S*.5,S)-S*.5; float sz=(.05+.16*pow(iR.w,3.))*step(iR.x*.97+.03*iR.y,uRain); vec3 transformed=cameraPosition+q+position*vec3(sz,sz*(2.4),sz);` }, frag: { '+#include <aomap_fragment>': DROP_FRAG } })); this.rain.frustumCulled = false; this.rain.renderOrder = 6; this.rain.visible = false; scene.add(this.rain);
    // 信息素场
    this.phN = 256; this.ph = new Float32Array(this.phN * this.phN); this.phB = new Uint8Array(this.phN * this.phN * 4); this.phT = new THREE.DataTexture(this.phB, this.phN, this.phN, THREE.RGBAFormat); this.phT.minFilter = this.phT.magFilter = THREE.LinearFilter; this.phT.needsUpdate = true; this.phRow = 0;
  }
  add(o) { if (this.p.length < CAP) this.p.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, s: 0.1, gs: 0, t: 0, life: 1, c: [1, 1, 1], a: 1, r: Math.random() * 6.28, vr: 0, k: 0, drag: 0, ...o }); }
  dustPuff(x, y, z, n = 5, s = 0.25, c = [0.55, 0.42, 0.28]) { for (let i = 0; i < n; i++) this.add({ x, y, z, vx: (Math.random() - 0.5) * 1.6, vy: Math.random() * 0.7, vz: (Math.random() - 0.5) * 1.6, s: s * (0.5 + Math.random()), gs: s * 1.6, life: 0.5 + Math.random() * 0.6, c, a: 0.32, drag: 2.5, vr: Math.random() - 0.5 }); }
  chips(x, y, z, n = 6, c = [0.6, 0.2, 0.08], v = 3) { for (let i = 0; i < n; i++) this.add({ x, y, z, vx: (Math.random() - 0.5) * v, vy: 1 + Math.random() * v * 0.8, vz: (Math.random() - 0.5) * v, g: -11, s: 0.02 + Math.random() * 0.035, life: 0.5 + Math.random() * 0.4, c, a: 1, k: 1 }); }
  splash(x, y, z, s = 1) { for (let i = 0; i < 5; i++) this.add({ x, y, z, vx: (Math.random() - 0.5) * 3 * s, vy: 1.5 + Math.random() * 2.2 * s, vz: (Math.random() - 0.5) * 3 * s, g: -12, s: 0.03 + Math.random() * 0.035 * s, life: 0.35 + Math.random() * 0.2, c: [0.7, 0.8, 0.9], a: 0.8, k: 1 }); }
  glow(x, y, z, c, s = 0.5, life = 0.5) { this.add({ x, y, z, s, gs: -s / life * 0.6, life, c, a: 0.9, k: 2 }); }
  deposit(x, z, v) { const i = (x + HALF) / SIZE * this.phN | 0, j = (z + HALF) / SIZE * this.phN | 0; if (i > 0 && j > 0 && i < this.phN - 1 && j < this.phN - 1) { const k = j * this.phN + i; this.ph[k] = Math.min(1.4, this.ph[k] + v); } }
  smell(x, z) { const i = (x + HALF) / SIZE * this.phN | 0, j = (z + HALF) / SIZE * this.phN | 0; return this.ph[Math.max(0, Math.min(this.phN - 1, j)) * this.phN + Math.max(0, Math.min(this.phN - 1, i))]; }
  update(dt, cam, focus, rain, night) {
    this.uNight.value = night; this.uRain.value = rain; this.rain.visible = rain > 0.01;
    if (rain > 0.05) for (let i = 0; i < rain * 260 * dt; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 15, x = focus.x + Math.cos(a) * r, z = focus.z + Math.sin(a) * r; this.splash(x, this.T.ground(x, z) + 0.03, z, 0.7 + Math.random() * 0.6); }
    const P = this.p, A = this.a.array, C = this.c.array, K = this.k.array; let n = 0;
    for (let i = 0; i < P.length; i++) { const p = P[i]; p.t += dt; if (p.t >= p.life) continue; const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.s = Math.max(0.001, p.s + p.gs * dt); p.r += p.vr * dt; P[n++] = p; }
    P.length = n; const far = [cam.position.x, cam.position.y, cam.position.z]; P.sort((a, b) => ((b.x - far[0]) ** 2 + (b.y - far[1]) ** 2 + (b.z - far[2]) ** 2) - ((a.x - far[0]) ** 2 + (a.y - far[1]) ** 2 + (a.z - far[2]) ** 2));
    for (let i = 0; i < n; i++) { const p = P[i], q = p.t / p.life, j = i * 4; A[j] = p.x; A[j + 1] = p.y; A[j + 2] = p.z; A[j + 3] = p.s; C[j] = p.c[0]; C[j + 1] = p.c[1]; C[j + 2] = p.c[2]; C[j + 3] = p.a * Math.min(1, q * 8) * (1 - q * q); K[i * 2] = p.r; K[i * 2 + 1] = p.k; }
    this.g.instanceCount = n; this.me.visible = n > 0; if (n) for (const a of [this.a, this.c, this.k]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    // 信息素：分批衰减并上传
    const R = 16, N = this.phN; for (let r = 0; r < R; r++) { const j = this.phRow; this.phRow = (this.phRow + 1) % N; for (let i = 0; i < N; i++) { const k = j * N + i; this.ph[k] *= 0.9965; this.phB[k * 4] = Math.min(255, this.ph[k] * 180); } } this.phT.needsUpdate = true;
  }
}
