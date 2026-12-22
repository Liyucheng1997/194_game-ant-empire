// 天空与环境：林地虚化背景（同一段着色器既做背景也烘环境反射）、昼夜曲线、太阳级联阴影
import * as THREE from 'three';
import { U, GLSL_NOISE } from './core.js';

export const SKY_GLSL = GLSL_NOISE + /* glsl */`
uniform vec3 sSun,sZen,sHor,sLeaf,sGlow,sGround; uniform float sNight,sTime,sStorm;
vec3 aeSky(vec3 d,float sharp){
  float y=d.y, az=atan(d.z,d.x); float mu=max(dot(d,sSun),0.);
  vec3 c=mix(sHor,sZen,smoothstep(-.05,.75,y));
  c+=sGlow*(.55*pow(mu,5.)+1.6*pow(mu,40.));
  // 远处林木：层叠的虚化树影
  vec2 q=vec2(az*3.2,y*3.); float trees=0.;
  for(int i=0;i<3;i++){ float fi=float(i); float n=aeF(vec2(az*(2.6+fi*2.3)+fi*17.,y*(2.2+fi))+fi*5.); float edge=.62-fi*.17+(n-.5)*.75; float m=smoothstep(edge+.16,edge-.16,y); vec3 t=sLeaf*(1.15-fi*.32)*(.55+.9*aeN(q*(2.+fi)*1.3+fi*9.)); t+=sGlow*.35*pow(mu,3.)*(1.-fi*.25); c=mix(c,t,m*(.80+.06*fi)); trees=max(trees,m); }
  // 头顶树冠 + 漏光孔
  float can=smoothstep(.42,.78,aeF(d.xz/(abs(y)+.35)*2.4+3.)+y*.28); c=mix(c,sLeaf*.95+sGlow*.16*mu,can*smoothstep(.10,.5,y)*.72);
  // 大光斑（失焦高光）
  vec2 g=vec2(az*2.9,asin(clamp(y,-1.,1.))*3.6); 
  for(int L=0;L<2;L++){ vec2 gg=g*(L==0?1.6:3.1)+float(L)*4.7; vec2 id=floor(gg); vec3 h=aeH3(id+float(L)*31.); vec2 o=fract(gg)-.5-(h.xy-.5)*.45; float r=mix(.16,.36,h.z); float disc=smoothstep(r,r-.05-.10*(1.-sharp),length(o)); disc*=.7+.3*smoothstep(r*.55,r,length(o)); float on=step(.60,aeH(id*1.7+3.)); 
    c+=(sGlow*(.25+1.2*pow(mu,2.))+sHor*.22+sLeaf*.7)*disc*on*.42*smoothstep(-.02,.12,y)*smoothstep(1.,.45,y)*(1.-sNight*.8); }
  c=mix(c,sGround,smoothstep(.03,-.22,y));
  if(sNight>0.){ vec2 sp=d.xz/(y+.4)*38.; float st=step(.985,aeH(floor(sp)))*smoothstep(.45,.1,length(fract(sp)-.5))*smoothstep(.25,.6,y)*(1.-can*.9); c+=vec3(.8,.9,1.)*st*sNight*.8; }
  return c;
}`;

