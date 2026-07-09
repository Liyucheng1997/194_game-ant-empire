/* ==========================================================================
   蚂蚁帝国 · entities.js
   蚂蚁绘制（分节身体 + 三足步态动画）、玩家、NPC、幼虫/卵、食物、蚁后、敌人
   ========================================================================== */
(function () {
  const U = Ant.U;

  /* ------------------ 工种外观配置（符合真实蚂蚁形态差异） ------------------ */
  const CASTE = {
    nurse:   { body: '#d59a52', dark: '#8a5a2a', head: '#c98a40', accent: '#ffe0a0', head_r: 7.0, mand: 5,  scale: 0.95 },
    builder: { body: '#c07f3a', dark: '#7a4d22', head: '#a86a30', accent: '#ffd493', head_r: 7.2, mand: 6,  scale: 1.0 },
    storer:  { body: '#c88a3c', dark: '#83531f', head: '#b0742c', accent: '#ffdc98', head_r: 7.0, mand: 5,  scale: 1.0 },
    forager: { body: '#8f4c26', dark: '#5a2f16', head: '#7a3f1f', accent: '#e0a86a', head_r: 7.0, mand: 6,  scale: 1.02 },
    soldier: { body: '#4a2f1c', dark: '#241209', head: '#8a2418', accent: '#c85a3a', head_r: 9.6, mand: 11, scale: 1.18 },
    // NPC / 敌方
    worker:  { body: '#b9803e', dark: '#7a4d22', head: '#a06a30', accent: '#e8c088', head_r: 6.8, mand: 5,  scale: 0.9 },
    raider:  { body: '#5a1414', dark: '#2a0808', head: '#7a1010', accent: '#ff5a4d', head_r: 8.0, mand: 9,  scale: 1.05 },
  };

  const LEG_DIRS = [55, 92, 132]; // 前/中/后 足与体轴夹角（度）

  /* ------------------ 核心：绘制一只蚂蚁 ------------------ */
  function drawAnt(ctx, o) {
    const c = CASTE[o.caste] || CASTE.worker;
    const s = (o.scale || 1) * (c.scale || 1);
    const phase = o.legPhase || 0;
    const alpha = o.alpha == null ? 1 : o.alpha;

    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.globalAlpha = alpha;

    // 落地阴影（柔和，光来自左上 → 影落右下）
    ctx.save();
    const sh = ctx.createRadialGradient(3 * s, 7 * s, 2, 3 * s, 7 * s, 22 * s);
    sh.addColorStop(0, 'rgba(0,0,0,0.36)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.ellipse(3 * s, 7 * s, 22 * s, 9 * s, 0, 0, 6.28);
    ctx.fill();
    ctx.restore();

    ctx.rotate(o.angle);
    ctx.scale(s, s);

    // ---- 腿（先画，位于身体下方）----
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;         // 左 -1 / 右 +1
      const li = i % 3;
      const attachX = [-3, 1, 5][li];
      const baseDeg = LEG_DIRS[li] * side;
      // 三足步态：对角腿同相
      const groupOff = ((li + (side < 0 ? 1 : 0)) % 2) * Math.PI;
      const swing = Math.sin(phase + groupOff) * 0.34;
      const ang = (baseDeg * Math.PI) / 180 + swing;
      const legLen = 15;
      const fx = attachX + Math.cos(ang) * legLen;
      const fy = Math.sin(ang) * legLen;
      // 膝关节（向外顶出）
      const kx = attachX + Math.cos(ang) * legLen * 0.55 + Math.cos(ang) * 0 - Math.sin(ang) * 2 * side;
      const ky = Math.sin(ang) * legLen * 0.55 + Math.cos(ang) * 2 * side;
      ctx.strokeStyle = c.dark;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(attachX, side * 2);
      ctx.lineTo(kx, ky);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      // 足尖
      ctx.fillStyle = c.dark;
      ctx.beginPath(); ctx.arc(fx, fy, 1.4, 0, 6.28); ctx.fill();
    }

    // ---- 触角 ----
    const antWig = Math.sin((o.time || 0) * 4 + o.x * 0.05) * 0.18;
    ctx.strokeStyle = c.dark;
    ctx.lineWidth = 1.8;
    for (const sd of [-1, 1]) {
      const a0 = (0.5 * sd) + antWig * sd;
      const bx = 15, by = sd * 3;
      const mx = bx + Math.cos(a0) * 6, my = by + Math.sin(a0) * 6 * sd;
      const ex = mx + Math.cos(a0 - 0.6 * sd) * 7, ey = my + Math.sin(a0 - 0.6 * sd) * 7 * sd;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.stroke();
      ctx.fillStyle = c.dark;
      ctx.beginPath(); ctx.arc(ex, ey, 1.5, 0, 6.28); ctx.fill();
    }

    // ---- 腹部 gaster ----
    bodyBlob(ctx, -16, 0, 13, 10.5, c.body, c.dark, c.accent);
    // 腹部节纹
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1;
    for (let k = 1; k <= 2; k++) {
      ctx.beginPath();
      ctx.ellipse(-16, 0, 13 - k * 3.5, 10.5 - k * 2.6, 0, -1.1, 1.1);
      ctx.stroke();
    }

    // 腰节 petiole
    ctx.fillStyle = c.dark;
    ctx.beginPath(); ctx.arc(-5.5, 0, 2.6, 0, 6.28); ctx.fill();

    // 胸部 thorax
    bodyBlob(ctx, 1, 0, 8, 6.2, c.body, c.dark, c.accent);

    // 颈
    ctx.fillStyle = c.dark;
    ctx.beginPath(); ctx.arc(8, 0, 2.2, 0, 6.28); ctx.fill();

    // 头
    bodyBlob(ctx, 14, 0, c.head_r, c.head_r * 0.92, c.head, c.dark, c.accent);
    // 复眼
    ctx.fillStyle = 'rgba(15,10,6,0.9)';
    ctx.beginPath(); ctx.arc(15.5, -c.head_r * 0.55, 1.7, 0, 6.28); ctx.fill();
    ctx.beginPath(); ctx.arc(15.5, c.head_r * 0.55, 1.7, 0, 6.28); ctx.fill();

    // 大颚 mandibles
    const open = o.mandibleOpen || 0;
    ctx.strokeStyle = c.dark;
    ctx.lineWidth = c.mand > 8 ? 3 : 2;
    for (const sd of [-1, 1]) {
      const spread = (0.35 + open * 0.5) * sd;
      const bx = 14 + c.head_r * 0.8, by = sd * 2.5;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(
        bx + c.mand * 0.7, by + spread * c.mand * 0.5,
        bx + c.mand, by + spread * c.mand * 0.9
      );
      ctx.stroke();
    }

    // 兵蚁头部红纹
    if (o.caste === 'soldier' || o.caste === 'raider') {
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(11, -3); ctx.lineTo(16, 0); ctx.lineTo(11, 3); ctx.stroke();
    }

    ctx.restore(); // 回到未旋转（世界坐标已平移）

    // ---- 携带物 ----
    if (o.carrying) {
      const cx = o.x + Math.cos(o.angle) * 22 * s;
      const cy = o.y + Math.sin(o.angle) * 22 * s;
      drawFoodIcon(ctx, cx, cy, o.carrying, 0.85 * s);
    }

    // 玩家高光环
    if (o.glow) {
      ctx.save();
      ctx.globalAlpha = 0.5 + Math.sin((o.time || 0) * 4) * 0.15;
      ctx.strokeStyle = 'rgba(255,220,120,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(o.x, o.y, 22 * s, 0, 6.28); ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function bodyBlob(ctx, x, y, rx, ry, col, dark, accent) {
    // 主体：左上受光的球面渐变
    const g = ctx.createRadialGradient(x - rx * 0.32, y - ry * 0.42, 1, x + rx * 0.15, y + ry * 0.2, rx * 1.15);
    g.addColorStop(0, accent);
    g.addColorStop(0.3, col);
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, 6.28);
    ctx.fill();
    // 下侧阴影（顶亮底暗 → 更圆润立体）
    const us = ctx.createLinearGradient(x, y - ry, x, y + ry);
    us.addColorStop(0, 'rgba(255,255,255,0)');
    us.addColorStop(0.6, 'rgba(0,0,0,0)');
    us.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = us;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, 6.28);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, 6.28);
    ctx.stroke();
    // 高光点
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.34, y - ry * 0.46, rx * 0.26, ry * 0.2, 0, 0, 6.28);
    ctx.fill();
  }

  /* ------------------ 食物图标 ------------------ */
  const FOOD = {
    seed:    { emoji: '🌰', label: '种子', color: '#c8923f', value: 1 },
    honey:   { emoji: '🍯', label: '蜜露', color: '#ffcf4a', value: 1 },
    crumb:   { emoji: '🍞', label: '面包屑', color: '#e8c07a', value: 1 },
    leaf:    { emoji: '🌿', label: '叶片', color: '#7ec850', value: 1 },
    aphid:   { emoji: '🐛', label: '蚜虫蜜', color: '#a8d84a', value: 2 },
  };
  function drawFoodIcon(ctx, x, y, type, scale) {
    scale = scale || 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const f = FOOD[type] || FOOD.seed;
    // 底光
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 11);
    g.addColorStop(0, f.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, 6.28); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.font = '16px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(f.emoji, 0, 0);
    ctx.restore();
  }

  /* ============================ 玩家 ============================ */
  Ant.Player = class {
    constructor(x, y) {
      this.x = x; this.y = y;
      this.vx = 0; this.vy = 0;
      this.angle = -Math.PI / 2;
      this.radius = 10;
      this.speed = 175;
      this.hp = 100; this.maxHp = 100;
      this.stamina = 100; this.maxStam = 100;
      this.carrying = null;
      this.caste = 'nurse';
      this.legPhase = 0;
      this.time = 0;
      this.attackCd = 0;
      this.mandibleOpen = 0;
      this.invuln = 0;
    }
    update(dt, world) {
      this.time += dt;
      this.attackCd = Math.max(0, this.attackCd - dt);
      this.invuln = Math.max(0, this.invuln - dt);
      const mv = Ant.Input.moveVec();
      const sprinting = Ant.Input.down('sprint') && this.stamina > 1 && mv.mag > 0;
      let spd = this.speed * (sprinting ? 1.7 : 1);
      if (this.carrying) spd *= 0.86;

      if (sprinting) this.stamina = Math.max(0, this.stamina - dt * 34);
      else this.stamina = Math.min(this.maxStam, this.stamina + dt * 20);

      // 加速 / 摩擦
      const ax = mv.x * spd, ay = mv.y * spd;
      this.vx = U.lerp(this.vx, ax, Math.min(1, dt * 12));
      this.vy = U.lerp(this.vy, ay, Math.min(1, dt * 12));

      const nx = this.x + this.vx * dt;
      const ny = this.y + this.vy * dt;
      // 轴向滑动碰撞
      if (world.isWalkable(nx, this.y)) this.x = nx; else this.vx *= -0.2;
      if (world.isWalkable(this.x, ny)) this.y = ny; else this.vy *= -0.2;

      if (mv.mag > 0) {
        this.angle = U.angleLerp(this.angle, Math.atan2(mv.y, mv.x), Math.min(1, dt * 14));
        this.legPhase += Math.hypot(this.vx, this.vy) * dt * 0.11;
      }
      this.mandibleOpen = U.lerp(this.mandibleOpen, this.attackCd > 0.2 ? 1 : (this.carrying ? 0.5 : 0), dt * 12);
    }
    draw(ctx) {
      drawAnt(ctx, {
        x: this.x, y: this.y, angle: this.angle, caste: this.caste,
        legPhase: this.legPhase, time: this.time, carrying: this.carrying,
        glow: true, mandibleOpen: this.mandibleOpen, scale: 1.05,
        alpha: this.invuln > 0 ? (Math.sin(this.time * 40) > 0 ? 0.4 : 1) : 1,
      });
    }
    hurt(dmg, kx, ky) {
      if (this.invuln > 0) return false;
      this.hp = Math.max(0, this.hp - dmg);
      this.invuln = 0.8;
      this.vx += (kx || 0); this.vy += (ky || 0);
      return true;
    }
  };

  /* ============================ NPC 蚂蚁（环境氛围） ============================ */
  Ant.Npc = class {
    constructor(world, home, caste) {
      this.world = world;
      this.home = home;
      this.caste = caste || 'worker';
      const p = world.randPointIn(home);
      this.x = p.x; this.y = p.y;
      this.angle = U.rand(0, 6.28);
      this.legPhase = 0; this.time = U.rand(0, 6);
      this.target = this._newTarget();
      this.speed = U.rand(45, 80);
      this.carrying = U.chance(0.25) ? U.pick(['seed', 'crumb', 'leaf']) : null;
      this.pauseT = 0;
    }
    _newTarget() { return this.world.randPointIn(this.home); }
    update(dt) {
      this.time += dt;
      if (this.pauseT > 0) { this.pauseT -= dt; return; }
      const d = U.dist(this.x, this.y, this.target.x, this.target.y);
      if (d < 12) {
        this.target = this._newTarget();
        if (U.chance(0.4)) this.pauseT = U.rand(0.4, 1.6);
        if (U.chance(0.2)) this.carrying = this.carrying ? null : U.pick(['seed', 'crumb', 'leaf']);
        return;
      }
      const a = U.angle(this.x, this.y, this.target.x, this.target.y);
      this.angle = U.angleLerp(this.angle, a, Math.min(1, dt * 6));
      const nx = this.x + Math.cos(a) * this.speed * dt;
      const ny = this.y + Math.sin(a) * this.speed * dt;
      if (this.world.isWalkable(nx, ny)) { this.x = nx; this.y = ny; this.legPhase += this.speed * dt * 0.11; }
      else this.target = this._newTarget();
    }
    draw(ctx) {
      drawAnt(ctx, { x: this.x, y: this.y, angle: this.angle, caste: this.caste,
        legPhase: this.legPhase, time: this.time, carrying: this.carrying, scale: 0.9, alpha: 0.96 });
    }
  };

  /* ============================ 幼虫 / 卵 / 蛹 ============================ */
  Ant.Larva = class {
    constructor(x, y, stage) {
      this.x = x; this.y = y;
      this.stage = stage || 'larva';   // egg | larva | pupa | grown
      this.hunger = U.rand(0.3, 0.7);
      this.fed = 0;
      this.need = 2;
      this.t = U.rand(0, 6);
      this.pupaT = 0;
      this.wig = U.rand(0, 6.28);
      this.dead = false;
    }
    update(dt) {
      this.t += dt;
      if (this.stage === 'larva') {
        this.hunger = Math.min(1, this.hunger + dt * 0.028);
      } else if (this.stage === 'pupa') {
        this.pupaT += dt;
        if (this.pupaT > 3.5) { this.stage = 'grown'; this.dead = true; }
      }
    }
    feed() {
      if (this.stage !== 'larva') return false;
      this.hunger = Math.max(0, this.hunger - 0.5);
      this.fed++;
      if (this.fed >= this.need) { this.stage = 'pupa'; this.pupaT = 0; return 'pupa'; }
      return 'fed';
    }
    get hungry() { return this.stage === 'larva' && this.hunger > 0.55; }
    draw(ctx) {
      ctx.save();
      ctx.translate(this.x, this.y);
      // 阴影
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(0, 4, 12, 5, 0, 0, 6.28); ctx.fill();

      if (this.stage === 'egg') {
        ctx.fillStyle = '#fff6e0';
        ctx.beginPath(); ctx.ellipse(0, 0, 6, 8, 0.3, 0, 6.28); ctx.fill();
        ctx.strokeStyle = 'rgba(200,170,120,0.6)'; ctx.lineWidth = 1; ctx.stroke();
      } else if (this.stage === 'pupa') {
        // 蛹（茧）
        ctx.fillStyle = '#dcc189';
        ctx.beginPath(); ctx.ellipse(0, 0, 9, 13, 0, 0, 6.28); ctx.fill();
        ctx.strokeStyle = 'rgba(150,120,70,0.7)'; ctx.lineWidth = 1;
        for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(-8, i * 5); ctx.lineTo(8, i * 5); ctx.stroke(); }
        // 隐约的小蚁轮廓
        ctx.fillStyle = 'rgba(120,80,40,0.25)';
        ctx.beginPath(); ctx.ellipse(0, -3, 4, 6, 0, 0, 6.28); ctx.fill();
      } else if (this.stage === 'larva') {
        const wig = Math.sin(this.t * 3 + this.wig) * 0.25;
        ctx.rotate(wig);
        // 蛴螬状身体（C 形分节）
        const g = ctx.createLinearGradient(-10, -6, 10, 6);
        g.addColorStop(0, '#fff4de'); g.addColorStop(1, '#f0d9a8');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-11, 2);
        ctx.quadraticCurveTo(-6, -9, 4, -8);
        ctx.quadraticCurveTo(12, -6, 11, 2);
        ctx.quadraticCurveTo(6, 8, -2, 7);
        ctx.quadraticCurveTo(-9, 6, -11, 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(210,180,130,0.8)'; ctx.lineWidth = 1;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.ellipse(-6 + i * 4, -1 + i * 0.4, 3.4 - i * 0.2, 6 - i * 0.6, 0.3, 0, 6.28);
          ctx.stroke();
        }
        // 小头
        ctx.fillStyle = '#e8c98a';
        ctx.beginPath(); ctx.arc(7, -4, 3.4, 0, 6.28); ctx.fill();
        ctx.fillStyle = 'rgba(90,60,30,0.8)';
        ctx.beginPath(); ctx.arc(8.5, -5, 0.9, 0, 6.28); ctx.fill();

        // 饥饿气泡
        if (this.hungry) {
          const bob = Math.sin(this.t * 5) * 2;
          ctx.font = '13px serif'; ctx.textAlign = 'center';
          ctx.fillText('🍽️', 0, -18 + bob);
        }
      }
      ctx.restore();
    }
  };

  /* ============================ 蚁后 ============================ */
  Ant.Queen = class {
    constructor(x, y) {
      this.x = x; this.y = y; this.angle = 0; this.time = 0; this.legPhase = 0;
      this.hp = 100; this.maxHp = 100;
    }
    update(dt) { this.time += dt; this.legPhase = Math.sin(this.time) * 2; }
    draw(ctx) {
      const o = { x: this.x, y: this.y, time: this.time };
      ctx.save();
      ctx.translate(this.x, this.y);
      // 阴影
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(0, 8, 34, 12, 0, 0, 6.28); ctx.fill();
      ctx.rotate(this.angle);
      // 翅痕
      ctx.fillStyle = 'rgba(220,235,255,0.22)';
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(-6, sd * 10, 16, 7, sd * 0.5, 0, 6.28); ctx.fill();
      }
      ctx.restore();
      // 巨大的身体：复用 drawAnt 放大 + 皇后腹部
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.scale(2.0, 2.0);
      // 超长腹部
      bodyBlob(ctx, -20, 0, 20, 13, '#6a3a1e', '#3a1c0c', '#c88a4a');
      ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 0.8;
      for (let k = 1; k <= 3; k++) { ctx.beginPath(); ctx.ellipse(-20, 0, 20 - k * 4.5, 13 - k * 3, 0, -1.1, 1.1); ctx.stroke(); }
      bodyBlob(ctx, 2, 0, 10, 8, '#7a4423', '#3a1c0c', '#c88a4a');
      bodyBlob(ctx, 16, 0, 8, 7.4, '#8a2a18', '#3a1008', '#d06a3a');
      ctx.restore();
      // 王冠
      const bob = Math.sin(this.time * 2) * 2;
      ctx.font = '22px serif'; ctx.textAlign = 'center';
      ctx.fillText('👑', this.x, this.y - 30 + bob);
    }
  };

  /* ============================ 敌人 ============================ */
  Ant.Enemy = class {
    constructor(kind, x, y) {
      this.kind = kind;                 // 'spider' | 'raider'
      this.x = x; this.y = y;
      this.angle = 0; this.time = U.rand(0, 6); this.legPhase = 0;
      this.dead = false; this.hitFlash = 0;
      if (kind === 'spider') {
        this.hp = 60; this.maxHp = 60; this.speed = 62; this.dmg = 18; this.radius = 22; this.atkCd = 0;
      } else { // raider 敌方兵蚁
        this.hp = 34; this.maxHp = 34; this.speed = 78; this.dmg = 10; this.radius = 12; this.atkCd = 0;
      }
    }
    update(dt, target) {
      this.time += dt;
      this.hitFlash = Math.max(0, this.hitFlash - dt);
      this.atkCd = Math.max(0, this.atkCd - dt);
      if (!target) return;
      const a = U.angle(this.x, this.y, target.x, target.y);
      this.angle = U.angleLerp(this.angle, a, Math.min(1, dt * 6));
      const d = U.dist(this.x, this.y, target.x, target.y);
      if (d > this.radius + 14) {
        this.x += Math.cos(a) * this.speed * dt;
        this.y += Math.sin(a) * this.speed * dt;
        this.legPhase += this.speed * dt * 0.1;
      }
    }
    hurt(dmg) {
      this.hp -= dmg; this.hitFlash = 0.12;
      if (this.hp <= 0) this.dead = true;
      return this.dead;
    }
    draw(ctx) {
      if (this.kind === 'raider') {
        drawAnt(ctx, { x: this.x, y: this.y, angle: this.angle, caste: 'raider',
          legPhase: this.legPhase, time: this.time, scale: 1.0, mandibleOpen: 0.6 });
        if (this.hitFlash > 0) this._flash(ctx, 16);
        this._hpbar(ctx, 16);
        return;
      }
      // 蜘蛛
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(0, 6, 26, 10, 0, 0, 6.28); ctx.fill();
      ctx.rotate(this.angle);
      // 8 条腿
      ctx.strokeStyle = '#241a12'; ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const side = i < 4 ? -1 : 1;
        const li = i % 4;
        const base = (30 + li * 34) * (Math.PI / 180) * side + (li - 1.5) * 0.1;
        const sw = Math.sin(this.legPhase + li + (side > 0 ? 3 : 0)) * 0.28;
        const ang = base + sw;
        const L = 30;
        const kx = Math.cos(ang) * L * 0.5, ky = Math.sin(ang) * L * 0.5;
        const fx = Math.cos(ang) * L, fy = Math.sin(ang) * L;
        ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(kx, ky - 4 * side); ctx.lineTo(fx, fy); ctx.stroke();
      }
      // 身体
      bodyBlob(ctx, -10, 0, 15, 13, '#3a2a1e', '#160f0a', '#5a4436');
      bodyBlob(ctx, 8, 0, 9, 8, '#2a1e16', '#0f0a06', '#4a382a');
      // 螯 + 毒牙
      ctx.fillStyle = '#8a1010';
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(15, sd * 4, 3, 0, 6.28); ctx.fill(); }
      // 眼
      ctx.fillStyle = '#ff4a3a';
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(11, sd * 3, 1.6, 0, 6.28); ctx.fill(); }
      ctx.restore();
      if (this.hitFlash > 0) this._flash(ctx, 26);
      this._hpbar(ctx, 30);
    }
    _flash(ctx, r) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.hitFlash * 5;
      ctx.fillStyle = '#ff5a4d';
      ctx.beginPath(); ctx.arc(this.x, this.y, r, 0, 6.28); ctx.fill();
      ctx.restore();
    }
    _hpbar(ctx, off) {
      if (this.hp >= this.maxHp) return;
      const w = 34, x = this.x - w / 2, y = this.y - off;
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x, y, w, 5);
      ctx.fillStyle = '#ff5a4d'; ctx.fillRect(x, y, w * (this.hp / this.maxHp), 5);
    }
  };

  /* ------------------ 导出 ------------------ */
  Ant.drawAnt = drawAnt;
  Ant.drawFoodIcon = drawFoodIcon;
  Ant.FOOD = FOOD;
})();
