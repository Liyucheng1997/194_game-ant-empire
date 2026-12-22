// 模型陈列台（开发用）：?studio=worker&yaw=30&pitch=10&dist=2&lod=0
import * as THREE from 'three';
import { Crowd } from './creatures/crowd.js';
import { makeRig, makeState, animate } from './creatures/walker.js';
import { patch, U } from './engine/core.js';
export function studio(app, q) {
  const { scene, camera, post, sky, tex } = app, name = q.get('studio'), f = (k, d) => parseFloat(q.get(k) ?? d);
  const g = new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), m = patch(new THREE.MeshStandardMaterial({ map: tex.soil.a, normalMap: tex.soil.n, roughness: 0.95 }));
  tex.soil.a.repeat.set(6, 6); const p = new THREE.Mesh(g, m); p.receiveShadow = true; scene.add(p);
  const rig = makeRig(name), crowd = new Crowd(scene, name, 4, tex, { lod: q.has('lod') ? [[9, 9, 9], [0, 99, 99], [0, 0, 99], [0, 0, 0]][f('lod')] : [99, 99, 99] }), s = makeState(rig, 0, 0, 0, 0);
  for (const k of ['mand', 'headY', 'headP', 'gas', 'dead', 'carry', 'rear', 'fat']) if (q.has(k)) s[k] = f(k); sky.t = f('t', 0.12); sky.sunAz = f('az', 0.9);
  const spd = f('spd', 0); s.spd = Math.abs(spd); s.vz = spd;
  return (dt, t) => {
    s.z += spd * dt; crowd.begin(); animate(s, dt, t, () => 0, crowd.data, crowd.slot()); crowd.commit(0); crowd.end();
    const y = f('yaw', 40) * Math.PI / 180, e = f('pitch', 12) * Math.PI / 180, d = f('dist', 2.2), T = new THREE.Vector3(f('tx', 0), f('ty', 0.16), s.z + f('tz', 0)); camera.fov = f('fov', 28); camera.updateProjectionMatrix();
    camera.position.set(T.x + Math.sin(y) * Math.cos(e) * d, T.y + Math.sin(e) * d, T.z + Math.cos(y) * Math.cos(e) * d); camera.lookAt(T); post.focus = d; post.aperture = f('ap', 0.9); U.aeCenter.value.copy(T); sky.rN = Math.max(2, d * 1.2); U.aeDapple.value = 0; return T;
  };
}