const c3 = (r, g, b) => new THREE.Color(r, g, b);
// 一天的关键帧（t: 0=黎明 0.5=日落前后 0.62~0.95=夜）
const KEYS = [
  { t: 0.00, el: 9, sun: c3(4.6, 2.5, 1.15), zen: c3(0.246, 0.339, 0.456), hor: c3(1.0, 0.66, 0.38), leaf: c3(0.10, 0.15, 0.055), glow: c3(2.6, 1.35, 0.5), gnd: c3(0.05, 0.042, 0.022), fog: c3(0.42, 0.33, 0.20), fogS: c3(1.9, 1.1, 0.48), den: 0.012, env: 1.4, exp: 1.45, night: 0 },
  { t: 0.10, el: 27, sun: c3(6.2, 4.5, 2.7), zen: c3(0.384, 0.547, 0.710), hor: c3(1.05, 0.98, 0.72), leaf: c3(0.15, 0.24, 0.06), glow: c3(2.2, 1.6, 0.8), gnd: c3(0.06, 0.055, 0.028), fog: c3(0.36, 0.41, 0.24), fogS: c3(1.5, 1.2, 0.62), den: 0.0085, env: 1.5, exp: 1.45, night: 0 },
  { t: 0.27, el: 58, sun: c3(6.8, 5.9, 4.5), zen: c3(0.470, 0.656, 0.841), hor: c3(1.0, 1.08, 0.85), leaf: c3(0.18, 0.30, 0.07), glow: c3(1.6, 1.4, 0.9), gnd: c3(0.07, 0.065, 0.032), fog: c3(0.38, 0.48, 0.28), fogS: c3(1.05, 1.0, 0.62), den: 0.0052, env: 1.25, exp: 1.12, night: 0 },
  { t: 0.44, el: 30, sun: c3(6.6, 4.4, 2.3), zen: c3(0.375, 0.498, 0.654), hor: c3(1.1, 0.88, 0.55), leaf: c3(0.16, 0.22, 0.06), glow: c3(2.5, 1.6, 0.7), gnd: c3(0.06, 0.05, 0.026), fog: c3(0.40, 0.38, 0.21), fogS: c3(1.8, 1.2, 0.52), den: 0.0085, env: 1.5, exp: 1.4, night: 0 },
  { t: 0.56, el: 8, sun: c3(5.2, 2.1, 0.75), zen: c3(0.212, 0.241, 0.359), hor: c3(1.2, 0.52, 0.24), leaf: c3(0.09, 0.09, 0.04), glow: c3(3.0, 1.1, 0.32), gnd: c3(0.045, 0.032, 0.02), fog: c3(0.42, 0.24, 0.15), fogS: c3(2.1, 0.92, 0.32), den: 0.011, env: 1.35, exp: 1.5, night: 0.1 },
  { t: 0.64, el: 38, sun: c3(0.42, 0.62, 1.05), zen: c3(0.012, 0.022, 0.055), hor: c3(0.030, 0.050, 0.095), leaf: c3(0.007, 0.014, 0.018), glow: c3(0.13, 0.20, 0.34), gnd: c3(0.005, 0.008, 0.012), fog: c3(0.014, 0.026, 0.046), fogS: c3(0.075, 0.12, 0.20), den: 0.016, env: 1.15, exp: 1.9, night: 1 },
  { t: 0.90, el: 42, sun: c3(0.40, 0.60, 1.05), zen: c3(0.014, 0.024, 0.060), hor: c3(0.035, 0.055, 0.10), leaf: c3(0.007, 0.014, 0.018), glow: c3(0.13, 0.20, 0.34), gnd: c3(0.005, 0.008, 0.012), fog: c3(0.016, 0.028, 0.050), fogS: c3(0.08, 0.12, 0.20), den: 0.018, env: 1.15, exp: 1.9, night: 1 },
];
KEYS.push({ ...KEYS[0], t: 1.0 });

