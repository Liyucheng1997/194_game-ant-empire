/* ==========================================================================
   蚂蚁帝国 · models.js
   程序化建模：侧视解剖学蚂蚁（头/胸/腰节/腹 + 肘状触角 + 三足步态 IK 腿），
   兵蚁/大型兵蚁/蚁后/红蚁、白蚁、蜘蛛、步甲、蜈蚣、卵/幼虫/蛹、食物。
   动画帧预渲染为高分辨率精灵，运行时只做 drawImage。
   ========================================================================== */
(function () {
  const AE = window.AE, U = AE.U;
  const RES = 5;     // 精灵像素 / 世界像素
  const K = 0.58;    // 模型单位 → 世界像素
  const FRAMES = 8;
  const TAU = Math.PI * 2;

  const PAL = {
    player: { body: '#24160d', mid: '#4f301b', hi: '#d39a5c', leg: '#1a0f07', band: '#6b4225', eye: '#050302', mand: '#3a2212' },
    rival: { body: '#5a120a', mid: '#a32d18', hi: '#ff9a6a', leg: '#3a0b05', band: '#c2482a', eye: '#100302', mand: '#4a0d06' },
  };
  const CASTE = {
    worker: { s: 1.0, head: 1.0, mand: 1.0, gaster: 1.0, thorax: 1.0, legs: 1.0 },
    soldier: { s: 1.26, head: 1.48, mand: 1.75, gaster: 0.95, thorax: 1.05, legs: 1.0, teeth: true },
    major: { s: 1.55, head: 1.8, mand: 2.0, gaster: 1.0, thorax: 1.15, legs: 0.97, teeth: true, armor: true },
    queen: { s: 1.85, head: 1.05, mand: 1.0, gaster: 1.85, thorax: 1.35, legs: 1.0, wings: true },
  };
  AE.CASTE_MODEL = CASTE;

  /* ----------------------------- 基础几何 ----------------------------- */
  function legIK(hx, hy, fx, fy, a, b) {
    let dx = fx - hx, dy = fy - hy, d = Math.hypot(dx, dy);
    const maxD = a + b - 0.05;
    if (d > maxD) { fx = hx + dx / d * maxD; fy = hy + dy / d * maxD; d = maxD; }
    const ang = Math.atan2(dy, dx);
    const A = Math.acos(U.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
    const k1x = hx + Math.cos(ang - A) * a, k1y = hy + Math.sin(ang - A) * a;
    const k2x = hx + Math.cos(ang + A) * a, k2y = hy + Math.sin(ang + A) * a;
    return k1y < k2y ? [k1x, k1y, fx, fy] : [k2x, k2y, fx, fy];
  }

  // 有光泽的甲壳部件（椭圆）
  function shell(ctx, x, y, rx, ry, rot, pal, opt = {}) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot);
    const g = ctx.createRadialGradient(-rx * 0.3, -ry * 0.55, 0.2, 0, 0, Math.max(rx, ry) * 1.15);
    g.addColorStop(0, opt.hi || pal.mid);
    g.addColorStop(0.45, pal.mid);
    g.addColorStop(1, pal.body);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.fill();
    // 底部反光（环境光）
    const rim = ctx.createLinearGradient(0, -ry, 0, ry);
    rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(0.75, 'rgba(0,0,0,0.25)'); rim.addColorStop(1, U.rgba(pal.hi, 0.18));
    ctx.fillStyle = rim; ctx.fill();
    ctx.lineWidth = 0.35; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.stroke();
    // 高光
    if (opt.spec !== false) {
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ctx.beginPath(); ctx.ellipse(-rx * 0.28, -ry * 0.58, rx * 0.36, ry * 0.16, -0.12, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.ellipse(-rx * 0.38, -ry * 0.62, rx * 0.1, ry * 0.07, -0.12, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function segLine(ctx, pts, w0, w1, col) {
    ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let k = 0; k < pts.length - 1; k++) {
      ctx.lineWidth = U.lerp(w0, w1, k / Math.max(1, pts.length - 2));
      ctx.beginPath(); ctx.moveTo(pts[k][0], pts[k][1]); ctx.lineTo(pts[k + 1][0], pts[k + 1][1]); ctx.stroke();
    }
  }

  /* ----------------------------- 蚂蚁（侧视） ----------------------------- */
  // phase: 0..TAU 步态相位；wig: 触角摆动
  function drawAnt(ctx, casteKey, team, phase, wig) {
    const c = CASTE[casteKey], pal = PAL[team];
    const th = c.thorax, hd = c.head, gs = c.gaster, lg = c.legs;
    const thF = 4.6 * th, thB = -2.2 * th;
    const petX = thB - 1.3;
    const gRx = 6.4 * gs, gRy = 4.9 * gs;
    const gX = petX - 1.0 - gRx * 0.9, gY = -1.2 - (gs - 1) * 2.0;
    const hRx = 3.5 * hd, hRy = 3.0 * hd;
    const hX = thF + 0.4 + hRx * 0.82, hY = -2.1 - (hd - 1) * 0.9;
    const ground = 6.2 * lg + (gs > 1.5 ? 0.6 : 0);

    // 腿：近侧(L) 与 远侧(R)，三足步态
    const hips = [[thF - 1.0, 0.5], [(thF + thB) / 2 + 0.6, 0.9], [thB + 0.9, 0.6]];
    const neutral = [thF + 3.6, (thF + thB) / 2 + 0.4, thB - 5.6];
    const stride = 1.9;
    const legGroup = (far) => {
      for (let k = 0; k < 3; k++) {
        const off = ((k % 2 === 0) !== far) ? 0 : Math.PI;
        const ph = phase + off;
        const fx = neutral[k] + Math.cos(ph) * stride + (far ? 1.1 : 0);
        const lift = Math.max(0, -Math.sin(ph)) * 1.7;
        const fy = ground - lift - (far ? 0.5 : 0);
        const [hx, hy] = hips[k];
        const a = 4.3 * lg * (k === 2 ? 1.1 : 1), b = 5.4 * lg * (k === 2 ? 1.12 : 1);
        const [kx, ky, ex, ey] = legIK(hx, hy, fx, fy, a, b);
        const tdir = k === 0 ? 1 : -1;
        const col = far ? U.shade(pal.leg, -0.35) : pal.leg;
        segLine(ctx, [[hx, hy], [kx, ky], [ex, ey], [ex + tdir * 1.5, ey + 0.25]], far ? 1.05 : 1.25, 0.45, col);
        if (!far) {
          ctx.fillStyle = U.shade(pal.mid, 0.1);
          ctx.beginPath(); ctx.arc(kx, ky, 0.55, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.25)';
          ctx.beginPath(); ctx.arc(kx - 0.15, ky - 0.2, 0.25, 0, TAU); ctx.fill();
        }
      }
    };
    const antenna = (far) => {
      const bx = hX + hRx * 0.5, by = hY - hRy * 0.62;
      const scape = 4.0 * Math.min(1.3, Math.sqrt(hd));
      const ex = bx - 0.9 + (far ? 0.6 : 0), ey = by - scape;
      const w = wig * (far ? -1 : 1);
      const f1x = ex + 3.2, f1y = ey - 0.6 + w * 0.6;
      const f2x = f1x + 2.6, f2y = f1y + 1.3 + w;
      const col = far ? U.shade(pal.leg, -0.3) : pal.leg;
      segLine(ctx, [[bx, by], [ex, ey], [f1x, f1y], [f2x, f2y]], 0.75, 0.5, col);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(f2x, f2y, 0.75, 0.5, 0.5, 0, TAU); ctx.fill();
    };

    legGroup(true);
    antenna(true);

    // 腹部 gaster
    shell(ctx, gX, gY, gRx, gRy, -0.22, pal, { hi: pal.hi });
    ctx.save();
    ctx.translate(gX, gY); ctx.rotate(-0.22);
    ctx.strokeStyle = U.rgba(pal.band, 0.55); ctx.lineWidth = 0.5;
    for (let k = 1; k <= 3; k++) {
      const xx = gRx * (0.62 - k * 0.38);
      ctx.beginPath(); ctx.ellipse(xx + gRx * 0.5, 0, gRx * 0.5, gRy * 0.98, 0, Math.PI * 0.62, Math.PI * 1.38); ctx.stroke();
    }
    // 刚毛
    ctx.strokeStyle = U.rgba(pal.hi, 0.45); ctx.lineWidth = 0.18;
    for (let k = 0; k < 7; k++) {
      const a = Math.PI * (0.75 + k * 0.08);
      const px = Math.cos(a) * gRx, py = Math.sin(a) * gRy;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px * 1.1, py * 1.12 + 0.3); ctx.stroke();
    }
    ctx.restore();
    if (c.wings) {
      // 蚁后：交配后脱落的翅基
      ctx.fillStyle = U.rgba(pal.hi, 0.35);
      ctx.beginPath(); ctx.moveTo(0.6, -2.8 * th); ctx.lineTo(-3.6, -6.4 * th); ctx.lineTo(-1.2, -2.6 * th); ctx.fill();
    }

    // 腰节 petiole（带一个结节）
    ctx.fillStyle = pal.body;
    ctx.beginPath(); ctx.ellipse(petX + 0.2, -0.6, 1.5, 0.85, 0, 0, TAU); ctx.fill();
    shell(ctx, petX, -1.9, 0.95, 1.6, -0.1, pal, { spec: false });

    // 胸部 mesosoma（前胸背板隆起）
    ctx.save();
    const tg = ctx.createLinearGradient(0, -3.8 * th, 0, 1.2);
    tg.addColorStop(0, pal.hi); tg.addColorStop(0.3, pal.mid); tg.addColorStop(1, pal.body);
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(thB, -0.6);
    ctx.bezierCurveTo(thB - 0.4, -2.2 * th, thB + 1.6, -2.0 * th, (thB + thF) * 0.42, -2.4 * th);
    ctx.bezierCurveTo(thF - 2.2, -4.0 * th, thF + 0.4, -3.6 * th, thF + 0.7, -1.6 * th);
    ctx.bezierCurveTo(thF + 0.9, 0.2, thF - 0.5, 1.2, (thB + thF) / 2, 1.1);
    ctx.bezierCurveTo(thB + 1.0, 1.1, thB - 0.2, 0.6, thB, -0.6);
    ctx.fill();
    ctx.lineWidth = 0.35; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 0.3;
    ctx.beginPath(); ctx.moveTo(thF - 2.4, -3.3 * th); ctx.quadraticCurveTo(thF - 2.9, -1.2, thF - 2.2, 0.8); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.beginPath(); ctx.ellipse(thF - 1.6, -3.2 * th, 1.3, 0.35, -0.3, 0, TAU); ctx.fill();
    if (c.armor) {
      ctx.strokeStyle = U.rgba(pal.hi, 0.5); ctx.lineWidth = 0.4;
      ctx.beginPath(); ctx.moveTo(thB + 0.6, -1.8 * th); ctx.lineTo(thB + 1.4, -3.2 * th); ctx.moveTo(thF - 1, -3.6 * th); ctx.lineTo(thF - 0.2, -4.6 * th); ctx.stroke();
    }
    ctx.restore();

    // 头部
    shell(ctx, hX, hY, hRx, hRy, 0.32, pal, { hi: pal.hi });
    // 复眼
    const ex = hX + hRx * 0.12, ey = hY - hRy * 0.28;
    ctx.fillStyle = pal.eye;
    ctx.beginPath(); ctx.ellipse(ex, ey, 0.95 * Math.sqrt(hd), 0.75 * Math.sqrt(hd), 0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.arc(ex - 0.28, ey - 0.25, 0.28, 0, TAU); ctx.fill();
    if (hd > 1.2) {
      // 兵蚁头部纵沟
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.35;
      ctx.beginPath(); ctx.ellipse(hX - hRx * 0.1, hY, hRx * 0.75, hRy * 0.8, 0.32, -2.4, -1.2); ctx.stroke();
    }
    // 上颚 mandibles
    const mx = hX + hRx * 0.72, my = hY + hRy * 0.5, ml = 2.4 * c.mand;
    ctx.save(); ctx.translate(mx, my); ctx.rotate(0.55);
    const mg = ctx.createLinearGradient(0, -1, ml, 1);
    mg.addColorStop(0, pal.mand); mg.addColorStop(1, U.shade(pal.mand, -0.4));
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.moveTo(-0.3, -0.8 * Math.sqrt(c.mand));
    ctx.quadraticCurveTo(ml * 0.7, -1.1 * c.mand * 0.6, ml, 0.5);
    ctx.quadraticCurveTo(ml * 0.55, 0.15, -0.2, 0.9 * Math.sqrt(c.mand));
    ctx.closePath(); ctx.fill();
    if (c.teeth) {
      ctx.fillStyle = U.shade(pal.mand, -0.5);
      for (let k = 1; k <= 3; k++) {
        const tx = ml * (0.25 + k * 0.18);
        ctx.beginPath(); ctx.moveTo(tx - 0.35, 0.25); ctx.lineTo(tx, 0.9); ctx.lineTo(tx + 0.35, 0.3); ctx.fill();
      }
    }
    ctx.restore();

    legGroup(false);
    antenna(false);
  }

  /* ----------------------------- 白蚁 ----------------------------- */
  function drawTermite(ctx, phase, wig) {
    const pal = { body: '#b8936a', mid: '#e8d5b0', hi: '#fff6e0', leg: '#a0805a', band: '#c9ad85' };
    const head = { body: '#8a4a1a', mid: '#c87a3a', hi: '#ffd09a' };
    const ground = 5.0;
    for (const far of [true, false]) {
      if (!far) {
        // 柔软分节的腹部
        for (let k = 0; k < 5; k++) shell(ctx, -3 - k * 2.4, -0.4 + k * 0.1, 2.6 - k * 0.12, 3.0 - k * 0.15, 0, pal, { spec: k < 2 });
        shell(ctx, 1.5, -0.8, 2.4, 2.2, 0, pal, { spec: false });
        shell(ctx, 5.4, -1.2, 2.9, 2.5, 0.2, head, { hi: head.hi });
        ctx.strokeStyle = '#5a2a0a'; ctx.lineWidth = 0.7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(7.6, 0); ctx.quadraticCurveTo(9.6, 0.2, 10.4, 1.4); ctx.stroke();
        // 念珠状触角
        ctx.fillStyle = '#6a3a14';
        for (let k = 0; k < 6; k++) { const a = -0.9 + wig * 0.4; ctx.beginPath(); ctx.arc(6.6 + Math.cos(a) * k * 0.95, -2.8 + Math.sin(a) * k * 0.95, 0.42, 0, TAU); ctx.fill(); }
      }
      for (let k = 0; k < 3; k++) {
        const off = ((k % 2 === 0) !== far) ? 0 : Math.PI;
        const ph = phase + off;
        const hx = 2.6 - k * 1.4, hy = 0.6;
        const fx = [5, 0.8, -3.4][k] + Math.cos(ph) * 1.4 + (far ? 0.8 : 0);
        const fy = ground - Math.max(0, -Math.sin(ph)) * 1.3;
        const [kx, ky, ex2, ey2] = legIK(hx, hy, fx, fy, 3.0, 3.6);
        segLine(ctx, [[hx, hy], [kx, ky], [ex2, ey2]], 0.9, 0.5, far ? '#8a6a48' : pal.leg);
      }
    }
  }

  /* ----------------------------- 蜘蛛（狼蛛） ----------------------------- */
  function drawSpider(ctx, phase) {
    const pal = { body: '#1e140c', mid: '#4a3524', hi: '#9a7a58' };
    const ground = 11;
    const legs = (far) => {
      for (let k = 0; k < 4; k++) {
        const off = ((k % 2 === 0) !== far) ? 0 : Math.PI;
        const ph = phase + off;
        const hx = 4.5 - k * 1.5, hy = -1.5;
        const fx = [17, 8, -2, -13][k] + Math.cos(ph) * 2.6 + (far ? 2.2 : 0);
        const fy = ground - Math.max(0, -Math.sin(ph)) * 2.6 - (far ? 0.8 : 0);
        const [kx, ky, ex, ey] = legIK(hx, hy, fx, fy, 9.5, 11.5);
        const col = far ? '#120a05' : '#2e2016';
        segLine(ctx, [[hx, hy], [kx, ky - 1.5], [ex, ey]], far ? 1.7 : 2.1, 0.9, col);
        if (!far) {
          // 腿上的环纹与刚毛
          ctx.strokeStyle = 'rgba(190,150,110,0.55)'; ctx.lineWidth = 0.6;
          const mx = U.lerp(kx, ex, 0.4), my = U.lerp(ky, ey, 0.4);
          ctx.beginPath(); ctx.arc(mx, my, 0.9, 0, TAU); ctx.stroke();
          ctx.beginPath(); ctx.arc(kx, ky - 1.5, 1.1, 0, TAU); ctx.stroke();
        }
      }
    };
    legs(true);
    // 腹部（带斑纹）
    shell(ctx, -9, -5, 10, 8, -0.15, pal, { hi: pal.hi });
    ctx.save(); ctx.translate(-9, -5); ctx.rotate(-0.15);
    ctx.fillStyle = 'rgba(200,160,110,0.35)';
    for (let k = 0; k < 4; k++) {
      ctx.beginPath(); ctx.moveTo(-6 + k * 3.2, -6); ctx.lineTo(-4.6 + k * 3.2, -3.5); ctx.lineTo(-3.2 + k * 3.2, -6); ctx.fill();
    }
    ctx.restore();
    // 头胸部
    shell(ctx, 4, -3, 6, 4.4, 0.1, pal, { hi: pal.hi });
    // 眼群
    for (const [ex, ey, r] of [[8.6, -5.6, 0.9], [7.4, -6.4, 0.7], [9.3, -4.4, 0.6], [6.2, -6.8, 0.5]]) {
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(ex, ey, r, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,200,0.8)'; ctx.beginPath(); ctx.arc(ex - r * 0.3, ey - r * 0.3, r * 0.35, 0, TAU); ctx.fill();
    }
    // 螯肢 & 须肢
    ctx.fillStyle = '#140c06';
    ctx.beginPath(); ctx.ellipse(10.4, -1.4, 1.8, 2.6, 0.3, 0, TAU); ctx.fill();
    segLine(ctx, [[9, -2], [12.5, -4.5], [14.5, -1.5]], 1.4, 1, '#2e2016');
    legs(false);
  }

  /* ----------------------------- 步甲 ----------------------------- */
  function drawBeetle(ctx, phase, wig) {
    const pal = { body: '#0c0f1a', mid: '#23314a', hi: '#7aa0d8' };
    const ground = 7;
    for (const far of [true, false]) {
      for (let k = 0; k < 3; k++) {
        const off = ((k % 2 === 0) !== far) ? 0 : Math.PI;
        const ph = phase + off;
        const hx = 3 - k * 3, hy = 1;
        const fx = [8, 0, -8][k] + Math.cos(ph) * 2 + (far ? 1.2 : 0);
        const fy = ground - Math.max(0, -Math.sin(ph)) * 1.6;
        const [kx, ky, ex, ey] = legIK(hx, hy, fx, fy, 4.6, 5.6);
        segLine(ctx, [[hx, hy], [kx, ky], [ex, ey], [ex + (k === 0 ? 1.4 : -1.4), ey]], 1.5, 0.6, far ? '#05070c' : '#141a28');
      }
      if (far) {
        // 鞘翅（金属光泽）
        shell(ctx, -2, -3, 10, 6.4, -0.05, pal, { hi: pal.hi });
        ctx.strokeStyle = 'rgba(140,180,255,0.35)'; ctx.lineWidth = 0.4;
        for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(-2, -3, 9 - k * 2.5, 5.5 - k * 1.4, -0.05, Math.PI * 1.05, Math.PI * 1.85); ctx.stroke(); }
        shell(ctx, 8.6, -2, 3.4, 3.2, 0, pal, { hi: pal.hi });
        shell(ctx, 12, -1.2, 2.3, 2.1, 0.2, pal);
        segLine(ctx, [[13.2, -2.6], [16, -5 + wig], [19, -4.5 + wig * 1.5]], 0.7, 0.4, '#141a28');
        ctx.fillStyle = '#05070c';
        ctx.beginPath(); ctx.moveTo(13.8, -0.6); ctx.quadraticCurveTo(16, -0.4, 16.4, 1.2); ctx.lineTo(14, 0.6); ctx.fill();
      }
    }
  }

  /* ----------------------------- 精灵缓存 ----------------------------- */
  const cache = {};
  function bake(key, w, h, ox, oy, scale, fn) {
    if (cache[key]) return cache[key];
    const frames = [];
    for (let f = 0; f < FRAMES; f++) {
      const c = U.canvas(w * RES, h * RES);
      const x = c.getContext('2d');
      x.scale(RES, RES);
      x.translate(ox, oy);
      x.scale(scale, scale);
      fn(x, (f / FRAMES) * TAU, Math.sin((f / FRAMES) * TAU) * 0.6);
      frames.push(c);
    }
    return (cache[key] = { frames, w, h, ox, oy });
  }

  AE.Models = {
    K, FRAMES,
    ant(caste, team) {
      const c = CASTE[caste], s = K * c.s;
      const w = 40 * s, h = 22 * s * (caste === 'queen' ? 1.25 : 1);
      return bake('ant_' + caste + '_' + team, w, h, w * 0.52, h * 0.58, s, (ctx, ph, wig) => drawAnt(ctx, caste, team, ph, wig));
    },
    termite() { const s = K * 1.05; return bake('termite', 26 * s, 16 * s, 17 * s, 8 * s, s, drawTermite); },
    spider() { const s = 1.05; return bake('spider', 44 * s, 30 * s, 22 * s, 17 * s, s, drawSpider); },
    beetle() { const s = 0.9; return bake('beetle', 36 * s, 22 * s, 16 * s, 13 * s, s, drawBeetle); },
    // 绘制一个缓存精灵：x,y 世界坐标，angle 朝向，flip 腿朝向（±1）
    draw(ctx, spr, frame, x, y, angle, flip, alpha = 1, tint = null) {
      const img = spr.frames[((frame % FRAMES) + FRAMES) % FRAMES];
      ctx.save();
      ctx.translate(x, y); ctx.rotate(angle);
      if (flip < 0) ctx.scale(1, -1);
      if (alpha !== 1) ctx.globalAlpha = alpha;
      ctx.drawImage(img, -spr.ox, -spr.oy, spr.w, spr.h);
      if (tint) {
        // 受击闪白：使用缓存的白色剪影，避免合成模式污染画布
        const fi = ((frame % FRAMES) + FRAMES) % FRAMES;
        spr.white = spr.white || [];
        let wimg = spr.white[fi];
        if (!wimg) {
          wimg = spr.white[fi] = U.canvas(img.width, img.height);
          const wx = wimg.getContext('2d');
          wx.drawImage(img, 0, 0);
          wx.globalCompositeOperation = 'source-in';
          wx.fillStyle = '#ffffff'; wx.fillRect(0, 0, img.width, img.height);
        }
        ctx.globalAlpha = alpha * tint.a;
        ctx.drawImage(wimg, -spr.ox, -spr.oy, spr.w, spr.h);
      }
      ctx.restore();
    },
    warm() {
      for (const c of Object.keys(CASTE)) { this.ant(c, 'player'); this.ant(c, 'rival'); }
      this.termite(); this.spider(); this.beetle();
    },
  };

  /* ----------------------------- 卵 / 幼虫 / 蛹 ----------------------------- */
  AE.drawBrood = function (ctx, b, t) {
    ctx.save();
    ctx.translate(b.x, b.y);
    const s = b.caste === 'major' ? 1.35 : b.caste === 'soldier' ? 1.15 : 1;
    ctx.scale(s, s);
    if (b.stage === 'egg') {
      const g = ctx.createRadialGradient(-1, -1.5, 0.3, 0, 0, 3.6);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#f4efe0'); g.addColorStop(1, '#cfc4a8');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, 1.5, 2.2, 3, 0.4, 0, TAU); ctx.fill();
    } else if (b.stage === 'larva') {
      const wob = Math.sin(t * 3 + b.seed * 10) * 0.15;
      ctx.rotate(wob);
      const g = ctx.createRadialGradient(-1, -1, 0.5, 0, 0, 6);
      g.addColorStop(0, '#fffdf4'); g.addColorStop(0.6, '#f2e6c8'); g.addColorStop(1, '#c9b48a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 1.4, 4.6, Math.PI * 0.95, Math.PI * 2.25);
      ctx.arc(0, 1.4, 2.0, Math.PI * 2.25, Math.PI * 0.95, true);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(150,120,80,0.45)'; ctx.lineWidth = 0.4;
      for (let k = 0; k < 6; k++) {
        const a = Math.PI * (1.0 + k * 0.2);
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * 2.1, 1.4 + Math.sin(a) * 2.1); ctx.lineTo(Math.cos(a) * 4.5, 1.4 + Math.sin(a) * 4.5); ctx.stroke();
      }
      ctx.fillStyle = '#b07a3a';
      ctx.beginPath(); ctx.arc(-4.1, 2.6, 0.9, 0, TAU); ctx.fill();
      if (b.hungry) {
        ctx.fillStyle = `rgba(255,190,80,${0.6 + Math.sin(t * 6) * 0.3})`;
        ctx.beginPath(); ctx.arc(0, -6, 1.3, 0, TAU); ctx.fill();
      }
    } else {
      const g = ctx.createLinearGradient(0, -3, 0, 5);
      g.addColorStop(0, '#f4dfb0'); g.addColorStop(1, '#b28a52');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, 1.2, 3.2, 4.8, 0.15, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 0.35;
      for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(-3, 1.2 + k * 1.6); ctx.quadraticCurveTo(0, 2 + k * 1.6, 3, 1 + k * 1.6); ctx.stroke(); }
    }
    ctx.restore();
  };

  /* ----------------------------- 食物 ----------------------------- */
  AE.FOOD = {
    seed: { name: '草籽', units: 1, w: 3 },
    crumb: { name: '面包屑', units: 2, w: 2 },
    berry: { name: '浆果', units: 6, w: 1 },
    insect: { name: '昆虫残骸', units: 8, w: 1 },
    honeydew: { name: '蜜露', units: 1, w: 0 },
    corpse: { name: '猎物尸体', units: 14, w: 0 },
  };
  AE.drawFood = function (ctx, type, x, y, s, frac = 1) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    switch (type) {
      case 'seed': {
        const g = ctx.createLinearGradient(-2, -3, 2, 3);
        g.addColorStop(0, '#f2d48a'); g.addColorStop(1, '#8a5f22');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(0, 0, 2.2, 3.4, 0.6, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(80,50,10,0.6)'; ctx.lineWidth = 0.4;
        ctx.beginPath(); ctx.moveTo(-1.6, -2); ctx.lineTo(1.6, 2); ctx.stroke();
        break;
      }
      case 'crumb': {
        ctx.fillStyle = '#d9a35a';
        ctx.beginPath(); ctx.moveTo(-3, 1); ctx.lineTo(-1.5, -2.5); ctx.lineTo(2.5, -2); ctx.lineTo(3, 1.8); ctx.lineTo(-0.5, 2.6); ctx.fill();
        ctx.fillStyle = '#f5d9a0';
        ctx.beginPath(); ctx.arc(0, -0.2, 1.2, 0, TAU); ctx.fill();
        break;
      }
      case 'berry': {
        const r = 3 + 5 * Math.sqrt(frac);
        const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
        g.addColorStop(0, '#ff8a9a'); g.addColorStop(0.4, '#d81b3c'); g.addColorStop(1, '#6a0618');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, -r + 2, r, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 1.35 + 2, r * 0.22, r * 0.14, -0.5, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#3a6a1a'; ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.moveTo(0, -r * 2 + 2); ctx.lineTo(1.5, -r * 2 - 1); ctx.stroke();
        break;
      }
      case 'insect': case 'corpse': {
        const big = type === 'corpse' ? 1.8 : 1;
        const r = (2.5 + 4 * Math.sqrt(frac)) * big;
        ctx.fillStyle = type === 'corpse' ? '#3a2a1c' : '#2a3a2a';
        ctx.beginPath(); ctx.ellipse(0, -r * 0.5, r * 1.3, r * 0.75, 0.1, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.beginPath(); ctx.ellipse(-r * 0.4, -r * 0.9, r * 0.5, r * 0.18, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = ctx.fillStyle = type === 'corpse' ? '#24180e' : '#1a241a';
        ctx.lineWidth = 0.8;
        for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(k * r * 0.5, 0); ctx.lineTo(k * r * 0.7 - 1, -r * 1.6); ctx.stroke(); }
        if (type === 'insect') {
          ctx.fillStyle = 'rgba(200,230,255,0.45)';
          ctx.beginPath(); ctx.ellipse(r * 0.2, -r * 1.3, r * 0.9, r * 0.35, -0.5, 0, TAU); ctx.fill();
        }
        break;
      }
      case 'honeydew': {
        const g = ctx.createRadialGradient(-0.8, -2.5, 0.3, 0, -1.5, 3);
        g.addColorStop(0, '#fffbe0'); g.addColorStop(0.5, '#ffd34a'); g.addColorStop(1, '#c98a10');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(0, -5); ctx.quadraticCurveTo(2.8, -1, 0, 0.8); ctx.quadraticCurveTo(-2.8, -1, 0, -5); ctx.fill();
        break;
      }
      case 'leaf': {
        ctx.fillStyle = '#5aa83a';
        ctx.beginPath(); ctx.moveTo(-3.5, 0); ctx.quadraticCurveTo(0, -4, 3.5, 0); ctx.quadraticCurveTo(0, 2, -3.5, 0); ctx.fill();
        break;
      }
      case 'dirt': {
        ctx.fillStyle = '#6b4527';
        ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, TAU); ctx.fill();
        ctx.fillStyle = '#8a5f3a'; ctx.beginPath(); ctx.arc(-0.6, -0.6, 0.9, 0, TAU); ctx.fill();
        break;
      }
      case 'amber': {
        ctx.fillStyle = '#ffb02e';
        ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(2.6, -0.5); ctx.lineTo(1.4, 2.4); ctx.lineTo(-1.8, 2); ctx.lineTo(-2.4, -0.8); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,220,0.7)'; ctx.beginPath(); ctx.arc(-0.6, -0.8, 0.8, 0, TAU); ctx.fill();
        break;
      }
    }
    ctx.restore();
  };
})();
