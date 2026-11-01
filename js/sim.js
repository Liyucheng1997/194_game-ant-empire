/* ==========================================================================
   蚂蚁帝国 · sim.js
   蚁群模拟：蚁群经济 / 繁育 / 单位移动（导航场梯度下降）/ 工蚁职责 AI /
   兵蚁战斗 / 各类敌人 AI（红蚁、白蚁、狼蛛、步甲、蜈蚣、红蚁女王）
   ========================================================================== */
(function () {
  const AE = window.AE, U = AE.U, T = AE.T, TL = AE.TL, ROOM = AE.ROOM;
  const DAY = AE.DAY_LEN = 150;
  const TAU = Math.PI * 2;

  const STATS = AE.UNIT_STATS = {
    worker: { hp: 30, atk: 3, rate: 0.8, speed: 38, upkeep: 0.5, cost: 4, amber: 0, feeds: 2, label: '工蚁', icon: 'worker' },
    soldier: { hp: 80, atk: 9, rate: 0.75, speed: 33, upkeep: 1, cost: 9, amber: 0, feeds: 3, label: '兵蚁', icon: 'soldier' },
    major: { hp: 200, atk: 21, rate: 1.0, speed: 27, upkeep: 2, cost: 16, amber: 1, feeds: 4, label: '大型兵蚁', icon: 'major' },
  };
  const ENEMY = AE.ENEMY_STATS = {
    raider: { hp: 42, atk: 6, rate: 0.8, speed: 31, name: '红蚁突击兵', model: 'soldier', r: 7, food: 2, amber: 0 },
    brute: { hp: 130, atk: 14, rate: 1.0, speed: 25, name: '红蚁重装兵', model: 'major', r: 10, food: 4, amber: 1 },
    guard: { hp: 65, atk: 7, rate: 0.8, speed: 30, name: '红蚁卫兵', model: 'soldier', r: 7, food: 2, amber: 0 },
    rqueen: { hp: 1100, atk: 12, rate: 1.2, speed: 0, name: '红蚁女王', model: 'queen', r: 16, food: 30, amber: 8 },
    termite: { hp: 24, atk: 4, rate: 0.7, speed: 22, name: '白蚁', r: 6, food: 1, amber: 0 },
    spider: { hp: 240, atk: 15, rate: 1.1, speed: 50, name: '狼蛛', r: 16, food: 14, amber: 2 },
    beetle: { hp: 170, atk: 9, rate: 1.2, speed: 18, name: '步甲', r: 13, food: 14, amber: 1 },
    centipede: { hp: 1000, atk: 22, rate: 0.9, speed: 30, name: '巨型蜈蚣', r: 12, food: 24, amber: 5 },
  };

  /* ==========================================================================
     单位基类
     ========================================================================== */
  class Unit {
    constructor(G, x, y) {
      this.G = G; this.x = x; this.y = y;
      this.cur = G.world.nearestWalkable(G.world.tileAt(x, y), 4);
      this.nxt = -1; this.nxtField = null;
      this.angle = U.rand(-0.3, 0.3); this.flip = 1; this.ph = Math.random() * 8;
      this.lane = U.rand(-2.4, 2.4);
      this.atkCd = 0; this.hitT = 0; this.lunge = 0; this.dead = false;
      this.id = ++G.uid; this.lastHurt = -99; this.foe = null;
      this.vx = 0;
    }
    get world() { return this.G.world; }
    speedMul() {
      const w = this.world, i = this.cur, G = this.G;
      let m = 1;
      if (i >= 0) {
        if (w.water[i] > 0.45) m *= G.mods.waxy ? 0.85 : 0.5;
        if (this.team === 'player' && w.trail[i] > 0.15) m *= 1 + 0.12 + G.mods.highway;
        if (!w.underground(i)) {
          if (G.env.season === 'winter') m *= 0.7;
          if (G.env.daylight < 0.4 && this.team === 'player' && !G.mods.nocturnal) m *= 0.8;
        }
      }
      return m;
    }
    moveTo(tx, ty, dt, spd) {
      const dx = tx - this.x, dy = ty - this.y, d = Math.hypot(dx, dy);
      if (d < 0.3) return true;
      const a = Math.atan2(dy, dx);
      this.angle = U.angleLerp(this.angle, a, Math.min(1, dt * 12));
      const s = spd * dt;
      if (d <= s) { this.x = tx; this.y = ty; this.ph += d * 0.33; return true; }
      this.x += dx / d * s; this.y += dy / d * s; this.ph += s * 0.33;
      return false;
    }
    // 沿导航场前进：'moving' | 'arrived' | 'stuck'
    step(field, dt, mul = 1) {
      const w = this.world;
      if (this.cur < 0 || !w.walk[this.cur]) {
        const n = w.nearestWalkable(w.tileAt(this.x, this.y), 3);
        if (n < 0) return 'stuck';
        this.cur = n; this.nxt = -1;
      }
      if (this.nxt < 0 || this.nxtField !== field || !w.walk[this.nxt]) {
        const n = field.next(this.cur);
        if (n === -2) { this.nxt = -1; this.settle(dt); return 'arrived'; }
        if (n === -1) { this.nxt = -1; this.settle(dt); return 'stuck'; }
        this.nxt = n; this.nxtField = field;
      }
      const j = this.nxt;
      const tx = w.ax(j) - w.ny[j] * this.lane, ty = w.ay(j) + w.nx[j] * this.lane;
      if (this.moveTo(tx, ty, dt, this.speed * mul * this.speedMul())) { this.cur = j; this.nxt = -1; }
      return 'moving';
    }
    settle(dt) {
      const w = this.world, i = this.cur;
      if (i < 0) return;
      const tx = w.ax(i) - w.ny[i] * this.lane, ty = w.ay(i) + w.nx[i] * this.lane;
      if (U.dist(this.x, this.y, tx, ty) > 0.8) this.moveTo(tx, ty, dt, this.speed * 0.5);
    }
    // 无导航场时的贪心追击（邻格中离目标最近者）
    chase(px, py, dt, mul = 1) {
      const w = this.world;
      if (this.cur < 0) return;
      if (this.nxt < 0 || !w.walk[this.nxt]) {
        const nb = this._nb || (this._nb = new Int32Array(8));
        const n = w.neighbors(this.cur, nb);
        let best = -1, bd = U.dist2(w.cx(this.cur), w.cy(this.cur), px, py);
        for (let k = 0; k < n; k++) {
          const j = nb[k], d = U.dist2(w.cx(j), w.cy(j), px, py);
          if (d < bd) { bd = d; best = j; }
        }
        if (best < 0) { this.moveTo(px, py, dt, this.speed * 0.5); return; }
        this.nxt = best; this.nxtField = null;
      }
      const j = this.nxt;
      if (this.moveTo(w.ax(j), w.ay(j), dt, this.speed * mul * this.speedMul())) { this.cur = j; this.nxt = -1; }
    }
    updateFlip() {
      const w = this.world, i = this.cur;
      if (i < 0) return;
      const dot = -Math.sin(this.angle) * w.nx[i] + Math.cos(this.angle) * w.ny[i];
      if (dot > 0.2) this.flip = 1; else if (dot < -0.2) this.flip = -1;
    }
    face(px, py, dt) { this.angle = U.angleLerp(this.angle, Math.atan2(py - this.y, px - this.x), Math.min(1, dt * 10)); }
    inRange(o, extra = 0) { return U.dist(this.x, this.y, o.x, o.y) <= this.r + o.r + 3 + extra; }
    attack(target, dt) {
      this.face(target.x, target.y, dt);
      if (this.atkCd > 0) return;
      this.atkCd = this.rate * U.rand(0.9, 1.1);
      this.lunge = 1;
      const dmg = this.atk * (this.atkMul ? this.atkMul() : 1);
      target.damage(dmg, this);
      const G = this.G;
      G.fx.burst((this.x + target.x) / 2, (this.y + target.y) / 2, { count: 3, color: ['#fff2c0', '#ffcf6a'], smin: 20, smax: 60, lmin: 0.1, lmax: 0.25, zmin: 0.6, zmax: 1.3 });
      if (G.onScreen(this.x, this.y)) AE.Audio.hit();
    }
    damage(d, src) {
      if (this.dead) return;
      d *= 1 - (this.armor || 0);
      this.hp -= d; this.hitT = 0.12; this.lastHurt = this.G.time;
      if (src && !src.dead) this.foe = src;
      if (this.hp <= 0) this.die(src);
    }
    tickCombat(dt) {
      if (this.atkCd > 0) this.atkCd -= dt;
      if (this.hitT > 0) this.hitT -= dt;
      if (this.lunge > 0) this.lunge = Math.max(0, this.lunge - dt * 6);
    }
    drawHp(ctx, yOff) {
      if (this.hp >= this.maxHp || this.dead) return;
      const w = Math.max(10, this.r * 2), x = this.x - w / 2, y = this.y - yOff;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - 0.5, y - 0.5, w + 1, 2.6);
      ctx.fillStyle = this.team === 'player' ? '#7ed957' : '#ff5a4d';
      ctx.fillRect(x, y, w * U.clamp(this.hp / this.maxHp, 0, 1), 1.6);
    }
  }

  /* ==========================================================================
     玩家蚂蚁
     ========================================================================== */
  class Ant extends Unit {
    constructor(G, x, y, caste) {
      super(G, x, y);
      const s = STATS[caste];
      this.team = 'player'; this.caste = caste;
      this.maxHp = this.hp = s.hp * G.mods.hpMul;
      this.atk = s.atk; this.rate = s.rate; this.speed = s.speed * G.mods.speedMul;
      this.r = caste === 'major' ? 9 : caste === 'soldier' ? 7 : 5;
      this.role = caste === 'worker' ? 'forage' : 'guard';
      this.carry = null; this.carryN = 0; this.task = 'idle'; this.digT = -1; this.thinkT = 0; this.shootCd = 0;
      this.armor = caste === 'major' ? 0.25 : caste === 'soldier' ? 0.1 : 0;
      this.spr = AE.Models.ant(caste, 'player');
    }
    atkMul() { return this.G.mods.atkMul; }
    die(src) {
      this.dead = true;
      const G = this.G;
      G.fx.blood(this.x, this.y, ['#5a3a20', '#2a1a0c', '#c48a4f'], 10);
      G.stats.lost++;
      if (G.onScreen(this.x, this.y)) AE.Audio.die();
      if (this.carry && this.carry !== 'dirt' && this.carry !== 'nectar') G.spawnFood(this.cur, this.carry, this.carryN);
    }
    update(dt) {
      const G = this.G, w = this.world;
      this.tickCombat(dt);
      if (this.shootCd > 0) this.shootCd -= dt;
      // 溺水
      if (this.cur >= 0 && w.water[this.cur] > 0.7 && !G.mods.waxy) this.damage(dt * 2.5, null);
      // 自然回复
      if (G.mods.regen && this.hp < this.maxHp && G.time - this.lastHurt > 4) this.hp = Math.min(this.maxHp, this.hp + dt * 1.5);
      if (this.caste === 'worker') this.updateWorker(dt);
      else this.updateSoldier(dt);
      this.updateFlip();
    }

    /* ---------------- 工蚁 ---------------- */
    updateWorker(dt) {
      const G = this.G, w = this.world, F = G.F;
      // 自卫
      const en = G.enemyNear(this.x, this.y, this.r + 12);
      if (en && (en.hostile || this.foe === en)) { this.attack(en, dt); this.task = 'fight'; return; }

      if (this.carry === 'dirt') {
        this.task = 'dump';
        const r = F.dump.sources ? this.step(F.dump, dt, 0.9) : 'stuck';
        if (r === 'arrived' || r === 'stuck') { G.dumpDirt(this.cur); this.carry = null; }
        return;
      }
      if (this.carry === 'nectar') {
        this.task = 'nurse';
        const r = this.step(F.larva, dt);
        if (r === 'arrived') {
          const l = G.hungryLarvaNear(this.cur);
          if (l) { G.feedLarva(l, this); this.carry = null; }
          else if (!F.larva.sources) { G.colony.addFood(1); this.carry = null; }
        } else if (r === 'stuck') { G.colony.addFood(1); this.carry = null; }
        return;
      }
      if (this.carry) {
        this.task = 'haul';
        const fld = F.granary.sources ? F.granary : F.queen;
        const r = this.step(fld, dt);
        if (this.cur >= 0) w.addTrail(this.cur, 0.8 * dt);
        if (r === 'arrived') {
          const got = G.colony.addFood(this.carryN);
          if (got > 0) { G.stats.gathered += got; G.fx.text(this.x, this.y - 8, '+' + got, '#ffe08a'); if (G.onScreen(this.x, this.y)) AE.Audio.deposit(); this.carry = null; }
          else G.warn('granary_full', '粮仓已满！扩建粮仓或培育菌圃来储存更多食物。');
        }
        return;
      }
      // 选择工作
      const order = this.role === 'nurse' ? ['nurse', 'dig', 'forage'] : this.role === 'dig' ? ['dig', 'forage', 'nurse'] : ['forage', 'dig', 'nurse'];
      for (const job of order) {
        if (job === 'forage' && this.canForage()) { this.doForage(dt); return; }
        if (job === 'dig' && F.dig.sources && F.dig.reach(this.cur)) { this.doDig(dt, F.dig, false); return; }
        if (job === 'nurse' && this.canNurse()) { this.doNurse(dt); return; }
      }
      // 空闲：回到王室附近闲逛
      this.task = 'idle';
      this.digT = -1;
      if (F.queen.reach(this.cur) && F.queen.d[this.cur] > 3) this.step(F.queen, dt, 0.6);
      else this.wander(dt);
    }
    wander(dt) {
      const w = this.world;
      this.wanderT = (this.wanderT || 0) - dt;
      if (this.wanderT <= 0 || this.nxt < 0) {
        this.wanderT = U.rand(1, 3);
        const nb = this._nb || (this._nb = new Int32Array(8));
        if (this.cur < 0) return;
        const n = w.neighbors(this.cur, nb);
        if (n > 0 && Math.random() < 0.6) { this.nxt = nb[(Math.random() * n) | 0]; this.nxtField = null; }
        else { this.nxt = -1; }
      }
      if (this.nxt >= 0) { if (this.moveTo(w.ax(this.nxt), w.ay(this.nxt), dt, this.speed * 0.35)) { this.cur = this.nxt; this.nxt = -1; } }
      else this.settle(dt);
    }
    canForage() {
      const G = this.G, F = G.F;
      return F.food.sources > 0 && F.food.reach(this.cur) && G.colony.food < G.colony.cap() - 0.5;
    }
    doForage(dt) {
      const G = this.G, F = G.F;
      this.task = 'forage';
      const r = this.step(F.food, dt);
      if (r === 'arrived') {
        const f = G.foodAt(this.cur);
        if (f) {
          const take = Math.min(f.units, G.mods.strongBacks ? 2 : 1);
          f.units -= take; this.carry = f.type === 'corpse' || f.type === 'insect' ? 'insect' : f.type; this.carryN = take;
          if (f.units <= 0) G.removeFood(f);
          if (G.onScreen(this.x, this.y)) AE.Audio.pickup();
        }
      }
    }
    canNurse() {
      const G = this.G, F = G.F;
      if (!F.larva.sources || G.colony.food < 1) return false;
      if (G.counts.nectar >= G.counts.hungry) return false;
      return F.granary.sources ? F.granary.reach(this.cur) : F.queen.reach(this.cur);
    }
    doNurse(dt) {
      const G = this.G, F = G.F;
      this.task = 'nurse';
      const fld = F.granary.sources ? F.granary : F.queen;
      const r = this.step(fld, dt);
      if (r === 'arrived' && G.colony.food >= 1) { G.colony.food -= 1; this.carry = 'nectar'; G.counts.nectar++; }
    }
    doDig(dt, field, rock) {
      const G = this.G, w = this.world;
      this.task = 'dig';
      const r = this.step(field, dt);
      if (r !== 'arrived') { this.digT = -1; return; }
      if (this.digT < 0 || !w.desig[this.digT] || !w.solid(this.digT)) this.digT = G.adjacentDesig(this.cur, rock);
      if (this.digT < 0) return;
      const t = this.digT;
      this.face(w.cx(t), w.cy(t), dt);
      const def = AE.TDEF[w.tiles[t]];
      const rate = (this.caste === 'major' ? 2.2 : 1) * G.mods.digMul;
      w.digP[t] += dt * rate / def.hard;
      this.ph += dt * 6; this.lunge = 0.4 + Math.sin(G.time * 14 + this.id) * 0.4;
      if (Math.random() < dt * 8) G.fx.dust(U.lerp(this.x, w.cx(t), 0.6), U.lerp(this.y, w.cy(t), 0.6), 2);
      if (Math.random() < dt * 5 && G.onScreen(this.x, this.y)) AE.Audio.dig();
      if (w.digP[t] >= 1) {
        G.digTile(t, this);
        this.digT = -1;
        if (this.caste === 'worker' && Math.random() < 0.45 && G.F.dump.sources) this.carry = 'dirt';
      }
    }

    /* ---------------- 兵蚁 / 大型兵蚁 ---------------- */
    updateSoldier(dt) {
      const G = this.G, w = this.world, F = G.F;
      const reach = this.r + 14;
      let en = G.enemyNear(this.x, this.y, reach);
      if (en) { this.attack(en, dt); this.task = 'fight'; return; }
      // 酸液远程
      if (G.mods.acid && this.shootCd <= 0) {
        const far = G.enemyNear(this.x, this.y, 80, true);
        if (far) {
          this.shootCd = 1.5; this.face(far.x, far.y, 1);
          G.fx.shot(this.x, this.y, far.x, far.y, far, 9 * G.mods.atkMul, this);
          if (G.onScreen(this.x, this.y)) AE.Audio.acid();
        }
      }
      const rally = G.flags.rally;
      const aggro = rally ? 14 : 45;
      if (F.enemy.sources && F.enemy.reach(this.cur) && F.enemy.d[this.cur] < aggro) {
        this.task = 'hunt';
        this.step(F.enemy, dt, 1.1); return;
      }
      if (this.caste === 'major' && !rally && F.rock.sources && F.rock.reach(this.cur)) { this.doDig(dt, F.rock, true); return; }
      if (rally && F.rally.reach(this.cur)) {
        this.task = 'rally';
        const r = this.step(F.rally, dt);
        if (r !== 'moving') this.settle(dt);
        return;
      }
      const home = F.barracks.sources ? F.barracks : F.queen;
      this.task = 'guard';
      const r = home.reach(this.cur) ? this.step(home, dt, 0.8) : 'stuck';
      if (r !== 'moving') {
        this.settle(dt);
        if (this.cur >= 0 && w.room[this.cur] === ROOM.BARRACKS && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 4);
      }
    }

    draw(ctx, G) {
      const lx = Math.cos(this.angle) * this.lunge * 2.5, ly = Math.sin(this.angle) * this.lunge * 2.5;
      const fr = Math.floor(this.ph) & 7;
      AE.Models.draw(ctx, this.spr, fr, this.x + lx, this.y + ly, this.angle, this.flip, 1, this.hitT > 0 ? { c: '#ffffff', a: 0.7 } : null);
      if (this.carry) {
        const k = this.caste === 'worker' ? 8.5 : 11;
        const cx = this.x + Math.cos(this.angle) * k + lx - Math.sin(this.angle) * 1.5 * this.flip;
        const cy = this.y + Math.sin(this.angle) * k + ly + Math.cos(this.angle) * 1.5 * this.flip;
        AE.drawFood(ctx, this.carry === 'nectar' ? 'honeydew' : this.carry, cx, cy, 0.75);
      }
      this.drawHp(ctx, this.r + 6);
    }
  }
  AE.Ant = Ant;

  /* ==========================================================================
     蚁后（玩家）
     ========================================================================== */
  class Queen extends Unit {
    constructor(G, tile) {
      const w = G.world;
      super(G, w.ax(tile), w.ay(tile));
      this.team = 'player'; this.caste = 'queen';
      this.maxHp = this.hp = 450 * G.mods.queenHp;
      this.r = 15; this.speed = 0; this.lane = 0; this.atk = 10; this.rate = 1.2;
      this.home = tile; this.layAnim = 0;
      this.spr = AE.Models.ant('queen', 'player');
      this.angle = Math.PI; this.flip = -1;
    }
    die() {
      this.dead = true;
      this.G.fx.blood(this.x, this.y, ['#5a3a20', '#c48a4f', '#ffe08a'], 30);
    }
    update(dt) {
      const G = this.G;
      this.tickCombat(dt);
      const en = G.enemyNear(this.x, this.y, this.r + 12);
      if (en) this.attack(en, dt);
      if (G.mods.royal && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 1.2);
      if (G.time - this.lastHurt > 6 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 0.4);
      if (this.layAnim > 0) { this.layAnim -= dt; this.ph += dt * 4; }
      // 保持在王室
      const w = G.world;
      this.x = U.lerp(this.x, w.ax(this.home), Math.min(1, dt * 3));
      this.y = U.lerp(this.y, w.ay(this.home), Math.min(1, dt * 3));
      this.angle = U.angleLerp(this.angle, Math.PI, dt * 2);
      this.flip = -1;
    }
    draw(ctx, G) {
      const breathe = Math.sin(G.time * 1.6) * 0.3;
      AE.Models.draw(ctx, this.spr, Math.floor(this.ph) & 7, this.x + Math.cos(this.angle) * this.lunge * 3, this.y + breathe - 2, this.angle, this.flip, 1, this.hitT > 0 ? { c: '#ffffff', a: 0.7 } : null);
      // 王冠光晕
      const g = ctx.createRadialGradient(this.x, this.y, 2, this.x, this.y, 34);
      g.addColorStop(0, 'rgba(255,220,130,0.16)'); g.addColorStop(1, 'rgba(255,220,130,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(this.x, this.y, 34, 0, TAU); ctx.fill();
      this.drawHp(ctx, 20);
    }
  }
  AE.Queen = Queen;

  /* ==========================================================================
     敌人
     ========================================================================== */
  class Enemy extends Unit {
    constructor(G, x, y, kind, opts = {}) {
      super(G, x, y);
      const s = ENEMY[kind];
      this.team = 'enemy'; this.kind = kind; this.name = s.name;
      const scale = opts.scale || 1;
      this.maxHp = this.hp = s.hp * scale; this.atk = s.atk * Math.sqrt(scale); this.rate = s.rate; this.speed = s.speed * U.rand(0.92, 1.08);
      this.r = s.r; this.hostile = kind !== 'beetle';
      this.home = opts.home != null ? opts.home : this.cur;
      this.digT = -1; this.thinkT = 0; this.target = null; this.state = 'go';
      this.armor = kind === 'brute' ? 0.2 : kind === 'centipede' ? 0.25 : kind === 'beetle' ? 0.3 : 0;
      if (s.model) this.spr = AE.Models.ant(s.model, 'rival');
      else if (kind === 'termite') this.spr = AE.Models.termite();
      else if (kind === 'spider') this.spr = AE.Models.spider();
      else if (kind === 'beetle') this.spr = AE.Models.beetle();
      if (kind === 'spider' || kind === 'beetle') { this.surfaceOnly = true; this.dir = U.chance(0.5) ? 1 : -1; }
      if (kind === 'centipede') { this.segs = []; for (let k = 0; k < 16; k++) this.segs.push({ x, y, a: 0 }); }
      if (kind === 'rqueen') { this.angle = 0; this.spawnT = 30; }
    }
    die(src) {
      this.dead = true;
      const G = this.G, s = ENEMY[this.kind];
      G.fx.blood(this.x, this.y, this.kind === 'termite' ? ['#e8d5b0', '#c8a878'] : this.kind === 'spider' || this.kind === 'beetle' ? ['#3a2a1c', '#6a8a3a'] : ['#c2482a', '#5a120a'], 14);
      G.stats.kills++;
      if (G.onScreen(this.x, this.y)) { AE.Audio.die(); G.cam.addShake(this.r > 10 ? 0.35 : 0.08); }
      if (s.food) {
        const t = G.world.nearestWalkable(this.cur, 3);
        if (t >= 0) G.spawnFood(t, s.food >= 10 ? 'corpse' : 'insect', s.food);
      }
      if (s.amber) { G.colony.amber += s.amber; G.fx.text(this.x, this.y - 16, '+' + s.amber + ' 琥珀', '#ffb02e', true); }
      G.onEnemyDied(this);
    }
    damage(d, src) {
      super.damage(d, src);
      if (this.kind === 'beetle') this.hostile = true;
    }
    pickVictim(range) { return this.G.playerNear(this.x, this.y, range); }

    update(dt) {
      const G = this.G, w = this.world;
      this.tickCombat(dt);
      if (this.cur >= 0 && w.water[this.cur] > 0.8 && this.kind !== 'spider') this.damage(dt * 2, null);
      switch (this.kind) {
        case 'spider': case 'beetle': this.updateSurface(dt); break;
        case 'guard': this.updateGuard(dt); break;
        case 'rqueen': this.updateRQueen(dt); break;
        default: this.updateInvader(dt);
      }
      if (!this.surfaceOnly) this.updateFlip();
      if (this.segs) this.updateSegs();
    }

    // 红蚁突击兵 / 重装兵 / 白蚁 / 蜈蚣：向玩家蚁后推进；无路可走时就地掘进
    updateInvader(dt) {
      const G = this.G, w = this.world, F = G.F;
      const v = this.pickVictim(this.r + 12);
      if (v) { this.attack(v, dt); return; }
      const b = G.broodNear(this.x, this.y, this.r + 8);
      if (b) { this.face(b.x, b.y, dt); if (this.atkCd <= 0) { this.atkCd = this.rate; this.lunge = 1; b.hp -= this.atk; } return; }
      if (G.queen && !G.queen.dead && this.inRange(G.queen, 6)) { this.attack(G.queen, dt); return; }
      if (F.queen.reach(this.cur) && this.digT < 0) {
        // 先追击附近的蚂蚁
        const near = this.pickVictim(56);
        if (near && this.kind !== 'centipede') { this.chase(near.x, near.y, dt); return; }
        this.step(F.queen, dt);
      } else this.burrow(dt, G.queen ? G.queen.cur : w.queenTile);
    }
    burrow(dt, target) {
      const G = this.G, w = this.world;
      if (this.cur < 0) { this.cur = w.nearestWalkable(w.tileAt(this.x, this.y), 4); if (this.cur < 0) return; }
      if (this.digT >= 0) {
        if (!w.solid(this.digT)) { this.digT = -1; return; }
        const def = AE.TDEF[w.tiles[this.digT]];
        w.digP[this.digT] += dt * (this.kind === 'termite' ? 1.3 : 0.8) / def.hard;
        this.face(w.cx(this.digT), w.cy(this.digT), dt); this.ph += dt * 5;
        if (Math.random() < dt * 5) G.fx.dust(w.cx(this.digT), w.cy(this.digT), 2);
        if (w.digP[this.digT] >= 1) { w.dig(this.digT); this.digT = -1; }
        return;
      }
      if (this.nxt >= 0) {
        if (this.moveTo(w.ax(this.nxt), w.ay(this.nxt), dt, this.speed * 0.8)) { this.cur = this.nxt; this.nxt = -1; }
        return;
      }
      const tx0 = this.cur % w.W, ty0 = (this.cur / w.W) | 0;
      const gx = target % w.W, gy = (target / w.W) | 0;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].sort((a, b) => U.dist2(tx0 + a[0], ty0 + a[1], gx, gy) - U.dist2(tx0 + b[0], ty0 + b[1], gx, gy) + U.rand(-2, 2));
      for (const [dx, dy] of dirs) {
        const x = tx0 + dx, y = ty0 + dy;
        if (!w.inb(x, y)) continue;
        const j = y * w.W + x;
        if (w.walk[j]) { this.nxt = j; return; }
        const tt = w.tiles[j];
        if (AE.SOLID[tt] && tt !== TL.BEDROCK && tt !== TL.ROCK) { this.digT = j; return; }
      }
    }
    updateGuard(dt) {
      const G = this.G, w = this.world;
      const v = this.pickVictim(this.r + 12);
      if (v) { this.attack(v, dt); return; }
      const homeX = w.cx(this.home), homeY = w.cy(this.home);
      const t = this.pickVictim(110);
      if (t && U.dist(t.x, t.y, homeX, homeY) < 220) { this.chase(t.x, t.y, dt); return; }
      if (U.dist(this.x, this.y, homeX, homeY) > 24) this.chase(homeX, homeY, dt, 0.6);
      else this.settle(dt);
    }
    updateRQueen(dt) {
      const G = this.G;
      const v = this.pickVictim(this.r + 12);
      if (v) this.attack(v, dt);
      this.ph += dt * 0.5;
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = 40;
        if (G.enemies.filter((e) => e.kind === 'guard').length < 6 + G.day / 3) G.spawnEnemy('guard', this.cur, { home: this.cur });
      }
      if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 1.5);
    }
    // 狼蛛 / 步甲：只在地表活动
    updateSurface(dt) {
      const G = this.G, w = this.world;
      const lair = w.lairX * T;
      const night = G.env.daylight < 0.4;
      const groundY = (x) => w.surf[U.clamp(Math.floor(x / T), 0, w.W - 1)] * T;
      let targetX = null;
      if (this.kind === 'spider') {
        if (this.hp < this.maxHp * 0.3) this.state = 'flee';
        if (this.state === 'flee') {
          targetX = lair;
          if (Math.abs(this.x - lair) < 10) { this.hp = Math.min(this.maxHp, this.hp + dt * 6); if (this.hp > this.maxHp * 0.8) this.state = 'go'; }
        } else {
          const v = this.pickSurfaceVictim(night ? 200 : 130);
          if (v) {
            if (U.dist(this.x, this.y, v.x, v.y) < this.r + v.r + 4) { this.attack(v, dt); this.vx = 0; this.surfaceDraw(groundY); return; }
            targetX = v.x;
          }
        }
      } else if (this.hostile && this.foe && !this.foe.dead) {
        const f = this.foe;
        if (U.dist(this.x, this.y, f.x, f.y) < this.r + f.r + 4) { this.attack(f, dt); this.surfaceDraw(groundY); return; }
        if (U.dist(this.x, this.y, f.x, f.y) < 160) targetX = f.x;
      }
      if (this.leaving && targetX == null) {
        targetX = this.x < w.pw / 2 ? -40 : w.pw + 40;
        if (this.x < 6 || this.x > w.pw - 6) { this.dead = true; return; }
      }
      if (targetX == null) {
        const range = this.kind === 'spider' ? (night ? 640 : 260) : 900;
        this.wanderX = this.wanderX == null || Math.abs(this.x - this.wanderX) < 8 || U.chance(dt * 0.1) ? U.clamp(lair + U.rand(-range, range), 40, w.pw - 40) : this.wanderX;
        targetX = this.wanderX;
      }
      const dir = Math.sign(targetX - this.x);
      const spd = this.speed * (targetX === this.wanderX ? 0.45 : 1) * (G.env.season === 'winter' ? 0.6 : 1);
      if (Math.abs(targetX - this.x) > 2) {
        this.x = U.clamp(this.x + dir * spd * dt, 2, w.pw - 2); this.ph += spd * dt * 0.22; this.dir = dir;
      }
      this.surfaceDraw(groundY);
    }
    pickSurfaceVictim(range) {
      const G = this.G, w = this.world;
      let best = null, bd = range;
      for (const a of G.ants) {
        if (a.dead || a.cur < 0 || w.underground(a.cur)) continue;
        if (this.kind === 'spider' && G.mods.nocturnal && G.env.daylight < 0.4 && U.chance(0.5)) continue;
        const d = Math.abs(a.x - this.x) + Math.abs(a.y - this.y) * 0.5;
        if (d < bd) { bd = d; best = a; }
      }
      return best;
    }
    surfaceDraw(groundY) {
      const lift = this.kind === 'spider' ? 11.5 : 6.5;
      this.y = groundY(this.x) - lift;
      this.cur = this.world.tileAt(this.x, this.y + lift - 2);
      this.angle = this.dir < 0 ? Math.PI : 0;
      this.flip = this.dir < 0 ? -1 : 1;
    }
    updateSegs() {
      let px = this.x, py = this.y;
      for (const s of this.segs) {
        const d = U.dist(px, py, s.x, s.y);
        if (d > 5.5) { s.x = px + (s.x - px) / d * 5.5; s.y = py + (s.y - py) / d * 5.5; }
        s.a = Math.atan2(py - s.y, px - s.x);
        px = s.x; py = s.y;
      }
    }

    draw(ctx, G) {
      const tint = this.hitT > 0 ? { c: '#ffffff', a: 0.7 } : null;
      const lx = Math.cos(this.angle) * this.lunge * 3, ly = Math.sin(this.angle) * this.lunge * 3;
      if (this.kind === 'centipede') { this.drawCentipede(ctx, G, tint); }
      else AE.Models.draw(ctx, this.spr, Math.floor(this.ph) & 7, this.x + lx, this.y + ly, this.angle, this.flip, 1, tint);
      this.drawHp(ctx, this.r + 8);
    }
    drawCentipede(ctx, G, tint) {
      const segs = this.segs, t = G.time;
      for (let k = segs.length - 1; k >= 0; k--) {
        const s = segs[k], sz = 5.2 - k * 0.12;
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a);
        // 每节一对足
        ctx.strokeStyle = '#7a3a10'; ctx.lineWidth = 1;
        const sw = Math.sin(t * 12 + k * 0.9) * 2;
        for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(sw * sd * 0.5 - 1, sd * (sz + 3.5)); ctx.stroke(); }
        const g = ctx.createRadialGradient(-1, -1.5, 0.5, 0, 0, sz * 1.3);
        g.addColorStop(0, '#f0a050'); g.addColorStop(0.5, '#b8501a'); g.addColorStop(1, '#4a1a06');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(0, 0, sz * 0.95, sz * 0.8, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,230,180,0.35)'; ctx.beginPath(); ctx.ellipse(-0.5, -sz * 0.4, sz * 0.5, sz * 0.18, 0, 0, TAU); ctx.fill();
        if (tint) { ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(0, 0, sz, sz, 0, 0, TAU); ctx.fill(); }
        ctx.restore();
      }
      ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.angle);
      ctx.fillStyle = '#5a1e06'; ctx.beginPath(); ctx.ellipse(2, 0, 6.5, 5.2, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#2a0a02'; ctx.lineWidth = 1.6;
      const op = 0.4 + this.lunge * 0.6;
      for (const sd of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(6, sd * 2); ctx.quadraticCurveTo(11, sd * (3 + op * 2), 10, sd * 0.5); ctx.stroke();
        ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(7, sd * 3); ctx.quadraticCurveTo(14, sd * (8 + Math.sin(t * 5) * 2), 19, sd * 10); ctx.stroke(); ctx.lineWidth = 1.6;
      }
      ctx.fillStyle = '#000'; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(5, sd * 2.4, 0.9, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
  }
  AE.Enemy = Enemy;

  /* ==========================================================================
     蚁群（经济 / 房间 / 繁育）
     ========================================================================== */
  class Colony {
    constructor(G) {
      this.G = G;
      this.food = 30; this.amber = 2;
      this.queue = []; this.auto = true;
      this.roles = { forage: 5, dig: 3, nurse: 2 };
      this.layT = 2; this.roleT = 0;
      this.rooms = { nursery: [], granary: [], barracks: [], fungus: [], queen: [] };
      this.fungusAcc = 0;
    }
    recount() {
      const w = this.G.world, R = this.rooms;
      for (const k in R) R[k].length = 0;
      for (let i = 0; i < w.N; i++) {
        const r = w.room[i];
        if (!r || r === ROOM.RIVAL || w.solid(i)) continue;
        const key = AE.ROOMDEF[r].key;
        if (R[key]) R[key].push(i);
      }
    }
    cap() { return Math.floor(20 + this.rooms.granary.length * 10 * this.G.mods.granaryMul); }
    foodFill() { return U.clamp(this.food / Math.max(1, this.cap()), 0, 1); }
    addFood(n) {
      const room = Math.max(0, this.cap() - this.food);
      const got = Math.min(room, n);
      this.food += got;
      return Math.round(got * 10) / 10;
    }
    soldierCap() { return 2 + this.rooms.barracks.length + this.G.mods.warCry; }
    soldierLoad() {
      const G = this.G;
      let n = 0;
      for (const a of G.ants) if (a.caste === 'soldier') n += 1; else if (a.caste === 'major') n += 2;
      for (const b of G.brood) if (b.caste === 'soldier') n += 1; else if (b.caste === 'major') n += 2;
      return n;
    }
    cost(caste) { const s = STATS[caste]; return { food: s.cost, amber: s.amber }; }
    canQueue(caste) {
      if (caste === 'major' && !this.G.mods.majors) return { ok: false, why: '需要进化「大型兵蚁」' };
      if (caste !== 'worker') {
        const need = caste === 'major' ? 2 : 1;
        if (this.soldierLoad() + this.queue.filter((q) => q !== 'worker').reduce((s, q) => s + (q === 'major' ? 2 : 1), 0) + need > this.soldierCap()) return { ok: false, why: '兵力已达上限，扩建兵营' };
      }
      return { ok: true };
    }
    enqueue(caste) {
      const c = this.canQueue(caste);
      if (!c.ok) { this.G.warn('q_' + caste, c.why); AE.Audio.error(); return false; }
      if (this.queue.length >= 8) { AE.Audio.error(); return false; }
      this.queue.push(caste); AE.Audio.click(); return true;
    }
    freeNurserySlot() {
      const G = this.G, w = G.world;
      const used = new Set(G.brood.map((b) => b.i));
      let best = -1, bd = Infinity;
      const q = G.queen;
      for (const i of this.rooms.nursery) {
        if (used.has(i) || !w.walk[i] || w.water[i] > 0.3) continue;
        const d = q ? U.dist2(w.cx(i), w.cy(i), q.x, q.y) : 0;
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    }
    update(dt) {
      const G = this.G;
      // 菌圃产出
      const fung = this.rooms.fungus.length;
      if (fung) {
        this.fungusAcc += fung * (2.2 / DAY) * dt * (G.env.season === 'winter' ? 0.8 : 1);
        if (this.fungusAcc >= 1) { const n = Math.floor(this.fungusAcc); this.fungusAcc -= n; this.addFood(n); G.stats.gathered += n; }
      }
      // 产卵
      this.layT -= dt;
      if (this.layT <= 0 && G.queen && !G.queen.dead) {
        this.layT = 1;
        // 自动工蚁：始终为明日黎明配给留足储备（含幼虫喂食）
        const season = G.env.season, coldSoon = season === 'autumn' || season === 'winter';
        const reserve = this.estUpkeep(1) * (coldSoon ? 4 : 1.15) + G.brood.length * 2 + 6;
        if (!this.queue.length && this.auto && G.brood.length < 6 && this.food >= STATS.worker.cost + STATS.worker.feeds + reserve) this.queue.push('worker');
        const next = this.queue[0];
        if (next) {
          const c = this.cost(next);
          const slot = this.freeNurserySlot();
          if (slot < 0) G.warn('nursery_full', '育婴室没有空位，蚁后暂停产卵。扩建育婴室！');
          else if (this.food < c.food || this.amber < c.amber) G.warn('lay_poor', '食物/琥珀不足，蚁后暂停产卵。');
          else {
            this.queue.shift();
            this.food -= c.food; this.amber -= c.amber;
            G.layEgg(slot, next);
            this.layT = 3.2 * G.mods.devMul;
          }
        }
      }
      // 分配职责
      this.roleT -= dt;
      if (this.roleT <= 0) { this.roleT = 1.5; this.assignRoles(); }
    }
    assignRoles() {
      const ws = this.G.ants.filter((a) => a.caste === 'worker' && !a.dead).sort((a, b) => a.id - b.id);
      const r = this.roles, tot = Math.max(1, r.forage + r.dig + r.nurse);
      const nF = Math.round(ws.length * r.forage / tot), nD = Math.round(ws.length * r.dig / tot);
      ws.forEach((a, k) => { a.role = k < nF ? 'forage' : k < nF + nD ? 'dig' : 'nurse'; });
    }
    // 预计某天黎明的消耗（ahead=1 表示明天）
    estUpkeep(ahead = 1) {
      const G = this.G;
      let need = 3;
      for (const a of G.ants) need += STATS[a.caste].upkeep;
      const winter = AE.Director.seasonOf(G.day + ahead) === 'winter';
      return Math.ceil(need * G.mods.upkeepMul * G.diff.upkeep * (winter ? 1.5 * G.mods.winterMul : 1));
    }
    upkeep() {
      const G = this.G;
      let need = 3;
      for (const a of G.ants) need += STATS[a.caste].upkeep;
      need *= G.mods.upkeepMul * G.diff.upkeep * (G.env.season === 'winter' ? 1.5 * G.mods.winterMul : 1);
      need = Math.ceil(need);
      const paid = Math.min(this.food, need);
      this.food -= paid;
      const deficit = need - paid;
      return { need, deficit };
    }
  }
  AE.Colony = Colony;
})();
