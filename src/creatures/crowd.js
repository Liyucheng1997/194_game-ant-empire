// 刚性骨骼实例化渲染：一种生物一张骨骼纹理，按距离分 4 级 LOD，单次绘制调用画完整群
import * as THREE from 'three';
import { model, instanced } from '../engine/assets.js';
import { patch, depthMat, U } from '../engine/core.js';

const VP = /* glsl */`attribute vec4 aCol,aPar,iTint; attribute float aBone; attribute vec2 iRow; uniform sampler2D tBones; uniform float uExt; varying vec3 vRest,vRestN; varying vec4 vCol,vPar,vTint;
mat4x3 aeBone(){ int c=int(aBone+.5)*3, r=int(iRow.x+.5); vec4 a=texelFetch(tBones,ivec2(c,r),0),b=texelFetch(tBones,ivec2(c+1,r),0),d=texelFetch(tBones,ivec2(c+2,r),0); return mat4x3(a.x,b.x,d.x,a.y,b.y,d.y,a.z,b.z,d.z,a.w,b.w,d.w); }\n`;
export const CUTICLE_FRAG = {
  '+#include <color_fragment>': `vec3 aeA=pow(vCol.rgb,vec3(2.2)); aeA=mix(aeA,aeA*vTint.rgb,1.); diffuseColor.rgb=aeA*mix(.55,1.,vCol.a); float aeD=vPar.z;`,
  '#include <roughnessmap_fragment>': `float roughnessFactor=vPar.x;`,
  '#include <normal_fragment_maps>': `
    { vec3 bw=pow(abs(vRestN),vec3(4.)); bw/=bw.x+bw.y+bw.z; vec3 p=vRest*uDet; vec4 tx=texture2D(tCut,p.zy),ty=texture2D(tCut,p.xz),tz=texture2D(tCut,p.xy); vec4 t=tx*bw.x+ty*bw.y+tz*bw.z; float px=length(fwidth(p))*180.; float k=aeD*clamp(1.6-px*.35,0.,1.)*smoothstep(.04,.35,dot(normal,normalize(vViewPosition)));
      vec2 g=(t.xy*2.-1.)*k*uAlb.w; vec3 dx=normalize(dFdx(-vViewPosition)+1e-6), T1=normalize(dx-normal*dot(dx,normal)), B1=cross(normal,T1); 
      // 用静止姿态坐标构造稳定切线
      vec3 e1=dFdx(vRest),e2=dFdy(vRest),q1=dFdx(-vViewPosition),q2=dFdy(-vViewPosition); vec3 ax=abs(vRestN.y)<.8?vec3(0,1,0):vec3(1,0,0); vec3 tr=normalize(cross(ax,vRestN)), br=cross(vRestN,tr); mat3 J=mat3(q1,q2,normal); float a11=dot(e1,e1),a12=dot(e1,e2),a22=dot(e2,e2),dt=a11*a22-a12*a12; if(dt>1e-9*a11*a22&&a11*a22>1e-24){ vec2 rt=vec2(dot(tr,e1),dot(tr,e2)),rb=vec2(dot(br,e1),dot(br,e2)); vec2 ct=vec2(a22*rt.x-a12*rt.y,a11*rt.y-a12*rt.x)/dt, cb=vec2(a22*rb.x-a12*rb.y,a11*rb.y-a12*rb.x)/dt; vec3 Tv=q1*ct.x+q2*ct.y,Bv=q1*cb.x+q2*cb.y; normal=normalize(normal+normalize(Tv+1e-9)*g.x+normalize(Bv+1e-9)*g.y); }
      roughnessFactor=clamp(roughnessFactor+(t.z-.42)*.55*k+min(px,1.)*.06*aeD,.06,1.); roughnessFactor=mix(roughnessFactor,.12,aeWet*.7); diffuseColor.rgb*=mix(1.,.80+.4*t.w,k); if(uAlb.x>0.){ vec3 pa=vRest*uAlb.y; vec3 al=texture2D(tAlb,pa.zy).rgb*bw.x+texture2D(tAlb,pa.xz).rgb*bw.y+texture2D(tAlb,pa.xy).rgb*bw.z; al=vec3(dot(al,vec3(.33)))*.8+al*.2; diffuseColor.rgb*=mix(vec3(1.),al*uAlb.z,uAlb.x); } }`,
  '-#include <lights_physical_fragment>': `aeTrans=aeA*vPar.y*1.3;`,
  '+#include <lights_physical_fragment>': `{ float nv=saturate(dot(normal,normalize(vViewPosition))); vec3 ir=.5+.5*cos(6.2832*(vec3(.02,.36,.68)+(1.-nv)*1.15+vRest.z*.12)); material.specularColor=mix(material.specularColor,ir*.62+.04,vPar.w); material.specularColorBlended=mix(material.specularColorBlended,ir*.62+.04,vPar.w); 
#ifdef USE_CLEARCOAT
 material.clearcoat*=saturate(vPar.z+vPar.w*4.);
#endif
 }`,
  '+#include <aomap_fragment>': `{ float o=vCol.a; reflectedLight.indirectDiffuse*=o; reflectedLight.indirectSpecular*=mix(o,1.,.15); float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.); reflectedLight.indirectDiffuse+=aeA*vPar.y*.25*o; reflectedLight.indirectSpecular+=uRim*pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.)*(aeFogSun*.13+aeFogCol*.28)*o; totalEmissiveRadiance+=vTint.a*aeA*vec3(1.9,1.05,.32); aeGlow=vSense.rgb*(.05+rim*1.1)*vSense.a; }`,
};
export function cuticleMat(uni, vert, vpars, key, clip) {
  uni = Object.assign({ uRim: { value: 0 }, tAlb: { value: null }, uAlb: { value: new THREE.Vector4(0, 1, 1, 0.32) } }, uni);
  return patch(new THREE.MeshPhysicalMaterial({ roughness: 0.4, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.16, specularIntensity: 1, envMapIntensity: 1 }), {
    key, uniforms: uni, vpars, vert, fpars: `uniform sampler2D tCut,tAlb; uniform vec4 uAlb; uniform float uDet,aeWet,uRim; uniform vec4 vSense; varying vec3 vRest,vRestN; varying vec4 vCol,vPar,vTint;`, frag: clip ? { ...CUTICLE_FRAG, '#include <map_fragment>': 'aeClip();' } : CUTICLE_FRAG });
}

