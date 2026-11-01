/* ==========================================================================
   蚂蚁帝国 · fx.js
   粒子、漂浮文字、酸液弹道、天气粒子（雨/雪/落叶/萤火虫）、闪电
   ========================================================================== */
(function () {
  const AE = window.AE, U = AE.U, TAU = Math.PI * 2;

  AE.FX = class {
    constructor() { this.parts = []; this.texts = []; this.shots = []; this.weather = []; this.flash = 0; this.rings = []; }
    clear() { this.parts.length = 0; this.texts.length = 0; this.shots.length = 0; this.rings.length = 0; }

    spawn(o) {
      if (this.parts.length > 900) return;
      this.parts.push(Object.assign({ x: 0, y: 0, vx: 0, vy: 0, life: 1, max: 1, size: 2, color: '#fff', grav: 0, drag: 0.9, glow: false, sq: false }, o));
    }
    burst(x, y, o = {}) {
      const n = o.count || 8;
      for (let k = 0; k < n; k++) {
        const a = o.dir != null ? o.dir + U.rand(-o.spread || -1, o.spread || 1) : U.rand(0, TAU);
        const sp = U.rand(o.smin ?? 15, o.smax ?? 70);
        const life = U.rand(o.lmin ?? 0.3, o.lmax ?? 0.8);
        this.spawn({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life, size: U.rand(o.zmin ?? 0.8, o.zmax ?? 2.2), color: Array.isArray(o.color) ? U.pick(o.color) : (o.color || '#e8c080'), grav: o.grav ?? 0, drag: o.drag ?? 0.9, glow: !!o.glow, sq: !!o.sq });
      }
    }
    dust(x, y, n = 6) { this.burst(x, y, { count: n, color: ['#7a5232', '#5a3a20', '#9a6a42'], smin: 10, smax: 55, grav: 140, sq: true, zmin: 0.8, zmax: 2 }); }
    blood(x, y, col, n = 8) { this.burst(x, y, { count: n, color: col, smin: 20, smax: 80, grav: 120, zmin: 0.6, zmax: 1.8 }); }
    sparkle(x, y, col = '#ffe08a', n = 10) { this.burst(x, y, { count: n, color: col, smin: 8, smax: 40, glow: true, lmin: 0.5, lmax: 1.1, drag: 0.94 }); }
    ring(x, y, col, r = 30) { this.rings.push({ x, y, col, r, t: 0 }); }
    text(x, y, s, col = '#fff', big = false) { this.texts.push({ x, y, s, col, life: big ? 1.8 : 1.2, vy: big ? -18 : -26, big }); }
    shot(x, y, tx, ty, target, dmg, src) { this.shots.push({ x, y, tx, ty, target, dmg, src, t: 0, d: Math.max(20, U.dist(x, y, tx, ty)) }); }

    update(dt, G) {
      const P = this.parts;
      for (let k = P.length - 1; k >= 0; k--) {
        const p = P[k];
        p.life -= dt;
        if (p.life <= 0) { P[k] = P[P.length - 1]; P.pop(); continue; }
        p.vy += p.grav * dt;
        const dr = Math.pow(p.drag, dt * 60);
        p.vx *= dr; p.vy *= dr;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
      for (let k = this.texts.length - 1; k >= 0; k--) {
        const t = this.texts[k];
        t.life -= dt; t.y += t.vy * dt; t.vy *= 0.95;
        if (t.life <= 0) this.texts.splice(k, 1);
      }
      for (let k = this.rings.length - 1; k >= 0; k--) { const r = this.rings[k]; r.t += dt * 2; if (r.t >= 1) this.rings.splice(k, 1); }
      // 酸液弹道（抛物线）
      for (let k = this.shots.length - 1; k >= 0; k--) {
        const s = this.shots[k];
        s.t += dt * 180 / s.d;
        if (s.target && !s.target.dead) { s.tx = s.target.x; s.ty = s.target.y; }
        if (s.t >= 1) {
          if (s.target && !s.target.dead && U.dist(s.target.x, s.target.y, s.tx, s.ty) < 20) s.target.damage(s.dmg, s.src);
          this.burst(s.tx, s.ty, { count: 7, color: ['#d8ff6a', '#a8e03a'], smin: 10, smax: 50, glow: true });
          this.shots.splice(k, 1);
        }
      }
      if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.5);
    }

    draw(ctx) {
      for (const r of this.rings) {
        ctx.strokeStyle = U.rgba(r.col, 1 - r.t); ctx.lineWidth = 2 * (1 - r.t) + 0.5;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r * (0.3 + r.t * 0.7), 0, TAU); ctx.stroke();
      }
      for (const p of this.parts) {
        const a = U.clamp(p.life / p.max, 0, 1);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        if (p.glow) { ctx.globalCompositeOperation = 'lighter'; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 1.6, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
        else if (p.sq) ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.6), 0, TAU); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
      for (const s of this.shots) {
        const x = U.lerp(s.x, s.tx, s.t), y = U.lerp(s.y, s.ty, s.t) - Math.sin(s.t * Math.PI) * s.d * 0.25;
        ctx.fillStyle = '#c8f04a'; ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath(); ctx.arc(x, y, 2.2, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    drawTexts(ctx) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const t of this.texts) {
        ctx.globalAlpha = U.clamp(t.life * 1.5, 0, 1);
        ctx.font = (t.big ? '800 11px' : '700 7.5px') + ' "Segoe UI","Microsoft YaHei",sans-serif';
        ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        ctx.strokeText(t.s, t.x, t.y);
        ctx.fillStyle = t.col; ctx.fillText(t.s, t.x, t.y);
      }
      ctx.globalAlpha = 1;
    }

    /* ---------------- 天气（屏幕空间） ---------------- */
    drawWeather(ctx, vw, vh, env, dt, cam) {
      const W = this.weather;
      const want = env.rain > 0 ? Math.floor(env.rain * 260) : env.season === 'winter' ? 120 : env.season === 'autumn' ? 26 : (env.daylight < 0.5 ? 26 : 0);
      const kind = env.rain > 0 ? 'rain' : env.season === 'winter' ? 'snow' : env.season === 'autumn' ? 'leaf' : 'fly';
      while (W.length < want) W.push(this.newWeather(kind, vw, vh, true));
      if (W.length > want) W.length = want;
      // 只在能看到天空时才明显
      const groundY = (24 * AE.T - cam.y) * cam.zoom + vh / 2;
      const vis = U.clamp(groundY / vh + 0.2, 0, 1);
      if (vis <= 0) return;
      ctx.save();
      for (let k = 0; k < W.length; k++) {
        let p = W[k];
        if (p.kind !== kind) p = W[k] = this.newWeather(kind, vw, vh, true);
        p.x += p.vx * dt; p.y += p.vy * dt; p.t += dt;
        if (p.y > Math.min(vh, groundY + 30) || p.x < -30 || p.x > vw + 30) { W[k] = this.newWeather(kind, vw, vh, false); continue; }
        if (kind === 'rain') {
          ctx.strokeStyle = `rgba(180,200,230,${0.35 * vis})`; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + p.vx * 0.02, p.y + p.vy * 0.02); ctx.stroke();
        } else if (kind === 'snow') {
          p.vx = Math.sin(p.t * 1.5 + p.s * 10) * 20;
          ctx.fillStyle = `rgba(255,255,255,${0.8 * vis})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * 2.4, 0, TAU); ctx.fill();
        } else if (kind === 'leaf') {
          p.vx = Math.sin(p.t * 1.2 + p.s * 10) * 40 + 20;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.t * 2 + p.s * 6);
          ctx.fillStyle = p.s > 0.5 ? `rgba(210,110,40,${vis})` : `rgba(220,170,50,${vis})`;
          ctx.beginPath(); ctx.ellipse(0, 0, 6 * p.s + 3, 3 * p.s + 1.5, 0, 0, TAU); ctx.fill();
          ctx.restore();
        } else {
          // 萤火虫
          p.vx = Math.sin(p.t * 0.9 + p.s * 20) * 18; p.vy = Math.cos(p.t * 1.1 + p.s * 13) * 12;
          if (p.y > groundY - 10) p.vy -= 10;
          const a = (0.5 + Math.sin(p.t * 3 + p.s * 9) * 0.5) * (1 - env.daylight * 1.6) * vis;
          if (a > 0) {
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 9);
            g.addColorStop(0, `rgba(220,255,140,${a})`); g.addColorStop(1, 'rgba(200,255,120,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, TAU); ctx.fill();
          }
        }
      }
      ctx.restore();
      if (this.flash > 0) { ctx.fillStyle = `rgba(230,240,255,${this.flash * 0.55})`; ctx.fillRect(0, 0, vw, vh); }
    }
    newWeather(kind, vw, vh, anywhere) {
      const s = Math.random();
      const p = { kind, s, t: Math.random() * 10, x: U.rand(-20, vw + 20), y: anywhere ? U.rand(-20, vh) : -20, vx: 0, vy: 0 };
      if (kind === 'rain') { p.vx = -120; p.vy = U.rand(700, 950); }
      else if (kind === 'snow') p.vy = U.rand(25, 60);
      else if (kind === 'leaf') p.vy = U.rand(30, 60);
      else { p.y = U.rand(vh * 0.2, vh * 0.8); }
      return p;
    }
  };
})();