export class Sky {
  constructor(renderer, scene, q) {
    this.renderer = renderer; this.scene = scene;
    this.su = { sSun: U.aeSunDir, sZen: { value: c3() }, sHor: { value: c3() }, sLeaf: { value: c3() }, sGlow: { value: c3() }, sGround: { value: c3() }, sNight: { value: 0 }, sTime: U.aeTime, sStorm: { value: 0 }, aeSense: U.aeSense };
    const mk = (sharp) => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: sharp > 0, fog: false, uniforms: this.su, vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`, fragmentShader: `varying vec3 vD; ${SKY_GLSL} uniform float aeSense; void main(){ vec3 c=aeSky(normalize(vD),${sharp.toFixed(1)}); c=mix(c,vec3(.10,.19,.27)*dot(c,vec3(.4)),aeSense*.9*${sharp.toFixed(1)}); gl_FragColor=vec4(c,1.); }` });
    const g = new THREE.IcosahedronGeometry(1, 3);
    this.dome = new THREE.Mesh(g, mk(1)); this.dome.frustumCulled = false; this.dome.renderOrder = 100; scene.add(this.dome);
    this.envScene = new THREE.Scene(); const em = mk(0); em.vertexShader = `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*vec4(position*10.,1.); }`; this.envScene.add(new THREE.Mesh(g, em));
    this.pm = new THREE.PMREMGenerator(renderer);
    const mkSun = (size) => { const L = new THREE.DirectionalLight(0xffffff, 1); L.castShadow = true; L.shadow.mapSize.set(size, size); L.shadow.camera.near = 1; L.shadow.camera.far = 320; scene.add(L, L.target); return L; };
    this.near = mkSun(q.shadow); this.far = mkSun(q.shadow); this.rN = 9; this.rF = 62;
    this.fill = new THREE.DirectionalLight(0xffffff, 0); scene.add(this.fill, this.fill.target);
    this.t = 0.1; this.storm = 0; this.envAt = -9; this.exposure = 1; this.sunAz = 0.7; this.flash = 0;
  }
  sample(t) { let i = 0; while (i < KEYS.length - 2 && t >= KEYS[i + 1].t) i++; const a = KEYS[i], b = KEYS[i + 1], k = THREE.MathUtils.smoothstep((t - a.t) / (b.t - a.t), 0, 1), o = {}; for (const f in a) o[f] = a[f].isColor ? a[f].clone().lerp(b[f], k) : a[f] + (b[f] - a[f]) * k; return o; }
  update(focus, camera, force) {
    const s = this.sample(this.t), st = this.storm, grey = (c, k) => { const l = c.r * 0.3 + c.g * 0.6 + c.b * 0.1; c.r += (l * 0.82 - c.r) * k; c.g += (l * 0.95 - c.g) * k; c.b += (l * 1.12 - c.b) * k; return c; };
    for (const k of ['zen', 'hor', 'leaf', 'glow', 'fog', 'fogS']) { grey(s[k], st * 0.75); s[k].multiplyScalar(1 - st * (k === 'glow' || k === 'fogS' ? 0.8 : 0.45)); }
    s.sun.multiplyScalar(1 - st * 0.86); s.den *= 1 + st * 0.8;
    // 日落与月升之间让光强先归零，避免太阳方向突跳
    const sw = Math.min(Math.abs(this.t - 0.605) / 0.022, 1), sw2 = Math.min(Math.min(this.t, 1 - this.t) / 0.012, 1); s.sun.multiplyScalar(sw * sw2);
    const night = this.t > 0.605, el = THREE.MathUtils.degToRad(night ? 40 : Math.max(6, s.el)), az = this.sunAz + (night ? 2.4 : (this.t - 0.27) * 2.6);
    U.aeSunDir.value.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    const u = this.su; u.sZen.value.copy(s.zen); u.sHor.value.copy(s.hor); u.sLeaf.value.copy(s.leaf); u.sGlow.value.copy(s.glow); u.sGround.value.copy(s.gnd); u.sNight.value = s.night; u.sStorm.value = st;
    U.aeFogCol.value.copy(s.fog); U.aeFogSun.value.copy(s.fogS); U.aeFog.value.x = s.den; U.aeSunCol.value.copy(s.sun); U.aeDapple.value = (1 - st * 0.8) * (night ? 0.55 : 0.92);
    this.night = s.night; this.exposure = s.exp; this.sunLum = s.sun.r * 0.3 + s.sun.g * 0.6 + s.sun.b * 0.1;
    if (this.flash > 0) { this.flash *= 0.86; s.sun.addScalar(this.flash * 14); }
    this.near.color.copy(s.sun); this.near.intensity = Math.PI * 0.62; this.far.intensity = 1e-4; this.scene.environmentIntensity = s.env;
    // 级联视锥贴合焦点并按纹素对齐，避免阴影闪烁
    for (const [L, r, off] of [[this.near, this.rN, 0], [this.far, this.rF, 0]]) {
      const cam = L.shadow.camera, d = U.aeSunDir.value, map = L.shadow.mapSize.x; if (cam.right !== r) { cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.updateProjectionMatrix(); }
      const up = Math.abs(d.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), X = new THREE.Vector3().crossVectors(up, d).normalize(), Y = new THREE.Vector3().crossVectors(d, X), tx = 2 * r / map;
      const fx = Math.round(focus.dot(X) / tx) * tx, fy = Math.round(focus.dot(Y) / tx) * tx, fz = focus.dot(d), p = new THREE.Vector3().addScaledVector(X, fx).addScaledVector(Y, fy).addScaledVector(d, fz);
      L.target.position.copy(p); L.position.copy(p).addScaledVector(d, 150); L.target.updateMatrixWorld(); L.updateMatrixWorld();
    }
    this.near.shadow.bias = -0.00012; this.near.shadow.normalBias = 0.012; this.far.shadow.bias = -0.0004; this.far.shadow.normalBias = 0.06;
    U.aeCasc.value.set(this.rN, this.rF, 2.6 / this.near.shadow.mapSize.x, 1.6 / this.far.shadow.mapSize.x);
    if (force || Math.abs(this.t - this.envAt) > 0.012 || Math.abs(st - (this.envStorm ?? 0)) > 0.15) { this.envAt = this.t; this.envStorm = st; const old = this.rt; this.rt = this.pm.fromScene(this.envScene, 0, 0.1, 50); this.scene.environment = this.rt.texture; old?.dispose(); }
    return s;
  }
}
