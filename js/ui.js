/* ==========================================================================
   蚂蚁帝国 · ui.js
   界面：顶栏资源 / 时钟表盘 / 目标与消息流 / 蚁后面板 / 工具栏 / 小地图 /
   悬浮提示 / 进化卡牌 / 暂停、设置、指南、新游戏、结算弹窗
   ========================================================================== */
(function () {
  const AE = window.AE, U = AE.U, T = AE.T, G = AE.G, ROOM = AE.ROOM;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  /* ----------------------------- 图标（内联 SVG） ----------------------------- */
  const P = {
    food: '<path d="M12 3c-3 4-3 7 0 9 3-2 3-5 0-9z"/><path d="M12 12v9"/><path d="M12 15c-3-1-5-3-5-6 3 0 5 2 5 6zM12 15c3-1 5-3 5-6-3 0-5 2-5 6z"/>',
    amber: '<path d="M12 2l7 6-3 12H8L5 8z"/><path d="M5 8h14M12 2l-2 6 2 12 2-12z" opacity=".55"/>',
    worker: '<circle cx="17" cy="9" r="2.5"/><ellipse cx="12" cy="11" rx="2.6" ry="2"/><ellipse cx="6" cy="12" rx="3.5" ry="3"/><path d="M11 13l-2 5M13 13l1 5M12 12l4 4M18 7l2-3M17 7l0-3"/>',
    soldier: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 11l2 2 4-4"/>',
    major: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M8 10l4 3 4-3M8 14l4 3 4-3"/>',
    egg: '<path d="M12 3c4 0 6 6 6 10a6 6 0 0 1-12 0c0-4 2-10 6-10z"/>',
    upkeep: '<path d="M4 20h16M6 20V10l6-5 6 5v10"/><path d="M10 20v-5h4v5"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    play: '<path d="M7 4l12 8-12 8z"/>',
    fast: '<path d="M4 5l8 7-8 7zM12 5l8 7-8 7z"/>',
    faster: '<path d="M2 5l6 7-6 7zM9 5l6 7-6 7zM16 5l6 7-6 7z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    crown: '<path d="M3 18h18l-2-10-5 4-2-7-2 7-5-4z"/>',
    select: '<path d="M5 3l14 8-6 2-2 7z"/>',
    dig: '<path d="M14 4l6 6M17 7l-9 9"/><path d="M8 16l-3 1-1 3 3-1 1-3z"/><path d="M12 3l3-1 7 7-1 3"/>',
    cancel: '<path d="M6 6l12 12M18 6L6 18"/>',
    nursery: '<path d="M8 4c3 0 4.5 4 4.5 6.5a4.5 4.5 0 0 1-9 0C3.5 8 5 4 8 4z"/><path d="M16 9c2.5 0 3.8 3.5 3.8 5.6a3.8 3.8 0 0 1-7.6 0C12.2 12.5 13.5 9 16 9z"/>',
    granary: '<path d="M4 20h16"/><path d="M6 20c0-6 2-9 6-9s6 3 6 9"/><path d="M12 11V4M9 6c1 1 2 2 3 2M15 6c-1 1-2 2-3 2"/>',
    barracks: '<path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6"/><path d="M12 4V2"/>',
    fungus: '<path d="M3 12c0-5 4-8 9-8s9 3 9 8z"/><path d="M10 12v6a2 2 0 0 0 4 0v-6"/><circle cx="9" cy="8" r="1"/><circle cx="15" cy="7" r="1"/>',
    clearRoom: '<path d="M4 16l8-8 6 6-5 5H8z"/><path d="M13 19h7"/>',
    forage: '<path d="M6 21V4"/><path d="M6 4c4-2 7 2 12 0v8c-5 2-8-2-12 0"/>',
    rally: '<path d="M5 19L19 5M15 5h4v4"/><path d="M5 5l6 6M13 13l6 6M17 19h2v-2"/>',
    save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    rain: '<path d="M6 14a4 4 0 0 1 1-8 6 6 0 0 1 11 2 3 3 0 0 1 0 6z"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
    moon: '<path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z"/>',
    snow: '<path d="M12 2v20M3.5 7l17 10M3.5 17l17-10"/>',
    atk: '<path d="M14.5 3l6.5 6.5-11 11L3.5 14z"/><path d="M3 21l4-4"/>',
    def: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>',
    eco: '<path d="M12 3c-3 4-3 7 0 9 3-2 3-5 0-9z"/><path d="M12 12v9"/><path d="M12 15c-3-1-5-3-5-6 3 0 5 2 5 6zM12 15c3-1 5-3 5-6-3 0-5 2-5 6z"/>',
    util: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 3"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  };
  const icon = (n, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${P[n] || ''}</svg>`;
  AE.icon = icon;
  function hydrateIcons(root = document) { for (const el of root.querySelectorAll('i[data-icon]')) { el.outerHTML = icon(el.dataset.icon); } }

  const TOOLS = [
    { id: 'select', name: '查看', key: 'Q', icon: 'select', desc: '点击蚂蚁、敌人或地块查看详情。' },
    { id: 'dig', name: '挖掘', key: '1', icon: 'dig', desc: '拖动规划挖掘。工蚁会从已连通的一端开始挖。从已规划的格子开始拖动（或按住 Shift）则为取消。' },
    { id: 'cancel', name: '取消挖掘', key: '2', icon: 'cancel', desc: '拖动移除挖掘规划。' },
    { id: 'room:nursery', name: '育婴室', key: '3', icon: 'nursery', desc: AE.ROOMDEF[ROOM.NURSERY].desc },
    { id: 'room:granary', name: '粮仓', key: '4', icon: 'granary', desc: AE.ROOMDEF[ROOM.GRANARY].desc },
    { id: 'room:barracks', name: '兵营', key: '5', icon: 'barracks', desc: AE.ROOMDEF[ROOM.BARRACKS].desc },
    { id: 'room:fungus', name: '菌圃', key: '6', icon: 'fungus', desc: AE.ROOMDEF[ROOM.FUNGUS].desc, lock: () => !G.mods.fungus, lockText: '需要进化「菌圃农业」' },
    { id: 'clearRoom', name: '拆除房间', key: '7', icon: 'clearRoom', desc: '把格子恢复为普通隧道。' },
    { id: 'forage', name: '觅食旗', key: 'F', icon: 'forage', desc: '觅食蚁优先采集旗帜附近的食物。右键移除。' },
    { id: 'rally', name: '集结旗', key: 'R', icon: 'rally', desc: '兵蚁前往集结点并攻击附近敌人——用来狩猎或进攻红蚁巢。右键移除。' },
  ];
  const TASK = { forage: '外出觅食', haul: '搬运食物', dig: '挖掘', dump: '运送土粒', nurse: '哺育幼虫', idle: '休息', fight: '战斗！', hunt: '迎击敌人', rally: '前往集结点', guard: '驻守' };
  const ROLE = { forage: { name: '觅食', icon: 'food' }, dig: { name: '挖掘', icon: 'dig' }, nurse: { name: '哺育', icon: 'nursery' } };

  const UI = AE.UI = G.ui = {
    overUI: false, feedItems: [], t: 0,
    init() {
      hydrateIcons();
      $('#ver').textContent = AE.VERSION;
      // 工具栏
      const tb = $('#toolbar');
      tb.innerHTML = TOOLS.map((t) => `<button class="tool" data-tool="${t.id}">${icon(t.icon)}<span class="k">${t.key}</span><span class="lk">${icon('lock')}</span></button>`).join('')
        + `<div class="brush" data-tip="笔刷大小（[ / ]）">${[1, 2, 3, 4].map((b) => `<button data-brush="${b}">${b}</button>`).join('')}</div>`;
      tb.querySelectorAll('.tool').forEach((b) => {
        const t = TOOLS.find((x) => x.id === b.dataset.tool);
        b.addEventListener('click', () => UI.setTool(t.id));
        b.dataset.tipHtml = `<b>${t.name}</b> <kbd>${t.key}</kbd><br>${t.desc}`;
      });
      tb.querySelectorAll('[data-brush]').forEach((b) => b.addEventListener('click', () => UI.setBrush(+b.dataset.brush)));
      // 速度
      $$('.speed [data-speed]').forEach((b) => b.addEventListener('click', () => UI.setSpeed(+b.dataset.speed)));
      $('#btn-menu').addEventListener('click', () => UI.togglePause());
      // 繁育
      $$('.breed-btn').forEach((b) => b.addEventListener('click', () => { G.colony.enqueue(b.dataset.caste); UI.refreshQueen(); }));
      $('#auto-breed').addEventListener('change', (e) => { G.colony.auto = e.target.checked; });
      // 职责
      $('#roles').innerHTML = Object.keys(ROLE).map((r) => `
        <div class="role" data-role="${r}">
          ${icon(ROLE[r].icon)}<span class="rn">${ROLE[r].name}</span>
          <button class="rm">−</button><div class="rbar"><div></div></div><button class="rp">+</button><em>0</em>
        </div>`).join('');
      $$('.role').forEach((el) => {
        const r = el.dataset.role;
        el.querySelector('.rm').addEventListener('click', () => { G.colony.roles[r] = Math.max(0, G.colony.roles[r] - 1); G.colony.assignRoles(); AE.Audio.click(); });
        el.querySelector('.rp').addEventListener('click', () => { G.colony.roles[r] = Math.min(10, G.colony.roles[r] + 1); G.colony.assignRoles(); AE.Audio.click(); });
      });
      // 小地图
      const mm = $('#minimap');
      this.mm = mm; this.mmCtx = mm.getContext('2d');
      const mmJump = (e) => {
        const r = mm.getBoundingClientRect();
        G.cam.x = (e.clientX - r.left) / r.width * G.world.pw;
        G.cam.y = (e.clientY - r.top) / r.height * G.world.ph;
      };
      mm.addEventListener('mousedown', (e) => { mmJump(e); this.mmDrag = true; });
      window.addEventListener('mousemove', (e) => { if (this.mmDrag) mmJump(e); });
      window.addEventListener('mouseup', () => { this.mmDrag = false; });
      // 悬停判定 & 提示
      const tip = $('#tooltip');
      window.addEventListener('mousemove', (e) => {
        this.overUI = e.target !== G.canvas;
        const el = e.target.closest ? e.target.closest('[data-tip],[data-tip-html]') : null;
        if (el) {
          tip.innerHTML = el.dataset.tipHtml || el.dataset.tip;
          tip.classList.remove('hidden');
          this.tipEl = true;
        } else if (this.tipEl) { tip.classList.add('hidden'); this.tipEl = false; }
        this.mx = e.clientX; this.my = e.clientY;
        if (!tip.classList.contains('hidden')) this.placeTip();
      });
      document.addEventListener('mouseover', (e) => { if (e.target.closest && e.target.closest('button')) AE.Audio.hover(); });
      window.addEventListener('pointerdown', () => AE.Audio.unlock(), { once: false });
      // 主菜单
      $('#m-new').addEventListener('click', () => this.showNewGame());
      $('#m-continue').addEventListener('click', () => this.continueGame());
      $('#m-help').addEventListener('click', () => this.showHelp());
      $('#m-settings').addEventListener('click', () => this.showSettings());
      $('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal' && this.modalClosable) this.closeModal(); });
      this.refreshMenu();
    },
    placeTip() {
      const tip = $('#tooltip');
      const r = tip.getBoundingClientRect();
      let x = this.mx + 16, y = this.my + 18;
      if (x + r.width > innerWidth - 8) x = this.mx - r.width - 12;
      if (y + r.height > innerHeight - 8) y = this.my - r.height - 12;
      tip.style.left = x + 'px'; tip.style.top = y + 'px';
    },

    /* ---------------- 主菜单 / 流程 ---------------- */
    refreshMenu() {
      const meta = AE.Save.meta();
      $('#m-continue').classList.toggle('hidden', !meta);
      if (meta) $('#m-continue-meta').textContent = `第 ${meta.day} 天 · ${AE.DIFFICULTY[meta.diff] ? AE.DIFFICULTY[meta.diff].name : ''} · ${meta.ants} 只蚂蚁`;
    },
    showMenu() {
      G.state = 'menu'; G.paused = false;
      this.closeModal();
      $('#hud').classList.add('hidden');
      $('#menu').classList.remove('hidden');
      this.refreshMenu();
      G.newGame({ diff: 'normal' });
      G.menuT = 0;
    },
    startPlay() {
      $('#menu').classList.add('hidden');
      $('#hud').classList.remove('hidden');
      this.closeModal();
      G.state = 'play'; G.paused = false; G.speed = 1;
      this.feedItems = []; $('#feed').innerHTML = '';
      $('#auto-breed').checked = G.colony.auto;
      this.setTool('select'); this.setBrush(G.brush || 1); this.setSpeed(1);
      this.refreshObjective();
      AE.Audio.unlock();
    },
    continueGame() {
      AE.Audio.unlock();
      if (!AE.Save.load(G)) { this.notify('存档读取失败。', 'danger'); return; }
      this.startPlay();
      this.banner(`第 ${G.day} 天`, '欢迎回来，帝国仍在运转。');
    },
    beginNew(diff, seed) {
      AE.Audio.unlock();
      G.newGame({ diff, seed });
      this.startPlay();
      this.banner('第 1 天 · 春', '蚁后已在新巢安顿。扩张隧道、储备食物，带领帝国熬过四季！');
      setTimeout(() => this.notify('提示：按住鼠标中键或右键拖动平移视角，滚轮缩放。WASD 也可以移动镜头。', 'info'), 2500);
    },

    /* ---------------- 工具 / 速度 ---------------- */
    setTool(id) {
      const t = TOOLS.find((x) => x.id === id);
      if (t && t.lock && t.lock()) { this.notify(t.lockText, 'warn'); AE.Audio.error(); return; }
      G.tool = id;
      $$('#toolbar .tool').forEach((b) => b.classList.toggle('on', b.dataset.tool === id));
      G.canvas.style.cursor = id === 'select' ? 'default' : 'crosshair';
    },
    setBrush(b) { G.brush = b; $$('#toolbar [data-brush]').forEach((el) => el.classList.toggle('on', +el.dataset.brush === b)); },
    setSpeed(s) {
      if (G.state !== 'play') return;
      if (s === 0) G.paused = true; else { G.paused = false; G.speed = s; }
      $$('.speed [data-speed]').forEach((b) => b.classList.toggle('on', G.paused ? +b.dataset.speed === 0 : +b.dataset.speed === G.speed));
    },
    jumpHome() { if (G.queen) { G.cam.x = G.queen.x; G.cam.y = G.queen.y - 40; } },
    togglePause() {
      if (G.state === 'draft' || G.ended) return;
      if (!$('#modal').classList.contains('hidden')) { this.closeModal(); return; }
      this.showPause();
    },

    /* ---------------- 通知与横幅 ---------------- */
    notify(text, type = 'info', tile) {
      if (G.state === 'menu') return;
      const feed = $('#feed');
      const el = document.createElement('div');
      el.className = 'note ' + type;
      el.innerHTML = `<span>${text}</span>`;
      if (tile != null && tile >= 0) {
        el.classList.add('jump');
        el.title = '点击查看位置';
        el.addEventListener('click', () => { G.cam.x = G.world.cx(tile); G.cam.y = G.world.cy(tile); });
      }
      feed.prepend(el);
      requestAnimationFrame(() => el.classList.add('in'));
      const life = type === 'danger' ? 14000 : 9000;
      setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 500); }, life);
      while (feed.children.length > 6) feed.lastChild.remove();
    },
    banner(title, sub) {
      if (G.state === 'menu') return;
      const b = $('#banner');
      b.querySelector('.b-title').textContent = title;
      b.querySelector('.b-sub').textContent = sub || '';
      b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
      clearTimeout(this.bannerT);
      this.bannerT = setTimeout(() => b.classList.remove('show'), 4200);
    },

    /* ---------------- 目标 ---------------- */
    refreshObjective() {
      const o = AE.OBJECTIVES[G.objIdx];
      $('#obj-count').textContent = `${Math.min(G.objIdx + 1, AE.OBJECTIVES.length)}/${AE.OBJECTIVES.length}`;
      if (!o) { $('#obj-text').textContent = '所有目标达成！守护帝国，或征服红蚁。'; $('#obj-bar').style.width = '100%'; $('#obj-hint').textContent = ''; return; }
      const p = Math.min(o.goal, o.prog(G));
      $('#obj-text').textContent = `${o.text}（${p}/${o.goal}）`;
      $('#obj-bar').style.width = (p / o.goal * 100) + '%';
      const rw = [o.reward.amber ? `+${o.reward.amber} 琥珀` : '', o.reward.food ? `+${o.reward.food} 食物` : ''].filter(Boolean).join(' ');
      $('#obj-hint').innerHTML = (AE.settings.tutorial ? o.hint : '') + (rw ? `<em>奖励：${rw}</em>` : '');
    },
    checkObjectives() {
      this.objT = (this.objT || 0) - G.dt;
      if (this.objT > 0) return;
      this.objT = 0.5;
      const o = AE.OBJECTIVES[G.objIdx];
      if (!o) return;
      if (o.prog(G) >= o.goal) {
        if (o.reward.amber) G.colony.amber += o.reward.amber;
        if (o.reward.food) G.colony.addFood(o.reward.food);
        AE.Audio.objective();
        this.notify(`目标达成：${o.text}`, 'good');
        G.objIdx++;
      }
      this.refreshObjective();
    },

    /* ---------------- 蚁后面板 ---------------- */
    refreshQueen() {
      const c = G.colony;
      $$('.breed-btn').forEach((b) => {
        const caste = b.dataset.caste, cost = c.cost(caste), ok = c.canQueue(caste);
        b.querySelector('em').innerHTML = `${cost.food}${icon('food', 'sm')}${cost.amber ? ` ${cost.amber}${icon('amber', 'sm')}` : ''}`;
        b.classList.toggle('locked', caste === 'major' && !G.mods.majors);
        b.classList.toggle('dim', !ok.ok);
        b.dataset.tipHtml = `<b>产${AE.UNIT_STATS[caste].label}</b><br>${caste === 'worker' ? '觅食、挖掘、哺育——帝国的基石。' : caste === 'soldier' ? '巨颚战士，自动迎击入侵者。' : '移动堡垒：极高生命与攻击，还能凿穿岩石。'}<br>花费 ${cost.food} 食物${cost.amber ? ` + ${cost.amber} 琥珀` : ''}；需幼虫喂食 ${Math.ceil(AE.UNIT_STATS[caste].feeds * G.mods.feedMul)} 次${ok.ok ? '' : `<br><span class="bad">${ok.why}</span>`}`;
      });
      const q = $('#queue');
      const html = c.queue.map((k, n) => `<button class="qchip" data-n="${n}" data-tip="点击移出队列">${icon(k === 'worker' ? 'worker' : k === 'soldier' ? 'soldier' : 'major')}</button>`).join('') || '<span class="qempty">产卵队列为空</span>';
      if (q.innerHTML !== html) {
        q.innerHTML = html;
        q.querySelectorAll('.qchip').forEach((b) => b.addEventListener('click', () => { c.queue.splice(+b.dataset.n, 1); this.refreshQueen(); AE.Audio.click(); }));
      }
      const workers = G.ants.filter((a) => a.caste === 'worker');
      const tot = Math.max(1, c.roles.forage + c.roles.dig + c.roles.nurse);
      for (const r of Object.keys(ROLE)) {
        const el = document.querySelector(`.role[data-role="${r}"]`);
        el.querySelector('.rbar div').style.width = (c.roles[r] / tot * 100) + '%';
        el.querySelector('em').textContent = workers.filter((a) => a.role === r).length;
      }
      $('#queen-hp').style.width = (G.queen ? U.clamp(G.queen.hp / G.queen.maxHp, 0, 1) * 100 : 0) + '%';
    },

    /* ---------------- 每帧刷新（节流） ---------------- */
    update(dt) {
      if (G.state === 'menu' || !G.world) return;
      this.t -= dt;
      if (this.t > 0) return;
      this.t = 0.12;
      const c = G.colony;
      const setRes = (id, v, sub) => { const el = $(id); el.querySelector('b').textContent = v; if (sub != null) el.querySelector('small').textContent = sub; };
      setRes('#r-food', Math.floor(c.food), '/' + c.cap());
      $('#r-food').classList.toggle('warn', c.food < (G.lastUpkeepEst || 0));
      setRes('#r-amber', c.amber);
      const nw = G.ants.filter((a) => a.caste === 'worker').length;
      setRes('#r-workers', nw);
      setRes('#r-soldiers', c.soldierLoad(), '/' + c.soldierCap());
      const hungry = G.counts.hungry;
      setRes('#r-brood', G.brood.length, hungry ? ` 饥饿${hungry}` : '');
      const est = G.lastUpkeepEst = c.estUpkeep(1);
      setRes('#r-upkeep', est);
      $('#r-upkeep').classList.toggle('warn', est > c.food);
      // 时钟
      const env = G.env;
      $('#c-day').textContent = `第 ${G.day} 天`;
      const phase = env.tod < 0.05 ? '黎明' : env.tod < 0.6 ? '白昼' : env.tod < 0.72 ? '黄昏' : '夜晚';
      $('#c-season').textContent = `${AE.SEASON_NAME[env.season]}季 · ${phase}`;
      const wIcon = env.rain > 0.05 ? 'rain' : env.season === 'winter' ? 'snow' : env.daylight > 0.5 ? 'sun' : 'moon';
      if (this.wIcon !== wIcon) { $('#c-weather').innerHTML = icon(wIcon); this.wIcon = wIcon; }
      this.drawDial();
      this.refreshQueen();
      // 工具锁
      $$('#toolbar .tool').forEach((b) => { const t = TOOLS.find((x) => x.id === b.dataset.tool); b.classList.toggle('locked', !!(t.lock && t.lock())); });
      this.drawMinimap();
      this.hoverTip();
      if (this.inspected) this.refreshInspect();
    },
    drawDial() {
      const cv = $('#dial'), x = cv.getContext('2d'), S = 88, r = 38;
      x.clearRect(0, 0, S, S);
      // 一年 16 天的季节环
      const cols = { spring: '#7cc04a', summer: '#f2c230', autumn: '#e0703a', winter: '#bcd4e6' };
      ['spring', 'summer', 'autumn', 'winter'].forEach((s, k) => {
        x.strokeStyle = cols[s]; x.globalAlpha = 0.85; x.lineWidth = 5;
        x.beginPath(); x.arc(S / 2, S / 2, r, -Math.PI / 2 + k * Math.PI / 2 + 0.04, -Math.PI / 2 + (k + 1) * Math.PI / 2 - 0.04); x.stroke();
      });
      x.globalAlpha = 1;
      const yp = ((G.day - 1) % 16 + G.env.tod) / 16;
      const a = -Math.PI / 2 + yp * Math.PI * 2;
      x.fillStyle = '#fff'; x.beginPath(); x.arc(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, 4.5, 0, Math.PI * 2); x.fill();
      // 昼夜盘
      const g = x.createLinearGradient(0, 12, 0, S - 12);
      g.addColorStop(0, AE.mixColor('#1a2040', '#7fc4ff', G.env.daylight)); g.addColorStop(1, AE.mixColor('#0a0c18', '#cfeaff', G.env.daylight));
      x.fillStyle = g; x.beginPath(); x.arc(S / 2, S / 2, r - 7, 0, Math.PI * 2); x.fill();
      const da = G.env.tod * Math.PI * 2 + Math.PI / 2;
      const sx = S / 2 + Math.cos(da) * (r - 16), sy = S / 2 + Math.sin(da) * (r - 16);
      x.fillStyle = G.env.daylight > 0.4 ? '#ffe680' : '#e6ecff';
      x.beginPath(); x.arc(sx, sy, 6, 0, Math.PI * 2); x.fill();
    },

    /* ---------------- 小地图 ---------------- */
    drawMinimap() {
      const w = G.world, mm = this.mm, x = this.mmCtx;
      if (mm.width !== w.W) { mm.width = w.W; mm.height = w.H; this.mmImg = x.createImageData(w.W, w.H); this.mmT = 0; }
      this.mmT = (this.mmT || 0) - 1;
      if (this.mmT <= 0) {
        this.mmT = 4;
        const d = this.mmImg.data;
        const ROOMC = [null, [231, 181, 74], [242, 163, 184], [232, 194, 90], [217, 100, 74], [127, 224, 200], [194, 58, 42]];
        for (let i = 0; i < w.N; i++) {
          const o = i * 4, t = w.tiles[i], ty = (i / w.W) | 0;
          let c;
          if (t === AE.TL.AIR) c = [60, 90, 120];
          else if (!w.fog[i]) c = [22, 15, 10];
          else if (!AE.SOLID[t]) c = w.room[i] ? ROOMC[w.room[i]] : [150, 110, 70];
          else if (t === AE.TL.ROCK) c = [80, 78, 74];
          else if (t === AE.TL.AMBER) c = [240, 160, 40];
          else if (t === AE.TL.BEDROCK) c = [30, 28, 26];
          else c = [70 - ty * 0.2, 46 - ty * 0.15, 30];
          if (w.water[i] > 0.3) c = [70, 130, 210];
          d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
        }
      }
      x.putImageData(this.mmImg, 0, 0);
      x.fillStyle = '#ffe9a8';
      for (const a of G.ants) x.fillRect(a.x / T - 0.5, a.y / T - 0.5, 1, 1);
      x.fillStyle = '#ff4a3a';
      for (const e of G.enemies) if (e.cur >= 0 && w.fog[e.cur]) x.fillRect(e.x / T - 1, e.y / T - 1, 2, 2);
      if (G.queen) { x.fillStyle = '#fff'; x.fillRect(G.queen.x / T - 1.5, G.queen.y / T - 1.5, 3, 3); }
      const v = G.cam.view(G.vw, G.vh);
      x.strokeStyle = 'rgba(255,255,255,0.85)'; x.lineWidth = 1;
      x.strokeRect(v.x0 / T, v.y0 / T, (v.x1 - v.x0) / T, (v.y1 - v.y0) / T);
    },

    /* ---------------- 悬停 / 查看 ---------------- */
    entityAt(px, py) {
      let best = null, bd = 14;
      const all = [...G.enemies.filter((e) => e.cur < 0 || G.world.fog[e.cur]), ...G.ants, G.queen].filter(Boolean);
      for (const e of all) { const d = U.dist(px, py, e.x, e.y) - e.r * 0.6; if (d < bd) { bd = d; best = e; } }
      return best;
    },
    describe(e) {
      if (!e) return '';
      const hp = `<div class="hpbar"><div style="width:${U.clamp(e.hp / e.maxHp, 0, 1) * 100}%"></div></div>`;
      if (e === G.queen) return `<b>蚁后</b>${hp}帝国的心脏。她阵亡则游戏结束。<br>生命 ${Math.ceil(e.hp)}/${Math.ceil(e.maxHp)}`;
      if (e.team === 'player') return `<b>${AE.UNIT_STATS[e.caste].label}</b>${e.caste === 'worker' ? ` · ${ROLE[e.role].name}` : ''}${hp}当前：${TASK[e.task] || '—'}<br>生命 ${Math.ceil(e.hp)}/${Math.ceil(e.maxHp)} · 攻击 ${(e.atk * G.mods.atkMul).toFixed(0)}`;
      const s = AE.ENEMY_STATS[e.kind];
      return `<b class="bad">${e.name}</b>${hp}生命 ${Math.ceil(e.hp)}/${Math.ceil(e.maxHp)} · 攻击 ${e.atk.toFixed(0)}${e.kind === 'beetle' && !e.hostile ? '<br>中立猎物：被攻击后才会反击' : ''}${s.food ? `<br>击杀掉落 ${s.food} 食物` : ''}`;
    },
    hoverTip() {
      const tip = $('#tooltip');
      if (this.tipEl || this.overUI || G.state !== 'play' || !AE.Input.mouse.inside) { if (!this.tipEl) tip.classList.add('hidden'); return; }
      const p = G.hoverPos, i = G.hoverTile, w = G.world;
      if (!p || i == null || i < 0) { tip.classList.add('hidden'); return; }
      const e = this.entityAt(p.x, p.y);
      let html = '';
      if (e) html = this.describe(e);
      else {
        const f = G.foods.find((f) => U.dist(f.x, f.y, p.x, p.y) < 10 && w.fog[f.i]);
        if (f) html = `<b>${AE.FOOD[f.type].name}</b><br>剩余 ${f.units} 份食物`;
        else if (w.fog[i] && w.underground(i)) {
          const t = AE.TDEF[w.tiles[i]];
          const room = w.room[i] ? AE.ROOMDEF[w.room[i]] : null;
          if (room) html = `<b style="color:${room.color}">${room.name}</b>${w.solid(i) ? '（待挖掘）' : ''}<br>${room.desc}`;
          else if (w.solid(i)) html = `<b>${t.name}</b><br>${w.tiles[i] === AE.TL.BEDROCK ? '无法挖掘' : w.tiles[i] === AE.TL.ROCK ? (G.mods.majors ? '只有大型兵蚁能凿开' : '坚不可摧（需要大型兵蚁）') : `挖掘难度 ${t.hard.toFixed(1)}`}${w.desig[i] ? `<br>已规划挖掘 ${Math.round(w.digP[i] * 100)}%` : ''}`;
          if (w.water[i] > 0.2) html += `<br><span class="bad">积水 ${Math.round(Math.min(1, w.water[i]) * 100)}%</span>`;
        } else if (!w.fog[i]) html = '<b>未探明</b><br>挖掘或派蚂蚁靠近以探索';
      }
      if (!html) { tip.classList.add('hidden'); return; }
      tip.innerHTML = html; tip.classList.remove('hidden'); this.placeTip();
    },
    inspect(px, py) {
      const e = this.entityAt(px, py);
      this.inspected = e;
      $('#inspect').classList.toggle('hidden', !e);
      if (e) this.refreshInspect();
    },
    refreshInspect() {
      const e = this.inspected;
      if (!e || e.dead) { $('#inspect').classList.add('hidden'); this.inspected = null; return; }
      $('#inspect').innerHTML = this.describe(e);
    },

    /* ---------------- 弹窗 ---------------- */
    openModal(html, closable = true, cls = '') {
      const m = $('#modal'), c = $('#modal-card');
      c.className = 'modal-card ' + cls;
      c.innerHTML = html;
      hydrateIcons(c);
      m.classList.remove('hidden');
      this.modalClosable = closable;
      return c;
    },
    closeModal() {
      $('#modal').classList.add('hidden');
      if (this.pausedByModal) { this.pausedByModal = false; G.paused = this.prevPaused; this.setSpeed(G.paused ? 0 : G.speed); }
    },
    pauseForModal() {
      if (G.state !== 'play' || this.pausedByModal) return;
      this.pausedByModal = true; this.prevPaused = G.paused; G.paused = true;
    },
    showPause() {
      this.pauseForModal();
      const c = this.openModal(`
        <h2>帝国暂停</h2>
        <div class="stack">
          <button class="mbtn primary" data-a="resume">继续</button>
          <button class="mbtn" data-a="save">${icon('save')} 保存游戏</button>
          <button class="mbtn" data-a="settings">${icon('gear')} 设置</button>
          <button class="mbtn" data-a="help">玩法指南</button>
          <button class="mbtn" data-a="menu">保存并返回主菜单</button>
        </div>
        <div class="evo-log">${G.cardLog.length ? '已获得进化：' + G.cardLog.map((id) => AE.CARDS.find((c) => c.id === id).name).join('、') : '尚未获得进化'}</div>`);
      c.querySelector('[data-a=resume]').onclick = () => this.closeModal();
      c.querySelector('[data-a=save]').onclick = () => { AE.Save.save(G); this.closeModal(); };
      c.querySelector('[data-a=settings]').onclick = () => this.showSettings(true);
      c.querySelector('[data-a=help]').onclick = () => this.showHelp(true);
      c.querySelector('[data-a=menu]').onclick = () => { AE.Save.save(G, true); this.pausedByModal = false; this.showMenu(); };
    },
    showSettings(fromPause) {
      const s = AE.settings;
      const c = this.openModal(`
        <h2>设置</h2>
        <div class="settings">
          ${['master', 'music', 'sfx'].map((k) => `<label><span>${{ master: '主音量', music: '音乐', sfx: '音效' }[k]}</span><input type="range" min="0" max="1" step="0.05" value="${s[k]}" data-k="${k}"></label>`).join('')}
          <label class="chk"><input type="checkbox" data-c="shake" ${s.shake ? 'checked' : ''}><span>镜头震动</span></label>
          <label class="chk"><input type="checkbox" data-c="edgePan" ${s.edgePan ? 'checked' : ''}><span>鼠标贴边平移镜头</span></label>
          <label class="chk"><input type="checkbox" data-c="tutorial" ${s.tutorial ? 'checked' : ''}><span>显示目标提示</span></label>
        </div>
        <div class="row"><button class="mbtn primary" data-a="ok">完成</button></div>`);
      c.querySelectorAll('input[type=range]').forEach((el) => el.addEventListener('input', () => { s[el.dataset.k] = +el.value; AE.Audio.setVolume(el.dataset.k, +el.value); AE.saveSettings(); }));
      c.querySelectorAll('input[data-c]').forEach((el) => el.addEventListener('change', () => { s[el.dataset.c] = el.checked; AE.saveSettings(); if (G.state === 'play') this.refreshObjective(); }));
      c.querySelector('[data-a=ok]').onclick = () => (fromPause ? this.showPause() : this.closeModal());
    },
    showHelp(fromPause) {
      const c = this.openModal(`
        <h2>玩法指南</h2>
        <div class="help">
          <section><h3>目标</h3><p>你是蚁群的集体意志。挖掘巢穴、繁育后代、储备食物，带领帝国熬过 <b>春夏秋冬</b>，在第 17 天（第二年春天）迎来胜利——或者组建大军，<b>击杀东方的红蚁女王</b>。蚁后阵亡即失败。</p></section>
          <section><h3>经济循环</h3><p>觅食蚁把地表的种子、浆果、昆虫残骸运回<b>粮仓</b>；蚁后消耗食物产卵到<b>育婴室</b>；保姆蚁从粮仓取食喂养幼虫；幼虫化蛹后孵出新蚂蚁。每天黎明，整个蚁群按规模消耗食物——食物不够就会饿死。</p></section>
          <section><h3>建造</h3><p>用<b>挖掘</b>工具规划隧道，再把<b>房间</b>涂在隧道上：粮仓决定储量，育婴室决定同时培育的幼体数，兵营决定兵力上限。挖到<b>琥珀矿</b>获得琥珀，挖到<b>种子窖</b>获得食物。岩石只有大型兵蚁能凿开。</p></section>
          <section><h3>威胁</h3><p><b>红蚁突袭</b>：从第 3 天起的夜晚来袭，规模逐日增加。<b>狼蛛</b>夜间在地表猎杀觅食蚁。<b>白蚁</b>会从地下掘进。<b>巨型蜈蚣</b>在秋末出现。<b>雨水</b>从洞口灌入低处巢室——多开洞口会让防守与防洪都更难！</p></section>
          <section><h3>进化</h3><p>每天黎明从三张<b>进化卡</b>中选择一张：攻击、防御、经济、功能。琥珀可以重抽。好的组合是通关的关键。</p></section>
          <section><h3>操作</h3><table>
            <tr><td><kbd>WASD</kbd> / 中键或右键拖动</td><td>移动镜头</td></tr>
            <tr><td>滚轮</td><td>缩放</td></tr>
            <tr><td><kbd>1</kbd>–<kbd>7</kbd> <kbd>F</kbd> <kbd>R</kbd> <kbd>Q</kbd></td><td>切换工具</td></tr>
            <tr><td><kbd>[</kbd> <kbd>]</kbd></td><td>笔刷大小</td></tr>
            <tr><td><kbd>空格</kbd> / <kbd>+</kbd> <kbd>-</kbd></td><td>暂停 / 变速</td></tr>
            <tr><td><kbd>H</kbd></td><td>镜头回到蚁后</td></tr>
            <tr><td><kbd>Esc</kbd></td><td>取消工具 / 菜单</td></tr>
          </table></section>
        </div>
        <div class="row"><button class="mbtn primary" data-a="ok">明白了</button></div>`, true, 'wide');
      c.querySelector('[data-a=ok]').onclick = () => (fromPause ? this.showPause() : this.closeModal());
    },
    showNewGame() {
      let diff = 'normal';
      const c = this.openModal(`
        <h2>建立新的帝国</h2>
        <div class="diffs">${Object.values(AE.DIFFICULTY).map((d) => `<button class="diff ${d.key === 'normal' ? 'on' : ''}" data-d="${d.key}"><b>${d.name}</b><span>${d.desc}</span></button>`).join('')}</div>
        <label class="seed"><span>地图种子</span><input id="seed-in" placeholder="留空随机" maxlength="10" inputmode="numeric"></label>
        ${AE.Save.has() ? '<p class="warnline">开始新游戏会覆盖现有存档。</p>' : ''}
        <div class="row"><button class="mbtn" data-a="back">返回</button><button class="mbtn primary" data-a="go">开始</button></div>`);
      c.querySelectorAll('.diff').forEach((b) => b.addEventListener('click', () => { diff = b.dataset.d; c.querySelectorAll('.diff').forEach((x) => x.classList.toggle('on', x === b)); AE.Audio.click(); }));
      c.querySelector('[data-a=back]').onclick = () => this.closeModal();
      c.querySelector('[data-a=go]').onclick = () => {
        const v = c.querySelector('#seed-in').value.trim();
        const seed = v ? (parseInt(v, 10) || [...v].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)) : undefined;
        AE.Save.clear();
        this.beginNew(diff, seed);
      };
    },

    /* ---------------- 黎明进化 ---------------- */
    openDraft() {
      if (G.state !== 'play') return;
      G.state = 'draft';
      this.draft = AE.drawCards(G, 3);
      this.renderDraft();
      AE.Audio.card();
    },
    renderDraft() {
      const c = this.openModal(`
        <h2>黎明 · 进化</h2>
        <p class="sub">第 ${G.day} 天的曙光唤醒了蚁群的本能。选择一项进化：</p>
        <div class="cards">${this.draft.map((cd, k) => {
          const r = AE.RARITY[cd.rarity], n = G.cards[cd.id] || 0;
          return `<button class="card r-${cd.rarity} t-${cd.tag}" data-k="${k}" style="--rc:${r.col}">
            <div class="c-rar">${r.name}</div>
            <div class="c-art">${icon(cd.tag)}</div>
            <div class="c-name">${cd.name}${cd.max > 1 && cd.max < 99 ? ` <small>${n + 1}/${cd.max}</small>` : ''}</div>
            <div class="c-desc">${cd.desc}</div>
            <div class="c-key">${k + 1}</div>
          </button>`;
        }).join('')}</div>
        <div class="row"><button class="mbtn" data-a="reroll" ${G.colony.amber < 1 ? 'disabled' : ''}>${icon('amber')} 重抽（1 琥珀，现有 ${G.colony.amber}）</button></div>`, false, 'draft');
      c.querySelectorAll('.card').forEach((b) => b.addEventListener('click', () => this.pickCard(+b.dataset.k)));
      c.querySelector('[data-a=reroll]').onclick = () => {
        if (G.colony.amber < 1) return;
        G.colony.amber--; this.draft = AE.drawCards(G, 3); AE.Audio.card(); this.renderDraft();
      };
      this.draftKeys = (e) => { const k = { Digit1: 0, Digit2: 1, Digit3: 2 }[e.code]; if (k != null && this.draft[k]) this.pickCard(k); };
      window.addEventListener('keydown', this.draftKeys);
    },
    pickCard(k) {
      const cd = this.draft[k];
      if (!cd) return;
      window.removeEventListener('keydown', this.draftKeys);
      G.cards[cd.id] = (G.cards[cd.id] || 0) + 1;
      G.cardLog.push(cd.id);
      cd.apply(G);
      AE.Audio.objective();
      this.draft = null;
      G.state = 'play';
      $('#modal').classList.add('hidden');
      this.notify(`获得进化：${cd.name}`, 'good');
      this.refreshQueen();
    },

    /* ---------------- 结算 ---------------- */
    showEnd(kind) {
      const win = kind !== 'queen';
      if (win) AE.Audio.win(); else AE.Audio.lose();
      if (!win) AE.Save.clear();
      const title = { survive: '帝国延续', conquest: '征服者', queen: '蚁后陨落' }[kind];
      const sub = {
        survive: '你的蚁群熬过了整整一年的四季轮回。春天再次降临，新的蚁后即将飞向远方建立新的殖民地。',
        conquest: '红蚁女王倒下了。整片土地的地下，从此只有一个帝国。',
        queen: '蚁后是帝国的心脏。她的逝去让整个巢穴陷入沉寂……',
      }[kind];
      const st = G.stats;
      const score = Math.round(st.gathered * 2 + st.dug + st.hatched * 10 + st.kills * 8 + G.day * 40 + (kind === 'conquest' ? 2000 : kind === 'survive' ? 1200 : 0));
      G.paused = true;
      const c = this.openModal(`
        <div class="end-emblem ${win ? 'win' : 'lose'}">${icon(win ? 'crown' : 'egg')}</div>
        <h2>${title}</h2>
        <p class="sub">${sub}</p>
        <div class="end-stats">
          ${[['存活天数', G.day], ['收集食物', st.gathered], ['挖掘隧道', st.dug], ['孵化后代', st.hatched], ['消灭敌人', st.kills], ['牺牲同胞', st.lost], ['击退突袭', st.raids], ['进化', G.cardLog.length]].map(([a, b]) => `<div><b>${b}</b><span>${a}</span></div>`).join('')}
        </div>
        <div class="score">帝国评分 <b>${score}</b> · ${G.diff.name}</div>
        <div class="row">
          ${kind === 'survive' ? '<button class="mbtn primary" data-a="endless">继续统治（无尽模式）</button>' : ''}
          <button class="mbtn ${kind === 'survive' ? '' : 'primary'}" data-a="new">新的帝国</button>
          <button class="mbtn" data-a="menu">主菜单</button>
        </div>`, false, 'end');
      const endless = c.querySelector('[data-a=endless]');
      if (endless) endless.onclick = () => { G.ended = false; G.paused = false; $('#modal').classList.add('hidden'); this.setSpeed(1); this.notify('无尽模式：威胁会随年份不断升级。', 'info'); };
      c.querySelector('[data-a=new]').onclick = () => { this.closeModal(); this.showMenu(); this.showNewGame(); };
      c.querySelector('[data-a=menu]').onclick = () => { this.closeModal(); this.showMenu(); };
    },
  };
})();
