/* ==========================================================================
   蚂蚁帝国 · tasks.js
   工种进阶（年龄多态 age-polyethism）状态机：五个阶段，每阶段独立的
   进入设置 / 每帧逻辑 / 互动逻辑 / 操作提示。
   ========================================================================== */
(function () {
  const U = Ant.U;

  // 便捷：某点是否靠近目标
  function near(g, x, y, maxD) {
    return U.dist(g.player.x, g.player.y, x, y) <= maxD;
  }

  const STAGES = [
    /* ---------------------------------------------------------------- 1 保姆蚁 */
    {
      id: 'nurse', caste: 'nurse', icon: '🍼',
      name: '保姆蚁', sub: 'Nurse Ant', goal: 5,
      intro: {
        emoji: '🍼', title: '第一天 · 保姆蚁',
        sub: '你在最年轻的时期于育婴室工作。\n照料饥饿的幼虫，喂它们长大化蛹，成为帝国的新工蚁。',
      },
      objective: '喂养育婴室里的幼虫直至化蛹',
      onEnter(g) {
        g.movePlayerTo(g.zone('nursery').cx, g.zone('nursery').cy);
        g.clearFoods(); g.clearEnemies();
        g.larvae.length = 0;
        const nz = g.zone('nursery').rect;
        for (let i = 0; i < 6; i++) {
          const p = g.world.randPointIn(nz);
          g.larvae.push(new Ant.Larva(p.x, p.y, U.chance(0.15) ? 'egg' : 'larva'));
        }
        // 育婴室食物堆（交哺来源），取走后自动补充
        this._foodSpots = [];
        for (let i = 0; i < 3; i++) {
          const p = g.world.randPointIn(nz);
          this._foodSpots.push(g.spawnFood(p.x, p.y, U.pick(['honey', 'crumb'])));
        }
      },
      onUpdate(g, dt) {
        // 维持育婴室食物供给
        const alive = g.foods.filter((f) => !f.taken);
        while (alive.length < 3) {
          const p = g.world.randPointIn(g.zone('nursery').rect);
          const f = g.spawnFood(p.x, p.y, U.pick(['honey', 'crumb']));
          alive.push(f);
        }
        // 幼虫化蛹→长成新工蚁
        for (const l of g.larvae) {
          if (l.dead && l.stage === 'grown') {
            g.colony.pop++;
            const p = g.world.randPointIn(g.zone('nursery').rect);
            g.npcs.push(new Ant.Npc(g.world, g.zone('nursery').rect, 'worker'));
            // 补一只新幼虫（蚁后持续产卵）
            const np = g.world.randPointIn(g.zone('nursery').rect);
            g.larvae.push(new Ant.Larva(np.x, np.y, 'egg'));
            g.particles.burst(l.x, l.y, { count: 16, color: '#ffe6a0', speedMax: 120 });
          }
        }
        g.larvae = g.larvae.filter((l) => !(l.dead && l.stage === 'grown'));
        // 卵孵化为幼虫
        for (const l of g.larvae) if (l.stage === 'egg' && l.t > 3) l.stage = 'larva';
        return g.progress >= this.goal ? 'complete' : null;
      },
      onAction(g) {
        const P = g.player;
        if (!P.carrying) {
          const f = g.nearestFood(28);
          if (f) { P.carrying = f.type; f.taken = true; g.audio.pickup();
            g.particles.burst(f.x, f.y, { count: 6, color: '#ffd493', speedMax: 50 }); return true; }
        } else {
          const l = g.nearestLarva(34, false);
          if (l) {
            const r = l.feed();
            if (r) {
              P.carrying = null; g.audio.feed();
              g.particles.burst(l.x, l.y - 4, { count: 8, color: '#a0ffd0', speedMax: 60 });
              g.floatText(l.x, l.y - 20, r === 'pupa' ? '化蛹！' : '喂食 +', r === 'pupa' ? '#7ed957' : '#ffe6a0');
              if (r === 'pupa') { g.progress++; g.cam.addShake(0.15); }
            }
            return true;
          }
        }
        return false;
      },
      hint(g) {
        const P = g.player;
        if (!P.carrying && g.nearestFood(28)) return '拾取食物（空格 / J）';
        if (P.carrying && g.nearestLarva(34, true)) return '喂食幼虫（空格 / J）';
        if (!P.carrying) return '去食物堆拾取蜜露';
        return '带食物靠近饥饿的幼虫 🍽️';
      },
    },

    /* ---------------------------------------------------------------- 2 建筑蚁 */
    {
      id: 'builder', caste: 'builder', icon: '⛏️',
      name: '建筑蚁', sub: 'Excavator Ant', goal: 4,
      intro: {
        emoji: '⛏️', title: '第二天 · 建筑蚁',
        sub: '你已长大，加入筑巢队伍。\n用大颚挖掘新的隧道与巢室，让帝国不断向地下延伸。',
      },
      objective: '挖通 4 处新巢室（靠近光点按住 J）',
      onEnter(g) {
        g.movePlayerTo(1300, 940);
        g.clearFoods(); g.clearEnemies();
        for (const e of g.world.expansions) { e.dug = false; e._dig = 0; }
        g.world.prerender();
      },
      onUpdate(g, dt) {
        // 就近的未挖掘标记
        let m = null, md = 999;
        for (const e of g.world.expansions) {
          if (e.dug) continue;
          const d = U.dist(g.player.x, g.player.y, e.marker.x, e.marker.y);
          if (d < 46 && d < md) { md = d; m = e; }
        }
        this._active = m;
        if (m && Ant.Input.down('action')) {
          m._dig = (m._dig || 0) + dt * 0.55;
          if (Math.random() < dt * 30) {
            g.particles.spawn({ x: m.marker.x + U.rand(-14, 14), y: m.marker.y + U.rand(-10, 10),
              vx: U.rand(-40, 40), vy: U.rand(-70, -20), grav: 260, life: U.rand(0.4, 0.8),
              size: U.rand(2, 5), color: U.pick(['#7a5636', '#5a3b22', '#9a6a44']), shape: 'square' });
          }
          if (Math.random() < dt * 8) { g.audio.dig(); g.cam.addShake(0.05); }
          g.player.mandibleOpen = 1;
          if (m._dig >= 1) {
            g.world.dig(m);
            g.progress++;
            g.colony.food += 3;
            g.audio.deliver(); g.cam.addShake(0.3);
            g.particles.burst(m.marker.x, m.marker.y, { count: 26, color: '#c8a060', speedMax: 160, grav: 200, shape: 'square' });
            g.floatText(m.marker.x, m.marker.y - 20, '巢室扩建！', '#f6b23a');
          }
        }
        return g.progress >= this.goal ? 'complete' : null;
      },
      onAction() { return false; }, // 挖掘为长按，见 onUpdate
      hint(g) {
        if (this._active) return '按住 空格 / J 挖掘';
        return '走到发光的挖掘点 ⛏️';
      },
      // 供 game 渲染挖掘标记
      drawWorld(g, ctx) {
        for (const e of g.world.expansions) {
          if (e.dug) continue;
          const t = g.time;
          const pulse = 0.5 + Math.sin(t * 4) * 0.3;
          ctx.save();
          ctx.translate(e.marker.x, e.marker.y);
          ctx.globalAlpha = 0.55 + pulse * 0.3;
          ctx.setLineDash([6, 6]);
          ctx.lineDashOffset = -t * 20;
          ctx.strokeStyle = '#ffcf6a'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(0, 0, 22, 0, 6.28); ctx.stroke();
          ctx.setLineDash([]);
          // 进度弧
          if (e._dig > 0) {
            ctx.strokeStyle = '#7ed957'; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.arc(0, 0, 22, -Math.PI / 2, -Math.PI / 2 + e._dig * 6.28); ctx.stroke();
          }
          ctx.globalAlpha = 1;
          ctx.font = '18px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('⛏️', 0, 0);
          ctx.restore();
        }
      },
    },

    /* ---------------------------------------------------------------- 3 储粮蚁 */
    {
      id: 'storer', caste: 'storer', icon: '🌾',
      name: '储粮蚁', sub: 'Storer Ant', goal: 8,
      intro: {
        emoji: '🌾', title: '第三天 · 储粮蚁',
        sub: '你负责巢内的后勤：把散落的食物搬进粮仓，\n并通过“交哺”把食物喂给蚁后与同伴。',
      },
      objective: '搬运食物 → 粮仓 / 蚁后（交哺）',
      onEnter(g) {
        g.movePlayerTo(1300, 880);
        g.clearFoods(); g.clearEnemies();
        for (let i = 0; i < 6; i++) {
          const p = g.randWalkableUnderground();
          g.spawnFood(p.x, p.y, U.pick(['seed', 'crumb', 'leaf', 'honey']));
        }
      },
      onUpdate(g, dt) {
        const alive = g.foods.filter((f) => !f.taken).length;
        if (alive < 5 && g.progress < this.goal) {
          const p = g.randWalkableUnderground();
          g.spawnFood(p.x, p.y, U.pick(['seed', 'crumb', 'leaf', 'honey']));
        }
        return g.progress >= this.goal ? 'complete' : null;
      },
      onAction(g) {
        const P = g.player;
        if (!P.carrying) {
          const f = g.nearestFood(28);
          if (f) { P.carrying = f.type; f.taken = true; g.audio.pickup(); return true; }
        } else {
          const gran = g.zone('granary');
          const q = g.queen;
          if (near(g, gran.cx, gran.cy, 120)) {
            P.carrying = null; g.progress++; g.colony.food++;
            g.audio.deliver(); g.floatText(gran.cx, gran.cy - 30, '入库 +1', '#f6b23a');
            g.particles.burst(P.x, P.y, { count: 8, color: '#ffd493', speedMax: 60 }); return true;
          }
          if (q && near(g, q.x, q.y, 70)) {
            P.carrying = null; g.progress++; g.colony.food++;
            g.colony.health = Math.min(100, g.colony.health + 5);
            g.audio.feed(); g.floatText(q.x, q.y - 40, '交哺蚁后 ♥', '#ff8ab0');
            g.particles.burst(q.x, q.y, { count: 10, color: '#ff9ac0', speedMax: 70 }); return true;
          }
        }
        return false;
      },
      hint(g) {
        const P = g.player;
        if (!P.carrying && g.nearestFood(28)) return '拾取食物（空格 / J）';
        if (P.carrying) return '送往「粮仓」或「蚁后室」交哺';
        return '寻找散落在隧道里的食物';
      },
    },

    /* ---------------------------------------------------------------- 4 觅食蚁 */
    {
      id: 'forager', caste: 'forager', icon: '🍯',
      name: '觅食蚁', sub: 'Forager Ant', goal: 8,
      intro: {
        emoji: '🍯', title: '第四天 · 觅食蚁',
        sub: '你成为最年长、最勇敢的外勤蚁。\n爬出地面觅食，沿途留下信息素路径——但要当心蜘蛛！',
      },
      objective: '上地面采集食物并运回巢穴',
      onEnter(g) {
        g.clearFoods(); g.clearEnemies();
        g.movePlayerTo(g.world.entrance.x, g.world.surface.y + g.world.surface.h - 30);
        for (let i = 0; i < 9; i++) {
          const p = g.randSurface();
          g.spawnFood(p.x, p.y, U.pick(['seed', 'aphid', 'crumb', 'leaf', 'honey']));
        }
        g.enemies.push(new Ant.Enemy('spider', g.world.surface.x + g.world.surface.w * 0.8, g.world.surface.y + 60));
      },
      onUpdate(g, dt) {
        // 携带食物移动时铺设信息素
        const P = g.player;
        if (P.carrying && (Math.abs(P.vx) + Math.abs(P.vy) > 20)) g.pher.add(P.x, P.y, dt * 3);
        // 蜘蛛巡逻/追击玩家
        for (const e of g.enemies) {
          e.update(dt, P);
          if (U.dist(e.x, e.y, P.x, P.y) < e.radius + P.radius && e.atkCd <= 0) {
            const a = U.angle(e.x, e.y, P.x, P.y);
            if (P.hurt(e.dmg, Math.cos(a) * 220, Math.sin(a) * 220)) {
              e.atkCd = 1.0; g.audio.hurt(); g.cam.addShake(0.4);
              g.particles.burst(P.x, P.y, { count: 10, color: '#ff5a4d', speedMax: 90 });
            }
          }
        }
        // 维持地面食物
        if (g.foods.filter((f) => !f.taken).length < 5 && g.progress < this.goal) {
          const p = g.randSurface(); g.spawnFood(p.x, p.y, U.pick(['seed', 'aphid', 'crumb', 'leaf']));
        }
        return g.progress >= this.goal ? 'complete' : null;
      },
      onAction(g) {
        const P = g.player;
        if (!P.carrying) {
          const f = g.nearestFood(30);
          if (f) { P.carrying = f.type; f.taken = true; g.audio.pickup();
            g.floatText(f.x, f.y - 16, '采集！', '#ffe6a0'); return true; }
        } else {
          const gran = g.zone('granary'), atr = g.zone('atrium');
          // 回巢即可上交：粮仓 或 靠近入口的前厅
          if (near(g, gran.cx, gran.cy, 140) || near(g, atr.cx, atr.cy, 180)) {
            P.carrying = null; g.progress++; g.colony.food++;
            g.audio.deliver(); g.floatText(P.x, P.y - 20, '运回 +1', '#f6b23a');
            g.particles.burst(P.x, P.y, { count: 8, color: '#ffd493', speedMax: 60 }); return true;
          }
        }
        return false;
      },
      hint(g) {
        const P = g.player;
        if (!P.carrying && g.nearestFood(30)) return '采集食物（空格 / J）';
        if (P.carrying) return '顺着信息素爬回巢穴上交食物 ⬇';
        if (P.y < g.world.grassY) return '在地面上寻找种子、蜜露与蚜虫蜜';
        return '钻出洞口，到地面觅食';
      },
    },

    /* ---------------------------------------------------------------- 5 兵蚁 */
    {
      id: 'soldier', caste: 'soldier', icon: '⚔️',
      name: '兵蚁', sub: 'Soldier Ant', goal: 12,
      intro: {
        emoji: '⚔️', title: '最终日 · 兵蚁',
        sub: '敌方蚁群来袭！你化作大颚兵蚁，\n镇守巢穴，击退入侵者，誓死保卫蚁后。',
      },
      objective: '击退入侵者，保卫蚁后！',
      onEnter(g) {
        g.movePlayerTo(g.zone('queen').cx, g.zone('queen').cy - 50);
        g.clearFoods(); g.clearEnemies();
        g.player.hp = g.player.maxHp = 140; g.player.hp = 140;
        g.queen.hp = g.queen.maxHp;
        this._spawned = 0; this._spawnT = 0; g.kills = 0;
        this.goal = 12;
        // 敌人从蚁后室四周的隧道口涌入
        const q = g.zone('queen').rect;
        this._spawnPts = [
          { x: q.x + q.w / 2, y: q.y - 14 },
          { x: q.x + q.w + 14, y: q.y + q.h * 0.5 },
          { x: q.x - 14, y: q.y + q.h * 0.45 },
          { x: q.x + q.w / 2, y: q.y + q.h + 14 },
        ];
        // 召集两名友军兵蚁助战
        g.allies = [];
        for (let i = 0; i < 2; i++) {
          const al = new Ant.Npc(g.world, g.zone('queen').rect, 'soldier');
          al.isAlly = true; al.speed = 90; g.allies.push(al);
        }
      },
      onUpdate(g, dt) {
        this._spawnT -= dt;
        if (this._spawned < this.goal && this._spawnT <= 0) {
          this._spawnT = U.rand(1.1, 2.2);
          const n = Math.min(2, this.goal - this._spawned);
          for (let k = 0; k < n; k++) {
            const kind = U.chance(0.2) ? 'spider' : 'raider';
            const p = U.pick(this._spawnPts);
            const e = new Ant.Enemy(kind, p.x + U.rand(-16, 16), p.y + U.rand(-10, 10));
            e.target = U.chance(0.5) ? 'queen' : 'player';
            g.enemies.push(e);
            this._spawned++;
          }
          g.floatText(g.zone('queen').cx, g.zone('queen').rect.y - 26, '敌军入侵！', '#ff5a4d');
        }

        // 敌人 AI：攻向蚁后或玩家
        for (const e of g.enemies) {
          const tgt = e.target === 'queen' ? g.queen : g.player;
          e.update(dt, tgt);
          if (U.dist(e.x, e.y, tgt.x, tgt.y) < e.radius + 16 && e.atkCd <= 0) {
            e.atkCd = 0.9;
            if (tgt === g.queen) {
              g.queen.hp = Math.max(0, g.queen.hp - e.dmg);
              g.colony.health = Math.round(g.queen.hp / g.queen.maxHp * 100);
              g.audio.hit(); g.cam.addShake(0.2);
              g.particles.burst(g.queen.x, g.queen.y, { count: 6, color: '#ff5a4d', speedMax: 60 });
            } else {
              if (g.player.hurt(e.dmg, U.rand(-120, 120), U.rand(-120, 120))) { g.audio.hurt(); g.cam.addShake(0.3); }
            }
          }
        }

        // 友军兵蚁：扑向最近敌人
        for (const al of g.allies) {
          const e = g.nearestEnemyTo(al.x, al.y);
          if (e) {
            const a = U.angle(al.x, al.y, e.x, e.y);
            al.angle = U.angleLerp(al.angle, a, Math.min(1, dt * 6));
            const nx = al.x + Math.cos(a) * al.speed * dt, ny = al.y + Math.sin(a) * al.speed * dt;
            if (g.world.isWalkable(nx, ny)) { al.x = nx; al.y = ny; al.legPhase += al.speed * dt * 0.1; }
            al._cd = (al._cd || 0) - dt;
            if (U.dist(al.x, al.y, e.x, e.y) < e.radius + 14 && al._cd <= 0) {
              al._cd = 0.6;
              if (e.hurt(9)) { g.kills++; g.onEnemyKilled(e); }
              g.particles.burst(e.x, e.y, { count: 5, color: '#ffd070', speedMax: 60 });
            }
          } else {
            // 无敌人则回到蚁后身边
            const q = g.queen; const a = U.angle(al.x, al.y, q.x, q.y);
            if (U.dist(al.x, al.y, q.x, q.y) > 90) { al.x += Math.cos(a) * al.speed * 0.5 * dt; al.y += Math.sin(a) * al.speed * 0.5 * dt; al.legPhase += 3 * dt; }
          }
        }

        // 清理死亡敌人并计杀
        for (let i = g.enemies.length - 1; i >= 0; i--) {
          if (g.enemies[i].dead) { g.enemies.splice(i, 1); }
        }
        g.progress = g.kills;

        // 失败判定
        if (g.queen.hp <= 0) return 'lose_queen';
        if (g.player.hp <= 0) return 'lose_player';
        // 胜利：击杀达标且场上无敌人
        if (g.kills >= this.goal && g.enemies.length === 0) return 'complete';
        return null;
      },
      onAction() { return false; }, // 攻击由 game 统一处理
      hint(g) {
        const e = g.nearestEnemyTo(g.player.x, g.player.y, 60);
        if (e) return '攻击！（空格 / J）';
        return '守在蚁后身边，击退来袭的敌军';
      },
    },
  ];

  Ant.STAGES = STAGES;
})();
