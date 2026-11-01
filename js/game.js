/* ==========================================================================
   蚂蚁帝国 · game.js
   游戏状态与核心循环：新游戏 / 导航场调度 / 实体管理 / 工具交互 / 渲染编排
   ========================================================================== */
(function () {
  const AE = window.AE, U = AE.U, T = AE.T, TL = AE.TL, ROOM = AE.ROOM;
  const TAU = Math.PI * 2;

  const G = AE.G = {
    state: 'boot', speed: 1, paused: false, tool: 'select', brush: 1,
    ants: [], enemies: [], brood: [], foods: [], aphids: [],
    F: {}, flags: { forage: -1, rally: -1 }, counts: { hungry: 0, nectar: 0 },
    env: { tod: 0.1, daylight: 1, dusk: 0, season: 'spring', rain: 0, time: 0 },
    today: {}, uid: 0, time: 0, clock: 0, day: 1, warnT: {}, desigSet: new Set(),
  };

  /* ----------------------------- 画布 ----------------------------- */
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  G.canvas = canvas;
  let dpr = 1;
  G.vw = 0; G.vh = 0;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    G.vw = window.innerWidth; G.vh = window.innerHeight;
    canvas.width = Math.floor(G.vw * dpr); canvas.height = Math.floor(G.vh * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  /* ----------------------------- 新游戏 ----------------------------- */
  G.newGame = function (opts = {}) {
    const seed = opts.seed != null ? opts.seed >>> 0 : (Math.random() * 1e9) >>> 0;
    G.seed = seed;
    G.diff = AE.DIFFICULTY[opts.diff || 'normal'];
    G.mods = AE.defaultMods();
    G.cards = {}; G.cardLog = [];
    G.stats = { dug: 0, gathered: 0, hatched: 0, kills: 0, lost: 0, raids: 0, rqueenDead: false };
    G.uid = 0; G.time = 0; G.clock = AE.DAY_LEN * 0.06; G.day = 1;
    G.ants = []; G.enemies = []; G.brood = []; G.foods = [];
    G.flags = { forage: -1, rally: -1 };
    G.desigSet = new Set();
    G.raidActive = false; G.wonSurvival = false; G.spiderDeadDay = null; G.ended = false;
    G.objIdx = 0; G.warnT = {}; G.foodT = 2; G.yearScale = 1; G.lastUpkeep = 0;
    G.today = { rain: null };
    const w = G.world = new AE.World(seed);
    w.mounds = new Uint16Array(w.W);
    G.ren = new AE.Renderer(w);
    G.fx = new AE.FX();
    G.cam = G.cam || new AE.Camera();
    G.colony = new AE.Colony(G);
    G.colony.recount();
    G.F = {};
    for (const k of ['queen', 'granary', 'nursery', 'barracks', 'dig', 'rock', 'dump', 'rally', 'food', 'larva', 'enemy']) G.F[k] = new AE.Field(w);
    G.fieldMeta = {};
    w.listeners = [() => { G.terrainChanged = true; }];
    G.terrainChanged = true; G.roomsDirty = true; G.desigDirty = true;

    // 蚁后、初始蚂蚁
    G.queen = new AE.Queen(G, w.queenTile);
    const s = w.surf[w.nestX];
    const spots = [w.idx(36, s + 11), w.idx(40, s + 11), w.idx(35, s + 11), w.idx(41, s + 11), w.idx(37, s + 11), w.idx(48, s + 4), w.idx(24, s + 11), w.idx(39, s + 11)];
    spots.forEach((i, k) => G.addAnt('worker', i));
    G.addAnt('soldier', w.idx(42, s + 11));
    G.addAnt('soldier', w.idx(34, s + 11));
    // 初始幼虫
    G.layEgg(w.idx(22, s + 11), 'worker'); G.brood[0].stage = 'larva';
    G.layEgg(w.idx(24, s + 11), 'worker');
    // 红蚁巢
    G.rqueen = G.spawnEnemy('rqueen', w.rivalTile, {});
    for (let k = 0; k < 5; k++) G.spawnEnemy('guard', w.rivalTile + U.randInt(-4, 4), { home: w.rivalTile });
    // 蚜虫群（地表植物上）
    G.aphids = [];
    for (const x of [w.nestX - 14, w.nestX + 26, w.nestX + 58, w.rivalX - 30]) G.aphids.push({ x: x * T + 8, t: U.rand(2, 10) });
    // 初始地表食物
    for (let k = 0; k < 10; k++) AE.Director.spawnSurfaceFood(G);

    G.cam.x = w.nestX * T; G.cam.y = (s + 4) * T; G.cam.zoom = G.cam.tz = 2.1;
    AE.Director.env(G);
    G.updateFields(true);
  };

  /* ----------------------------- 实体工具 ----------------------------- */
  G.addAnt = function (caste, tile) {
    const w = G.world;
    const i = w.nearestWalkable(tile, 4);
    if (i < 0) return null;
    const a = new AE.Ant(G, w.ax(i), w.ay(i), caste);
    a.cur = i;
    G.ants.push(a);
    return a;
  };
  G.spawnAnt = function (caste) {
    const w = G.world;
    const t = G.colony.rooms.nursery.length ? U.pick(G.colony.rooms.nursery) : (G.queen ? G.queen.cur : w.queenTile);
    const a = G.addAnt(caste, t);
    if (a) G.fx.sparkle(a.x, a.y, '#ffe9a8', 10);
    return a;
  };
  G.spawnEnemy = function (kind, tile, opts) {
    const w = G.world;
    const i = w.nearestWalkable(tile, 5);
    if (i < 0) return null;
    const e = new AE.Enemy(G, w.ax(i), w.ay(i), kind, opts);
    e.cur = i;
    G.enemies.push(e);
    return e;
  };
  G.spawnEnemyAt = function (kind, x) {
    const w = G.world, tx = U.clamp(Math.floor(x / T), 1, w.W - 2);
    const e = new AE.Enemy(G, x, w.surf[tx] * T - 8, kind, {});
    G.enemies.push(e);
    return e;
  };
  G.onEnemyDied = function (e) {
    if (e.kind === 'spider') G.spiderDeadDay = G.day;
    if (e.kind === 'centipede') G.notify('boss_dead', '巨型蜈蚣被击杀！它的残骸足够帝国饱餐数日。', 'good');
    if (e.kind === 'rqueen') { G.stats.rqueenDead = true; G.endGame('conquest'); }
  };
  G.spawnFood = function (i, type, units) {
    if (i < 0) return null;
    const w = G.world;
    const f = { id: ++G.uid, i, x: w.ax(i), y: w.ay(i), type, units, max: units, bob: Math.random() * 6 };
    G.foods.push(f);
    G.foodDirty = true;
    return f;
  };
  G.removeFood = function (f) { const k = G.foods.indexOf(f); if (k >= 0) G.foods.splice(k, 1); G.foodDirty = true; };
  G.foodAt = function (i) {
    const w = G.world, tx = i % w.W, ty = (i / w.W) | 0;
    let best = null;
    for (const f of G.foods) {
      if (f.units <= 0) continue;
      const fx = f.i % w.W, fy = (f.i / w.W) | 0;
      if (Math.abs(fx - tx) <= 1 && Math.abs(fy - ty) <= 1) { best = f; if (f.i === i) break; }
    }
    return best;
  };
  G.layEgg = function (slot, caste) {
    const w = G.world;
    const need = Math.max(1, Math.ceil(AE.UNIT_STATS[caste].feeds * G.mods.feedMul));
    const b = { i: slot, x: w.ax(slot), y: w.ay(slot) + 1, stage: 'egg', caste, t: 0, budget: 0, fed: 0, need, hp: 20, seed: Math.random(), hungry: false };
    G.brood.push(b);
    if (G.queen) { G.queen.layAnim = 1.2; G.fx.sparkle(G.queen.x, G.queen.y, '#fff4d0', 6); }
    G.fx.sparkle(b.x, b.y, '#ffffff', 6);
    if (G.state === 'play') AE.Audio.lay();
    G.larvaDirty = true;
    return b;
  };
  G.hungryLarvaNear = function (i) {
    const w = G.world, x = w.cx(i), y = w.cy(i);
    let best = null, bd = T * 1.6;
    for (const b of G.brood) {
      if (b.stage !== 'larva' || !b.hungry) continue;
      const d = U.dist(x, y, b.x, b.y);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  };
  G.feedLarva = function (b, ant) {
    b.fed++; b.budget += 8 * G.mods.devMul; b.hungry = false;
    G.fx.sparkle(b.x, b.y - 3, '#ffd34a', 5);
    G.larvaDirty = true;
  };
  G.broodNear = function (x, y, r) {
    for (const b of G.brood) if (U.dist(x, y, b.x, b.y) < r) return b;
    return null;
  };
  G.enemyNear = function (x, y, r, hostileOnly) {
    let best = null, bd = Infinity;
    for (const e of G.enemies) {
      if (e.dead || (hostileOnly && !e.hostile)) continue;
      const d = U.dist(x, y, e.x, e.y) - e.r;
      if (d <= r && d < bd) { bd = d; best = e; }
    }
    return best;
  };
  G.playerNear = function (x, y, r) {
    let best = null, bd = Infinity;
    for (const a of G.ants) {
      if (a.dead) continue;
      const d = U.dist(x, y, a.x, a.y) - a.r;
      if (d <= r && d < bd) { bd = d; best = a; }
    }
    if (G.queen && !G.queen.dead) { const d = U.dist(x, y, G.queen.x, G.queen.y) - G.queen.r; if (d <= r && d < bd) best = G.queen; }
    return best;
  };
  G.onScreen = function (x, y) {
    const v = G.cam.view(G.vw, G.vh, 40);
    return x > v.x0 && x < v.x1 && y > v.y0 && y < v.y1;
  };

  /* ----------------------------- 挖掘 / 房间 ----------------------------- */
  G.adjacentDesig = function (i, rock) {
    const w = G.world, tx = i % w.W, ty = (i / w.W) | 0;
    let best = -1, bp = -1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = tx + dx, y = ty + dy;
      if (!w.inb(x, y)) continue;
      const j = y * w.W + x;
      if (!w.desig[j] || !w.solid(j)) continue;
      if ((w.tiles[j] === TL.ROCK) !== rock) continue;
      if (w.digP[j] > bp) { bp = w.digP[j]; best = j; }
    }
    return best;
  };
  G.digTile = function (t, by) {
    const w = G.world;
    const old = w.dig(t);
    G.desigSet.delete(t); G.desigDirty = true;
    G.stats.dug++;
    const x = w.cx(t), y = w.cy(t);
    G.fx.dust(x, y, 10);
    if (G.onScreen(x, y)) AE.Audio.dug();
    if (old === TL.AMBER) {
      const n = 1 + G.mods.amberBonus;
      G.colony.amber += n;
      G.fx.text(x, y - 6, `+${n} 琥珀`, '#ffb02e', true); G.fx.sparkle(x, y, '#ffb02e', 14);
      AE.Audio.objective();
    } else if (old === TL.CACHE) {
      G.spawnFood(w.nearestWalkable(t, 2), 'seed', 3);
      G.fx.text(x, y - 6, '种子窖！', '#ffe08a');
    }
    if (w.room[t]) G.roomsDirty = true;
  };
  G.dumpDirt = function (i) {
    const w = G.world;
    if (i < 0) return;
    const tx = i % w.W;
    if (!w.underground(i)) { w.mounds[tx] = Math.min(60, w.mounds[tx] + 1); G.fx.dust(w.cx(i), w.cy(i) + 4, 3); }
  };
  G.designate = function (i, on) {
    const w = G.world;
    if (on) {
      if (!w.canDesignate(i, G.mods.majors)) return false;
      if (w.desig[i]) return false;
      w.desig[i] = 1; G.desigSet.add(i);
    } else {
      if (!w.desig[i]) return false;
      w.desig[i] = 0; w.digP[i] = 0; G.desigSet.delete(i);
    }
    G.desigDirty = true;
    return true;
  };
  G.setRoom = function (i, type) {
    const w = G.world;
    if (!w.underground(i) || i % w.W === 0) return false;
    const cur = w.room[i];
    if (cur === ROOM.QUEEN || cur === ROOM.RIVAL) return false;
    if (w.tiles[i] === TL.BEDROCK || (w.tiles[i] === TL.ROCK && !G.mods.majors)) return false;
    if (Math.floor(i / w.W) === w.surf[i % w.W]) return false; // 地表那一层不行
    if (cur === type) return false;
    w.room[i] = type;
    if (type && w.solid(i)) G.designate(i, true);
    G.roomsDirty = true;
    return true;
  };

  /* ----------------------------- 导航场调度 ----------------------------- */
  function walkSources(list) { const w = G.world, out = []; for (const i of list) if (w.walk[i]) out.push(i); return out; }
  function digSources(rock) {
    const w = G.world, out = [];
    for (const d of G.desigSet) {
      if (!w.solid(d) || (w.tiles[d] === TL.ROCK) !== rock) continue;
      const tx = d % w.W, ty = (d / w.W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const x = tx + dx, y = ty + dy;
        if (!w.inb(x, y)) continue;
        const j = y * w.W + x;
        if (w.walk[j]) out.push(j);
      }
    }
    return out;
  }
  function dumpSources() {
    const w = G.world, out = [];
    for (let tx = 1; tx < w.W - 1; tx++) {
      if (w.solid(w.idx(tx, w.surf[tx]))) continue; // 不是洞口
      for (let dx = -4; dx <= 4; dx++) {
        if (Math.abs(dx) < 2) continue;
        const x = tx + dx; if (x < 1 || x >= w.W - 1) continue;
        const j = w.idx(x, w.surf[x] - 1);
        if (w.walk[j]) out.push(j);
      }
    }
    return out;
  }
  const FIELD_SRC = {
    queen: () => [G.queen && !G.queen.dead ? G.queen.cur : G.world.queenTile],
    granary: () => walkSources(G.colony.rooms.granary),
    nursery: () => walkSources(G.colony.rooms.nursery),
    barracks: () => walkSources(G.colony.rooms.barracks),
    dig: () => digSources(false),
    rock: () => digSources(true),
    dump: dumpSources,
    rally: () => (G.flags.rally >= 0 ? [G.world.nearestWalkable(G.flags.rally, 3)] : []),
    food: () => {
      const w = G.world, fl = G.flags.forage, out = [];
      for (const f of G.foods) {
        if (f.units <= 0) continue;
        let c = 0;
        if (fl >= 0) { const d = U.dist(f.i % w.W, (f.i / w.W) | 0, fl % w.W, (fl / w.W) | 0); c = d < 14 ? 0 : 30; }
        if (!w.underground(f.i) && G.env.daylight < 0.4 && !G.mods.nocturnal) c += 8;
        out.push({ i: f.i, c });
      }
      return out;
    },
    larva: () => G.brood.filter((b) => b.stage === 'larva' && b.hungry).map((b) => G.world.nearestWalkable(b.i, 1)),
    enemy: () => {
      const w = G.world, out = [];
      for (const e of G.enemies) if (!e.dead && e.hostile && e.cur >= 0 && w.fog[e.cur]) out.push(w.nearestWalkable(e.cur, 2));
      return out;
    },
  };
  const DYN = { food: 0.6, larva: 0.7, enemy: 0.35 };
  G.updateFields = function (all) {
    const w = G.world, M = G.fieldMeta;
    if (G.terrainChanged) {
      G.terrainChanged = false;
      for (const k of ['queen', 'granary', 'nursery', 'barracks', 'dig', 'rock', 'dump', 'rally']) (M[k] || (M[k] = {})).dirty = true;
      for (const k in DYN) (M[k] || (M[k] = {})).dirty = true;
    }
    if (G.desigDirty) { G.desigDirty = false; for (const k of ['dig', 'rock']) (M[k] || (M[k] = {})).dirty = true; }
    if (G.foodDirty) { G.foodDirty = false; (M.food || (M.food = {})).soon = true; }
    if (G.larvaDirty) { G.larvaDirty = false; (M.larva || (M.larva = {})).soon = true; }
    let budget = all ? 99 : 3;
    const order = ['queen', 'dig', 'granary', 'food', 'enemy', 'larva', 'nursery', 'barracks', 'rock', 'dump', 'rally'];
    for (const k of order) {
      const m = M[k] || (M[k] = { dirty: true });
      m.t = (m.t || 0) - (all ? 999 : G.dt || 0);
      const due = m.dirty ? m.t <= -0.15 || all : (DYN[k] != null && (m.t <= 0 || (m.soon && m.t <= DYN[k] - 0.2)));
      if (!due || budget <= 0) continue;
      G.F[k].compute(FIELD_SRC[k]());
      m.dirty = false; m.soon = false; m.t = DYN[k] != null ? DYN[k] : 0.4;
      budget--;
    }
  };

  /* ----------------------------- 通知 ----------------------------- */
  G.notify = function (key, text, type = 'info', tile) { if (G.ui) G.ui.notify(text, type, tile); };
  G.warn = function (key, text) {
    const now = G.time;
    if (G.warnT[key] && now - G.warnT[key] < 25) return;
    G.warnT[key] = now;
    G.notify(key, text, 'warn');
  };

  /* ----------------------------- 结束 ----------------------------- */
  G.endGame = function (kind) {
    if (G.ended && kind !== 'conquest') return;
    G.ended = true;
    G.ui.showEnd(kind);
  };

  /* ==========================================================================
     每帧更新
     ========================================================================== */
  G.update = function (dt) {
    G.dt = dt;
    G.time += dt;
    const w = G.world;
    AE.Director.update(G, dt);
    if (G.state !== 'play' && G.state !== 'menu') return;
    if (G.roomsDirty) {
      G.roomsDirty = false; G.colony.recount(); w.lightDirty = true;
      for (const k of ['granary', 'nursery', 'barracks']) (G.fieldMeta[k] || (G.fieldMeta[k] = {})).dirty = true;
    }
    G.updateFields(false);
    w.updateWater(dt, G.mods.waxy ? 2.5 : 1);
    w.decayTrail(dt);
    G.colony.update(dt);

    // 计数
    let hungry = 0, nectar = 0;
    for (const b of G.brood) if (b.hungry) hungry++;
    for (const a of G.ants) if (a.carry === 'nectar') nectar++;
    G.counts.hungry = hungry; G.counts.nectar = nectar;

    // 幼体发育
    const dev = G.mods.devMul;
    for (let k = G.brood.length - 1; k >= 0; k--) {
      const b = G.brood[k];
      if (w.water[b.i] > 0.5) { b.hp -= dt * 3; if (Math.random() < dt * 3) G.fx.burst(b.x, b.y - 2, { count: 1, color: '#bfe0ff', smin: 4, smax: 10, grav: -30 }); }
      if (b.hp <= 0) { G.brood.splice(k, 1); G.warn('brood_dead', '一个幼体死去了（被淹没或被吞食）。'); G.larvaDirty = true; continue; }
      if (b.stage === 'egg') { b.t += dt; if (b.t >= 12 * dev) { b.stage = 'larva'; b.t = 0; b.hungry = true; G.larvaDirty = true; } }
      else if (b.stage === 'larva') {
        if (b.budget > 0) { b.budget -= dt; b.t += dt; }
        const was = b.hungry;
        b.hungry = b.budget <= 0 && b.fed < b.need;
        if (b.hungry !== was) G.larvaDirty = true;
        if (b.fed >= b.need && b.budget <= 0) { b.stage = 'pupa'; b.t = 0; }
      } else {
        b.t += dt;
        if (b.t >= 14 * dev) {
          G.brood.splice(k, 1);
          const a = G.addAnt(b.caste, b.i);
          G.stats.hatched++;
          if (a) { G.fx.sparkle(a.x, a.y, '#ffe9a8', 12); G.fx.text(a.x, a.y - 10, '新的' + AE.UNIT_STATS[b.caste].label + '！', '#ffe9a8'); }
          if (G.onScreen(b.x, b.y)) AE.Audio.hatch();
        }
      }
    }

    // 单位
    if (G.queen && !G.queen.dead) G.queen.update(dt);
    for (const a of G.ants) if (!a.dead) a.update(dt);
    for (const e of G.enemies) if (!e.dead) e.update(dt);
    // 视野
    G.revealT = (G.revealT || 0) - dt;
    if (G.revealT <= 0) {
      G.revealT = 0.4;
      const r = 3.2 * G.mods.vision;
      for (const a of G.ants) if (!a.dead && a.cur >= 0 && w.underground(a.cur)) w.reveal(a.cur % w.W, (a.cur / w.W) | 0, a.caste === 'worker' ? r : r * 1.3);
    }
    // 清理
    if (G.ants.some((a) => a.dead)) G.ants = G.ants.filter((a) => !a.dead);
    if (G.enemies.some((e) => e.dead)) { G.enemies = G.enemies.filter((e) => !e.dead); G.fieldMeta.enemy && (G.fieldMeta.enemy.soon = true); }
    if (G.queen && G.queen.dead && !G.ended && G.state === 'play') { G.ended = true; G.ui.showEnd('queen'); }
    G.fx.update(dt, G);
    // 目标
    if (G.state === 'play') G.ui.checkObjectives();
  };

  /* ==========================================================================
     渲染
     ========================================================================== */
  G.render = function (rdt) {
    const w = G.world, cam = G.cam, ren = G.ren, env = G.env;
    if (!w) return;
    const vw = G.vw, vh = G.vh;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ren.drawSky(ctx, vw, vh, cam, env);
    ren.drawParallax(ctx, vw, vh, cam, env);
    cam.apply(ctx, vw, vh, dpr);
    const view = cam.view(vw, vh, 24);
    G.onSurfaceView = view.y0 < (w.surf[w.nestX] + 4) * T;

    ren.drawTerrain(ctx, view);
    ren.drawSurfaceBack(ctx, view, env);
    drawMounds(ctx, view);
    drawAphids(ctx, view);
    const showRoomGrid = G.tool.startsWith('room') || G.tool === 'clearRoom';
    ren.drawRooms(ctx, view, G, showRoomGrid);
    ren.drawTrails(ctx, view, G.time);

    // 食物
    for (const f of G.foods) {
      if (f.x < view.x0 || f.x > view.x1 || f.y < view.y0 || f.y > view.y1 || !w.fog[f.i]) continue;
      const big = f.type === 'berry' || f.type === 'insect' || f.type === 'corpse';
      AE.drawFood(ctx, f.type, f.x, f.y + (big ? 4 : 1.5), big ? 1 : 1.1, f.units / f.max);
    }
    for (const b of G.brood) if (b.x > view.x0 && b.x < view.x1 && b.y > view.y0 && b.y < view.y1) AE.drawBrood(ctx, b, G.time);
    if (G.queen && !G.queen.dead) G.queen.draw(ctx, G);
    for (const e of G.enemies) {
      if (e.x < view.x0 || e.x > view.x1 || e.y < view.y0 || e.y > view.y1) continue;
      if (e.cur >= 0 && !w.fog[e.cur]) continue;
      e.draw(ctx, G);
    }
    for (const a of G.ants) if (a.x > view.x0 && a.x < view.x1 && a.y > view.y0 && a.y < view.y1) a.draw(ctx, G);
    G.fx.draw(ctx);
    ren.drawWater(ctx, view, G.time);
    ren.drawBlades(ctx, view, env, true);

    // 光照/迷雾
    G.shadeT = (G.shadeT || 0) - rdt;
    if (G.shadeT <= 0) { G.shadeT = 0.1; ren.updateShade(env); }
    ren.drawShade(ctx);

    drawDesignations(ctx, view);
    if (showRoomGrid) drawRoomOutlines(ctx, view);
    drawFlags(ctx);
    G.fx.drawTexts(ctx);
    if (G.state === 'play') drawCursor(ctx);

    // 屏幕空间
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    G.fx.drawWeather(ctx, vw, vh, env, rdt, cam);
    const vg = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.45, vw / 2, vh / 2, Math.max(vw, vh) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, vw, vh);
    if (G.queen && !G.queen.dead && G.queen.hp < G.queen.maxHp * 0.4 && G.state === 'play') {
      ctx.fillStyle = `rgba(200,30,20,${0.08 + Math.sin(G.time * 6) * 0.05})`; ctx.fillRect(0, 0, vw, vh);
    }
  };

  function drawMounds(ctx, view) {
    const w = G.world;
    const x0 = Math.max(1, Math.floor(view.x0 / T)), x1 = Math.min(w.W - 2, Math.ceil(view.x1 / T));
    for (let tx = x0; tx <= x1; tx++) {
      const m = w.mounds[tx];
      if (!m) continue;
      const x = tx * T + 8, y = w.surf[tx] * T + 1, r = 4 + Math.sqrt(m) * 2.2;
      const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.6, 1, x, y, r * 1.2);
      g.addColorStop(0, '#8a5f3a'); g.addColorStop(1, '#4a2e18');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.3, r * 0.75, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = 'rgba(255,220,170,0.15)';
      for (let k = 0; k < Math.min(8, m); k++) { ctx.beginPath(); ctx.arc(x - r + U.hash(tx * 31 + k) * r * 2, y - U.hash(tx + k * 7) * r * 0.6, 1, 0, TAU); ctx.fill(); }
    }
  }
  function drawAphids(ctx, view) {
    const w = G.world;
    if (G.env.season === 'winter') return;
    for (const a of G.aphids) {
      if (a.x < view.x0 - 40 || a.x > view.x1 + 40) continue;
      const tx = Math.floor(a.x / T), gy = w.surf[tx] * T;
      // 一株带蚜虫的嫩茎
      ctx.strokeStyle = '#4a8a2a'; ctx.lineWidth = 3;
      const sw = Math.sin(G.time * 1.1 + a.x) * 3;
      ctx.beginPath(); ctx.moveTo(a.x, gy); ctx.quadraticCurveTo(a.x + 2, gy - 30, a.x + sw, gy - 58); ctx.stroke();
      ctx.fillStyle = '#5aa83a';
      ctx.beginPath(); ctx.ellipse(a.x + sw + 8, gy - 52, 10, 4, -0.5, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(a.x - 8, gy - 30, 9, 3.5, 0.6, 0, TAU); ctx.fill();
      for (let k = 0; k < 6; k++) {
        const yy = gy - 12 - k * 7, xx = a.x + (k % 2 ? 2.5 : -2.5) + sw * (k / 6);
        ctx.fillStyle = '#9ed85a'; ctx.beginPath(); ctx.ellipse(xx, yy, 2.2, 1.7, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#2a4a1a'; ctx.beginPath(); ctx.arc(xx + 1.6, yy - 0.4, 0.5, 0, TAU); ctx.fill();
      }
    }
  }
  function drawDesignations(ctx, view) {
    const w = G.world;
    const t = G.time;
    for (const i of G.desigSet) {
      const x = (i % w.W) * T, y = ((i / w.W) | 0) * T;
      if (x < view.x0 - T || x > view.x1 || y < view.y0 - T || y > view.y1) continue;
      const rock = w.tiles[i] === TL.ROCK;
      ctx.fillStyle = rock ? 'rgba(160,190,255,0.16)' : 'rgba(255,200,90,0.16)';
      ctx.fillRect(x + 1, y + 1, T - 2, T - 2);
      ctx.strokeStyle = rock ? 'rgba(170,200,255,0.7)' : 'rgba(255,210,110,0.75)';
      ctx.lineWidth = 0.8;
      ctx.setLineDash([3, 2]); ctx.lineDashOffset = -t * 6;
      ctx.strokeRect(x + 1.5, y + 1.5, T - 3, T - 3);
      ctx.setLineDash([]);
      const p = w.digP[i];
      if (p > 0) {
        ctx.strokeStyle = 'rgba(30,15,5,0.85)'; ctx.lineWidth = 1;
        ctx.beginPath();
        const n = Math.ceil(p * 5);
        for (let k = 0; k < n; k++) { const h = U.hash(i * 5 + k); ctx.moveTo(x + 8, y + 8); ctx.lineTo(x + 8 + Math.cos(h * TAU) * 7 * p, y + 8 + Math.sin(h * TAU) * 7 * p); }
        ctx.stroke();
      }
    }
  }
  function drawRoomOutlines(ctx, view) {
    const w = G.world;
    const x0 = Math.max(0, Math.floor(view.x0 / T)), y0 = Math.max(0, Math.floor(view.y0 / T));
    const x1 = Math.min(w.W - 1, Math.ceil(view.x1 / T)), y1 = Math.min(w.H - 1, Math.ceil(view.y1 / T));
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const i = ty * w.W + tx, r = w.room[i];
      if (!r || !w.fog[i]) continue;
      ctx.fillStyle = U.rgba(AE.ROOMDEF[r].color, 0.22);
      ctx.fillRect(tx * T + 0.5, ty * T + 0.5, T - 1, T - 1);
    }
  }
  function drawFlag(ctx, i, col, label) {
    const w = G.world, x = w.cx(i), y = w.cy(i) + 6;
    const wave = Math.sin(G.time * 5) * 2;
    ctx.strokeStyle = '#2a1a0a'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 26); ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(x, y - 26); ctx.quadraticCurveTo(x + 8, y - 25 + wave, x + 15, y - 22 + wave); ctx.lineTo(x, y - 17); ctx.fill();
    const g = ctx.createRadialGradient(x, y, 0, x, y, 40);
    g.addColorStop(0, U.rgba(col, 0.25)); g.addColorStop(1, U.rgba(col, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 40, 0, TAU); ctx.fill();
    ctx.font = '700 6px "Microsoft YaHei",sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#fff'; ctx.fillText(label, x + 7, y - 29);
  }
  function drawFlags(ctx) {
    if (G.flags.forage >= 0) drawFlag(ctx, G.flags.forage, '#7ef7c8', '觅食');
    if (G.flags.rally >= 0) drawFlag(ctx, G.flags.rally, '#ff6a4d', '集结');
  }
  function drawCursor(ctx) {
    const m = AE.Input.mouse;
    if (!m.inside || G.ui.overUI) return;
    const p = G.cam.toWorld(m.sx, m.sy, G.vw, G.vh);
    const tx = Math.floor(p.x / T), ty = Math.floor(p.y / T);
    const tool = G.tool;
    if (tool === 'select') return;
    const brushTools = ['dig', 'cancel', 'room:nursery', 'room:granary', 'room:barracks', 'room:fungus', 'clearRoom'];
    const col = tool === 'dig' ? '#ffd270' : tool === 'cancel' ? '#ff7a6a' : tool === 'clearRoom' ? '#cccccc' : tool.startsWith('room:') ? AE.ROOMDEF[ROOM[tool.slice(5).toUpperCase()]].color : tool === 'forage' ? '#7ef7c8' : '#ff6a4d';
    if (brushTools.includes(tool)) {
      const b = G.brush, o = Math.floor((b - 1) / 2);
      ctx.strokeStyle = col; ctx.lineWidth = 1.2;
      ctx.strokeRect((tx - o) * T, (ty - o) * T, b * T, b * T);
      ctx.fillStyle = U.rgba(col, 0.12);
      ctx.fillRect((tx - o) * T, (ty - o) * T, b * T, b * T);
    } else {
      ctx.strokeStyle = col; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(tx * T + 8, ty * T + 8, 8, 0, TAU); ctx.stroke();
    }
  }

  /* ==========================================================================
     玩家输入：相机 + 工具
     ========================================================================== */
  G.handleInput = function (rdt) {
    const I = AE.Input, m = I.mouse, cam = G.cam;
    // 相机平移
    const pan = 520 / cam.zoom * rdt;
    if (I.down('KeyW') || I.down('ArrowUp')) cam.y -= pan;
    if (I.down('KeyS') || I.down('ArrowDown')) cam.y += pan;
    if (I.down('KeyA') || I.down('ArrowLeft')) cam.x -= pan;
    if (I.down('KeyD') || I.down('ArrowRight')) cam.x += pan;
    if (AE.settings.edgePan && m.inside && !G.ui.overUI && document.hasFocus()) {
      const e = 6;
      if (m.sx < e) cam.x -= pan; if (m.sx > G.vw - e) cam.x += pan;
      if (m.sy < e) cam.y -= pan; if (m.sy > G.vh - e) cam.y += pan;
    }
    if (m.wheel) cam.zoomAt(m.wheel > 0 ? 1 / 1.15 : 1.15, m.sx, m.sy, G.vw, G.vh);
    if ((m.down[1] || (m.down[2] && m.dragDist > 6)) && (m.dx || m.dy)) { cam.x -= m.dx / cam.zoom; cam.y -= m.dy / cam.zoom; }

    if (G.state !== 'play') return;
    // 快捷键
    const keys = { Digit1: 'dig', Digit2: 'cancel', Digit3: 'room:nursery', Digit4: 'room:granary', Digit5: 'room:barracks', Digit6: 'room:fungus', Digit7: 'clearRoom', KeyF: 'forage', KeyR: 'rally', KeyQ: 'select' };
    for (const k in keys) if (I.hit(k)) G.ui.setTool(keys[k]);
    if (I.hit('Escape')) { if (G.tool !== 'select') G.ui.setTool('select'); else G.ui.togglePause(); }
    if (I.hit('BracketLeft')) G.ui.setBrush(Math.max(1, G.brush - 1));
    if (I.hit('BracketRight')) G.ui.setBrush(Math.min(4, G.brush + 1));
    if (I.hit('Space')) G.ui.setSpeed(G.paused ? G.speed : 0);
    if (I.hit('Equal') || I.hit('NumpadAdd')) G.ui.setSpeed(Math.min(3, (G.paused ? 0 : G.speed) + 1));
    if (I.hit('Minus') || I.hit('NumpadSubtract')) G.ui.setSpeed(Math.max(0, (G.paused ? 0 : G.speed) - 1));
    if (I.hit('KeyH')) G.ui.jumpHome();

    // 右键：取消工具 / 撤旗
    if (m.justUp[2] && m.dragDist <= 6 && !G.ui.overUI) {
      if (G.tool === 'rally' || G.tool === 'forage') { G.flags[G.tool] = -1; G.fieldMeta[G.tool === 'rally' ? 'rally' : 'food'].dirty = true; if (G.tool === 'forage') G.foodDirty = true; }
      G.ui.setTool('select');
    }
    if (G.ui.overUI) return;
    const p = cam.toWorld(m.sx, m.sy, G.vw, G.vh);
    const w = G.world;
    const tx = Math.floor(p.x / T), ty = Math.floor(p.y / T);
    G.hoverTile = w.inb(tx, ty) ? ty * w.W + tx : -1;
    G.hoverPos = p;
    if (!m.down[0] && !m.justDown[0]) { G.paintMode = null; return; }
    const tool = G.tool;
    if (tool === 'forage' || tool === 'rally') {
      if (m.justDown[0] && G.hoverTile >= 0) {
        G.flags[tool] = G.hoverTile;
        if (tool === 'rally') G.fieldMeta.rally.dirty = true; else G.foodDirty = true;
        G.fx.ring(w.cx(G.hoverTile), w.cy(G.hoverTile), tool === 'rally' ? '#ff6a4d' : '#7ef7c8', 40);
        AE.Audio.click();
      }
      return;
    }
    if (tool === 'select') {
      if (m.justDown[0]) G.ui.inspect(p.x, p.y);
      return;
    }
    // 笔刷工具（在相邻两帧之间插值，避免快速拖动漏格）
    const last = G.lastPaint;
    const pts = [];
    if (m.justDown[0] || !last) pts.push([tx, ty]);
    else {
      const n = Math.max(Math.abs(tx - last[0]), Math.abs(ty - last[1]));
      for (let k = 1; k <= n; k++) pts.push([Math.round(U.lerp(last[0], tx, k / n)), Math.round(U.lerp(last[1], ty, k / n))]);
    }
    G.lastPaint = [tx, ty];
    if (m.justDown[0]) {
      // 挖掘工具：按下时若点在已规划格上则进入取消模式
      const i0 = G.hoverTile;
      G.paintMode = tool === 'dig' && (I.down('ShiftLeft') || I.down('ShiftRight') || (i0 >= 0 && w.desig[i0])) ? 'erase' : 'paint';
    }
    let changed = 0;
    const b = G.brush, o = Math.floor((b - 1) / 2);
    for (const [cx, cy] of pts) for (let y = cy - o; y < cy - o + b; y++) for (let x = cx - o; x < cx - o + b; x++) {
      if (!w.inb(x, y)) continue;
      const i = y * w.W + x;
      if (tool === 'dig') changed += G.designate(i, G.paintMode !== 'erase') ? 1 : 0;
      else if (tool === 'cancel') changed += G.designate(i, false) ? 1 : 0;
      else if (tool === 'clearRoom') changed += G.setRoom(i, ROOM.NONE) ? 1 : 0;
      else if (tool.startsWith('room:')) changed += G.setRoom(i, ROOM[tool.slice(5).toUpperCase()]) ? 1 : 0;
    }
    if (changed && m.justDown[0]) AE.Audio.click();
    if (!m.down[0]) G.lastPaint = null;
  };

  G.resize = resize;
  G.ctx = ctx;
})();
