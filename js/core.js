/* ==========================================================================
   蚂蚁帝国 · core.js
   全局命名空间、数学工具、输入、相机、粒子系统、信息素网格、音效
   ========================================================================== */
window.Ant = window.Ant || {};

/* ----------------------------- 数学工具 ----------------------------- */
Ant.U = {
  clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
  lerp(a, b, t) { return a + (b - a) * t; },
  dist(ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; return Math.hypot(dx, dy); },
  dist2(ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; },
  angle(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); },
  // 角度插值（取最短路径）
  angleLerp(a, b, t) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  },
  rand(a, b) { return a + Math.random() * (b - a); },
  randInt(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); },
  pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; },
  chance(p) { return Math.random() < p; },
  // 圆角矩形路径
  roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  },
};

/* ----------------------------- 输入系统 ----------------------------- */
Ant.Input = (function () {
  const keys = {};
  const pressed = {}; // 本帧刚按下
  const map = {
    up: ['KeyW', 'ArrowUp'],
    down: ['KeyS', 'ArrowDown'],
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
    action: ['Space', 'KeyJ', 'Enter'],
    sprint: ['ShiftLeft', 'ShiftRight'],
  };
  let enabled = true;

  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (!keys[e.code]) pressed[e.code] = true;
    keys[e.code] = true;
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  function anyOf(codes) { return enabled && codes.some((c) => keys[c]); }
  function anyPressed(codes) { return enabled && codes.some((c) => pressed[c]); }

  return {
    setEnabled(v) { enabled = v; },
    down(action) { return anyOf(map[action] || []); },
    justPressed(action) { return anyPressed(map[action] || []); },
    // 归一化移动向量
    moveVec() {
      let x = 0, y = 0;
      if (this.down('left')) x -= 1;
      if (this.down('right')) x += 1;
      if (this.down('up')) y -= 1;
      if (this.down('down')) y += 1;
      const m = Math.hypot(x, y);
      if (m > 0) { x /= m; y /= m; }
      return { x, y, mag: m > 0 ? 1 : 0 };
    },
    endFrame() { for (const k in pressed) delete pressed[k]; },
  };
})();

/* ----------------------------- 相机 ----------------------------- */
Ant.Camera = class {
  constructor() { this.x = 0; this.y = 0; this.zoom = 1; this.shake = 0; this._sx = 0; this._sy = 0; }
  follow(tx, ty, dt) {
    this.x = Ant.U.lerp(this.x, tx, Math.min(1, dt * 5));
    this.y = Ant.U.lerp(this.y, ty, Math.min(1, dt * 5));
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 3);
      const s = this.shake * 10;
      this._sx = Ant.U.rand(-s, s);
      this._sy = Ant.U.rand(-s, s);
    } else { this._sx = this._sy = 0; }
  }
  addShake(v) { this.shake = Math.min(1.4, this.shake + v); }
  apply(ctx, vw, vh) {
    ctx.translate(vw / 2, vh / 2);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x + this._sx, -this.y + this._sy);
  }
  // 屏幕->世界
  toWorld(sx, sy, vw, vh) {
    return { x: (sx - vw / 2) / this.zoom + this.x, y: (sy - vh / 2) / this.zoom + this.y };
  }
};

