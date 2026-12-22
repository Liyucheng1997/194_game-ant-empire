// 场景取景（开发用）：?scout=1&x=&z=&h=&yaw=&pitch=&t=
import * as THREE from 'three';
import { World } from './world/world.js';
import { U } from './engine/core.js';
import { Crowd } from './creatures/crowd.js';
import { makeRig, makeState, animate } from './creatures/walker.js';
export function scout(app, q) {
  const f = (k, d) => parseFloat(q.get(k) ?? d), w = app.world = new World(app.scene, app.tex, app.Q), rig = makeRig('worker'), cr = new Crowd(app.scene, 'worker', 64, app.tex), ants = Array.from({ length: 24 }, (_, i) => { const s = makeState(rig, f('x', 6) + (i ? (Math.sin(i * 9.1) * 1.5 + (i % 5)) * 1.7 - 3 : 0), 0, f('z', 14) + (i ? Math.cos(i * 5.3) * 4 - 3 : 0), i * 1.1 + f('ay', 0)); s.spd = i % 3 && i ? 2 : 0; return s; });
  app.sky.t = f('t', 0.12); app.sky.storm = f('storm', 0); U.aeWet.value = f('wet', 0);
  return (dt, t) => {
    cr.begin(); const x = f('x', 6), z = f('z', 14), c = new THREE.Vector3(x, w.ground(x, z) + 0.2, z), yaw = f('yaw', 200) * Math.PI / 180, p = f('pitch', 10) * Math.PI / 180, d = f('dist', 4);
    app.camera.position.set(c.x + Math.sin(yaw) * Math.cos(p) * d, c.y + Math.sin(p) * d, c.z + Math.cos(yaw) * Math.cos(p) * d); app.camera.position.y = Math.max(app.camera.position.y, w.ground(app.camera.position.x, app.camera.position.z) + 0.25); app.camera.lookAt(c.x, c.y + f('ly', 0.3), c.z); app.camera.fov = f('fov', 50); app.camera.updateProjectionMatrix();
    for (const s of ants) { s.vx = Math.sin(s.yaw) * s.spd; s.vz = Math.cos(s.yaw) * s.spd; s.x += s.vx * dt; s.z += s.vz * dt; s.yaw += Math.sin(t + s.seed) * dt * 0.8; animate(s, dt, t, w.ground, cr.data, cr.slot()); cr.commit(app.camera.position.distanceTo(new THREE.Vector3(s.x, s.y, s.z))); } cr.end();
    app.post.focus = d; app.post.aperture = f('ap', 0.55); U.aeCenter.value.copy(c); w.update(app.camera, c, f('dew', 1)); app.sky.rN = f('rn', 11); return c;
  };
}
