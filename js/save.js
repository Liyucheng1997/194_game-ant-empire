/* ==========================================================================
   蚂蚁帝国 · save.js
   存档：地形差量（类型数组 base64）+ 实体快照，存于 localStorage；设置持久化
   ========================================================================== */
(function () {
  const AE = window.AE, b64 = AE.b64;
  const KEY = 'antEmpire.save.v2';
  const SKEY = 'antEmpire.settings.v1';

  AE.settings = { master: 0.8, music: 0.5, sfx: 0.8, shake: true, edgePan: false, tutorial: true };
  try { Object.assign(AE.settings, JSON.parse(localStorage.getItem(SKEY) || '{}')); } catch (e) { /* 忽略损坏的设置 */ }
  AE.saveSettings = () => { try { localStorage.setItem(SKEY, JSON.stringify(AE.settings)); } catch (e) { /* 存储不可用 */ } };

  AE.Save = {
    has() { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } },
    meta() {
      try { const s = JSON.parse(localStorage.getItem(KEY)); return s ? { day: s.day, diff: s.diff, ants: s.ants.length, when: s.when } : null; } catch (e) { return null; }
    },
    clear() { try { localStorage.removeItem(KEY); } catch (e) { /* 忽略 */ } },
    save(G, auto) {
      if (G.state === 'menu' || G.ended) return false;
      const w = G.world;
      const wq = new Uint8Array(w.N);
      for (let i = 0; i < w.N; i++) wq[i] = Math.min(255, Math.round(w.water[i] * 200));
      const data = {
        v: 2, when: Date.now(), seed: G.seed, diff: G.diff.key, clock: G.clock, time: G.time, uid: G.uid, day: G.day,
        world: {
          tiles: b64.enc(w.tiles), room: b64.enc(w.room), desig: b64.enc(w.desig), fog: b64.enc(w.fog), water: b64.enc(wq),
          mounds: b64.enc(new Uint8Array(w.mounds.buffer)),
        },
        colony: { food: G.colony.food, amber: G.colony.amber, queue: G.colony.queue, auto: G.colony.auto, roles: G.colony.roles },
        mods: G.mods, cards: G.cards, cardLog: G.cardLog, stats: G.stats, flags: G.flags, objIdx: G.objIdx,
        queen: G.queen ? { hp: G.queen.hp, maxHp: G.queen.maxHp } : null,
        ants: G.ants.map((a) => ({ c: a.caste, x: a.x, y: a.y, hp: a.hp, mh: a.maxHp, carry: a.carry === 'nectar' || a.carry === 'dirt' ? null : a.carry, n: a.carryN })),
        brood: G.brood.map((b) => ({ i: b.i, s: b.stage, c: b.caste, t: b.t, bu: b.budget, f: b.fed, n: b.need, hp: b.hp })),
        enemies: G.enemies.map((e) => ({ k: e.kind, x: e.x, y: e.y, hp: e.hp, mh: e.maxHp, home: e.home, raid: !!e.raid, hostile: e.hostile })),
        foods: G.foods.map((f) => ({ i: f.i, t: f.type, u: f.units, m: f.max })),
        today: G.today, raidActive: G.raidActive, spiderDeadDay: G.spiderDeadDay, wonSurvival: G.wonSurvival, yearScale: G.yearScale,
        aphids: G.aphids, cam: { x: G.cam.x, y: G.cam.y, z: G.cam.tz },
      };
      try { localStorage.setItem(KEY, JSON.stringify(data)); if (!auto) G.notify('save', '游戏已保存。', 'good'); return true; } catch (e) { G.notify('save', '保存失败：浏览器存储不可用。', 'danger'); return false; }
    },
    load(G) {
      let s;
      try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { return false; }
      if (!s || s.v !== 2) return false;
      G.newGame({ seed: s.seed, diff: s.diff });
      const w = G.world;
      w.tiles.set(b64.dec(s.world.tiles)); w.room.set(b64.dec(s.world.room)); w.desig.set(b64.dec(s.world.desig)); w.fog.set(b64.dec(s.world.fog));
      const wq = b64.dec(s.world.water); for (let i = 0; i < w.N; i++) w.water[i] = wq[i] / 200;
      if (s.world.mounds) w.mounds = new Uint16Array(b64.dec(s.world.mounds).buffer);
      w.rebuildWalk(0, 0, w.W - 1, w.H - 1); w.lightDirty = true; w.version++;
      G.ren.chunks.invalidateAll();
      G.desigSet = new Set(); for (let i = 0; i < w.N; i++) if (w.desig[i]) G.desigSet.add(i);
      G.clock = s.clock; G.time = s.time; G.day = s.day; G.uid = s.uid;
      Object.assign(G.mods, s.mods); G.cards = s.cards || {}; G.cardLog = s.cardLog || []; G.stats = s.stats; G.flags = s.flags; G.objIdx = s.objIdx || 0;
      Object.assign(G.colony, s.colony);
      G.colony.recount();
      if (s.queen) { G.queen.hp = s.queen.hp; G.queen.maxHp = s.queen.maxHp; }
      G.ants = []; G.brood = []; G.enemies = []; G.foods = [];
      for (const a of s.ants) {
        const ant = new AE.Ant(G, a.x, a.y, a.c);
        ant.maxHp = a.mh; ant.hp = a.hp; ant.carry = a.carry; ant.carryN = a.n || 0;
        G.ants.push(ant);
      }
      for (const b of s.brood) G.brood.push({ i: b.i, x: w.ax(b.i), y: w.ay(b.i) + 1, stage: b.s, caste: b.c, t: b.t, budget: b.bu, fed: b.f, need: b.n, hp: b.hp, seed: Math.random(), hungry: false });
      for (const e of s.enemies) {
        const en = new AE.Enemy(G, e.x, e.y, e.k, { home: e.home });
        en.hp = e.hp; en.maxHp = e.mh; en.raid = e.raid; en.hostile = e.hostile;
        G.enemies.push(en);
        if (e.k === 'rqueen') G.rqueen = en;
      }
      for (const f of s.foods) G.spawnFood(f.i, f.t, f.u).max = f.m;
      G.today = s.today || { rain: null }; G.raidActive = s.raidActive; G.spiderDeadDay = s.spiderDeadDay; G.wonSurvival = s.wonSurvival; G.yearScale = s.yearScale || 1;
      if (s.aphids) G.aphids = s.aphids;
      if (s.cam) { G.cam.x = s.cam.x; G.cam.y = s.cam.y; G.cam.zoom = G.cam.tz = s.cam.z; }
      G.terrainChanged = true; G.roomsDirty = true; G.desigDirty = true;
      AE.Director.env(G);
      G.updateFields(true);
      return true;
    },
  };
})();