/* ----------------------------- 粒子系统 ----------------------------- */
Ant.Particles = class {
  constructor() { this.list = []; }
  spawn(o) {
    this.list.push(Object.assign({
      x: 0, y: 0, vx: 0, vy: 0, life: 1, maxLife: 1,
      size: 3, color: '#fff', grav: 0, drag: 0.9, shape: 'circle', spin: 0, rot: 0,
    }, o));
  }
  // 便捷发射器
  burst(x, y, opts = {}) {
    const n = opts.count || 8;
    for (let i = 0; i < n; i++) {
      const a = Ant.U.rand(0, Math.PI * 2);
      const sp = Ant.U.rand(opts.speedMin ?? 20, opts.speedMax ?? 90);
      this.spawn({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: Ant.U.rand(opts.lifeMin ?? 0.3, opts.lifeMax ?? 0.8),
        maxLife: 1, size: Ant.U.rand(opts.sizeMin ?? 2, opts.sizeMax ?? 5),
        color: opts.color || '#f6b23a', grav: opts.grav ?? 0, drag: opts.drag ?? 0.92,
        shape: opts.shape || 'circle', spin: Ant.U.rand(-6, 6), rot: Ant.U.rand(0, 6.28),
      });
    }
  }
  update(dt) {
    const l = this.list;
    for (let i = l.length - 1; i >= 0; i--) {
      const p = l[i];
      p.life -= dt;
      if (p.life <= 0) { l.splice(i, 1); continue; }
      p.vy += p.grav * dt;
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
  }
  draw(ctx) {
    const l = this.list;
    for (let i = 0; i < l.length; i++) {
      const p = l[i];
      const a = Ant.U.clamp(p.life / (p.maxLife || 1), 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.shape === 'square') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
};

/* --------------------------- 信息素网格 ---------------------------
   觅食蚁沿途铺设信息素；随时间蒸发。用低分辨率网格存储浓度。
   ------------------------------------------------------------------ */
Ant.Pheromone = class {
  constructor(world, cell = 26) {
    this.cell = cell;
    this.cols = Math.ceil(world.w / cell);
    this.rows = Math.ceil(world.h / cell);
    this.grid = new Float32Array(this.cols * this.rows);
  }
  idx(cx, cy) { return cy * this.cols + cx; }
  add(x, y, amount) {
    const cx = Math.floor(x / this.cell), cy = Math.floor(y / this.cell);
    if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) return;
    const i = this.idx(cx, cy);
    this.grid[i] = Math.min(1, this.grid[i] + amount);
  }
  update(dt) {
    const g = this.grid;
    const decay = Math.pow(0.86, dt); // 蒸发
    for (let i = 0; i < g.length; i++) if (g[i] > 0.001) g[i] *= decay; else g[i] = 0;
  }
  draw(ctx, view) {
    const c = this.cell, g = this.grid;
    const x0 = Math.max(0, Math.floor(view.x0 / c));
    const y0 = Math.max(0, Math.floor(view.y0 / c));
    const x1 = Math.min(this.cols, Math.ceil(view.x1 / c));
    const y1 = Math.min(this.rows, Math.ceil(view.y1 / c));
    for (let cy = y0; cy < y1; cy++) {
      for (let cx = x0; cx < x1; cx++) {
        const v = g[this.idx(cx, cy)];
        if (v <= 0.02) continue;
        ctx.globalAlpha = v * 0.5;
        ctx.fillStyle = '#7ef7c8';
        const px = cx * c, py = cy * c;
        ctx.beginPath();
        ctx.arc(px + c / 2, py + c / 2, c * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
};

/* ----------------------------- 音效（WebAudio 合成，无需资源） ----------------------------- */
Ant.Audio = (function () {
  let ctx = null, master = null, muted = false;
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.28;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type = 'sine', vol = 1, slideTo = null) {
    if (muted) return;
    const c = ensure(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(vol, c.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g); g.connect(master);
    o.start(); o.stop(c.currentTime + dur + 0.02);
  }
  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    pickup() { tone(660, 0.12, 'triangle', 0.6, 990); },
    feed() { tone(520, 0.14, 'sine', 0.5, 780); },
    dig() { tone(120, 0.09, 'sawtooth', 0.35, 70); },
    deliver() { tone(440, 0.1, 'triangle', 0.5, 660); tone(660, 0.12, 'triangle', 0.4, 880); },
    hit() { tone(180, 0.1, 'square', 0.5, 90); },
    hurt() { tone(240, 0.18, 'sawtooth', 0.5, 110); },
    promote() {
      const c = ensure(); if (!c || muted) return;
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.5), i * 110));
    },
    win() {
      [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.5), i * 140));
    },
    lose() { tone(300, 0.5, 'sawtooth', 0.5, 90); },
  };
})();
