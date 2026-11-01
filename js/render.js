/* ==========================================================================
   蚂蚁帝国 · render.js
   场景渲染：土层材质纹理、分块缓存（圆润隧道 + 内阴影）、天空/季节/天气、
   地表植被、房间装饰、水体、信息素、光照与迷雾遮罩
   ========================================================================== */
(function () {
  const AE = window.AE, U = AE.U, T = AE.T, TL = AE.TL, ROOM = AE.ROOM;
  const CS = 2;                 // 分块缓存分辨率倍数
  const TAU = Math.PI * 2;

  /* ----------------------------- 材质纹理 ----------------------------- */
  const TEX = {};
  function makeTex(key, base, opts) {
    const S = 128, c = U.canvas(S * CS, S * CS), x = c.getContext('2d');
    x.scale(CS, CS);
    const rng = AE.RNG(opts.seed || 7);
    x.fillStyle = base; x.fillRect(0, 0, S, S);
    const wrap = (fn) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { x.save(); x.translate(dx, dy); fn(); x.restore(); } };
    // 大块色斑
    for (let k = 0; k < (opts.blots || 40); k++) {
      const px = rng() * S, py = rng() * S, r = rng.range(6, 18), col = rng.chance(0.5) ? opts.dark : opts.light;
      wrap(() => { x.fillStyle = U.rgba(col, rng.range(0.08, 0.2)); x.beginPath(); x.ellipse(px, py, r, r * rng.range(0.4, 0.9), rng() * 3, 0, TAU); x.fill(); });
    }
    // 颗粒
    for (let k = 0; k < (opts.grains || 900); k++) {
      const px = rng() * S, py = rng() * S, r = rng.range(0.3, 1.1);
      x.fillStyle = U.rgba(rng.chance(0.5) ? opts.dark : opts.light, rng.range(0.25, 0.6));
      x.fillRect(px, py, r, r);
    }
    // 卵石
    for (let k = 0; k < (opts.pebbles || 0); k++) {
      const px = rng() * S, py = rng() * S, r = rng.range(0.9, 2.6), col = rng.pick(opts.pebbleCols);
      wrap(() => {
        x.fillStyle = 'rgba(0,0,0,0.3)'; x.beginPath(); x.ellipse(px + 0.5, py + 0.7, r, r * 0.75, 0, 0, TAU); x.fill();
        const g = x.createRadialGradient(px - r * 0.3, py - r * 0.3, 0.2, px, py, r);
        g.addColorStop(0, U.shade(col, 0.18)); g.addColorStop(1, U.shade(col, -0.15));
        x.fillStyle = g; x.beginPath(); x.ellipse(px, py, r, r * 0.75, 0, 0, TAU); x.fill();
      });
    }
    // 纤维/裂纹
    for (let k = 0; k < (opts.fibers || 0); k++) {
      const px = rng() * S, py = rng() * S, len = rng.range(6, 22);
      wrap(() => {
        x.strokeStyle = U.rgba(opts.fiberCol || opts.dark, rng.range(0.25, 0.5)); x.lineWidth = rng.range(0.4, 1.2);
        x.beginPath(); x.moveTo(px, py);
        x.quadraticCurveTo(px + rng.range(-3, 3), py + len / 2, px + rng.range(-2, 2), py + len); x.stroke();
      });
    }
    for (let k = 0; k < (opts.cracks || 0); k++) {
      let px = rng() * S, py = rng() * S;
      x.strokeStyle = U.rgba(opts.dark, 0.6); x.lineWidth = 0.6;
      x.beginPath(); x.moveTo(px, py);
      for (let s = 0; s < 5; s++) { px += rng.range(-6, 6); py += rng.range(-6, 6); x.lineTo(px, py); }
      x.stroke();
    }
    const pat = x.createPattern(c, 'repeat');
    if (pat.setTransform) pat.setTransform(new DOMMatrix().scale(1 / CS));
    TEX[key] = { canvas: c, pattern: pat };
  }
  function buildTextures() {
    makeTex('dirt', '#6a4428', { dark: '#3e2614', light: '#93633c', pebbles: 7, pebbleCols: ['#6e5a46', '#5a4a3a', '#7a6650'], seed: 1, blots: 70 });
    makeTex('clay', '#7b4630', { dark: '#4a2516', light: '#a2603c', pebbles: 3, pebbleCols: ['#6a4a38'], cracks: 6, seed: 2, blots: 70 });
    makeTex('rock', '#5d5853', { dark: '#36322e', light: '#8b857c', cracks: 14, seed: 3, grains: 500, blots: 70 });
    makeTex('bedrock', '#2a2624', { dark: '#141110', light: '#4a4440', cracks: 10, seed: 4 });
    makeTex('grass', '#4e3220', { dark: '#2c1a0e', light: '#6e4a2c', fibers: 30, fiberCol: '#b49058', seed: 5 });
    makeTex('root', '#6a4a30', { dark: '#3a2616', light: '#9a7450', fibers: 70, fiberCol: '#2e1c0e', seed: 6, grains: 300 });
    makeTex('back', '#2b1b10', { dark: '#120a05', light: '#3e2918', pebbles: 4, pebbleCols: ['#33261c'], seed: 8, blots: 60 });
  }
  const MAT = { [TL.DIRT]: 'dirt', [TL.CLAY]: 'clay', [TL.ROCK]: 'rock', [TL.BEDROCK]: 'bedrock', [TL.GRASS]: 'grass', [TL.ROOT]: 'root', [TL.AMBER]: 'dirt', [TL.CACHE]: 'dirt' };

  /* ----------------------------- 分块缓存 ----------------------------- */
  const CH = AE.CHUNK, CPX = CH * T;
  const MARGIN = 2;
  let scratch = null;
  class ChunkCache {
    constructor(world) {
      this.w = world; this.map = new Map(); this.order = [];
      this.maxChunks = 64;
      if (!scratch) scratch = U.canvas((CH + MARGIN * 2) * T * CS, (CH + MARGIN * 2) * T * CS);
    }
    invalidateAll() { for (const v of this.map.values()) v.dirty = true; }
    get(cx, cy, allowBuild) {
      const key = cx + ',' + cy;
      let e = this.map.get(key);
      if (e && this.w.dirtyChunks.has(key)) { e.dirty = true; this.w.dirtyChunks.delete(key); }
      if (!e) {
        if (!allowBuild) return null;
        if (this.map.size >= this.maxChunks) {
          const old = this.order.shift(); const oe = this.map.get(old);
          this.map.delete(old);
          e = { c: oe.c, dirty: true };
        } else e = { c: U.canvas(CPX * CS, CPX * CS), dirty: true };
        this.map.set(key, e); this.w.dirtyChunks.delete(key);
      } else {
        const oi = this.order.indexOf(key); if (oi >= 0) this.order.splice(oi, 1);
      }
      this.order.push(key);
      if (e.dirty) {
        if (!allowBuild) return e;
        this.render(e.c, cx, cy); e.dirty = false; e.built = true;
      }
      return e;
    }
    render(canvas, cx, cy) {
      const w = this.w, ctx = canvas.getContext('2d');
      const x0 = cx * CH, y0 = cy * CH;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(CS, 0, 0, CS, -x0 * T * CS, -y0 * T * CS);

      // 1) 洞壁背景：地表以下全部铺上
      ctx.fillStyle = TEX.back.pattern;
      ctx.beginPath();
      for (let tx = x0; tx < x0 + CH; tx++) {
        if (tx >= w.W) break;
        const sy = Math.max(w.surf[tx], y0);
        ctx.rect(tx * T, sy * T, T, (y0 + CH - sy) * T);
      }
      ctx.fill();
      // 洞壁深度渐暗
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fill();

      // 2) 土层：在 scratch 上绘制实心格 → 挖出圆润的空洞
      const sc = scratch.getContext('2d');
      const mx = (x0 - MARGIN) * T, my = (y0 - MARGIN) * T;
      sc.setTransform(1, 0, 0, 1, 0, 0);
      sc.globalCompositeOperation = 'source-over';
      sc.clearRect(0, 0, scratch.width, scratch.height);
      sc.setTransform(CS, 0, 0, CS, -mx * CS, -my * CS);
      const groups = {};
      const xa = x0 - MARGIN, xb = x0 + CH + MARGIN, ya = y0 - MARGIN, yb = y0 + CH + MARGIN;
      for (let ty = ya; ty < yb; ty++) for (let tx = xa; tx < xb; tx++) {
        if (!w.inb(tx, ty)) continue;
        const vt = w.visualTile(ty * w.W + tx);
        if (!AE.SOLID[vt]) continue;
        const m = MAT[vt];
        (groups[m] || (groups[m] = [])).push(tx, ty);
      }
      for (const m in groups) {
        const g = groups[m];
        sc.fillStyle = TEX[m].pattern;
        sc.beginPath();
        for (let k = 0; k < g.length; k += 2) sc.rect(g[k] * T - 0.5, g[k + 1] * T - 0.5, T + 1, T + 1);
        sc.fill();
      }
      // 深度变暗 + 地层色带
      const surfY = 24 * T;
      const dg = sc.createLinearGradient(0, surfY, 0, w.ph);
      dg.addColorStop(0, 'rgba(255,220,170,0.08)'); dg.addColorStop(0.12, 'rgba(0,0,0,0)'); dg.addColorStop(1, 'rgba(0,0,10,0.45)');
      sc.globalCompositeOperation = 'source-atop';
      sc.fillStyle = dg; sc.fillRect(mx, my, (CH + MARGIN * 2) * T, (CH + MARGIN * 2) * T);
      // 矿物/种子窖/化石（逐格装饰）
      for (let ty = ya; ty < yb; ty++) for (let tx = xa; tx < xb; tx++) {
        if (!w.inb(tx, ty)) continue;
        const i = ty * w.W + tx, vt = w.visualTile(i);
        if (vt === TL.AMBER) drawAmberTile(sc, tx, ty, i);
        else if (vt === TL.CACHE) drawCacheTile(sc, tx, ty, i);
        else if (vt === TL.GRASS) drawTopsoil(sc, tx, ty, i);
      }
      for (const f of w.decor.fossils) {
        if (f.tx < xa || f.tx >= xb || f.ty < ya || f.ty >= yb) continue;
        if (!w.solid(f.ty * w.W + f.tx)) continue;
        drawFossil(sc, f);
      }
      // 挖空：非实心格画圆 + 相邻连接
      sc.globalCompositeOperation = 'destination-out';
      sc.fillStyle = '#000';
      sc.beginPath();
      const R = T * 0.64;
      for (let ty = ya; ty < yb; ty++) for (let tx = xa; tx < xb; tx++) {
        if (!w.inb(tx, ty)) continue;
        const i = ty * w.W + tx;
        if (AE.SOLID[w.visualTile(i)]) continue;
        const px = tx * T + T / 2, py = ty * T + T / 2;
        sc.moveTo(px + R, py); sc.arc(px, py, R, 0, TAU);
        const open = (x, y) => w.inb(x, y) && !AE.SOLID[w.visualTile(y * w.W + x)];
        const r2 = open(tx + 1, ty), d2 = open(tx, ty + 1);
        if (r2) sc.rect(px, py - R, T, R * 2);
        if (d2) sc.rect(px - R, py, R * 2, T);
        if (r2 && d2 && open(tx + 1, ty + 1)) sc.rect(px, py, T, T);
        if (!w.inb(tx, ty - 1) || ty - 1 < 0) sc.rect(tx * T, ty * T - T, T, T);
      }
      sc.fill();
      sc.globalCompositeOperation = 'source-over';

      // 3) 合成土层，投下内阴影
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 5;
      ctx.drawImage(scratch, -MARGIN * T * CS, -MARGIN * T * CS);
      ctx.shadowColor = 'rgba(255,200,140,0.12)'; ctx.shadowBlur = 2; ctx.shadowOffsetY = -1.5;
      ctx.drawImage(scratch, -MARGIN * T * CS, -MARGIN * T * CS);
      ctx.restore();
      // 地表以上的阴影溢出清掉
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      for (let tx = x0; tx < x0 + CH && tx < w.W; tx++) {
        const sy = w.surf[tx];
        if (sy > y0) ctx.rect(tx * T, y0 * T, T, (sy - y0) * T - 0.5);
      }
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  AE.ChunkCache = ChunkCache;

  function drawAmberTile(ctx, tx, ty, i) {
    const h = U.hash(i);
    const px = tx * T + 4 + h * 8, py = ty * T + 4 + U.hash(i + 7) * 8, r = 3 + h * 3;
    ctx.save(); ctx.translate(px, py); ctx.rotate(h * 6);
    ctx.shadowColor = 'rgba(255,170,40,0.9)'; ctx.shadowBlur = 8;
    const g = ctx.createLinearGradient(-r, -r, r, r);
    g.addColorStop(0, '#ffe08a'); g.addColorStop(0.5, '#f29a1c'); g.addColorStop(1, '#8a4a08');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.9, -r * 0.2); ctx.lineTo(r * 0.5, r); ctx.lineTo(-r * 0.7, r * 0.8); ctx.lineTo(-r, -r * 0.3); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,230,0.75)'; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.35, r * 0.25, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function drawCacheTile(ctx, tx, ty, i) {
    for (let k = 0; k < 4; k++) {
      const h = U.hash(i * 4 + k);
      const px = tx * T + 3 + h * 10, py = ty * T + 3 + U.hash(i * 4 + k + 99) * 10;
      ctx.save(); ctx.translate(px, py); ctx.rotate(h * 6);
      ctx.fillStyle = k % 2 ? '#d9b36a' : '#b8863c';
      ctx.beginPath(); ctx.ellipse(0, 0, 1.8, 2.8, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(-0.5, -0.8, 0.5, 1, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }
  function drawTopsoil(ctx, tx, ty, i) {
    // 表层土与草根
    const g = ctx.createLinearGradient(0, ty * T, 0, ty * T + T);
    g.addColorStop(0, 'rgba(40,60,20,0.55)'); g.addColorStop(0.35, 'rgba(30,25,10,0.15)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(tx * T, ty * T, T, T);
  }
  function drawFossil(ctx, f) {
    ctx.save();
    ctx.translate(f.tx * T + 8, f.ty * T + 8); ctx.rotate(f.a); ctx.scale(f.s, f.s);
    ctx.strokeStyle = 'rgba(220,205,170,0.5)'; ctx.fillStyle = 'rgba(220,205,170,0.4)'; ctx.lineWidth = 1.2;
    if (f.kind === 0) { // 螺壳
      ctx.beginPath();
      for (let a = 0; a < 12; a += 0.3) { const r = a * 0.55; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.stroke();
    } else if (f.kind === 1) { // 骨头
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.stroke();
      for (const s of [-6, 6]) { ctx.beginPath(); ctx.arc(s, -1.4, 1.5, 0, TAU); ctx.arc(s, 1.4, 1.5, 0, TAU); ctx.fill(); }
    } else if (f.kind === 2) { // 甲虫化石
      ctx.beginPath(); ctx.ellipse(0, 0, 4, 2.8, 0, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -2.8); ctx.lineTo(0, 2.8); ctx.stroke();
    } else { // 碎陶片 / 小石
      ctx.fillStyle = 'rgba(120,110,100,0.7)';
      ctx.beginPath(); ctx.moveTo(-4, -2); ctx.lineTo(3, -3); ctx.lineTo(5, 2); ctx.lineTo(-2, 3); ctx.fill();
    }
    ctx.restore();
  }

  /* ==========================================================================
     场景渲染器
     ========================================================================== */
  const SEASON_COL = {
    spring: { grass: ['#4f9a3a', '#7cc04a', '#3a7a2a'], sky: ['#7fc4ff', '#cfeaff'], flower: ['#ff7aa8', '#ffe066', '#ffffff'] },
    summer: { grass: ['#3f8a2a', '#69ad38', '#2c6a1e'], sky: ['#4fa8f0', '#bfe3ff'], flower: ['#ffcc33', '#ff6a3d', '#ffffff'] },
    autumn: { grass: ['#a08a3a', '#c9a24a', '#7a6a2a'], sky: ['#8ab0d8', '#f2d6b0'], flower: ['#e0703a', '#d9a030', '#a03a2a'] },
    winter: { grass: ['#8a9a8a', '#c0ccc0', '#6a7a6a'], sky: ['#9fb4c8', '#e4ecf2'], flower: ['#e8eef4', '#c8d4e0', '#ffffff'] },
  };
  AE.SEASON_COL = SEASON_COL;

  class Renderer {
    constructor(world) {
      if (!TEX.dirt) buildTextures();
      this.w = world;
      this.chunks = new ChunkCache(world);
      this.shade = U.canvas(world.W, world.H);
      this.shadeCtx = this.shade.getContext('2d');
      this.shadeImg = this.shadeCtx.createImageData(world.W, world.H);
      this.shadeT = 0;
      this.stars = [];
      const rng = AE.RNG(world.seed + 5);
      for (let k = 0; k < 140; k++) this.stars.push({ x: rng(), y: rng() * 0.6, r: rng.range(0.4, 1.4), tw: rng() * 6 });
      this.clouds = [];
      for (let k = 0; k < 9; k++) this.clouds.push({ x: rng() * 1.4, y: rng.range(0.05, 0.35), s: rng.range(0.6, 1.5), sp: rng.range(0.004, 0.012) });
      this.hills = [];
      for (let k = 0; k < 3; k++) {
        const pts = [], nz = AE.Noise(world.seed + 30 + k);
        for (let x = 0; x <= 64; x++) pts.push(nz.fbm(x * 0.12, k * 3, 3));
        this.hills.push(pts);
      }
    }

    /* ---------------- 天空（屏幕空间） ---------------- */
    drawSky(ctx, vw, vh, cam, env) {
      const sc = SEASON_COL[env.season];
      const day = env.daylight;
      const top = mix(mix('#0a1024', '#2a2a5a', env.dusk), sc.sky[0], day);
      const bot = mix(mix('#1a1830', '#e08a5a', env.dusk), sc.sky[1], day);
      const g = ctx.createLinearGradient(0, 0, 0, vh);
      g.addColorStop(0, top); g.addColorStop(1, bot);
      ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh);
      if (env.rain > 0) { ctx.fillStyle = `rgba(60,70,90,${env.rain * 0.45})`; ctx.fillRect(0, 0, vw, vh); }
      // 星空
      if (day < 0.6) {
        for (const s of this.stars) {
          const a = (0.6 - day) * (0.5 + 0.5 * Math.sin(env.time * 2 + s.tw)) * (1 - env.rain);
          ctx.fillStyle = `rgba(255,255,240,${a})`;
          ctx.fillRect((s.x * vw - cam.x * 0.02) % vw, s.y * vh, s.r, s.r);
        }
      }
      // 太阳 / 月亮
      const ang = env.tod * TAU - Math.PI / 2;
      const sx = vw * 0.5 + Math.cos(ang - Math.PI / 2) * vw * 0.42;
      const sy = vh * 0.62 + Math.sin(ang - Math.PI / 2) * vh * 0.55;
      if (sy < vh * 0.7) {
        const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 120);
        sg.addColorStop(0, 'rgba(255,250,220,0.95)'); sg.addColorStop(0.12, 'rgba(255,236,170,0.8)'); sg.addColorStop(1, 'rgba(255,200,120,0)');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, 120, 0, TAU); ctx.fill();
      }
      const mx = vw * 0.5 + Math.cos(ang + Math.PI / 2) * vw * 0.42, my = vh * 0.62 + Math.sin(ang + Math.PI / 2) * vh * 0.55;
      if (my < vh * 0.7) {
        ctx.fillStyle = 'rgba(235,240,255,0.9)'; ctx.beginPath(); ctx.arc(mx, my, 22, 0, TAU); ctx.fill();
        ctx.fillStyle = mix('#0a1024', '#2a2a5a', env.dusk); ctx.beginPath(); ctx.arc(mx + 9, my - 5, 20, 0, TAU); ctx.fill();
      }
      // 云
      for (const c of this.clouds) {
        const x = ((c.x + env.time * c.sp * 0.1) % 1.4 - 0.2) * vw - cam.x * 0.05 % vw;
        const y = c.y * vh;
        const a = 0.25 + day * 0.5 + env.rain * 0.3;
        ctx.fillStyle = env.rain > 0.3 ? `rgba(110,115,130,${a})` : `rgba(255,255,255,${a * 0.8})`;
        for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.ellipse(x + k * 28 * c.s, y + Math.sin(k * 1.7) * 6 * c.s, 34 * c.s, 18 * c.s, 0, 0, TAU); ctx.fill(); }
      }
    }

    // 远景山丘与巨型草叶剪影（视差）
    drawParallax(ctx, vw, vh, cam, env) {
      const groundScreenY = (24 * T - cam.y) * cam.zoom + vh / 2;
      const sc = SEASON_COL[env.season];
      const layers = [
        { f: 0.15, h: 0.35, col: mix(mix('#1a2030', '#3a3048', env.dusk), U.shade(sc.grass[2], -0.35), env.daylight * 0.8), amp: 140 },
        { f: 0.3, h: 0.18, col: mix('#10141c', U.shade(sc.grass[2], -0.2), env.daylight * 0.85), amp: 90 },
      ];
      layers.forEach((L, li) => {
        const pts = this.hills[li];
        ctx.fillStyle = L.col;
        ctx.beginPath(); ctx.moveTo(0, vh);
        const span = vw * 1.6;
        for (let x = 0; x <= 64; x++) {
          const sx = x / 64 * span - ((cam.x * L.f) % (span / 2));
          const sy = groundScreenY - L.amp * (0.5 + pts[x]) * Math.min(1.4, cam.zoom) - 20;
          ctx.lineTo(sx, sy);
        }
        ctx.lineTo(span, vh); ctx.closePath(); ctx.fill();
      });
      // 中景：巨大的草叶剪影
      ctx.fillStyle = mix('#0c1210', U.shade(sc.grass[2], -0.45), env.daylight);
      for (let k = 0; k < 18; k++) {
        const bx = ((k * 211.7 - cam.x * cam.zoom * 0.55) % (vw + 400) + vw + 400) % (vw + 400) - 200;
        const h = (160 + (k * 37 % 120)) * Math.min(1.5, cam.zoom);
        const by = groundScreenY + 10;
        const lean = Math.sin(env.time * 0.6 + k) * 10;
        ctx.beginPath(); ctx.moveTo(bx - 9, by);
        ctx.quadraticCurveTo(bx + lean * 0.5, by - h * 0.6, bx + lean + (k % 2 ? 30 : -30), by - h);
        ctx.quadraticCurveTo(bx + lean * 0.3 + 6, by - h * 0.5, bx + 9, by);
        ctx.fill();
      }
    }

    /* ---------------- 世界层：分块 ---------------- */
    drawTerrain(ctx, view) {
      const w = this.w;
      const cx0 = Math.max(0, Math.floor(view.x0 / CPX)), cy0 = Math.max(0, Math.floor(view.y0 / CPX));
      const cx1 = Math.min(Math.ceil(w.W / CH) - 1, Math.floor(view.x1 / CPX)), cy1 = Math.min(Math.ceil(w.H / CH) - 1, Math.floor(view.y1 / CPX));
      let builds = 0;
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        // 纯天空块跳过
        let anyGround = false;
        for (let tx = cx * CH; tx < (cx + 1) * CH && tx < w.W; tx++) if (w.surf[tx] < (cy + 1) * CH) { anyGround = true; break; }
        if (!anyGround) continue;
        const key = cx + ',' + cy;
        const needs = !this.chunks.map.has(key) || w.dirtyChunks.has(key) || this.chunks.map.get(key).dirty;
        const e = this.chunks.get(cx, cy, !needs || builds < 6);
        if (needs) builds++;
        if (e && (!e.dirty || e.built)) ctx.drawImage(e.c, cx * CPX, cy * CPX, CPX, CPX);
        else { ctx.fillStyle = '#24170d'; ctx.fillRect(cx * CPX, cy * CPX, CPX, CPX); }
      }
    }

    /* ---------------- 地表植被 ---------------- */
    drawSurfaceBack(ctx, view, env) {
      const w = this.w, d = w.decor, sc = SEASON_COL[env.season];
      const gy = (x) => w.surf[U.clamp(Math.floor(x / T), 0, w.W - 1)] * T;
      // 大树（巨大树干，延伸出画面）
      for (const tr of w.trees) {
        const x = tr.x * T + T / 2, y = gy(x), tw = tr.w * T;
        if (x + tw < view.x0 || x - tw > view.x1) continue;
        const g = ctx.createLinearGradient(x - tw, 0, x + tw, 0);
        g.addColorStop(0, '#2a1c12'); g.addColorStop(0.35, '#5a4030'); g.addColorStop(0.6, '#4a3424'); g.addColorStop(1, '#1e140c');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x - tw * 1.7, y + 2);
        ctx.quadraticCurveTo(x - tw, y - 10, x - tw * 0.8, y - 60);
        ctx.lineTo(x - tw * 0.75, 0); ctx.lineTo(x + tw * 0.75, 0); ctx.lineTo(x + tw * 0.8, y - 60);
        ctx.quadraticCurveTo(x + tw, y - 10, x + tw * 1.7, y + 2);
        ctx.fill();
        // 树皮纹理
        ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
        for (let k = -3; k <= 3; k++) {
          ctx.beginPath(); ctx.moveTo(x + k * tw * 0.2, 0);
          for (let yy = 0; yy < y - 20; yy += 40) ctx.lineTo(x + k * tw * 0.2 + Math.sin(yy * 0.05 + k) * 4, yy);
          ctx.stroke();
        }
        // 苔藓
        ctx.fillStyle = U.rgba(sc.grass[0], 0.5);
        ctx.beginPath(); ctx.ellipse(x - tw * 0.5, y - 30, tw * 0.4, 18, 0.3, 0, TAU); ctx.fill();
      }
      // 卵石
      for (const p of d.pebbles) {
        if (p.x < view.x0 - 30 || p.x > view.x1 + 30) continue;
        const y = gy(p.x) + 2;
        const g = ctx.createRadialGradient(p.x - p.r * 0.3, y - p.r * 0.9, 1, p.x, y - p.r * 0.5, p.r * 1.2);
        const base = p.tone < 0.5 ? '#8a8378' : '#6e6a62';
        g.addColorStop(0, U.shade(base, 0.4)); g.addColorStop(1, U.shade(base, -0.4));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(p.x, y - p.r * p.sq * 0.6, p.r, p.r * p.sq, 0, Math.PI, 0); ctx.lineTo(p.x + p.r, y); ctx.lineTo(p.x - p.r, y); ctx.fill();
        if (env.season === 'winter') { ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.ellipse(p.x, y - p.r * p.sq * 1.2, p.r * 0.8, p.r * 0.25, 0, Math.PI, 0); ctx.fill(); }
      }
      // 蘑菇
      for (const m of d.shrooms) {
        if (m.x < view.x0 - 30 || m.x > view.x1 + 30) continue;
        const y = gy(m.x);
        ctx.fillStyle = '#efe4cf'; ctx.fillRect(m.x - m.r * 0.18, y - m.h, m.r * 0.36, m.h);
        const g = ctx.createRadialGradient(m.x - m.r * 0.3, y - m.h - m.r * 0.4, 1, m.x, y - m.h, m.r);
        const cap = m.kind ? '#c0392b' : '#b07840';
        g.addColorStop(0, U.shade(cap, 0.4)); g.addColorStop(1, U.shade(cap, -0.3));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(m.x, y - m.h, m.r, m.r * 0.6, 0, Math.PI, 0); ctx.fill();
        if (m.kind) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(m.x - m.r * 0.6 + k * m.r * 0.4, y - m.h - m.r * (0.2 + (k % 2) * 0.25), m.r * 0.1, 0, TAU); ctx.fill(); } }
      }
      // 落叶
      for (const l of d.leaves) {
        if (l.x < view.x0 - 30 || l.x > view.x1 + 30) continue;
        const y = gy(l.x);
        const col = env.season === 'autumn' ? (l.tone < 0.5 ? '#c8642a' : '#d9a030') : env.season === 'winter' ? '#8a7a6a' : (l.tone < 0.6 ? '#6a5a30' : '#4a7a2a');
        ctx.save(); ctx.translate(l.x, y - 1); ctx.rotate(l.a);
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.moveTo(-l.r, 0); ctx.quadraticCurveTo(0, -l.r * 0.45, l.r, 0); ctx.quadraticCurveTo(0, l.r * 0.2, -l.r, 0); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(-l.r, 0); ctx.lineTo(l.r, 0); ctx.stroke();
        ctx.restore();
      }
      // 花
      for (const f of d.flowers) {
        if (f.x < view.x0 - 60 || f.x > view.x1 + 60) continue;
        if (env.season === 'winter' && f.kind !== 2) continue;
        const y = gy(f.x), sway = Math.sin(env.time * 1.2 + f.ph) * 6 * (1 + env.rain);
        const tx = f.x + sway, ty = y - f.h;
        ctx.strokeStyle = U.shade(sc.grass[2], -0.1); ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(f.x, y); ctx.quadraticCurveTo(f.x, y - f.h * 0.5, tx, ty); ctx.stroke();
        const col = sc.flower[f.kind];
        if (f.kind === 2 && env.season !== 'autumn') {
          // 蒲公英绒球
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; ctx.beginPath(); ctx.arc(tx + Math.cos(a) * 9, ty + Math.sin(a) * 9, 1.6, 0, TAU); ctx.fill(); }
          ctx.fillStyle = '#d8d0b0'; ctx.beginPath(); ctx.arc(tx, ty, 3, 0, TAU); ctx.fill();
        } else {
          for (let k = 0; k < 6; k++) {
            const a = k / 6 * TAU + f.ph;
            ctx.fillStyle = col;
            ctx.beginPath(); ctx.ellipse(tx + Math.cos(a) * 6, ty + Math.sin(a) * 6, 5.5, 3, a, 0, TAU); ctx.fill();
          }
          ctx.fillStyle = '#f2b01e'; ctx.beginPath(); ctx.arc(tx, ty, 3.4, 0, TAU); ctx.fill();
        }
      }
      // 草叶（背层）
      this.drawBlades(ctx, view, env, false);
    }

    drawBlades(ctx, view, env, front) {
      const w = this.w, sc = SEASON_COL[env.season];
      const wind = Math.sin(env.time * 0.7) * 0.5 + 0.5;
      if (!front) {
        // 草皮边：沿地表画一条带圆角台阶的草垫，让地形台阶更自然
        const x0 = Math.max(0, Math.floor(view.x0 / T)), x1 = Math.min(w.W - 1, Math.ceil(view.x1 / T));
        ctx.fillStyle = env.season === 'winter' ? '#d8e2e8' : U.shade(sc.grass[2], -0.25);
        ctx.beginPath();
        for (let tx = x0; tx <= x1; tx++) {
          if (!w.solid(w.idx(tx, w.surf[tx]))) continue;
          const y = w.surf[tx] * T;
          const stepL = tx > 0 && w.surf[tx - 1] > w.surf[tx], stepR = tx < w.W - 1 && w.surf[tx + 1] > w.surf[tx];
          U.roundRect(ctx, tx * T - (stepL ? 0 : 1), y - 2, T + (stepL ? 0 : 1) + (stepR ? 0 : 1), 6, 3);
          ctx.fill(); ctx.beginPath();
        }
      }
      for (const b of w.decor.blades) {
        if (b.x < view.x0 - 40 || b.x > view.x1 + 40) continue;
        const isFront = b.tone > 0.82;
        if (isFront !== front) continue;
        const tx = Math.floor(b.x / T);
        const y = w.surf[U.clamp(tx, 0, w.W - 1)] * T + 2;
        // 洞口处不长草
        if (!w.solid(w.idx(tx, w.surf[tx]))) continue;
        const h = b.h * (env.season === 'winter' ? 0.5 : 1);
        const sway = (Math.sin(env.time * (1.3 + b.tone) + b.ph) * (0.15 + env.rain * 0.3) + wind * 0.15) * h * 0.25;
        const col = sc.grass[Math.floor(b.tone * 2.99)];
        ctx.fillStyle = front ? U.rgba(U.shade(col, -0.25), 0.85) : col;
        ctx.beginPath();
        ctx.moveTo(b.x - b.w, y);
        ctx.quadraticCurveTo(b.x + b.lean * h * 0.3, y - h * 0.6, b.x + b.lean * h + sway, y - h);
        ctx.quadraticCurveTo(b.x + b.lean * h * 0.3 + b.w * 0.3, y - h * 0.5, b.x + b.w, y);
        ctx.fill();
        if (env.season === 'winter' && !front) { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(b.x + b.lean * h + sway, y - h, b.w * 0.6, 0, TAU); ctx.fill(); }
      }
      if (!front && env.season === 'winter') {
        // 雪层
        ctx.fillStyle = 'rgba(245,250,255,0.92)';
        ctx.beginPath();
        const x0 = Math.max(0, Math.floor(view.x0 / T)), x1 = Math.min(w.W - 1, Math.ceil(view.x1 / T));
        for (let tx = x0; tx <= x1; tx++) {
          if (!w.solid(w.idx(tx, w.surf[tx]))) continue;
          ctx.rect(tx * T - 0.5, w.surf[tx] * T - 3, T + 1, 4);
        }
        ctx.fill();
      }
    }

    /* ---------------- 房间装饰（动态） ---------------- */
    drawRooms(ctx, view, G, showGrid) {
      const w = this.w, t = G.time;
      const x0 = Math.max(0, Math.floor(view.x0 / T)), y0 = Math.max(0, Math.floor(view.y0 / T));
      const x1 = Math.min(w.W - 1, Math.ceil(view.x1 / T)), y1 = Math.min(w.H - 1, Math.ceil(view.y1 / T));
      const fill = G.colony ? G.colony.foodFill() : 0;
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        const i = ty * w.W + tx, r = w.room[i];
        if (!r || !w.fog[i]) continue;
        const px = tx * T, py = ty * T;
        const solid = w.solid(i);
        const def = AE.ROOMDEF[r];
        if (showGrid || solid) {
          ctx.fillStyle = U.rgba(def.color, solid ? 0.18 : 0.13);
          ctx.fillRect(px + 1, py + 1, T - 2, T - 2);
        }
        if (solid) continue;
        const floor = w.solid(i + w.W);
        // 房间地面常驻色带，便于辨认布局
        if (floor && r !== ROOM.RIVAL) { ctx.fillStyle = U.rgba(def.color, 0.28); ctx.fillRect(px, py + T - 1.6, T, 1.6); }
        const h = U.hash(i);
        if (r === ROOM.GRANARY && floor) {
          // 粮堆：随库存增长
          const n = Math.round(fill * 7);
          for (let k = 0; k < n; k++) {
            const sx = px + 2 + U.hash(i * 9 + k) * 12, sy = py + T - 2 - (k % 3) * 2.2 - U.hash(i * 3 + k) * 1.5;
            ctx.fillStyle = k % 3 === 0 ? '#e8c25a' : k % 3 === 1 ? '#c58a3a' : '#d9a845';
            ctx.beginPath(); ctx.ellipse(sx, sy, 2, 2.8, U.hash(k + i) * 3, 0, TAU); ctx.fill();
          }
        } else if (r === ROOM.NURSERY && floor) {
          ctx.fillStyle = 'rgba(255,230,240,0.13)';
          ctx.beginPath(); ctx.ellipse(px + 8, py + T - 2, 7, 2.5, 0, 0, TAU); ctx.fill();
        } else if (r === ROOM.FUNGUS) {
          // 发光真菌
          for (let k = 0; k < 3; k++) {
            const sx = px + 3 + U.hash(i * 5 + k) * 10, sy = py + (floor ? T - 3 : 3 + U.hash(i + k) * 10);
            const pulse = 0.7 + Math.sin(t * 2 + h * 9 + k) * 0.3;
            const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 6);
            g.addColorStop(0, `rgba(160,255,220,${0.5 * pulse})`); g.addColorStop(1, 'rgba(120,255,200,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 6, 0, TAU); ctx.fill();
            ctx.fillStyle = '#e8fff4';
            ctx.beginPath(); ctx.arc(sx, sy, 1.8 + U.hash(i + k * 3) * 1.4, 0, TAU); ctx.fill();
          }
        } else if (r === ROOM.BARRACKS && floor && h < 0.5) {
          ctx.fillStyle = 'rgba(200,170,130,0.35)';
          ctx.beginPath(); ctx.ellipse(px + 4 + h * 16, py + T - 2, 2.5, 1.5, 0, 0, TAU); ctx.fill();
        } else if (r === ROOM.QUEEN && floor) {
          ctx.fillStyle = 'rgba(255,215,120,0.12)';
          ctx.fillRect(px, py + T - 3, T, 3);
        } else if (r === ROOM.RIVAL && floor && h < 0.4) {
          ctx.fillStyle = 'rgba(200,60,40,0.25)';
          ctx.beginPath(); ctx.ellipse(px + 8, py + T - 2, 5, 1.5, 0, 0, TAU); ctx.fill();
        }
      }
    }

    /* ---------------- 水体 ---------------- */
    drawWater(ctx, view, t) {
      const w = this.w, wa = w.water;
      const x0 = Math.max(0, Math.floor(view.x0 / T)), y0 = Math.max(0, Math.floor(view.y0 / T));
      const x1 = Math.min(w.W - 1, Math.ceil(view.x1 / T)), y1 = Math.min(w.H - 1, Math.ceil(view.y1 / T));
      ctx.fillStyle = 'rgba(70,130,210,0.55)';
      ctx.beginPath();
      const surfLines = [];
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        const i = ty * w.W + tx, v = wa[i];
        if (v < 0.04) continue;
        const h = Math.min(1, v) * T;
        const above = ty > 0 ? wa[i - w.W] : 0;
        const top = above > 0.04 ? ty * T : ty * T + T - h;
        ctx.rect(tx * T - 0.3, top, T + 0.6, ty * T + T - top);
        if (above <= 0.04) surfLines.push(tx * T, top);
      }
      ctx.fill();
      ctx.strokeStyle = 'rgba(200,230,255,0.6)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let k = 0; k < surfLines.length; k += 2) {
        const x = surfLines[k], y = surfLines[k + 1] + Math.sin(t * 4 + x * 0.2) * 0.6;
        ctx.moveTo(x, y); ctx.lineTo(x + T, y);
      }
      ctx.stroke();
    }

    /* ---------------- 信息素 ---------------- */
    drawTrails(ctx, view, t) {
      const w = this.w, tr = w.trail;
      const x0 = Math.max(0, Math.floor(view.x0 / T)), y0 = Math.max(0, Math.floor(view.y0 / T));
      const x1 = Math.min(w.W - 1, Math.ceil(view.x1 / T)), y1 = Math.min(w.H - 1, Math.ceil(view.y1 / T));
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        const i = ty * w.W + tx, v = tr[i];
        if (v < 0.05) continue;
        const pulse = 0.75 + Math.sin(t * 3 - (tx + ty) * 0.6) * 0.25;
        ctx.fillStyle = `rgba(150,255,200,${v * 0.28 * pulse})`;
        ctx.beginPath(); ctx.arc(w.ax(i), w.ay(i) + w.ny[i] * 3, 1.6 + v * 1.6, 0, TAU); ctx.fill();
      }
    }

    /* ---------------- 光照 + 迷雾 遮罩 ---------------- */
    updateShade(env) {
      const w = this.w, d = this.shadeImg.data;
      if (w.lightDirty) w.computeLight();
      const day = env.daylight, night = 1 - day;
      const lamp = env.lamp || 0;
      for (let ty = 0; ty < w.H; ty++) {
        const s = ty * w.W;
        for (let tx = 0; tx < w.W; tx++) {
          const i = s + tx, o = i * 4;
          let a, r = 4, g = 6, b = 16;
          if (ty < w.surf[tx]) {
            a = night * 0.55 + env.rain * 0.12;
          } else {
            const open = !AE.SOLID[w.tiles[i]];
            let L = Math.max(w.sky[i] * (0.25 + day * 0.75), w.glow[i] * (0.85 + lamp), open ? 0.52 : 0.42);
            if (!w.fog[i]) L = Math.min(L, 0.12);
            a = U.clamp(1 - L, 0, 0.92);
            r = 6; g = 3; b = 2;
          }
          d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = a * 255;
        }
      }
      this.shadeCtx.putImageData(this.shadeImg, 0, 0);
    }
    drawShade(ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.shade, 0, 0, this.w.W, this.w.H, -T / 2 + T / 2, 0, this.w.pw, this.w.ph);
    }
  }
  AE.Renderer = Renderer;

  function mix(a, b, t) {
    t = U.clamp(t, 0, 1);
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const r = Math.round(U.lerp(pa >> 16, pb >> 16, t)), g = Math.round(U.lerp((pa >> 8) & 255, (pb >> 8) & 255, t)), bl = Math.round(U.lerp(pa & 255, pb & 255, t));
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
  }
  AE.mixColor = mix;
})();
