/* ==========================================================================
   蚂蚁帝国 · world.js
   蚁巢横截面（蚂蚁农场视角）：天空、分层土壤、按深度分布的巢室与蜿蜒隧道、
   可挖掘扩建区。地形做立体化处理（挖掘投影 + 内壁暗角 + 斜面倒角 + 地面聚光），
   静态地形预渲染到离屏画布。
   真实结构参考：入口竖井 → 上层育婴/储粮（近地表、温暖）→ 中层真菌园/深窖
   → 深处蚁后室（最受保护）→ 侧翼兵营/弃料室 → 最深哨望室。
   ========================================================================== */
(function () {
  const U = Ant.U;

  function seg(x1, y1, x2, y2, r) { return { x1, y1, x2, y2, r }; }
  function mkRng(seed) { return () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }; }

  Ant.World = class {
    constructor() {
      this.w = 2600;
      this.h = 2180;
      this.grassY = 590;
      this.skyTop = 0;

      // 地表活动带（觅食）：草线正下方的表层土
      this.surface = { x: 60, y: 598, w: 2480, h: 120 };
      this.entrance = { x: 1300, y: 560 };

      // 初始巢室（按深度分层）
      this.chambers = [
        { key: 'atrium',   name: '前厅',   x: 1160, y: 700,  w: 280, h: 150 },
        { key: 'nursery',  name: '育婴室', x: 470,  y: 840,  w: 340, h: 220 },
        { key: 'granary',  name: '粮仓',   x: 1790, y: 840,  w: 350, h: 220 },
        { key: 'queen',    name: '蚁后室', x: 1080, y: 1360, w: 440, h: 330, royal: true },
        { key: 'barracks', name: '兵营',   x: 1740, y: 1450, w: 350, h: 250 },
      ];

      // 初始隧道
      this.tunnels = [
        seg(1300, 600, 1300, 770, 30),     // 入口竖井 → 前厅
        seg(1300, 840, 1300, 1090, 28),    // 前厅 → 主干道
        seg(560, 1090, 2040, 1090, 28),    // 主干道（横向大动脉）
        seg(800, 900, 1170, 795, 20),      // 育婴室 → 前厅（斜巷）
        seg(1430, 795, 1800, 900, 20),     // 前厅 → 粮仓（斜巷）
        seg(640, 1040, 640, 1090, 22),     // 育婴室 → 主干道
        seg(1960, 1040, 1960, 1090, 22),   // 粮仓 → 主干道
        seg(1300, 1090, 1300, 1360, 28),   // 主干道 → 蚁后室（王室竖井）
        seg(1500, 1500, 1740, 1560, 24),   // 蚁后室 → 兵营
      ];

      // 可挖掘扩建（建筑蚁阶段）；每个入口(marker)都紧贴既有可通行区域
      this.expansions = [
        { name: '真菌园', dug: false, marker: { x: 640, y: 1105 },
          chambers: [{ key: 'garden', name: '真菌园', x: 470, y: 1180, w: 330, h: 220 }],
          tunnels: [seg(640, 1090, 640, 1200, 22)] },
        { name: '深窖', dug: false, marker: { x: 1960, y: 1105 },
          chambers: [{ key: 'cellar', name: '深窖', x: 1780, y: 1180, w: 340, h: 220 }],
          tunnels: [seg(1960, 1090, 1960, 1200, 22)] },
        { name: '弃料室', dug: false, marker: { x: 620, y: 1112 },
          chambers: [{ key: 'midden', name: '弃料室', x: 300, y: 1250, w: 280, h: 200 }],
          tunnels: [seg(600, 1090, 460, 1260, 24)] },
        { name: '哨望室', dug: false, marker: { x: 1300, y: 1712 },
          chambers: [{ key: 'lookout', name: '哨望室', x: 1150, y: 1820, w: 340, h: 210 }],
          tunnels: [seg(1300, 1690, 1300, 1840, 26)] },
      ];

      this.zones = {};
      this._indexZones();
      this._decor = this._genDecor();
      this.offscreen = null;
      this.prerender();
    }

    _indexZones() {
      const all = this.chambers.concat(...this.expansions.map((e) => e.chambers));
      for (const c of all) this.zones[c.key] = { rect: c, cx: c.x + c.w / 2, cy: c.y + c.h / 2 };
      this.zones.surface = { rect: this.surface, cx: this.surface.x + this.surface.w / 2, cy: this.surface.y + this.surface.h / 2 };
    }

    // ---------------- 碰撞 ----------------
    _inRect(x, y, r, pad = 0) { return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad; }
    _inCapsule(x, y, t) {
      const dx = t.x2 - t.x1, dy = t.y2 - t.y1, len2 = dx * dx + dy * dy || 1;
      let tt = U.clamp(((x - t.x1) * dx + (y - t.y1) * dy) / len2, 0, 1);
      const px = t.x1 + dx * tt, py = t.y1 + dy * tt;
      return U.dist2(x, y, px, py) <= t.r * t.r;
    }
    isWalkable(x, y) {
      if (this._inRect(x, y, this.surface)) return true;
      for (const c of this.chambers) if (this._inRect(x, y, c)) return true;
      for (const t of this.tunnels) if (this._inCapsule(x, y, t)) return true;
      for (const e of this.expansions) {
        if (!e.dug) continue;
        for (const c of e.chambers) if (this._inRect(x, y, c)) return true;
        for (const t of e.tunnels) if (this._inCapsule(x, y, t)) return true;
      }
      return false;
    }
    randPointIn(rect, tries = 40) {
      for (let i = 0; i < tries; i++) {
        const x = U.rand(rect.x + 24, rect.x + rect.w - 24);
        const y = U.rand(rect.y + 24, rect.y + rect.h - 24);
        if (this.isWalkable(x, y)) return { x, y };
      }
      return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
    }
    dig(expansion) { expansion.dug = true; this._indexZones(); this.prerender(); }

    // ---------------- 装饰 ----------------
    _genDecor() {
      const rnd = mkRng(1337);
      const pebbles = [];
      for (let i = 0; i < 700; i++) pebbles.push({ x: rnd() * this.w, y: this.grassY + rnd() * (this.h - this.grassY), r: 1 + rnd() * 3.6, tone: rnd() });
      const roots = [];
      for (let i = 0; i < 34; i++) { const x = rnd() * this.w, y = this.grassY + 30 + rnd() * (this.h - this.grassY - 60); roots.push({ x, y, len: 70 + rnd() * 190, ang: rnd() * 6.28, curl: (rnd() - 0.5) * 2 }); }
      const grass = [];
      for (let i = 0; i < 300; i++) grass.push({ x: (i / 300) * this.w + rnd() * 8, h: 10 + rnd() * 24, lean: (rnd() - 0.5) * 7, tone: rnd() });
      const clouds = [];
      for (let i = 0; i < 6; i++) clouds.push({ x: rnd() * this.w, y: 60 + rnd() * 260, s: 0.7 + rnd() * 1.5 });
      return { pebbles, roots, grass, clouds };
    }

    // ---------------- 预渲染 ----------------
    prerender() {
      const cv = this.offscreen || document.createElement('canvas');
      cv.width = this.w; cv.height = this.h;
      const g = cv.getContext('2d');
      g.clearRect(0, 0, this.w, this.h);

      this._paintSky(g);
      this._paintSoil(g);
      this._paintGrass(g);

      // 汇总所有可见地形
      const shapes = [{ type: 'rect', r: this.surface, kind: 'surface' }];
      for (const c of this.chambers) shapes.push({ type: 'rect', r: c, kind: 'chamber', name: c.name, royal: c.royal });
      for (const t of this.tunnels) shapes.push({ type: 'cap', t, kind: 'tunnel' });
      for (const e of this.expansions) {
        if (!e.dug) continue;
        for (const c of e.chambers) shapes.push({ type: 'rect', r: c, kind: 'chamber', name: c.name });
        for (const t of e.tunnels) shapes.push({ type: 'cap', t, kind: 'tunnel' });
      }

      // 立体三遍：挖掘投影 → 内壁 → 斜面倒角
      for (const s of shapes) this._crevice(g, s);
      for (const s of shapes) this._interior(g, s);
      for (const s of shapes) this._bevel(g, s);

      this._entranceGlow(g);
      this._labels(g, shapes);

      this.offscreen = cv;
    }

    _paintSky(g) {
      const sky = g.createLinearGradient(0, 0, 0, this.grassY);
      sky.addColorStop(0, '#7fbfe6'); sky.addColorStop(0.5, '#a9d6ec'); sky.addColorStop(1, '#e6f1de');
      g.fillStyle = sky; g.fillRect(0, 0, this.w, this.grassY);
      // 太阳
      const sun = g.createRadialGradient(2180, 190, 18, 2180, 190, 160);
      sun.addColorStop(0, 'rgba(255,248,214,1)'); sun.addColorStop(0.3, 'rgba(255,232,150,0.85)'); sun.addColorStop(1, 'rgba(255,232,150,0)');
      g.fillStyle = sun; g.beginPath(); g.arc(2180, 190, 160, 0, 6.28); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (const c of this._decor.clouds) this._cloud(g, c.x, c.y, c.s);
      // 远山
      g.fillStyle = 'rgba(150,190,150,0.45)';
      g.beginPath(); g.moveTo(0, this.grassY);
      for (let x = 0; x <= this.w; x += 120) g.lineTo(x, this.grassY - 40 - Math.sin(x * 0.004) * 34 - Math.cos(x * 0.011) * 18);
      g.lineTo(this.w, this.grassY); g.closePath(); g.fill();
    }

    _paintSoil(g) {
      // 地质分层：表土 → 底土 → 深层黏土（越深越暗越冷）
      const strata = [
        [this.grassY, '#5d3d22'], [this.grassY + 180, '#4c311b'],
        [this.grassY + 520, '#3c2515'], [this.grassY + 940, '#2c1a0d'], [this.h, '#1e1108'],
      ];
      const soil = g.createLinearGradient(0, this.grassY, 0, this.h);
      const span = this.h - this.grassY;
      for (const [y, col] of strata) soil.addColorStop(U.clamp((y - this.grassY) / span, 0, 1), col);
      g.fillStyle = soil; g.fillRect(0, this.grassY, this.w, span);

      // 层理线
      g.strokeStyle = 'rgba(0,0,0,0.14)'; g.lineWidth = 2;
      for (const depth of [190, 360, 540, 760, 980, 1240, 1520]) {
        const y = this.grassY + depth; g.beginPath(); g.moveTo(0, y);
        for (let x = 0; x <= this.w; x += 90) g.lineTo(x, y + Math.sin(x * 0.006 + depth) * 8);
        g.stroke();
      }
      // 卵石纹理
      for (const p of this._decor.pebbles) {
        g.fillStyle = p.tone < 0.5 ? 'rgba(255,220,170,0.05)' : 'rgba(0,0,0,0.18)';
        g.beginPath(); g.arc(p.x, p.y, p.r, 0, 6.28); g.fill();
      }
      // 根系
      g.strokeStyle = 'rgba(96,64,34,0.5)'; g.lineWidth = 2.5;
      for (const r of this._decor.roots) {
        g.beginPath(); g.moveTo(r.x, r.y);
        const ex = r.x + Math.cos(r.ang) * r.len, ey = r.y + Math.abs(Math.sin(r.ang)) * r.len * 0.7 + 20;
        g.quadraticCurveTo(r.x + r.curl * 40, (r.y + ey) / 2, ex, ey); g.stroke();
      }
    }

    _paintGrass(g) {
      const turf = g.createLinearGradient(0, this.grassY - 14, 0, this.grassY + 26);
      turf.addColorStop(0, '#7dbd4c'); turf.addColorStop(0.5, '#5c9a37'); turf.addColorStop(1, 'rgba(90,60,32,0)');
      g.fillStyle = turf; g.fillRect(0, this.grassY - 14, this.w, 40);
      for (const b of this._decor.grass) {
        g.strokeStyle = b.tone < 0.5 ? '#6fae3f' : '#84cc4f'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(b.x, this.grassY - 6);
        g.quadraticCurveTo(b.x + b.lean * 0.5, this.grassY - 6 - b.h * 0.6, b.x + b.lean, this.grassY - 6 - b.h); g.stroke();
      }
      g.fillStyle = 'rgba(110,110,110,0.55)';
      for (let i = 0; i < 8; i++) { const x = 200 + i * 300 + (i % 2) * 60; g.beginPath(); g.ellipse(x, this.grassY - 4, 16, 7, 0, 0, 6.28); g.fill(); }
    }

    // 挖掘投影：在土壤里投下柔和暗影，突出"被掏空"的立体感
    _crevice(g, s) {
      g.save();
      g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 22;
      g.shadowOffsetY = 6;
      this._shapePath(g, s); g.fillStyle = 'rgba(24,14,6,0.95)'; g.fill();
      g.restore();
    }

    // 内壁：地面渐变 + 边缘暗角(AO) + 顶部悬垂阴影 + 地面聚光
    _interior(g, s) {
      const b = this._shapeBounds(s);
      g.save();
      this._shapePath(g, s); g.clip();

      const surface = s.kind === 'surface';
      const fg = g.createLinearGradient(0, b.y, 0, b.y + b.h);
      if (surface) { fg.addColorStop(0, '#7a5636'); fg.addColorStop(1, '#8a6540'); }
      else if (s.royal) { fg.addColorStop(0, '#6e4c2c'); fg.addColorStop(0.5, '#7d572f'); fg.addColorStop(1, '#8f6534'); }
      else { fg.addColorStop(0, '#5c3f26'); fg.addColorStop(0.45, '#6f4d2e'); fg.addColorStop(1, '#805a38'); }
      g.fillStyle = fg; g.fillRect(b.x, b.y, b.w, b.h);

      // 边缘暗角
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const ao = g.createRadialGradient(cx, cy, Math.min(b.w, b.h) * 0.18, cx, cy, Math.max(b.w, b.h) * 0.62);
      ao.addColorStop(0, 'rgba(0,0,0,0)'); ao.addColorStop(1, 'rgba(0,0,0,0.42)');
      g.fillStyle = ao; g.fillRect(b.x, b.y, b.w, b.h);

      // 顶部悬垂阴影
      const th = Math.min(46, b.h * 0.5);
      const top = g.createLinearGradient(0, b.y, 0, b.y + th);
      top.addColorStop(0, 'rgba(0,0,0,0.5)'); top.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = top; g.fillRect(b.x, b.y, b.w, th);

      // 地面聚光
      const floor = g.createRadialGradient(cx, b.y + b.h - 6, 4, cx, b.y + b.h - 6, b.w * 0.55);
      floor.addColorStop(0, surface ? 'rgba(255,236,180,0.16)' : 'rgba(255,214,150,0.13)');
      floor.addColorStop(1, 'rgba(255,214,150,0)');
      g.fillStyle = floor; g.fillRect(b.x, b.y, b.w, b.h);

      // 巢室地面细节（卵石 + 真菌）
      if (s.kind === 'chamber') this._chamberFloor(g, s);
      // 皇室金晕
      if (s.royal) {
        const rg = g.createRadialGradient(cx, cy, 6, cx, cy, b.w * 0.5);
        rg.addColorStop(0, 'rgba(255,196,84,0.12)'); rg.addColorStop(1, 'rgba(255,196,84,0)');
        g.fillStyle = rg; g.fillRect(b.x, b.y, b.w, b.h);
      }
      g.restore();
    }

    _chamberFloor(g, s) {
      const r = s.r, rnd = mkRng(Math.floor(r.x * 13 + r.y));
      for (let i = 0; i < 6; i++) {
        const x = r.x + 16 + rnd() * (r.w - 32), y = r.y + r.h - 6 - rnd() * 20, rr = 1.5 + rnd() * 3;
        g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.2)' : 'rgba(255,220,170,0.09)';
        g.beginPath(); g.ellipse(x, y, rr, rr * 0.6, 0, 0, 6.28); g.fill();
      }
      const nf = 2 + Math.floor(rnd() * 2);
      for (let k = 0; k < nf; k++) {
        const x = r.x + 24 + rnd() * (r.w - 48), y = r.y + r.h - 8 - rnd() * 10, hh = 6 + rnd() * 9;
        g.strokeStyle = 'rgba(120,90,60,0.9)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - hh); g.stroke();
        const gl = g.createRadialGradient(x, y - hh, 1, x, y - hh, 8);
        gl.addColorStop(0, 'rgba(150,255,210,0.95)'); gl.addColorStop(1, 'rgba(150,255,210,0)');
        g.fillStyle = gl; g.beginPath(); g.arc(x, y - hh, 8, 0, 6.28); g.fill();
      }
    }

    // 斜面倒角：顶亮底暗的描边，强化"凿开的立体边"
    _bevel(g, s) {
      const b = this._shapeBounds(s);
      const grad = g.createLinearGradient(0, b.y, 0, b.y + b.h);
      grad.addColorStop(0, 'rgba(230,186,120,0.9)');
      grad.addColorStop(0.45, 'rgba(150,100,58,0.5)');
      grad.addColorStop(1, 'rgba(22,13,6,0.92)');
      this._shapePath(g, s); g.lineWidth = 5; g.strokeStyle = grad; g.stroke();
      // 内侧细高光线
      this._shapePath(g, s); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,226,170,0.14)'; g.stroke();
    }

    _entranceGlow(g) {
      const x = this.entrance.x, y = this.grassY;
      const gl = g.createRadialGradient(x, y, 6, x, y + 120, 200);
      gl.addColorStop(0, 'rgba(255,236,180,0.22)'); gl.addColorStop(1, 'rgba(255,236,180,0)');
      g.fillStyle = gl; g.beginPath(); g.moveTo(x - 120, y); g.lineTo(x + 120, y); g.lineTo(x + 70, y + 260); g.lineTo(x - 70, y + 260); g.closePath(); g.fill();
    }

    _labels(g, shapes) {
      g.textAlign = 'center';
      for (const s of shapes) {
        if (s.kind !== 'chamber') continue;
        g.font = (s.royal ? '800 18px' : '700 15px') + ' "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = s.royal ? 'rgba(255,206,110,0.72)' : 'rgba(246,178,58,0.5)';
        g.fillText(s.name, s.r.x + s.r.w / 2, s.r.y + 26);
      }
    }

    _cloud(g, x, y, s) {
      g.beginPath();
      g.ellipse(x, y, 46 * s, 24 * s, 0, 0, 6.28);
      g.ellipse(x + 34 * s, y + 6 * s, 34 * s, 20 * s, 0, 0, 6.28);
      g.ellipse(x - 34 * s, y + 8 * s, 30 * s, 18 * s, 0, 0, 6.28);
      g.fill();
    }
    _shapePath(g, s) {
      if (s.type === 'rect') { U.roundRect(g, s.r.x, s.r.y, s.r.w, s.r.h, 26); }
      else {
        const t = s.t, dx = t.x2 - t.x1, dy = t.y2 - t.y1, len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len, r = t.r;
        g.beginPath();
        g.moveTo(t.x1 + nx * r, t.y1 + ny * r);
        g.lineTo(t.x2 + nx * r, t.y2 + ny * r);
        g.arc(t.x2, t.y2, r, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
        g.lineTo(t.x1 - nx * r, t.y1 - ny * r);
        g.arc(t.x1, t.y1, r, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
        g.closePath();
      }
    }
    _shapeBounds(s) {
      if (s.type === 'rect') return { x: s.r.x, y: s.r.y, w: s.r.w, h: s.r.h };
      const t = s.t;
      return { x: Math.min(t.x1, t.x2) - t.r, y: Math.min(t.y1, t.y2) - t.r, w: Math.abs(t.x2 - t.x1) + t.r * 2, h: Math.abs(t.y2 - t.y1) + t.r * 2 };
    }

    draw(ctx) { ctx.drawImage(this.offscreen, 0, 0); }
  };
})();