export class Crowd {
  constructor(scene, name, cap, tex, o = {}) {
    const m = model(name); this.name = name; this.cap = cap; this.nb = m.bones.length; this.bones = m.bones; this.w = this.nb * 3; this.n = 0; this.stride = this.w * 4;
    this.data = new Float32Array(this.stride * cap); this.tex = new THREE.DataTexture(this.data, this.w, cap, THREE.RGBAFormat, THREE.FloatType); this.lodDist = o.lod ?? [6, 20, 55]; this.maxHi = o.maxHi ?? 14;
    const uni = { tBones: { value: this.tex }, uExt: { value: m.ext }, tCut: { value: tex.cuticle.n }, uDet: { value: o.detail ?? 5 }, uRim: { value: 1 }, vSense: { value: o.sense ?? new THREE.Vector4(1, 0.7, 0.25, 1) } };
    const vert = { '#include <beginnormal_vertex>': `mat4x3 BM=aeBone(); vec3 objectNormal=normalize(mat3(BM)*normal); vRestN=normalize(normal);`, '#include <begin_vertex>': `vec3 transformed=BM*vec4(position*uExt,1.); vRest=position*uExt; vCol=aCol; vPar=aPar; vTint=iTint;` };
    this.mat = cuticleMat(uni, vert, VP, 'cuticle'); const dm = depthMat({ uniforms: uni, vpars: VP, vert: { '#include <begin_vertex>': 'vec3 transformed=aeBone()*vec4(position*uExt,1.);' } }, THREE.FrontSide);
    this.lods = m.lods.map((g, i) => {
      const mk = (geo, vis) => { const ig = instanced(geo), row = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2), tint = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); ig.setAttribute('iRow', row); ig.setAttribute('iTint', tint); ig.instanceCount = 0; const me = new THREE.Mesh(ig, this.mat); me.frustumCulled = false; me.customDepthMaterial = dm; me.matrixAutoUpdate = false; scene.add(me); return { me, ig, row, tint }; };
      const L = mk(g); L.me.receiveShadow = true; L.me.castShadow = i >= 2;
      if (i < 2) { const s = instanced(m.lods[i + 1]); s.setAttribute('iRow', L.row); s.setAttribute('iTint', L.tint); s.instanceCount = 0; const me = new THREE.Mesh(s, this.mat); me.frustumCulled = false; me.customDepthMaterial = dm; me.castShadow = true; me.layers.set(1); me.matrixAutoUpdate = false; scene.add(me); L.sh = s; L.shMe = me; }
      return L;
    });
  }
  begin() { this.n = 0; for (const L of this.lods) L.k = 0; }
  // 申请一行骨骼写入位置
  slot() { return this.n >= this.cap ? -1 : this.n * this.stride; }
  commit(dist, tr = 1, tg = 1, tb = 1, glow = 0) {
    let l = dist < this.lodDist[0] ? 0 : dist < this.lodDist[1] ? 1 : dist < this.lodDist[2] ? 2 : 3; if (l === 0 && this.lods[0].k >= this.maxHi) l = 1;
    const L = this.lods[l], k = L.k++; L.row.array[k * 2] = this.n; const t = L.tint.array; t[k * 4] = tr; t[k * 4 + 1] = tg; t[k * 4 + 2] = tb; t[k * 4 + 3] = glow; this.n++;
  }
  end() {
    if (this.n) { this.tex.clearUpdateRanges?.(); this.tex.needsUpdate = true; }
    for (const L of this.lods) { L.ig.instanceCount = L.k; L.me.visible = L.k > 0; if (L.sh) { L.sh.instanceCount = L.k; L.shMe.visible = L.k > 0; } if (L.k) { L.row.clearUpdateRanges(); L.row.addUpdateRange(0, L.k * 2); L.row.needsUpdate = true; L.tint.clearUpdateRanges(); L.tint.addUpdateRange(0, L.k * 4); L.tint.needsUpdate = true; } }
  }
}
