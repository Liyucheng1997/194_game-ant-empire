// 着色器核心：双级联软阴影、树冠光斑、薄片透光、方向性大气雾；所有材质经 patch() 接入
import * as THREE from 'three';

export const U = {
  aeTime: { value: 0 }, aeSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, aeSunCol: { value: new THREE.Color(1, 1, 1) },
  aeFogCol: { value: new THREE.Color(0.3, 0.4, 0.3) }, aeFogSun: { value: new THREE.Color(1, 0.8, 0.5) }, aeFog: { value: new THREE.Vector4(0.012, 0.06, 0, 0) }, // 密度, 高度衰减, 基准高度, -
  aeDapple: { value: 1 }, aeWet: { value: 0 }, aeWind: { value: new THREE.Vector3(1, 0.3, 0.35) }, aeSense: { value: 0 }, aeCenter: { value: new THREE.Vector3() },
  aeCasc: { value: new THREE.Vector4(12, 60, 0, 0) },
};

export const GLSL_NOISE = /* glsl */`
float aeH(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 aeH2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
vec3 aeH3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
float aeN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(aeH(i),aeH(i+vec2(1,0)),f.x),mix(aeH(i+vec2(0,1)),aeH(i+vec2(1,1)),f.x),f.y); }
float aeF(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*aeN(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
`;
// 阳光穿过树冠投下的光斑（沿太阳方向投影，随风轻晃）
export const GLSL_DAPPLE = /* glsl */`
uniform float aeDapple; uniform vec3 aeSunDir; uniform float aeTime;
float aeSunSpot(vec3 w){
  if(aeDapple<=0.) return 1.;
  vec2 p=w.xz-aeSunDir.xz/max(aeSunDir.y,.18)*w.y; p+=vec2(sin(aeTime*.31+p.y*.05),cos(aeTime*.23+p.x*.05))*.5;
  float n=aeF(p*.055)+.35*aeN(p*.21+aeTime*.02)-.175;
  return mix(1.,mix(.26,1.15,smoothstep(.37,.55,n)),aeDapple);
}`;

const C = THREE.ShaderChunk;
C.fog_pars_vertex = `varying vec3 vAeW;\n`;
C.fog_vertex = `vAeW = cameraPosition + mvPosition.xyz * mat3( viewMatrix );\n`;
C.fog_pars_fragment = `varying vec3 vAeW;\nuniform vec3 aeFogCol, aeFogSun, aeSunCol; uniform vec4 aeFog; uniform float aeSense; uniform vec3 aeCenter;\n${GLSL_NOISE}${GLSL_DAPPLE}
vec3 aeTrans=vec3(0.), aeGlow=vec3(0.);
void aeClip(){ vec3 d=aeCenter+vec3(0.,.35,0.)-cameraPosition; float L=length(d); if(L<.6) return; d/=L; vec3 p=vAeW-cameraPosition; float t=dot(p,d), r=length(p-d*t); float k=t<L*.94?smoothstep(.20+.07*t,.55+.12*t,r):1.; k=min(k,smoothstep(.2,.7,length(p))); if(k<fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))+.01) discard; }
 float aeSh=1.; vec3 aeSpecTint=vec3(1.);
vec4 aeFogAt(vec3 w){ vec3 d=w-cameraPosition; float l=length(d); d/=l; float h=exp(-max(0.,w.y-aeFog.z)*aeFog.y); float f=1.-exp(-l*aeFog.x*mix(.35,1.,h));
  float s=max(dot(d,aeSunDir),0.); return vec4(mix(aeFogCol,aeFogSun,.75*pow(s,6.)+.25*s*s),f); }\n`;
C.fog_fragment = `{ vec4 F=aeFogAt(vAeW); gl_FragColor.rgb=mix(gl_FragColor.rgb,F.rgb,F.a);
  if(aeSense>0.){ float g=dot(gl_FragColor.rgb,vec3(.3,.6,.1)); float r=length(vAeW.xz-aeCenter.xz); float k=aeSense*smoothstep(0.,1.,1.-smoothstep(aeSense*90.-14.,aeSense*90.,r)); gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.16,.30,.42)*g*1.1+vec3(.004,.010,.018),k*.88); gl_FragColor.rgb+=aeGlow*k; } }\n`;

