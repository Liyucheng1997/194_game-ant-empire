/* ==========================================================================
   蚂蚁帝国 · world.js
   瓦片世界（蚂蚁农场横截面）：地形生成、挖掘、可通行性、迷雾、光照、
   流体（雨水倒灌）与 Dijkstra 导航场
   ========================================================================== */
(function () {
  const AE = window.AE, U = AE.U, T = AE.T;
  AE.CHUNK = 16; // 渲染分块边长（格）

  const TL = AE.TL = { AIR: 0, TUNNEL: 1, DIRT: 2, CLAY: 3, ROCK: 4, BEDROCK: 5, GRASS: 6, ROOT: 7, AMBER: 8, CACHE: 9 };
  // hard: 基础挖掘秒数（工蚁）；absorb: 渗水速度
  const TDEF = AE.TDEF = [
    { key: 'air', name: '天空', solid: false },
    { key: 'tunnel', name: '隧道', solid: false },
    { key: 'dirt', name: '泥土', solid: true, hard: 1.1, absorb: 0.0028 },
    { key: 'clay', name: '黏土', solid: true, hard: 2.4, absorb: 0.0012 },
    { key: 'rock', name: '岩石', solid: true, hard: 7, majorOnly: true, absorb: 0 },
    { key: 'bedrock', name: '基岩', solid: true, hard: Infinity, absorb: 0 },
    { key: 'grass', name: '草皮', solid: true, hard: 0.9, absorb: 0.012 },
    { key: 'root', name: '树根', solid: true, hard: 3.2, absorb: 0.002 },
    { key: 'amber', name: '琥珀矿', solid: true, hard: 2.0, absorb: 0.001 },
    { key: 'cache', name: '种子窖', solid: true, hard: 1.0, absorb: 0.004 },
  ];
  const SOLID = new Uint8Array(TDEF.length);
  TDEF.forEach((d, i) => { SOLID[i] = d.solid ? 1 : 0; });

  const ROOM = AE.ROOM = { NONE: 0, QUEEN: 1, NURSERY: 2, GRANARY: 3, BARRACKS: 4, FUNGUS: 5, RIVAL: 6 };
  AE.ROOMDEF = [
    null,
    { key: 'queen', name: '王室', color: '#e7b54a', desc: '蚁后居所，帝国的心脏。' },
    { key: 'nursery', name: '育婴室', color: '#f2a3b8', desc: '每格容纳 1 个卵/幼虫/蛹。蚁后只会把卵产在空闲的育婴格中。' },
    { key: 'granary', name: '粮仓', color: '#e8c25a', desc: '每格储存 10 份食物。觅食蚁会把食物送到最近的粮仓。' },
    { key: 'barracks', name: '兵营', color: '#d9644a', desc: '兵蚁驻扎与休整处，在此缓慢回复生命。每格 +1 兵蚁上限。' },
    { key: 'fungus', name: '菌圃', color: '#7fe0c8', desc: '培育真菌：每格每天产出约 2 份食物，并照亮周围。' },
    { key: 'rival', name: '红蚁巢', color: '#c23a2a', desc: '敌对红蚁群的巢穴。' },
  ];

  const N8 = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];

  class World {
    constructor(seed) {
      this.seed = seed >>> 0;
      this.W = 200; this.H = 110;
      const N = this.N = this.W * this.H;
      this.pw = this.W * T; this.ph = this.H * T;
      this.tiles = new Uint8Array(N);
      this.room = new Uint8Array(N);
      this.desig = new Uint8Array(N);
      this.fog = new Uint8Array(N);       // 1 = 已探明
      this.water = new Float32Array(N);
      this.digP = new Float32Array(N);    // 挖掘进度 0..1
      this.walk = new Uint8Array(N);
      this.nx = new Float32Array(N); this.ny = new Float32Array(N); // 指向墙面的法线（蚂蚁贴墙爬行）
      this.sky = new Float32Array(N);     // 天光
      this.glow = new Float32Array(N);    // 房间/菌圃光
      this.trail = new Float32Array(N);   // 信息素
      this.surf = new Int16Array(this.W);
      this.version = 0; this.lightDirty = true;
      this.dirtyChunks = new Set();
      this.listeners = [];
      this.wTick = 0; this.rain = 0; this.waterDir = 1;
      this.mound = 0;
      this.generate();
      this.rebuildWalk(0, 0, this.W - 1, this.H - 1);
    }

    idx(tx, ty) { return ty * this.W + tx; }
    inb(tx, ty) { return tx >= 0 && ty >= 0 && tx < this.W && ty < this.H; }
    solid(i) { return SOLID[this.tiles[i]] === 1; }
    solidXY(tx, ty) { return !this.inb(tx, ty) || SOLID[this.tiles[ty * this.W + tx]] === 1; }
    tileAt(px, py) {
      const tx = Math.floor(px / T), ty = Math.floor(py / T);
      if (!this.inb(tx, ty)) return -1;
      return ty * this.W + tx;
    }
    cx(i) { return (i % this.W) * T + T / 2; }
    cy(i) { return Math.floor(i / this.W) * T + T / 2; }
    underground(i) { return Math.floor(i / this.W) >= this.surf[i % this.W]; }
    // 锚点：格子中心向墙面偏移，使蚂蚁"贴"在地面/墙壁/天花板上
    ax(i) { return this.cx(i) + this.nx[i] * 3.2; }
    ay(i) { return this.cy(i) + this.ny[i] * 3.2; }

    /* ----------------------------- 地形生成 ----------------------------- */
    generate() {
      const { W, H } = this;
      const rng = AE.RNG(this.seed), nz = AE.Noise(this.seed), nz2 = AE.Noise(this.seed + 911);
      const S0 = 24;
      this.nestX = 38; this.rivalX = 164; this.lairX = 100 + rng.int(-6, 6);
      for (let x = 0; x < W; x++) {
        let h = S0 + (nz.fbm(x * 0.022, 0.5) - 0.5) * 12 + (nz.fbm(x * 0.13, 3.3) - 0.5) * 2.4;
        const flat = (cx, r) => { const d = Math.abs(x - cx); if (d < r) h = U.lerp(S0, h, U.smooth(d / r)); };
        flat(this.nestX, 14); flat(this.rivalX, 12);
        this.surf[x] = Math.round(h);
      }
      const t = this.tiles;
      for (let ty = 0; ty < H; ty++) {
        for (let tx = 0; tx < W; tx++) {
          const i = ty * W + tx, s = this.surf[tx], d = ty - s;
          if (d < 0) { t[i] = TL.AIR; continue; }
          if (d === 0) { t[i] = TL.GRASS; continue; }
          let m = (d + (nz.fbm(tx * 0.06, ty * 0.06 + 40) - 0.5) * 10 > 24) ? TL.CLAY : TL.DIRT;
          const r = nz2.fbm(tx * 0.085, ty * 0.085);
          if (d > 4 && r > 0.665 - Math.min(0.09, d * 0.0013)) m = TL.ROCK;
          if (ty >= H - 2 || (ty >= H - 6 && nz.noise(tx * 0.35, 9.1) > 0.45 + (H - 1 - ty) * 0.1)) m = TL.BEDROCK;
          t[i] = m;
        }
      }
      // 天然洞穴（地下深处，藏着琥珀与危险）
      this.caves = [];
      for (let ty = 0; ty < H - 6; ty++) {
        for (let tx = 2; tx < W - 2; tx++) {
          const d = ty - this.surf[tx];
          if (d < 18) continue;
          const c = nz.fbm(tx * 0.05 + 50, ty * 0.085 + 20, 3);
          if (c > 0.685) t[ty * W + tx] = TL.TUNNEL;
        }
      }
      // 树根：从地表大树向下随机游走
      this.trees = [];
      const treeXs = [16, 74, 128, 186].map((x) => x + rng.int(-5, 5));
      for (const tx0 of treeXs) {
        this.trees.push({ x: tx0, w: rng.range(4.5, 6.5), hue: rng() });
        for (let k = 0; k < 6; k++) {
          let x = tx0 + rng.range(-1.5, 1.5), y = this.surf[tx0] + 1, dir = rng.range(-0.9, 0.9);
          const len = rng.int(10, 24);
          for (let s = 0; s < len; s++) {
            const ix = Math.round(x), iy = Math.round(y);
            if (!this.inb(ix, iy) || iy >= H - 6) break;
            const ii = iy * W + ix;
            if (SOLID[t[ii]] && t[ii] !== TL.BEDROCK) t[ii] = TL.ROOT;
            dir += rng.range(-0.35, 0.35); dir = U.clamp(dir, -1.2, 1.2);
            x += Math.sin(dir) * 0.9; y += Math.cos(dir) * 0.8;
          }
        }
      }
      // 琥珀矿 & 种子窖
      const blob = (type, n, dMin, dMax, rMin, rMax) => {
        for (let k = 0; k < n; k++) {
          const bx = rng.int(6, W - 7), by = this.surf[bx] + rng.int(dMin, dMax);
          if (Math.abs(bx - this.nestX) < 9 && by < this.surf[bx] + 16) continue;
          const r = rng.range(rMin, rMax);
          for (let y = Math.floor(by - r); y <= by + r; y++) for (let x = Math.floor(bx - r); x <= bx + r; x++) {
            if (!this.inb(x, y) || U.dist(x, y, bx, by) > r) continue;
            const ii = y * W + x;
            if (t[ii] === TL.DIRT || t[ii] === TL.CLAY) t[ii] = type;
          }
        }
      };
      blob(TL.AMBER, 22, 10, H - 34, 0.8, 1.7);
      blob(TL.CACHE, 16, 3, 26, 0.9, 1.6);

      // ---- 玩家初始巢穴 ----
      const s = this.surf[this.nestX];
      this.clearArea(this.nestX, s + 8, 16);
      this.carveLine(this.nestX, s, this.nestX, s + 7);
      this.carveRect(33, s + 8, 10, 4, ROOM.QUEEN);
      this.carveLine(27, s + 11, 33, s + 11);
      this.carveRect(21, s + 9, 6, 3, ROOM.NURSERY);
      this.carveLine(39, s + 4, 45, s + 4);
      this.carveRect(46, s + 2, 6, 3, ROOM.GRANARY);
      this.queenTile = this.idx(38, s + 11);
      // ---- 红蚁巢 ----
      const rs = this.surf[this.rivalX];
      this.clearArea(this.rivalX, rs + 10, 14);
      this.carveLine(this.rivalX, rs, this.rivalX, rs + 9);
      this.carveRect(this.rivalX - 6, rs + 10, 12, 4, ROOM.RIVAL);
      this.carveLine(this.rivalX - 6, rs + 13, this.rivalX - 12, rs + 15);
      this.carveRect(this.rivalX - 19, rs + 14, 7, 3, ROOM.RIVAL);
      this.carveLine(this.rivalX + 1, rs + 5, this.rivalX + 7, rs + 5);
      this.carveRect(this.rivalX + 7, rs + 3, 6, 3, ROOM.RIVAL);
      this.rivalTile = this.idx(this.rivalX, rs + 13);
      this.rivalEntrance = this.idx(this.rivalX, rs - 1);

      // ---- 迷雾：地表全可见，巢穴附近可见 ----
      for (let tx = 0; tx < W; tx++) for (let ty = 0; ty <= this.surf[tx] + 1 && ty < H; ty++) this.fog[ty * W + tx] = 1;
      this.reveal(this.nestX, s + 7, 13);

      // ---- 地表装饰 ----
      this.genDecor(rng);
    }

    clearArea(cx, cy, r) {
      for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
        if (!this.inb(x, y) || y <= this.surf[x]) continue;
        const i = y * this.W + x, tt = this.tiles[i];
        if (U.dist(x, y, cx, cy) > r) continue;
        if (tt === TL.ROCK || tt === TL.TUNNEL || tt === TL.AMBER || tt === TL.ROOT) {
          const d = y - this.surf[x];
          this.tiles[i] = d > 24 ? TL.CLAY : TL.DIRT;
        }
      }
    }
    carveLine(x0, y0, x1, y1) {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let k = 0; k <= n; k++) {
        const x = Math.round(U.lerp(x0, x1, k / n)), y = Math.round(U.lerp(y0, y1, k / n));
        if (this.inb(x, y)) this.tiles[y * this.W + x] = TL.TUNNEL;
      }
    }
    carveRect(x0, y0, w, h, room) {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
        if (!this.inb(x, y)) continue;
        const i = y * this.W + x;
        this.tiles[i] = TL.TUNNEL;
        if (room) this.room[i] = room;
      }
    }

    genDecor(rng) {
      const W = this.W;
      const d = this.decor = { blades: [], flowers: [], pebbles: [], shrooms: [], leaves: [], fossils: [] };
      for (let x = 0; x < W * T; x += rng.range(5, 11)) {
        const tx = Math.floor(x / T);
        if (Math.abs(tx - this.nestX) < 1 || Math.abs(tx - this.rivalX) < 1) continue;
        d.blades.push({ x, h: rng.range(14, 70) * (rng.chance(0.12) ? 2.2 : 1), lean: rng.range(-0.4, 0.4), w: rng.range(2.5, 6), tone: rng(), ph: rng.range(0, 6.28) });
      }
      for (let k = 0; k < 26; k++) d.flowers.push({ x: rng.range(40, W * T - 40), h: rng.range(70, 170), kind: rng.int(0, 2), ph: rng.range(0, 6.28), tone: rng() });
      for (let k = 0; k < 34; k++) d.pebbles.push({ x: rng.range(0, W * T), r: rng.range(5, 18), tone: rng(), sq: rng.range(0.55, 0.85) });
      for (let k = 0; k < 10; k++) d.shrooms.push({ x: rng.range(40, W * T - 40), h: rng.range(16, 40), r: rng.range(10, 24), kind: rng.int(0, 1) });
      for (let k = 0; k < 30; k++) d.leaves.push({ x: rng.range(0, W * T), r: rng.range(10, 22), a: rng.range(-0.3, 0.3), tone: rng() });
      // 地下的化石/骨头/小石子（纯装饰）
      for (let k = 0; k < 40; k++) d.fossils.push({ tx: rng.int(2, W - 3), ty: rng.int(30, this.H - 8), kind: rng.int(0, 3), a: rng.range(0, 6.28), s: rng.range(0.7, 1.3) });
    }

    /* ----------------------------- 可通行 & 锚点 ----------------------------- */
    rebuildWalk(x0, y0, x1, y1) {
      const { W, H } = this;
      x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W - 1, x1); y1 = Math.min(H - 1, y1);
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        const i = ty * W + tx;
        if (SOLID[this.tiles[i]]) { this.walk[i] = 0; this.nx[i] = this.ny[i] = 0; continue; }
        let sx = 0, sy = 0, any = false;
        for (let k = 0; k < 8; k++) {
          const dx = N8[k][0], dy = N8[k][1];
          if (this.solidXY(tx + dx, ty + dy)) { any = true; const wgt = k < 4 ? 1 : 0.45; sx += dx * wgt; sy += dy * wgt; }
        }
        // 天空最上方不可通行
        this.walk[i] = any && ty > 0 ? 1 : 0;
        const m = Math.hypot(sx, sy);
        if (m > 0.01) { this.nx[i] = sx / m; this.ny[i] = sy / m; } else { this.nx[i] = 0; this.ny[i] = any ? 1 : 0; }
      }
    }

    markChanged(tx, ty, r = 2) {
      this.rebuildWalk(tx - 2, ty - 2, tx + 2, ty + 2);
      const CH = AE.CHUNK;
      for (let y = ty - r; y <= ty + r; y += 1) for (let x = tx - r; x <= tx + r; x += 1) {
        if (!this.inb(x, y)) continue;
        this.dirtyChunks.add(Math.floor(x / CH) + ',' + Math.floor(y / CH));
      }
      this.version++; this.lightDirty = true;
      for (const fn of this.listeners) fn(tx, ty);
    }

    canDesignate(i, allowRock) {
      const tt = this.tiles[i];
      if (!SOLID[tt] || tt === TL.BEDROCK) return false;
      if (tt === TL.ROCK && !allowRock) return false;
      return true;
    }

    dig(i) {
      const tx = i % this.W, ty = Math.floor(i / this.W);
      const old = this.tiles[i];
      this.tiles[i] = TL.TUNNEL;
      this.desig[i] = 0; this.digP[i] = 0;
      this.reveal(tx, ty, 2.6);
      this.markChanged(tx, ty);
      return old;
    }

    reveal(cx, cy, r) {
      let changed = false;
      const r2 = r * r, CH = AE.CHUNK;
      for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        if (!this.inb(x, y)) continue;
        if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > r2) continue;
        const i = y * this.W + x;
        if (!this.fog[i]) {
          this.fog[i] = 1; changed = true;
          this.dirtyChunks.add(Math.floor(x / CH) + ',' + Math.floor(y / CH));
          // 揭示时影响邻块的圆角
          if (x % CH === 0) this.dirtyChunks.add((Math.floor(x / CH) - 1) + ',' + Math.floor(y / CH));
          if (x % CH === CH - 1) this.dirtyChunks.add((Math.floor(x / CH) + 1) + ',' + Math.floor(y / CH));
          if (y % CH === 0) this.dirtyChunks.add(Math.floor(x / CH) + ',' + (Math.floor(y / CH) - 1));
          if (y % CH === CH - 1) this.dirtyChunks.add(Math.floor(x / CH) + ',' + (Math.floor(y / CH) + 1));
        }
      }
      if (changed) this.lightDirty = true;
      return changed;
    }

    // 视觉上是否为实心（未探明的洞穴/矿物显示为普通土层）
    visualTile(i) {
      const tt = this.tiles[i];
      if (this.fog[i] || !this.underground(i)) return tt;
      if (tt === TL.ROCK || tt === TL.BEDROCK) return tt;
      const d = Math.floor(i / this.W) - this.surf[i % this.W];
      return d > 24 ? TL.CLAY : TL.DIRT;
    }

    /* ----------------------------- 光照 ----------------------------- */
    computeLight() {
      const { W, H, sky, glow, tiles } = this;
      sky.fill(0); glow.fill(0);
      for (let i = 0; i < this.N; i++) {
        if (tiles[i] === TL.AIR) sky[i] = 1;
        const r = this.room[i];
        if (!SOLID[tiles[i]] && this.fog[i]) {
          if (r === ROOM.FUNGUS) glow[i] = 1;
          else if (r === ROOM.QUEEN) glow[i] = 0.75;
          else if (r === ROOM.NURSERY) glow[i] = 0.5;
          else if (r) glow[i] = 0.4;
        }
      }
      const pass = (arr, fOpen, fSolid) => {
        for (let rep = 0; rep < 2; rep++) {
          for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
            const i = ty * W + tx, f = SOLID[tiles[i]] ? fSolid : fOpen;
            let v = arr[i];
            if (tx > 0) v = Math.max(v, arr[i - 1] * f);
            if (ty > 0) v = Math.max(v, arr[i - W] * f);
            arr[i] = v;
          }
          for (let ty = H - 1; ty >= 0; ty--) for (let tx = W - 1; tx >= 0; tx--) {
            const i = ty * W + tx, f = SOLID[tiles[i]] ? fSolid : fOpen;
            let v = arr[i];
            if (tx < W - 1) v = Math.max(v, arr[i + 1] * f);
            if (ty < H - 1) v = Math.max(v, arr[i + W] * f);
            arr[i] = v;
          }
        }
      };
      pass(sky, 0.86, 0.5);
      pass(glow, 0.8, 0.55);
      this.lightDirty = false;
    }

    /* ----------------------------- 流体：雨水倒灌 ----------------------------- */
    updateWater(dt, absorbMul) {
      this.wTick += dt;
      const step = 1 / 12;
      let steps = 0;
      while (this.wTick >= step && steps < 3) { this.wTick -= step; this.stepWater(absorbMul); steps++; }
    }
    stepWater(absorbMul = 1) {
      const { W, H, water: w, tiles } = this;
      // 降雨：落在地表，并从洞口汇入
      if (this.rain > 0) {
        const cols = Math.floor(this.rain * W * 0.2);
        for (let k = 0; k < cols; k++) {
          const tx = (Math.random() * W) | 0, ty = this.surf[tx] - 1;
          if (ty >= 0) w[ty * W + tx] += 0.05 * this.rain;
        }
        for (let tx = 1; tx < W - 1; tx++) {
          const top = this.surf[tx] * W + tx;
          if (!SOLID[tiles[top]]) w[top] += 0.04 * this.rain; // 洞口汇水
        }
      }
      this.waterDir = -this.waterDir;
      let total = 0;
      for (let ty = H - 2; ty >= 0; ty--) {
        for (let k = 0; k < W; k++) {
          const tx = this.waterDir > 0 ? k : W - 1 - k;
          const i = ty * W + tx;
          let v = w[i];
          if (v <= 0.002) { w[i] = 0; continue; }
          if (SOLID[tiles[i]]) { w[i] = 0; continue; }
          const j = i + W;
          if (!SOLID[tiles[j]]) {
            const space = 1 - w[j];
            if (space > 0) { const m = Math.min(v, space); v -= m; w[j] += m; }
          } else {
            const ab = (TDEF[tiles[j]].absorb || 0) * absorbMul;
            v = Math.max(0, v - ab);
          }
          if (v > 0.002) {
            const a = tx > 0 ? i - 1 : -1, b = tx < W - 1 ? i + 1 : -1;
            for (const n of this.waterDir > 0 ? [a, b] : [b, a]) {
              if (n < 0 || SOLID[tiles[n]]) continue;
              const diff = v - w[n];
              if (diff > 0.01) { const m = diff * 0.3; v -= m; w[n] += m; }
            }
          }
          // 地表蒸发
          if (tiles[i] === TL.AIR) v = Math.max(0, v - 0.006);
          w[i] = v; total += v;
        }
      }
      this.waterTotal = total;
    }

    /* ----------------------------- 信息素 ----------------------------- */
    addTrail(i, v) { this.trail[i] = Math.min(1, this.trail[i] + v); }
    decayTrail(dt) {
      const k = Math.pow(0.93, dt), tr = this.trail;
      for (let i = 0; i < tr.length; i++) if (tr[i] > 0.004) tr[i] *= k; else tr[i] = 0;
    }

    nearestWalkable(i, r = 3) {
      if (i >= 0 && this.walk[i]) return i;
      const tx = i % this.W, ty = Math.floor(i / this.W);
      let best = -1, bd = 1e9;
      for (let y = ty - r; y <= ty + r; y++) for (let x = tx - r; x <= tx + r; x++) {
        if (!this.inb(x, y)) continue;
        const j = y * this.W + x;
        if (!this.walk[j]) continue;
        const d = (x - tx) * (x - tx) + (y - ty) * (y - ty);
        if (d < bd) { bd = d; best = j; }
      }
      return best;
    }

    // 以 tile 为单位遍历邻居（用于导航）
    neighbors(i, out) {
      const W = this.W, tx = i % W, ty = (i / W) | 0;
      let n = 0;
      for (let k = 0; k < 8; k++) {
        const x = tx + N8[k][0], y = ty + N8[k][1];
        if (x < 0 || y < 0 || x >= W || y >= this.H) continue;
        const j = y * W + x;
        if (!this.walk[j]) continue;
        if (k >= 4) { // 对角：两侧不能都是实心
          if (SOLID[this.tiles[ty * W + x]] && SOLID[this.tiles[y * W + tx]]) continue;
        }
        out[n++] = j;
      }
      return n;
    }
  }
  AE.World = World;
  AE.SOLID = SOLID;

  /* ==========================================================================
     Dijkstra 导航场：多源最短路，单位沿梯度下降即可到达最近目标
     ========================================================================== */
  const nb = new Int32Array(8);
  AE.Field = class {
    constructor(world) { this.w = world; this.d = new Float32Array(world.N).fill(Infinity); this.heap = new AE.Heap(8192); this.version = -1; this.sources = 0; }
    compute(sources, opts = {}) {
      const w = this.w, d = this.d, heap = this.heap;
      d.fill(Infinity); heap.clear();
      const maxD = opts.maxD || Infinity;
      let ns = 0;
      for (const s of sources) {
        const i = typeof s === 'number' ? s : s.i;
        const c = typeof s === 'number' ? 0 : (s.c || 0);
        if (i < 0 || !w.walk[i]) continue;
        if (c < d[i]) { d[i] = c; heap.push(i, c); ns++; }
      }
      this.sources = ns;
      const W = w.W, water = w.water, avoidWater = opts.avoidWater !== false;
      while (heap.n > 0) {
        const i = heap.pop(), di = heap.lastPri;
        if (di > d[i]) continue;
        if (di > maxD) break;
        const n = w.neighbors(i, nb);
        for (let k = 0; k < n; k++) {
          const j = nb[k];
          const diag = (j - i !== 1 && j - i !== -1 && j - i !== W && j - i !== -W);
          let c = diag ? 1.414 : 1;
          if (avoidWater && water[j] > 0.45) c += 3;
          const nd = di + c;
          if (nd < d[j]) { d[j] = nd; heap.push(j, nd); }
        }
      }
      this.version = w.version;
    }
    // 从 i 出发向目标迈出的下一格；到达返回 -2，不可达返回 -1
    next(i) {
      const d = this.d;
      if (i < 0) return -1;
      if (d[i] === 0) return -2;
      if (d[i] === Infinity) return -1;
      const w = this.w, n = w.neighbors(i, nb);
      let best = -1, bv = d[i];
      for (let k = 0; k < n; k++) {
        const v = d[nb[k]] + Math.random() * 0.05;
        if (v < bv) { bv = v; best = nb[k]; }
      }
      return best;
    }
    reach(i) { return i >= 0 && this.d[i] < Infinity; }
  };
})();
