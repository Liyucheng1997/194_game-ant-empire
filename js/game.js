/* ==========================================================================
   蚂蚁帝国 · game.js
   主控制器：画布 / 游戏循环 / 阶段状态机 / HUD / 相机 / 操作 / 渲染
   ========================================================================== */
(function () {
  const U = Ant.U;

  const G = {
    phase: 'menu',            // menu | play | promote | end
    time: 0,
    stageIndex: 0,
    stage: null,
    progress: 0,
    goal: 1,
    kills: 0,
    transitionT: 0,
    nextIndex: 0,
    colony: { pop: 12, food: 6, health: 100, day: 1 },
    audio: Ant.Audio,
  };
  window.AntGame = G;

  // ---- 画布 ----
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let dpr = 1, viewW = 0, viewH = 0;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = window.innerWidth; viewH = window.innerHeight;
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    // 自适应缩放：让蚂蚁保持醒目的大小（cam 尚未创建时跳过）
    if (G.cam) G.cam.zoom = U.clamp(Math.min(viewW / 900, viewH / 560), 1.15, 1.9);
  }
  window.addEventListener('resize', resize);
  resize();

  // ---- DOM 引用 ----
  const dom = {
    hud: document.getElementById('hud'),
    casteIcon: document.getElementById('caste-icon'),
    casteName: document.getElementById('caste-name'),
    casteSub: document.getElementById('caste-sub'),
    pop: document.getElementById('stat-pop'),
    food: document.getElementById('stat-food'),
    colony: document.getElementById('stat-colony'),
    day: document.getElementById('stat-day'),
    objText: document.getElementById('obj-text'),
    objProg: document.getElementById('obj-progress'),
    objBar: document.getElementById('obj-bar-fill'),
    hp: document.getElementById('hp-fill'),
    stam: document.getElementById('stam-fill'),
    carry: document.getElementById('carry-icon'),
    hint: document.getElementById('action-hint'),
    toast: document.getElementById('toast'),
    startScreen: document.getElementById('start-screen'),
    endScreen: document.getElementById('end-screen'),
    endEmoji: document.getElementById('end-emoji'),
    endTitle: document.getElementById('end-title'),
    endSub: document.getElementById('end-sub'),
    endStats: document.getElementById('end-stats'),
  };

  // ---- 世界与实体 ----
  G.world = new Ant.World();
  G.cam = new Ant.Camera();
  resize(); // cam 就绪后重新计算缩放
  G.particles = new Ant.Particles();
  G.pher = new Ant.Pheromone(G.world);
  G.player = new Ant.Player(G.world.entrance.x, G.world.zones.nursery.cy);
  G.queen = new Ant.Queen(G.world.zones.queen.cx, G.world.zones.queen.cy + 10);
  G.npcs = [];
  G.larvae = [];
  G.foods = [];
  G.enemies = [];
  G.allies = [];
  G.floaters = [];

  function seedAmbient() {
    G.npcs.length = 0;
    const seed = [
      ['nursery', 'worker', 3], ['granary', 'storer', 2], ['queen', 'worker', 2],
      ['barracks', 'soldier', 2],
    ];
    for (const [key, caste, n] of seed) {
      const z = G.world.zones[key]; if (!z) continue;
      for (let i = 0; i < n; i++) G.npcs.push(new Ant.Npc(G.world, z.rect, caste));
    }
    // 主干道上的搬运工
    for (let i = 0; i < 3; i++) {
      G.npcs.push(new Ant.Npc(G.world, { x: 640, y: 850, w: 1320, h: 60 }, 'worker'));
    }
  }

  /* --------------------------- 供 stage 使用的辅助 --------------------------- */
  G.zone = (k) => G.world.zones[k];
  G.movePlayerTo = (x, y) => {
    G.player.x = x; G.player.y = y; G.player.vx = G.player.vy = 0;
    G.cam.x = x; G.cam.y = y;
  };
  G.clearFoods = () => { G.foods.length = 0; };
  G.clearEnemies = () => { G.enemies.length = 0; G.allies.length = 0; };
  G.spawnFood = (x, y, type) => {
    const f = { x, y, type, taken: false, bob: U.rand(0, 6.28) };
    G.foods.push(f); return f;
  };
  G.nearestFood = (maxD) => {
    let best = null, bd = maxD;
    for (const f of G.foods) {
      if (f.taken) continue;
      const d = U.dist(G.player.x, G.player.y, f.x, f.y);
      if (d <= bd) { bd = d; best = f; }
    }
    return best;
  };
  G.nearestLarva = (maxD, hungryOnly) => {
    let best = null, bd = maxD;
    for (const l of G.larvae) {
      if (l.stage !== 'larva') continue;
      if (hungryOnly && !l.hungry) continue;
      const d = U.dist(G.player.x, G.player.y, l.x, l.y);
      if (d <= bd) { bd = d; best = l; }
    }
    return best;
  };
  G.nearestEnemyTo = (x, y, maxD) => {
    let best = null, bd = maxD == null ? Infinity : maxD;
    for (const e of G.enemies) {
      if (e.dead) continue;
      const d = U.dist(x, y, e.x, e.y);
      if (d <= bd) { bd = d; best = e; }
    }
    return best;
  };
  G.randWalkableUnderground = () => {
    for (let i = 0; i < 60; i++) {
      const x = U.rand(120, G.world.w - 120);
      const y = U.rand(G.world.grassY + 130, G.world.h - 120);
      if (G.world.isWalkable(x, y)) return { x, y };
    }
    return { x: 1300, y: 880 };
  };
  G.randSurface = () => {
    const s = G.world.surface;
    return { x: U.rand(s.x + 60, s.x + s.w - 60), y: U.rand(s.y + 30, s.y + s.h - 30) };
  };
  G.floatText = (x, y, text, color) => {
    G.floaters.push({ x, y, text, color: color || '#fff', life: 1.1, vy: -40 });
  };
  G.onEnemyKilled = (e) => {
    G.audio.hit();
    G.cam.addShake(0.15);
    G.particles.burst(e.x, e.y, { count: 14, color: e.kind === 'spider' ? '#6a4a3a' : '#ff5a4d', speedMax: 130, grav: 120 });
    G.floatText(e.x, e.y - 16, '击退！', '#ffd070');
    G.colony.food += e.kind === 'spider' ? 3 : 1;
  };

  /* --------------------------- 阶段控制 --------------------------- */
  function enterStage(i, showIntro) {
    G.stageIndex = i;
    G.stage = Ant.STAGES[i];
    G.player.caste = G.stage.caste;
    G.progress = 0; G.kills = 0;
    G.colony.day = i + 1;
    G.stage.onEnter(G);
    G.goal = G.stage.goal;
    updateCasteHud();
    if (showIntro) showToast(G.stage.intro, 3400);
  }

  function completeStage() {
    if (G.stageIndex >= Ant.STAGES.length - 1) { winGame(); return; }
    G.phase = 'promote';
    G.transitionT = 3.0;
    G.nextIndex = G.stageIndex + 1;
    const nxt = Ant.STAGES[G.nextIndex];
    G.colony.pop += 2;
    G.audio.promote();
    showToast({
      emoji: nxt.icon,
      title: `晋升 · ${nxt.name}`,
      sub: `你在「${G.stage.name}」的历练已经足够。\n${nxt.intro.sub}`,
    }, 2800);
    Ant.Input.setEnabled(false);
  }

  function winGame() {
    G.phase = 'end';
    G.audio.win();
    Ant.Input.setEnabled(false);
    dom.endEmoji.textContent = '👑';
    dom.endTitle.textContent = '帝国永存';
    dom.endSub.textContent = '你走完了一只工蚁光荣的一生，帝国因你而兴盛。';
    dom.endStats.innerHTML = statCard('👥 帝国人口', G.colony.pop) + statCard('🌾 食物储备', G.colony.food)
      + statCard('🛡️ 蚁后存活', Math.max(0, Math.round(G.queen.hp / G.queen.maxHp * 100)) + '%')
      + statCard('🌗 度过', '5 天');
    dom.endScreen.classList.remove('hidden');
  }

  function loseGame(reason) {
    G.phase = 'end';
    G.audio.lose();
    Ant.Input.setEnabled(false);
    dom.endEmoji.textContent = reason === 'lose_queen' ? '💔' : '🥀';
    dom.endTitle.textContent = reason === 'lose_queen' ? '蚁后陨落' : '你倒下了';
    dom.endSub.textContent = reason === 'lose_queen'
      ? '蚁后是帝国的心脏。她的逝去让整个巢穴走向终结……'
      : '你在保卫帝国的战斗中力竭而亡，但你的英勇会被同伴铭记。';
    dom.endStats.innerHTML = statCard('👥 帝国人口', G.colony.pop) + statCard('🌾 食物储备', G.colony.food)
      + statCard('⚔️ 击退敌军', G.kills) + statCard('🌗 坚守到', '第 ' + G.colony.day + ' 天');
    dom.endScreen.classList.remove('hidden');
  }

  function statCard(lbl, val) {
    return `<div class="es"><div class="es-val">${val}</div><div class="es-lbl">${lbl}</div></div>`;
  }

  /* --------------------------- 操作（攻击 / 互动） --------------------------- */
  function handleAction() {
    const P = G.player;
    // 优先：正前方范围内有敌人 -> 攻击
    let target = null, bd = 52;
    for (const e of G.enemies) {
      if (e.dead) continue;
      const d = U.dist(P.x, P.y, e.x, e.y);
      if (d > 52) continue;
      let da = Math.abs(((U.angle(P.x, P.y, e.x, e.y) - P.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (da < 1.3 && d < bd) { bd = d; target = e; }
    }
    if (target) {
      P.attackCd = 0.35; P.mandibleOpen = 1;
      const dmg = P.caste === 'soldier' ? 24 : 14;
      const a = U.angle(P.x, P.y, target.x, target.y);
      target.x += Math.cos(a) * 14; target.y += Math.sin(a) * 14;
      G.audio.hit(); G.cam.addShake(0.12);
      G.particles.burst(target.x, target.y, { count: 6, color: '#ffe08a', speedMax: 80 });
      if (target.hurt(dmg)) { G.kills++; G.onEnemyKilled(target); }
      return;
    }
    // 否则交给阶段互动
    if (G.stage && G.stage.onAction) G.stage.onAction(G);
  }

  /* --------------------------- 主循环 --------------------------- */
  let last = performance.now();
  function frame(now) {
    // 自愈：若视口尺寸变化（含首帧布局未就绪的情况）则重建后备缓冲
    if (viewW !== window.innerWidth || viewH !== window.innerHeight ||
        canvas.width === 0 || canvas.height === 0) resize();

    let dt = (now - last) / 1000;
    last = now;
    dt = Math.min(dt, 0.05); // 防止卡顿导致穿墙
    G.time += dt;

    if (G.phase === 'play') update(dt);
    else if (G.phase === 'promote') {
      G.transitionT -= dt;
      G.player.update(dt, G.world);      // 允许惯性滑行
      G.queen.update(dt);
      for (const n of G.npcs) n.update(dt);
      G.particles.update(dt);
      updateFloaters(dt);
      G.cam.follow(G.player.x, G.player.y, dt);
      clampCam();
      if (G.transitionT <= 0) { enterStage(G.nextIndex, false); G.phase = 'play'; Ant.Input.setEnabled(true); }
    }

    render();
    Ant.Input.endFrame();
    requestAnimationFrame(frame);
  }

  function update(dt) {
    if (Ant.Input.justPressed('action')) handleAction();

    G.player.update(dt, G.world);
    G.queen.update(dt);
    for (const n of G.npcs) n.update(dt);
    for (const l of G.larvae) l.update(dt);
    G.particles.update(dt);
    G.pher.update(dt);
    updateFloaters(dt);

    // 阶段逻辑
    const res = G.stage.onUpdate(G, dt);

    // HP 缓慢恢复（非战斗阶段）
    if (G.stage.id !== 'soldier' && G.player.hp < G.player.maxHp) G.player.hp = Math.min(G.player.maxHp, G.player.hp + dt * 4);

    G.cam.follow(G.player.x, G.player.y, dt);
    clampCam();
    updateHud();

    if (res === 'complete') completeStage();
    else if (res === 'lose_queen' || res === 'lose_player') loseGame(res);
    else if (G.player.hp <= 0) loseGame('lose_player');
  }

  function updateFloaters(dt) {
    for (let i = G.floaters.length - 1; i >= 0; i--) {
      const f = G.floaters[i];
      f.y += f.vy * dt; f.vy *= 0.94; f.life -= dt;
      if (f.life <= 0) G.floaters.splice(i, 1);
    }
  }

  function clampCam() {
    const hw = viewW / 2 / G.cam.zoom, hh = viewH / 2 / G.cam.zoom;
    G.cam.x = U.clamp(G.cam.x, Math.min(hw, G.world.w / 2), Math.max(G.world.w - hw, G.world.w / 2));
    G.cam.y = U.clamp(G.cam.y, Math.min(hh, G.world.h / 2), Math.max(G.world.h - hh, G.world.h / 2));
  }

  /* --------------------------- 渲染 --------------------------- */
  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);
    ctx.fillStyle = '#0d0906';
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    G.cam.apply(ctx, viewW, viewH);

    // 视野范围（信息素裁剪）
    const tl = G.cam.toWorld(0, 0, viewW, viewH);
    const br = G.cam.toWorld(viewW, viewH, viewW, viewH);
    const view = { x0: tl.x, y0: tl.y, x1: br.x, y1: br.y };

    G.world.draw(ctx);
    G.pher.draw(ctx, view);

    // 食物
    for (const f of G.foods) {
      if (f.taken) continue;
      const bob = Math.sin(G.time * 3 + f.bob) * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath(); ctx.ellipse(f.x, f.y + 6, 8, 3, 0, 0, 6.28); ctx.fill();
      Ant.drawFoodIcon(ctx, f.x, f.y - 3 + bob, f.type, 1);
    }

    // 幼虫
    for (const l of G.larvae) l.draw(ctx);
    // 蚁后
    G.queen.draw(ctx);
    // NPC / 友军
    for (const n of G.npcs) n.draw(ctx);
    for (const al of G.allies) al.draw(ctx);
    // 敌人
    for (const e of G.enemies) e.draw(ctx);
    // 玩家
    G.player.draw(ctx);

    // 阶段附加绘制（挖掘标记等）
    if (G.stage && G.stage.drawWorld) G.stage.drawWorld(G, ctx);

    // 粒子
    G.particles.draw(ctx);

    // 漂浮文字
    ctx.textAlign = 'center';
    for (const f of G.floaters) {
      ctx.globalAlpha = U.clamp(f.life, 0, 1);
      ctx.font = '800 15px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillText(f.text, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // 屏幕空间：暗角 + 受伤/危机红闪
    drawVignette();
  }

  function drawVignette() {
    const g = ctx.createRadialGradient(viewW / 2, viewH / 2, Math.min(viewW, viewH) * 0.35,
      viewW / 2, viewH / 2, Math.max(viewW, viewH) * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, viewW, viewH);
    // 危机红闪
    let red = 0;
    if (G.player.invuln > 0.4) red = 0.25;
    if (G.stage && G.stage.id === 'soldier' && G.queen.hp < G.queen.maxHp * 0.35) red = Math.max(red, 0.12 + Math.sin(G.time * 6) * 0.06);
    if (red > 0) { ctx.fillStyle = `rgba(220,40,30,${red})`; ctx.fillRect(0, 0, viewW, viewH); }
  }

  /* --------------------------- HUD --------------------------- */
  function updateCasteHud() {
    dom.casteIcon.textContent = G.stage.icon;
    dom.casteName.textContent = G.stage.name;
    dom.casteSub.textContent = G.stage.sub;
    dom.objText.textContent = G.stage.objective;
  }
  function updateHud() {
    dom.pop.textContent = G.colony.pop;
    dom.food.textContent = G.colony.food;
    dom.colony.textContent = Math.max(0, Math.round(G.colony.health)) + '%';
    dom.day.textContent = '第 ' + G.colony.day + ' 天';
    dom.objProg.textContent = `${G.progress} / ${G.goal}`;
    dom.objBar.style.width = U.clamp(G.progress / G.goal, 0, 1) * 100 + '%';
    dom.hp.style.width = U.clamp(G.player.hp / G.player.maxHp, 0, 1) * 100 + '%';
    dom.stam.style.width = U.clamp(G.player.stamina / G.player.maxStam, 0, 1) * 100 + '%';
    const f = G.player.carrying ? Ant.FOOD[G.player.carrying] : null;
    dom.carry.textContent = f ? f.emoji : '—';
    const hint = G.stage.hint ? G.stage.hint(G) : '';
    if (hint) { dom.hint.textContent = hint; dom.hint.classList.add('show'); }
    else dom.hint.classList.remove('show');
  }

  let toastTimer = null;
  function showToast(obj, ms) {
    dom.toast.innerHTML =
      `<div class="t-emoji">${obj.emoji}</div><div class="t-title">${obj.title}</div>` +
      `<div class="t-sub">${(obj.sub || '').replace(/\n/g, '<br>')}</div>`;
    dom.toast.classList.remove('hidden');
    requestAnimationFrame(() => dom.toast.classList.add('show'));
    if (toastTimer) clearTimeout(toastTimer);
    if (ms > 0) toastTimer = setTimeout(() => dom.toast.classList.remove('show'), ms);
  }

  /* --------------------------- 启动 / 重开 --------------------------- */
  function startGame() {
    G.audio.unlock();
    // 重置
    G.colony = { pop: 12, food: 6, health: 100, day: 1 };
    G.player = new Ant.Player(G.world.entrance.x, G.world.zones.nursery.cy);
    G.queen = new Ant.Queen(G.world.zones.queen.cx, G.world.zones.queen.cy + 10);
    G.larvae.length = 0; G.foods.length = 0; G.enemies.length = 0; G.allies.length = 0; G.floaters.length = 0;
    for (const e of G.world.expansions) { e.dug = false; e._dig = 0; }
    G.world.prerender();
    seedAmbient();

    dom.startScreen.classList.add('hidden');
    dom.endScreen.classList.add('hidden');
    dom.hud.classList.remove('hidden');
    Ant.Input.setEnabled(true);
    G.phase = 'play';
    enterStage(0, true);
    updateHud();
  }

  document.getElementById('btn-start').addEventListener('click', startGame);
  document.getElementById('btn-restart').addEventListener('click', startGame);
  // 键盘也能开始
  window.addEventListener('keydown', (e) => {
    if ((G.phase === 'menu' || G.phase === 'end') && (e.code === 'Enter' || e.code === 'Space')) {
      if (!dom.startScreen.classList.contains('hidden') || !dom.endScreen.classList.contains('hidden')) startGame();
    }
  });

  // 初始 ambient 供开场展示
  seedAmbient();
  requestAnimationFrame(frame);

  // 调试 / 自动化测试钩子（不影响正常游玩）
  G._test = { startGame, enterStage, update, render, resize, handleAction, dom };
})();
