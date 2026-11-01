/* ==========================================================================
   蚂蚁帝国 · main.js
   启动与主循环（固定上限的可变步长；倍速通过多次子步实现）
   ========================================================================== */
(function () {
  const AE = window.AE, G = AE.G, U = AE.U;

  AE.Input.init(G.canvas);
  for (const k of ['master', 'music', 'sfx']) AE.Audio.setVolume(k, AE.settings[k]);
  AE.Models.warm();
  G.ui.init();
  G.ui.showMenu();

  let last = performance.now();
  function frame(now) {
    if (G.canvas.width !== Math.floor(window.innerWidth * Math.min(window.devicePixelRatio || 1, 2))) G.resize();
    const rdt = Math.min(0.05, (now - last) / 1000);
    last = now;

    G.handleInput(rdt);
    if (G.state === 'play' && !G.paused) {
      for (let k = 0; k < G.speed; k++) G.update(rdt);
    } else if (G.state === 'menu') {
      // 主菜单背景：活的蚁巢，镜头缓慢巡游
      G.update(rdt);
      G.menuT += rdt;
      const w = G.world;
      G.cam.zoom = G.cam.tz = 1.7;
      G.cam.x = (w.nestX + 6 + Math.sin(G.menuT * 0.05) * 14) * AE.T;
      G.cam.y = (w.surf[w.nestX] + 3 + Math.sin(G.menuT * 0.07) * 4) * AE.T;
    } else if (G.world) {
      G.fx.update(0, G);
    }
    G.cam.update(rdt, { w: G.world.pw, h: G.world.ph }, G.vw, G.vh);
    G.render(rdt);
    G.ui.update(rdt);
    AE.Input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // 关闭页面时自动保存
  window.addEventListener('beforeunload', () => { if (G.state === 'play' && !G.ended) AE.Save.save(G, true); });
  // 调试钩子
  window.AntEmpire = G;
})();