// 阴影：12 抽头 Vogel 圆盘 + 硬件 PCF，两级联平滑过渡
C.shadowmap_pars_fragment = C.shadowmap_pars_fragment + /* glsl */`
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 1
uniform vec4 aeCasc;
float aeTap(sampler2DShadow m, vec3 c, float r, float phi, int n){ float s=0.; for(int i=0;i<n;i++) s+=texture(m,vec3(c.xy+vogelDiskSample(i,n,phi)*r,c.z)); return s/float(n); }
float aeCascade(){
  float phi=interleavedGradientNoise(gl_FragCoord.xy)*6.2832;
  vec3 a=vDirectionalShadowCoord[0].xyz, b=vDirectionalShadowCoord[1].xyz; a.z+=directionalLightShadows[0].shadowBias; b.z+=directionalLightShadows[1].shadowBias;
  vec2 ea=abs(a.xy-.5)*2., eb=abs(b.xy-.5)*2.; float fa=smoothstep(.86,.98,max(ea.x,ea.y)), fb=smoothstep(.88,1.,max(eb.x,eb.y)); float s=1.;
  if(fb<1.&&b.z<1.&&fa>0.) s=mix(aeTap(directionalShadowMap[1],b,aeCasc.w,phi,8),1.,fb);
  if(fa<1.&&a.z<1.) s=mix(aeTap(directionalShadowMap[0],a,aeCasc.z,phi,14),s,fa);
  return s;
}
#endif`;
{
  const src = C.lights_fragment_begin, a = src.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), b = src.indexOf('#endif', src.indexOf('#pragma unroll_loop_end', a)) + 6;
  C.lights_fragment_begin = src.slice(0, a) + /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
{
  getDirectionalLightInfo( directionalLights[0], directLight ); vec3 sunC=directLight.color;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 1
  if(receiveShadow) aeSh=aeCascade();
  #endif
  aeSh*=aeSunSpot(vAeW); directLight.color=sunC*aeSh;
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float bk=saturate(dot(geometryViewDir,-directLight.direction)), wr=saturate(-dot(geometryNormal,directLight.direction)*.8+.2);
  reflectedLight.directDiffuse+=aeTrans*sunC*aeSh*(wr*.42+.75*pow(bk,5.));
}
#if NUM_DIR_LIGHTS > 2
{ getDirectionalLightInfo( directionalLights[2], directLight ); RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
#endif
#endif` + src.slice(b);
}

let pid = 0;
// 统一接入：vert/frag 为 {锚点: 代码} 的替换表；'+x' 表示插到锚点之后，'x' 表示替换锚点
export function patch(mat, o = {}) {
  const key = 'ae' + (pid++); mat.fog = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, o.uniforms);
    const ap = (s, map) => { for (const k in map ?? {}) { const add = k[0] === '+', pre = k[0] === '-', a = add || pre ? k.slice(1) : k; if (!s.includes(a)) throw new Error('着色器锚点缺失: ' + a); s = s.replace(a, () => (add ? a + '\n' + map[k] : pre ? map[k] + '\n' + a : map[k])); } return s; };
    sh.vertexShader = (o.vpars ?? '') + '\n' + ap(sh.vertexShader, o.vert); sh.fragmentShader = ap(sh.fragmentShader, o.frag);
    if (o.fpars) sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', () => '#include <clipping_planes_pars_fragment>\n' + o.fpars);
  };
  mat.customProgramCacheKey = () => o.key ?? key; return mat;
}
// 与主材质同形变的阴影深度材质
export function depthMat(o, side = THREE.FrontSide) {
  const m = new THREE.MeshDepthMaterial({ side }); const key = 'dep' + (pid++);
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U, o.uniforms); let v = sh.vertexShader; for (const k in o.vert ?? {}) { const add = k[0] === '+', pre = k[0] === '-', a = add || pre ? k.slice(1) : k; if (!v.includes(a)) continue; v = v.replace(a, () => (add ? a + '\n' + o.vert[k] : pre ? o.vert[k] + '\n' + a : o.vert[k])); } sh.vertexShader = (o.vpars ?? '') + '\n' + v; };
  m.customProgramCacheKey = () => key; return m;
}
