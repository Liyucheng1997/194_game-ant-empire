// GPU 程序化纹理：由 GLSL 高度/颜色函数生成可平铺的 反照率+高度 / 法线+粗糙+AO 贴图
import * as THREE from 'three';
import { GLSL_NOISE } from './core.js';
// 可平铺噪声工具：p 以 per 为周期
const TILE = GLSL_NOISE + `
vec2 md(vec2 p,float n){ return mod(p,n); }
float tn(vec2 p,float n){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(aeH(md(i,n)),aeH(md(i+vec2(1,0),n)),f.x),mix(aeH(md(i+vec2(0,1),n)),aeH(md(i+vec2(1,1),n)),f.x),f.y); }
float tf(vec2 p,float n){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*tn(p,n); p=p*2.+11.; n*=2.; a*=.5; } return s; }
// x: F1  y: F2  zw: 细胞随机
vec4 tv(vec2 p,float n,float j){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; vec2 id=vec2(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 h=aeH2(md(i+g,n)+3.7); vec2 r=g+.5+(h-.5)*j-f; float d=dot(r,r); if(d<a){b=a;a=d;id=h;} else if(d<b) b=d; } return vec4(sqrt(a),sqrt(b),id); }
float sm(float a,float b,float x){ return smoothstep(a,b,x); }
`;
const FN = {
  // 昆虫角质层：网状微雕 + 细密横纹 + 刻点
  cuticle: { size: 512, str: 2.2, code: `void mat(vec2 u,out vec3 c,out float h,out float r){ vec2 w=u+.006*vec2(tn(u*9.,9.),tn(u*9.+5.,9.)); vec4 v=tv(w*vec2(26.,17.)*1.,1e4,.75); vec2 q=vec2(26.,17.); v=vec4(9.); { vec2 p=w*q,i=floor(p),f=fract(p); float a=9.,b=9.; vec2 id; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 h2=aeH2(mod(i+g,q)+1.3); vec2 rr=g+.5+(h2-.5)*.7-f; float d=dot(rr,rr); if(d<a){b=a;a=d;id=h2;} else if(d<b) b=d; } v=vec4(sqrt(a),sqrt(b),id); }
    float e=sm(.02,.22,v.y-v.x); vec4 k=tv(u*9.,9.,.9); float pit=1.-sm(.03,.10,k.x); h=.55*e+.25*(1.-v.x*v.x)+.10*sin((u.y*110.+v.z*4.)*6.2832)*e-.7*pit+.25*tf(u*6.,6.); c=vec3(e); r=mix(.6,.35,e); }` },
  // 腐殖土：多级团粒，每粒独立色相，缝隙深暗
  soil: { size: 2048, str: 13, code: `void lay(vec2 u,float n,float s,float dens,inout float h,inout vec3 c,vec3 a,vec3 b){ vec2 w=u+(vec2(tn(u*n*1.,n),tn(u*n+9.,n))-.5)*.9/n+(vec2(tn(u*n*3.,n*3.),tn(u*n*3.+9.,n*3.))-.5)*.35/n; vec4 v=tv(w*n,n,1.); float on=step(1.-dens,fract(v.z*7.3+v.w)); float rad=mix(.34,.66,v.w); float d=v.x/rad; float dome=pow(max(0.,1.-d*d),.42)*on*rad; if(dome<=0.) return; float g=dome*s*(.72+.56*tf(u*n*3.,n*3.)); float nh=h+g*.8-.06*s; { float t=fract(v.z*13.7); vec3 k=mix(a,b,t)*(.55+.9*tf(u*n*4.+3.,n*4.)); float e=sm(0.,.45,dome/rad); c=mix(c*.8,k*(.40+.75*e),sm(0.,.18,dome/rad)); h=nh; } }
    void mat(vec2 u,out vec3 c,out float h,out float r){ float f1=tf(u*5.,5.), f2=tf(u*13.+3.,13.), f3=tf(u*37.+7.,37.); float ag=sm(.40,.60,f2+.25*(f3-.5)); h=.20*f1+.16*ag+.16*f3; c=mix(vec3(.030,.019,.011),vec3(.078,.050,.029),f3*.7+ag*.3);
      lay(u+.13,17.,.20,.42,h,c,vec3(.045,.028,.016),vec3(.098,.062,.036)); lay(u+.67,34.,.17,.60,h,c,vec3(.042,.027,.016),vec3(.118,.076,.044)); lay(u+.31,62.,.12,.75,h,c,vec3(.050,.031,.018),vec3(.135,.088,.052)); lay(u+.83,110.,.080,.85,h,c,vec3(.045,.028,.016),vec3(.15,.10,.06)); lay(u+.41,190.,.050,.9,h,c,vec3(.05,.032,.019),vec3(.165,.112,.07));
      lay(u+.47,84.,.10,.07,h,c,vec3(.24,.20,.155),vec3(.40,.35,.28));
      for(int i=0;i<4;i++){ vec2 q=u*vec2(3.,3.)+float(i)*3.3; float w=tn(q+float(i),3.)*.5+tn(q*4.,12.)*.10; float l=abs(fract((i%2==1?u.x:u.y)*float(2+i)+w)-.5); float m=sm(.0045,.0015,l)*step(.52,tn(u*7.+float(i)*7.,7.)); h=mix(h,max(h,.46),m*.8); c=mix(c,vec3(.19,.125,.068),m); }
      c*=.55+.9*sm(.12,.50,h); r=.95-.08*f3; }` },
  // 苔藓地：绒状簇
  moss: { size: 1024, str: 9, code: `void mat(vec2 u,out vec3 c,out float h,out float r){ h=.2*tf(u*8.,8.); c=vec3(.018,.026,.006); for(int i=0;i<4;i++){ float n=float(18+i*17); vec2 q=u+float(i)*.37; vec4 v=tv(q*n,n,1.); vec2 g=(aeH2(v.zw*91.)-.5); float d=v.x; float spike=pow(max(0.,1.-d*1.45),1.4); vec2 fp=fract(q*n); float ang=atan(fp.y-.5,fp.x-.5); float star=.75+.25*sin(ang*6.+v.z*30.); float k=spike*star*(.6+.4*v.w)+float(i)*.045; if(k>h){ h=k; c=mix(vec3(.030,.052,.008),vec3(.15,.22,.028),sm(.15,.9,spike)*(.55+.6*v.z)); c=mix(c,vec3(.21,.20,.045),step(.86,v.w)*.6);} } r=.85; }` },
  // 细砂砾
  gravel: { size: 1024, str: 11, code: `void mat(vec2 u,out vec3 c,out float h,out float r){ h=.15*tf(u*12.,12.); c=vec3(.10,.074,.048)*(.7+.6*tf(u*30.,30.)); for(int i=0;i<4;i++){ float n=float(60-i*15); vec2 q=u+float(i)*.291; vec4 v=tv(q*n,n,.9); float rad=mix(.28,.56,v.w); float dm=sqrt(max(0.,1.-pow(v.x/rad,2.5)))*step(.30+float(i)*.14,v.z)*rad; float g=dm*(.25+float(i)*.18)+h*.3; if(dm>0.&&g>h){ h=g; vec3 k=mix(vec3(.13,.095,.06),vec3(.32,.26,.19),fract(v.z*9.7)); k=mix(k,vec3(.42,.39,.35),step(.88,v.w)); k=mix(k,vec3(.24,.10,.055),step(.90,fract(v.z*21.))); c=k*(.5+.6*dm/rad)*(.8+.4*tn(u*n*4.,n*4.)); } } r=.78; }` },
  // 石质：矿物斑点 + 裂隙 + 风化麻面
  stone: { size: 1024, str: 7, code: `void mat(vec2 u,out vec3 c,out float h,out float r){ float f=tf(u*6.,6.), g=tf(u*28.+5.,28.); vec4 v=tv(u*46.,46.,1.), w=tv(u*110.,110.,1.); vec4 k=tv(u*5.+.35*vec2(tn(u*14.,14.),tn(u*14.+7.,14.)),5.,1.); float cr=1.-sm(.0,.035,k.y-k.x); cr*=sm(.45,.62,f+.12); h=.55*f+.30*g+.10*v.x-.45*cr-.22*sm(.62,.75,tf(u*17.+3.,17.)); float sp=v.z; c=vec3(.62+.5*(f-.45)+.45*(g-.45)); c*=mix(1.,.45,step(.86,sp)*sm(.5,.3,v.x)); c=mix(c,vec3(1.25,1.2,1.1),step(.90,w.z)*sm(.4,.2,w.x)*.7); c*=1.-.6*cr; r=.85; }` },
  // 树皮 / 朽木
  bark: { size: 1024, str: 9, code: `void mat(vec2 u,out vec3 c,out float h,out float r){ vec2 q=vec2(u.x*7.,u.y*3.); q.x+=.5*tn(u*vec2(6.,6.),6.)+.2*tn(u*18.,18.); float a=9.,b=9.; vec2 n=vec2(7.,3.),i=floor(q),f=fract(q),id=vec2(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),h2=aeH2(mod(i+g,n)+2.1),rr=g+.5+(h2-.5)*.9-f; rr.y*=.6; float d=dot(rr,rr); if(d<a){b=a;a=d;id=h2;} else if(d<b) b=d; } float e=sm(.0,.32,sqrt(b)-sqrt(a)); float fib=tf(vec2(u.x*40.,u.y*8.),8.); h=e*(.62+.25*id.x)+fib*.25; c=mix(vec3(.022,.014,.009),mix(vec3(.105,.070,.044),vec3(.19,.145,.10),id.y),e)*(.55+.9*fib); c=mix(c,vec3(.10,.13,.05),sm(.55,.75,tf(u*5.+3.,5.))*.55*e); r=.92; }` },
};
export function makeTextures(renderer) {
  const out = {}, cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); sc.add(q);
  const vs = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', aniso = renderer.capabilities.getMaxAnisotropy(), old = renderer.getRenderTarget();
  for (const k in FN) {
    const { size, str, code } = FN[k], mk = (type) => new THREE.WebGLRenderTarget(size, size, { type, format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: Math.min(8, aniso), depthBuffer: false });
    const A = mk(THREE.HalfFloatType), N = mk(THREE.UnsignedByteType);
    q.material = new THREE.ShaderMaterial({ depthTest: false, vertexShader: vs, fragmentShader: `varying vec2 v; ${TILE} ${code} void main(){ vec3 c; float h,r; mat(fract(v),c,h,r); gl_FragColor=vec4(c,h); }` }); renderer.setRenderTarget(A); renderer.render(sc, cam);
    q.material = new THREE.ShaderMaterial({ depthTest: false, vertexShader: vs, uniforms: { t: { value: A.texture } }, fragmentShader: `varying vec2 v; uniform sampler2D t; ${TILE} ${code} void main(){ vec3 c; float h0,r; mat(fract(v),c,h0,r); float e=1./${size.toFixed(1)}; float x=textureLod(t,v+vec2(e,0),0.).a-textureLod(t,v-vec2(e,0),0.).a, y=textureLod(t,v+vec2(0,e),0.).a-textureLod(t,v-vec2(0,e),0.).a; vec3 n=normalize(vec3(-x*${str.toFixed(2)},-y*${str.toFixed(2)},1.)); float o=0.; for(int i=0;i<16;i++){ float a=float(i)*2.4,rr=float(i+1)*e*2.2; o+=max(0.,textureLod(t,v+vec2(cos(a),sin(a))*rr,0.).a-h0); } gl_FragColor=vec4(n.xy*.5+.5,r,clamp(1.-o/16.*2.6,0.,1.)); }` }); renderer.setRenderTarget(N); renderer.render(sc, cam);
    out[k] = { a: A.texture, n: N.texture };
  }
  // CPU 端回读高度，供足端贴地
  const R = 512, rt = new THREE.WebGLRenderTarget(R, R, { type: THREE.FloatType, format: THREE.RGBAFormat, depthBuffer: false }), buf = new Float32Array(R * R * 4);
  for (const k of ['soil', 'moss', 'gravel']) { q.material = new THREE.ShaderMaterial({ depthTest: false, vertexShader: vs, uniforms: { t: { value: out[k].a } }, fragmentShader: `varying vec2 v; uniform sampler2D t; void main(){ gl_FragColor=vec4(texture2D(t,v).a); }` }); renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.readRenderTargetPixels(rt, 0, 0, R, R, buf); const a = out[k].h = new Float32Array(R * R); for (let i = 0; i < a.length; i++) a[i] = buf[i * 4]; }
  renderer.setRenderTarget(old); return out;
}
