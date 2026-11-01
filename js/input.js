/* ==========================================================================
   蚂蚁帝国 · input.js
   键盘 / 鼠标输入与相机（平移、缩放、震屏）
   ========================================================================== */
(function () {
  const AE = window.AE, U = AE.U;

  const Input = AE.Input = {
    keys: {}, pressed: {},
    mouse: { sx: 0, sy: 0, wx: 0, wy: 0, inside: false, down: [false, false, false], justDown: [false, false, false], justUp: [false, false, false], wheel: 0, dragDist: 0 },
    enabled: true,
    init(canvas) {
      const m = this.mouse;
      window.addEventListener('keydown', (e) => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
        if (!this.keys[e.code]) this.pressed[e.code] = true;
        this.keys[e.code] = true;
      });
      window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
      window.addEventListener('blur', () => { this.keys = {}; m.down = [false, false, false]; });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      canvas.addEventListener('mousedown', (e) => {
        m.down[e.button] = true; m.justDown[e.button] = true; m.dragDist = 0;
        m.sx = e.clientX; m.sy = e.clientY;
      });
      window.addEventListener('mouseup', (e) => { if (m.down[e.button]) m.justUp[e.button] = true; m.down[e.button] = false; });
      canvas.addEventListener('mousemove', (e) => {
        if (m.down[0] || m.down[1] || m.down[2]) m.dragDist += Math.abs(e.movementX) + Math.abs(e.movementY);
        m.dx = (m.dx || 0) + e.movementX; m.dy = (m.dy || 0) + e.movementY;
        m.sx = e.clientX; m.sy = e.clientY; m.inside = true;
      });
      canvas.addEventListener('mouseleave', () => { m.inside = false; });
      canvas.addEventListener('mouseenter', () => { m.inside = true; });
      canvas.addEventListener('wheel', (e) => { e.preventDefault(); m.wheel += Math.sign(e.deltaY); }, { passive: false });
    },
    down(code) { return this.enabled && !!this.keys[code]; },
    hit(code) { return this.enabled && !!this.pressed[code]; },
    endFrame() {
      this.pressed = {};
      const m = this.mouse;
      m.justDown = [false, false, false]; m.justUp = [false, false, false]; m.wheel = 0; m.dx = 0; m.dy = 0;
    },
  };

  /* ----------------------------- 相机 ----------------------------- */
  AE.Camera = class {
    constructor() { this.x = 0; this.y = 0; this.zoom = 2; this.tz = 2; this.shake = 0; this.ox = 0; this.oy = 0; this.minZ = 0.6; this.maxZ = 3.2; }
    addShake(v) { if (AE.settings && !AE.settings.shake) return; this.shake = Math.min(1, this.shake + v); }
    zoomAt(factor, sx, sy, vw, vh) {
      const before = this.toWorld(sx, sy, vw, vh);
      this.tz = U.clamp(this.tz * factor, this.minZ, this.maxZ);
      this.zoom = this.tz;
      const after = this.toWorld(sx, sy, vw, vh);
      this.x += before.x - after.x; this.y += before.y - after.y;
    }
    update(dt, bounds, vw, vh) {
      if (this.shake > 0) {
        this.shake = Math.max(0, this.shake - dt * 2.5);
        const s = this.shake * this.shake * 9;
        this.ox = U.rand(-s, s); this.oy = U.rand(-s, s);
      } else { this.ox = this.oy = 0; }
      // 限制在世界范围内
      const hw = vw / 2 / this.zoom, hh = vh / 2 / this.zoom;
      this.x = bounds.w < hw * 2 ? bounds.w / 2 : U.clamp(this.x, hw, bounds.w - hw);
      this.y = bounds.h < hh * 2 ? bounds.h / 2 : U.clamp(this.y, hh, bounds.h - hh);
    }
    apply(ctx, vw, vh, dpr) {
      const z = this.zoom * dpr;
      ctx.setTransform(z, 0, 0, z, (vw / 2) * dpr - (this.x + this.ox) * z, (vh / 2) * dpr - (this.y + this.oy) * z);
    }
    toWorld(sx, sy, vw, vh) { return { x: (sx - vw / 2) / this.zoom + this.x, y: (sy - vh / 2) / this.zoom + this.y }; }
    toScreen(wx, wy, vw, vh) { return { x: (wx - this.x) * this.zoom + vw / 2, y: (wy - this.y) * this.zoom + vh / 2 }; }
    view(vw, vh, pad = 0) {
      const hw = vw / 2 / this.zoom + pad, hh = vh / 2 / this.zoom + pad;
      return { x0: this.x - hw, y0: this.y - hh, x1: this.x + hw, y1: this.y + hh };
    }
  };
})();
