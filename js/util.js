/* ==========================================================================
   蚂蚁帝国 · util.js
   命名空间、数学工具、可复现随机数、值噪声、二叉堆、类型数组编码
   ========================================================================== */
window.AE = window.AE || {};
(function () {
  const AE = window.AE;
  AE.T = 16;               // 一格的世界像素
  AE.VERSION = '2.0.0';

  const U = AE.U = {
    clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp(a, b, t) { return a + (b - a) * t; },
    smooth(t) { return t * t * (3 - 2 * t); },
    dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); },
    dist2(ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; },
    wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; },
    angleLerp(a, b, t) { return a + U.wrapAngle(b - a) * t; },
    approach(v, target, d) { return v < target ? Math.min(target, v + d) : Math.max(target, v - d); },
    rand(a, b) { return a + Math.random() * (b - a); },
    randInt(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); },
    pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; },
    chance(p) { return Math.random() < p; },
    // 按权重随机：items=[{w:..}, ...]
    weighted(items, rng = Math.random) {
      let s = 0; for (const it of items) s += it.w;
      let r = rng() * s;
      for (const it of items) { r -= it.w; if (r <= 0) return it; }
      return items[items.length - 1];
    },
    hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return (n >>> 0) / 4294967296; },
    fmt(n) { return n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(Math.floor(n)); },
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
    canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; },
    // 颜色：'#rrggbb' → 带透明度 / 明暗调整
    rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; },
    shade(hex, f) {
      const n = parseInt(hex.slice(1), 16);
      const ch = (v) => U.clamp(Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f), 0, 255);
      return '#' + ((1 << 24) | (ch(n >> 16) << 16) | (ch((n >> 8) & 255) << 8) | ch(n & 255)).toString(16).slice(1);
    },
  };

  /* ----------------------------- 可复现随机数 ----------------------------- */
  AE.RNG = function (seed) {
    let a = seed >>> 0;
    const r = function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.range = (lo, hi) => lo + r() * (hi - lo);
    r.int = (lo, hi) => Math.floor(lo + r() * (hi - lo + 1));
    r.chance = (p) => r() < p;
    r.pick = (arr) => arr[Math.floor(r() * arr.length)];
    return r;
  };

  /* ----------------------------- 值噪声 ----------------------------- */
  AE.Noise = function (seed) {
    const rng = AE.RNG(seed);
    const perm = new Uint8Array(512), val = new Float32Array(256);
    for (let i = 0; i < 256; i++) { perm[i] = i; val[i] = rng(); }
    for (let i = 255; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
    for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
    const h = (x, y) => val[perm[(perm[x & 255] + y) & 255]];
    function noise(x, y) {
      const xi = Math.floor(x), yi = Math.floor(y);
      const xf = x - xi, yf = y - yi;
      const u = U.smooth(xf), v = U.smooth(yf);
      const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
      return U.lerp(U.lerp(a, b, u), U.lerp(c, d, u), v);
    }
    function fbm(x, y, oct = 4) {
      let s = 0, amp = 0.5, f = 1, norm = 0;
      for (let i = 0; i < oct; i++) { s += noise(x * f, y * f) * amp; norm += amp; amp *= 0.5; f *= 2.03; }
      return s / norm;
    }
    return { noise, fbm };
  };

  /* ----------------------------- 二叉最小堆（索引 + 优先级） ----------------------------- */
  AE.Heap = class {
    constructor(cap = 4096) { this.ids = new Int32Array(cap); this.pri = new Float32Array(cap); this.n = 0; }
    clear() { this.n = 0; }
    push(id, p) {
      if (this.n >= this.ids.length) {
        const ni = new Int32Array(this.ids.length * 2), np = new Float32Array(this.ids.length * 2);
        ni.set(this.ids); np.set(this.pri); this.ids = ni; this.pri = np;
      }
      let i = this.n++;
      const ids = this.ids, pri = this.pri;
      while (i > 0) {
        const pa = (i - 1) >> 1;
        if (pri[pa] <= p) break;
        ids[i] = ids[pa]; pri[i] = pri[pa]; i = pa;
      }
      ids[i] = id; pri[i] = p;
    }
    pop() {
      const ids = this.ids, pri = this.pri;
      const top = ids[0];
      this.lastPri = pri[0];
      const n = --this.n;
      if (n > 0) {
        const id = ids[n], p = pri[n];
        let i = 0;
        for (;;) {
          let c = i * 2 + 1;
          if (c >= n) break;
          if (c + 1 < n && pri[c + 1] < pri[c]) c++;
          if (pri[c] >= p) break;
          ids[i] = ids[c]; pri[i] = pri[c]; i = c;
        }
        ids[i] = id; pri[i] = p;
      }
      return top;
    }
  };

  /* ----------------------------- 类型数组 <-> base64（存档用） ----------------------------- */
  AE.b64 = {
    enc(u8) {
      let s = '';
      for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
      return btoa(s);
    },
    dec(str) {
      const s = atob(str), u8 = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
      return u8;
    },
  };
})();
