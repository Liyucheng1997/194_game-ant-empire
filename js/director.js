/* ==========================================================================
   蚂蚁帝国 · director.js
   时间导演：昼夜 / 四季 / 天气 / 黎明结算 / 食物刷新 / 敌人事件与突袭波次
   ========================================================================== */
(function () {
  const AE = window.AE, U = AE.U, T = AE.T;
  const DAY = AE.DAY_LEN;
  const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
  AE.SEASON_NAME = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
  AE.DAYS_PER_SEASON = 4;
  AE.WIN_DAY = 17;

  function daylight(t) {
    if (t < 0.05) return U.lerp(0.25, 1, U.smooth(t / 0.05));
    if (t < 0.6) return 1;
    if (t < 0.72) return U.lerp(1, 0.1, U.smooth((t - 0.6) / 0.12));
    if (t < 0.95) return 0.1;
    return U.lerp(0.1, 0.25, (t - 0.95) / 0.05);
  }
  function dusk(t) { return Math.max(0, 1 - Math.abs(t - 0.66) / 0.07, 1 - Math.min(t, 1 - t) / 0.06); }

  const D = AE.Director = {
    seasonOf(day) { return SEASONS[Math.floor((day - 1) / AE.DAYS_PER_SEASON) % 4]; },
    env(G) {
      const tod = (G.clock % DAY) / DAY;
      const e = G.env;
      e.tod = tod; e.daylight = daylight(tod); e.dusk = dusk(tod);
      e.time = G.time; e.season = D.seasonOf(G.day);
      e.rain = G.world.rain;
      e.lamp = 0;
      return e;
    },
    update(G, dt) {
      const prevDay = G.day;
      G.clock += dt;
      G.day = Math.floor(G.clock / DAY) + 1;
      D.env(G);
      if (G.day !== prevDay) D.newDay(G);
      const tod = G.env.tod, today = G.today;

      // 天气
      const w = G.world;
      let rainTarget = 0;
      if (today.rain && tod >= today.rain.start && tod <= today.rain.end) rainTarget = today.rain.amt;
      w.rain = U.approach(w.rain, rainTarget, dt * 0.15);
      if (rainTarget > 0 && !today.rainNotified) { today.rainNotified = true; G.notify('rain', '大雨将至！雨水会从洞口灌入隧道——低处的巢室可能被淹。', 'warn'); }
      if (w.rain > 0.8 && Math.random() < dt * 0.06) { G.fx.flash = 1; setTimeout(() => AE.Audio.thunder(), 300); }
      AE.Audio.setRain(G.onSurfaceView ? w.rain : w.rain * 0.4);

      // 食物刷新
      if (G.env.season !== 'winter' && G.env.daylight > 0.5) {
        G.foodT -= dt * G.diff.food * (G.env.season === 'summer' ? 1.3 : G.env.season === 'autumn' ? 1.15 : 1);
        if (G.foodT <= 0) { G.foodT = U.rand(3.5, 6.5); D.spawnSurfaceFood(G); }
      }
      // 蚜虫群：蜜露
      if (G.env.season !== 'winter') {
        for (const a of G.aphids) {
          a.t -= dt;
          if (a.t <= 0) {
            a.t = 16;
            const n = G.foods.filter((f) => f.type === 'honeydew' && Math.abs(f.x - a.x) < 20).length;
            if (n < 2) { const i = w.nearestWalkable(w.idx(Math.floor(a.x / T), w.surf[Math.floor(a.x / T)] - 1), 2); if (i >= 0) G.spawnFood(i, 'honeydew', 2); }
          }
        }
      }

      // 事件
      if (today.raid && !today.warned && tod > 0.58) {
        today.warned = true;
        G.notify('raid', `斥候报告：红蚁正在集结！今夜将有约 ${today.raid.n} 只红蚁来袭。`, 'danger', w.rivalEntrance);
        AE.Audio.alarm();
      }
      if (today.raid && tod > 0.72 && today.raid.left > 0) {
        today.raid.t -= dt;
        if (today.raid.t <= 0) {
          today.raid.t = 0.9;
          const kind = today.raid.brutes > 0 && Math.random() < 0.35 ? 'brute' : 'raider';
          if (kind === 'brute') today.raid.brutes--;
          const e = G.spawnEnemy(kind, w.rivalEntrance, { scale: G.yearScale });
          if (e) { e.raid = true; G.raidActive = true; }
          today.raid.left--;
        }
      }
      if (today.termites && !today.termites.done && tod > 0.4) { today.termites.done = true; D.spawnTermites(G, today.termites.n); }
      if (today.centipede && !today.centipede.done && tod > 0.76) { today.centipede.done = true; D.spawnCentipede(G); }
      if (today.beetle && !today.beetle.done && tod > 0.15) {
        today.beetle.done = true;
        const x = U.rand(w.nestX + 25, w.rivalX - 25) * T;
        G.spawnEnemyAt('beetle', x);
        G.notify('beetle', '一只步甲在地表游荡。它很危险，但击杀后能带回大量食物（集结旗）。', 'info');
      }
      if (today.spider && !today.spider.done && tod > 0.1) {
        today.spider.done = true;
        if (!G.enemies.some((e) => e.kind === 'spider')) { G.spawnEnemyAt('spider', w.lairX * T); G.notify('spider', '一只狼蛛在地表中部筑巢——夜晚它会四处猎食觅食蚁！', 'warn'); }
      }
      // 突袭结束判定
      if (G.raidActive && !G.enemies.some((e) => e.raid && !e.dead) && (!today.raid || today.raid.left <= 0)) {
        G.raidActive = false; G.stats.raids++;
        G.colony.amber += 1;
        G.notify('repelled', '突袭被击退！帝国安然无恙。（+1 琥珀）', 'good');
      }
      // 音乐情绪
      const war = G.raidActive || G.enemies.some((e) => (e.kind === 'centipede' || e.kind === 'termite') && !e.dead);
      AE.Audio.setMood(war ? 'war' : G.env.daylight < 0.4 ? 'night' : 'day');
    },

    newDay(G) {
      const prevSeason = G.env.season;
      D.env(G);
      const season = G.env.season, day = G.day;
      AE.Audio.dawn();
      // 黎明配给
      const up = G.colony.upkeep();
      G.lastUpkeep = up.need;
      if (up.deficit > 0) {
        const n = Math.max(1, Math.ceil(up.deficit / 1.2));
        const victims = G.ants.filter((a) => !a.dead).sort(() => Math.random() - 0.5).slice(0, n);
        for (const v of victims) v.die(null);
        G.notify('famine', `饥荒！食物缺口 ${up.deficit}，${victims.length} 只蚂蚁饿死了。`, 'danger');
      } else G.notify('upkeep', `黎明配给：消耗 ${up.need} 份食物。`, 'info');
      if (season !== prevSeason) {
        const tips = {
          spring: '春天来了：食物开始恢复，雨水频繁。',
          summer: '盛夏：食物最为丰富，步甲出没。抓紧储粮！',
          autumn: '秋天：落叶纷飞，寒冬将至。确保粮仓充足。',
          winter: '寒冬：地表不再有食物，消耗增加 50%。靠储备与菌圃熬过去！',
        };
        G.ui.banner(`${AE.SEASON_NAME[season]}季 · 第 ${day} 天`, tips[season]);
      } else G.ui.banner(`第 ${day} 天`, `${AE.SEASON_NAME[season]}季 · 第 ${((day - 1) % AE.DAYS_PER_SEASON) + 1} 天`);


      // 昨日的步甲离开
      for (const e of G.enemies) if (e.kind === 'beetle' && !e.hostile) e.leaving = true;

      // 今日计划
      const t = G.today = { rain: null };
      const rainP = { spring: 0.45, summer: 0.25, autumn: 0.4, winter: 0 }[season];
      if (Math.random() < rainP) { const s = U.rand(0.12, 0.5); t.rain = { start: s, end: s + U.rand(0.15, 0.32), amt: U.rand(0.5, 1) }; }
      const yr = Math.floor((day - 1) / 16);
      G.yearScale = 1 + yr * 0.5;
      if (day >= 3 && (day % 2 === 1 || day >= 9)) {
        const n = Math.round((2 + (day - 2) * 0.9) * G.diff.raid * (1 + yr * 0.5));
        t.raid = { n, left: n, t: 0, brutes: day >= 8 ? Math.floor((day - 6) / 2) : 0 };
      }
      if (day === 6 || day === 10 || day === 14 || (day > 16 && day % 3 === 0)) t.termites = { n: Math.round((5 + day * 0.5) * G.diff.raid) };
      if (day === 12 || (day > 12 && (day - 12) % 8 === 0)) t.centipede = {};
      if (season === 'summer' && Math.random() < 0.7) t.beetle = {};
      if (day >= 2 && !G.enemies.some((e) => e.kind === 'spider') && (G.spiderDeadDay == null || day - G.spiderDeadDay >= 2)) t.spider = {};

      // 胜利：熬到第二年春天（无尽模式下继续）
      if (day >= AE.WIN_DAY && !G.wonSurvival && G.state === 'play') { G.wonSurvival = true; G.endGame('survive'); return; }
      // 黎明进化
      if (day >= 2) G.ui.openDraft();
      AE.Save.save(G, true);
    },

    spawnSurfaceFood(G) {
      const w = G.world;
      if (G.foods.filter((f) => !w.underground(f.i)).length >= 34) return;
      const near = Math.random() < 0.6;
      const tx = near ? U.clamp(Math.round(w.nestX + U.rand(-45, 55)), 2, w.W - 3) : U.randInt(2, w.W - 3);
      const ty = w.surf[tx] - 1;
      const i = w.nearestWalkable(w.idx(tx, ty), 2);
      if (i < 0 || w.underground(i)) return;
      const season = G.env.season;
      const pool = [
        { t: 'seed', w: 4 }, { t: 'crumb', w: 2 }, { t: 'insect', w: 1.2 },
        { t: 'berry', w: season === 'summer' ? 1.4 : season === 'autumn' ? 1.1 : 0.4 },
      ];
      const pick = U.weighted(pool).t;
      G.spawnFood(i, pick, AE.FOOD[pick].units);
    },

    spawnTermites(G, n) {
      const w = G.world, q = G.queen;
      const qx = q ? q.cur % w.W : w.nestX, qy = q ? (q.cur / w.W) | 0 : 30;
      for (let tries = 0; tries < 80; tries++) {
        const ang = U.rand(0, Math.PI * 2), r = U.rand(26, 38);
        const tx = Math.round(qx + Math.cos(ang) * r), ty = Math.round(qy + Math.abs(Math.sin(ang)) * r * 0.7);
        if (!w.inb(tx, ty) || ty < w.surf[U.clamp(tx, 0, w.W - 1)] + 6 || ty > w.H - 8 || tx < 4 || tx > w.W - 5) continue;
        for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + 1; x++) { const j = w.idx(x, y); if (w.tiles[j] !== AE.TL.BEDROCK) { w.tiles[j] = AE.TL.TUNNEL; } }
        w.markChanged(tx, ty, 3);
        const c = w.idx(tx, ty);
        for (let k = 0; k < n; k++) G.spawnEnemy('termite', c, {});
        G.notify('termite', '地下传来啃噬声……一群白蚁正向蚁后掘进！', 'danger', c);
        AE.Audio.alarm();
        return;
      }
    },
    spawnCentipede(G) {
      const w = G.world;
      const side = Math.random() < 0.5 ? -1 : 1;
      const tx = U.clamp(w.nestX + side * 34, 4, w.W - 5);
      const ty = w.surf[tx] + 22;
      for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 2; x <= tx + 2; x++) { const j = w.idx(x, y); if (w.tiles[j] !== AE.TL.BEDROCK) w.tiles[j] = AE.TL.TUNNEL; }
      w.markChanged(tx, ty, 3);
      const c = w.idx(tx, ty);
      G.spawnEnemy('centipede', c, { scale: G.yearScale });
      G.notify('centipede', '大地在震颤……一条巨型蜈蚣正从地底钻向蚁巢！', 'danger', c);
      G.ui.banner('首领来袭', '巨型蜈蚣');
      AE.Audio.alarm();
    },
  };
})();
