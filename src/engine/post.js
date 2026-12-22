// 后期：GTAO + 体积光（半分辨率合并）→ 散景景深 → 多级泛光 → 影调映射 / 调色 / 颗粒 / 抗锯齿
import * as THREE from 'three';
import { U, GLSL_NOISE, GLSL_DAPPLE } from './core.js';

const VS = `varying vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
class Pass { constructor(fs, uni, defs) { this.u = uni; this.m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: uni, defines: defs ?? {}, depthTest: false, depthWrite: false, toneMapped: false }); this.s = new THREE.Scene(); const q = new THREE.Mesh(tri, this.m); q.frustumCulled = false; this.s.add(q); }
  run(r, out) { r.setRenderTarget(out); r.render(this.s, cam); } }
const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
const V = (v) => ({ value: v });
const DEPTH = `uniform sampler2D tD; uniform vec4 pj; uniform vec2 nf; float lz(vec2 u){ float d=texture2D(tD,u).x; return nf.x*nf.y/(nf.y-d*(nf.y-nf.x)); } vec3 vp(vec2 u,float z){ return vec3((u*2.-1.)*pj.xy*z,-z); }`;

export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.q = q; this.focus = 6; this.aperture = 1; this.bloom = 1; this.vignette = 1; this.hurt = 0; this.fade = 0; this.warm = 0; this.volume = 1; this.aoAmt = 1;
    const pj = V(new THREE.Vector4()), nf = V(new THREE.Vector2()), px = V(new THREE.Vector2()), fr = V(0);
    this.c = { pj, nf, px, fr };
    this.pAO = new Pass(`varying vec2 v; ${DEPTH} uniform vec2 px; uniform float fr; uniform sampler2DShadow tS; uniform mat4 sM,iV; uniform vec3 cP,aeSunCol; uniform float vol,aoR; ${GLSL_NOISE}${GLSL_DAPPLE}
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      void main(){ float z=lz(v); vec3 P=vp(v,z); float n1=ign(gl_FragCoord.xy+fr*5.588238), n2=fract(n1*7.13+.37);
        float ao=1.;
        if(z<90.){ vec2 e=px; float zl=lz(v-vec2(e.x,0.)),zr=lz(v+vec2(e.x,0.)),zu=lz(v+vec2(0.,e.y)),zd=lz(v-vec2(0.,e.y));
          vec3 dx=abs(zl-z)<abs(zr-z)?P-vp(v-vec2(e.x,0.),zl):vp(v+vec2(e.x,0.),zr)-P; vec3 dy=abs(zd-z)<abs(zu-z)?P-vp(v-vec2(0.,e.y),zd):vp(v+vec2(0.,e.y),zu)-P;
          vec3 N=normalize(cross(dx,dy)); float R=aoR*(1.+z*.06); float sr=min(R/(z*pj.y)*.5,.16); float occ=0.,W=0.;
          for(int a=0;a<AO_DIR;a++){ float an=(float(a)+n1)*3.14159*2./float(AO_DIR); vec2 dir=vec2(cos(an)*pj.y/pj.x,sin(an));
            float hz=0.05; for(int s=1;s<=AO_STEP;s++){ float t=(float(s)-n2*.8)/float(AO_STEP); vec2 u=v+dir*sr*t*t; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) break; float zz=lz(u); vec3 D=vp(u,zz)-P; float l=length(D); float h=dot(D,N)/max(l,1e-4)-.04; h*=smoothstep(R*1.6,R*.5,l); hz=max(hz,h); }
            occ+=hz; W+=1.; }
          ao=clamp(1.-occ/W*1.25,0.,1.); ao*=ao; ao=mix(ao,1.,smoothstep(60.,90.,z)); }
        // 体积光
        float g=0.; if(vol>0.){ vec3 W1=(iV*vec4(P,1.)).xyz, rd=W1-cP; float L=length(rd); rd/=L; L=min(L,62.); float st=L/float(VOL); for(int i=0;i<VOL;i++){ vec3 p=cP+rd*st*(float(i)+n1); vec4 s=sM*vec4(p,1.); float k=1.; if(all(lessThan(abs(s.xyz-.5),vec3(.5)))) k=texture(tS,vec3(s.xy,s.z-.0012)); if(k>0.) k*=aeSunSpot(p); g+=k*exp(-max(p.y,0.)*.05)*st; }
          float mu=dot(rd,aeSunDir); float ph=.30*(1.-.45)/pow(1.+.42-1.3*mu,1.5)+.05; g*=ph*.0085; }
        gl_FragColor=vec4(ao,g,z,1.); }`,
      { tD: V(null), pj, nf, px, fr, tS: V(null), sM: V(new THREE.Matrix4()), iV: V(new THREE.Matrix4()), cP: V(new THREE.Vector3()), vol: V(1), aoR: V(0.9), aeSunCol: U.aeSunCol, aeSunDir: U.aeSunDir, aeDapple: U.aeDapple, aeTime: U.aeTime }, { AO_DIR: q.ao > 1 ? 6 : 4, AO_STEP: q.ao > 1 ? 5 : 4, VOL: q.vol });
    this.pBl = new Pass(`varying vec2 v; uniform sampler2D t; uniform vec2 d; void main(){ vec4 c=texture2D(t,v); vec2 s=c.xy; float w=1.; for(int i=-3;i<=3;i++){ if(i==0) continue; vec4 q=texture2D(t,v+d*float(i)); float k=exp(-float(i*i)*.12)*exp(-abs(q.z-c.z)*14./(c.z*.35+.3)); s+=q.xy*k; w+=k; } gl_FragColor=vec4(s/w,c.z,1.); }`, { t: V(null), d: V(new THREE.Vector2()) });
    this.pComp = new Pass(`varying vec2 v; uniform sampler2D tC,tA; uniform vec3 aeSunCol; ${DEPTH} uniform vec2 hp; uniform float aoAmt; uniform float focus,ap;
      void main(){ vec3 c=texture2D(tC,v).rgb; { vec2 e=pj.zw; c=clamp(c,0.,60000.); if(c.r+c.g+c.b<=1e-7||c.r>=59999.) c=clamp(texture2D(tC,v+e*3.).rgb,0.,24.); vec3 m=max(max(texture2D(tC,v+vec2(e.x,0.)).rgb,texture2D(tC,v-vec2(e.x,0.)).rgb),max(texture2D(tC,v+vec2(0.,e.y)).rgb,texture2D(tC,v-vec2(0.,e.y)).rgb)); c=min(c,min(m*1.15+.02,vec3(24.))); } float z=lz(v); vec2 a=vec2(0.); float w=0.; vec2 b=v/hp-.5, f=fract(b); b=(floor(b)+.5)*hp; for(int i=0;i<4;i++){ vec2 o=vec2(i&1,i>>1); vec4 q=texture2D(tA,b+o*hp); float k=mix(1.-f.x,f.x,o.x)*mix(1.-f.y,f.y,o.y)*exp(-abs(q.z-z)*10./(z*.3+.2))+1e-5; a+=q.xy*k; w+=k; } a/=w;
        float l=dot(c,vec3(.3,.6,.1)); float ao=clamp(mix(1.,a.x,aoAmt*(1.-.55*smoothstep(.5,3.,l))),0.02,1.); vec3 tint=mix(vec3(ao),pow(vec3(ao),vec3(.82,.95,1.1)),.6); c=c*tint+aeSunCol*a.y;
        float co=clamp((z-focus)/max(z,.01)*ap,-1.,1.); if(co<0.) co*=.9; gl_FragColor=vec4(c,co); }`, { tC: V(null), tA: V(null), aeSunCol: U.aeSunCol, tD: V(null), pj, nf, hp: V(new THREE.Vector2()), aoAmt: V(1), focus: V(6), ap: V(1) });
    this.pDof = new Pass(`varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float mx,fr; void main(){ vec4 c=texture2D(t,v); float cz=abs(c.a)*mx; vec3 s=c.rgb; float tot=1.; float r=.7; float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283; 
      for(int i=0;i<TAP;i++){ a+=2.39996323; r+=RS/r; if(r>mx) break; vec4 q=texture2D(t,v+vec2(cos(a),sin(a))*r*px); float qs=abs(q.a)*mx; if(q.a>c.a) qs=clamp(qs,0.,cz*2.); float m=smoothstep(r-.6,r+.6,qs); s+=mix(s/tot,q.rgb,m); tot+=1.; }
      gl_FragColor=vec4(s/tot,c.a); }`, { t: V(null), px: V(new THREE.Vector2()), mx: V(16), fr }, { TAP: q.dof > 1 ? 150 : 70, RS: q.dof > 1 ? '0.9' : '1.8' });
    this.pDown = new Pass(`varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float th; vec3 g(vec2 o){ return min(texture2D(t,v+o*px).rgb,vec3(30.)); } void main(){ vec3 a=g(vec2(-1,1)),b=g(vec2(1,1)),c=g(vec2(-1,-1)),d=g(vec2(1,-1)); vec3 s=g(vec2(0))*.125+(a+b+c+d)*.125; s+=(g(vec2(-2,2))+g(vec2(2,2))+g(vec2(-2,-2))+g(vec2(2,-2)))*.03125+(g(vec2(0,2))+g(vec2(0,-2))+g(vec2(2,0))+g(vec2(-2,0)))*.0625; if(th>0.){ float l=max(s.r,max(s.g,s.b)); s*=smoothstep(th*.5,th*2.,l)*.9+.1; s/=1.+l*.06; } gl_FragColor=vec4(s,1.); }`, { t: V(null), px: V(new THREE.Vector2()), th: V(0) });
    this.pUp = new Pass(`varying vec2 v; uniform sampler2D t,b; uniform vec2 px; uniform float k; vec3 g(vec2 o){ return texture2D(t,v+o*px).rgb; } void main(){ vec3 s=g(vec2(0))*4.+2.*(g(vec2(1,0))+g(vec2(-1,0))+g(vec2(0,1))+g(vec2(0,-1)))+g(vec2(1,1))+g(vec2(-1,1))+g(vec2(1,-1))+g(vec2(-1,-1)); gl_FragColor=vec4(mix(texture2D(b,v).rgb,s/16.,k),1.); }`, { t: V(null), b: V(null), px: V(new THREE.Vector2()), k: V(0.6) });
    this.pFin = new Pass(`varying vec2 v; uniform sampler2D tC,tF,tB; uniform vec2 px; uniform float exposure,bloom,vig,hurt,fade,fr,warm,dofOn,asp; uniform vec3 fadeC; ${GLSL_NOISE}
      vec3 agx(vec3 c){ const mat3 a=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104); const mat3 o=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
        c=a*c; c=clamp(log2(max(c,1e-7)),-12.47393,4.026069); c=(c+12.47393)/16.5; vec3 x2=c*c,x4=x2*x2; c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
        float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(1.17)); l=dot(c,vec3(.2126,.7152,.0722)); c=l+(c-l)*1.14; return clamp(o*c,0.,1.); }
      vec3 samp(vec2 u){ vec4 s=texture2D(tC,u); vec3 c=s.rgb; if(dofOn>0.){ vec4 f=texture2D(tF,u); c=mix(c,f.rgb,smoothstep(.02,.10,max(abs(s.a),abs(f.a)*.0+abs(s.a)))); } return c; }
      float lum(vec3 c){ return dot(c/(1.+c),vec3(.3,.6,.1)); }
      void main(){ vec2 d=v-.5; float r2=dot(d*vec2(asp,1.),d*vec2(asp,1.)); 
        // 边缘自适应抗锯齿
        vec3 c=samp(v); float m=lum(c),n=lum(samp(v+vec2(0,px.y))),s=lum(samp(v-vec2(0,px.y))),e=lum(samp(v+vec2(px.x,0))),w=lum(samp(v-vec2(px.x,0))); float hi=max(m,max(max(n,s),max(e,w))),lo=min(m,min(min(n,s),min(e,w)));
        if(hi-lo>max(.02,hi*.10)){ vec2 g=vec2(-(n-s),e-w)*1.; g=vec2(n-s,-(e-w)); float gl=length(g); if(gl>1e-4){ g=g/gl*px; g=vec2(g.x,g.y); c=.5*c+.25*(samp(v+g*.75)+samp(v-g*.75)); } }
        else { c+=clamp((c-.25*(samp(v+vec2(0,px.y))+samp(v-vec2(0,px.y))+samp(v+vec2(px.x,0))+samp(v-vec2(px.x,0))))*.35,-.08*c,.12*c); }
        // 轻微色差
        vec2 ca=d*r2*.0035; c.r=mix(c.r,samp(v+ca).r,.8); c.b=mix(c.b,samp(v-ca).b,.8);
        vec3 b=texture2D(tB,v).rgb; c=mix(c,b,.055*bloom)+b*.030*bloom;
        c*=exposure; c*=mix(1.,1.-smoothstep(.12,.95,r2)*.72,vig); c=mix(c,vec3(.55,.02,.0)*(.15+dot(c,vec3(.33))),hurt*smoothstep(.05,.75,r2));
        c=agx(c); 
        // 冷影暖光的电影分级
        float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(c,c*vec3(.93,1.0,1.10),(1.-smoothstep(0.,.42,l))*.35); c=mix(c,c*vec3(1.045,1.0,.93),smoothstep(.35,.95,l)*.7); c+=warm*vec3(.02,.008,-.01);
        c=mix(c,fadeC,fade);
        c+=(aeH(gl_FragCoord.xy+fract(fr*.618)*917.)-.5)*.018*(1.-l*.6); gl_FragColor=vec4(c,1.); }`,
      { tC: V(null), tF: V(null), tB: V(null), px, exposure: V(1), bloom: V(1), vig: V(1), hurt: V(0), fade: V(0), fr, warm: V(0), dofOn: V(1), asp: V(1.7), fadeC: V(new THREE.Color(0, 0, 0)) });
  }
  setSize(w, h) {
    if (this.w === w && this.h === h) return; this.w = w; this.h = h; for (const t of this.all ?? []) t.dispose();
    const dt = new THREE.DepthTexture(w, h, THREE.FloatType);
    this.main = rt(w, h, { depthBuffer: true, samples: this.q.msaa, depthTexture: dt }); this.a1 = rt(w / 2, h / 2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.a2 = this.a1.clone(); this.comp = rt(w, h); this.d1 = rt(w / 2, h / 2);
    this.mips = []; let W = w / 2, H = h / 2; for (let i = 0; i < 7 && H > 4; i++) { this.mips.push([rt(W, H), rt(W, H)]); W /= 2; H /= 2; }
    this.all = [this.main, this.a1, this.a2, this.comp, this.d1, ...this.mips.flat()];
  }
  render(scene, camera, sky, out = null) {
    const r = this.r, { w, h } = this, C = this.c; C.fr.value = (C.fr.value + 1) % 64; const f = camera.projectionMatrix.elements; C.pj.value.set(1 / f[0], 1 / f[5], 1 / w, 1 / h); C.nf.value.set(camera.near, camera.far); C.px.value.set(1 / w, 1 / h);
    r.setRenderTarget(this.main); r.clear(); r.render(scene, camera);
    const D = this.main.depthTexture, a = this.pAO.u, sm = sky?.far?.shadow;
    a.tD.value = D; a.tS.value = sm?.map?.depthTexture ?? null; if (sm) a.sM.value.copy(sm.matrix); a.iV.value.copy(camera.matrixWorld); a.cP.value.setFromMatrixPosition(camera.matrixWorld); a.vol.value = sm?.map ? this.volume : 0; this.pAO.run(r, this.a1);
    const b = this.pBl.u; b.t.value = this.a1.texture; b.d.value.set(2 / w, 0); this.pBl.run(r, this.a2); b.t.value = this.a2.texture; b.d.value.set(0, 2 / h); this.pBl.run(r, this.a1);
    const c = this.pComp.u; c.tC.value = this.main.texture; c.tA.value = this.a1.texture; c.tD.value = D; c.hp.value.set(2 / w, 2 / h); c.aoAmt.value = this.aoAmt; c.focus.value = this.focus; c.ap.value = this.aperture; this.pComp.run(r, this.comp);
    const dof = this.q.dof > 0 && this.aperture > 0; if (dof) { const d = this.pDof.u; d.t.value = this.comp.texture; d.px.value.set(1 / w, 1 / h); d.mx.value = h / 1080 * 21; this.pDof.run(r, this.d1); }
    let src = (dof ? this.d1 : this.comp).texture, sw = dof ? w / 2 : w, sh = dof ? h / 2 : h; const d = this.pDown.u;
    this.mips.forEach((m, i) => { d.t.value = src; d.px.value.set(1 / sw, 1 / sh); d.th.value = i ? 0 : 0.9; this.pDown.run(r, m[0]); src = m[0].texture; sw = m[0].width; sh = m[0].height; });
    const p = this.pUp.u; let up = this.mips.at(-1)[0]; for (let i = this.mips.length - 2; i >= 0; i--) { p.t.value = up.texture; p.b.value = this.mips[i][0].texture; p.px.value.set(1 / up.width, 1 / up.height); this.pUp.run(r, this.mips[i][1]); up = this.mips[i][1]; }
    const F = this.pFin.u; F.tC.value = this.comp.texture; F.tF.value = this.d1.texture; F.dofOn.value = dof ? 1 : 0; F.tB.value = up.texture; F.exposure.value = this.exposure ?? 1; F.bloom.value = this.bloom; F.vig.value = this.vignette; F.hurt.value = this.hurt; F.fade.value = this.fade; F.warm.value = this.warm; F.asp.value = w / h; this.pFin.run(r, out);
  }
}
export const QUALITY = {
  ultra: { name: '极致', scale: 1, shadow: 4096, msaa: 4, ao: 2, vol: 28, dof: 2, scatter: 1, maxPR: 2 },
  high: { name: '高', scale: 1, shadow: 2048, msaa: 4, ao: 2, vol: 20, dof: 2, scatter: 0.8, maxPR: 1.25 },
  medium: { name: '中', scale: 0.85, shadow: 2048, msaa: 2, ao: 1, vol: 14, dof: 1, scatter: 0.55, maxPR: 1 },
  low: { name: '低', scale: 0.7, shadow: 1024, msaa: 0, ao: 1, vol: 8, dof: 0, scatter: 0.3, maxPR: 1 },
};
