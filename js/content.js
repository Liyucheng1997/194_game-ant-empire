/* ==========================================================================
   蚂蚁帝国 · content.js
   进化卡牌（每日黎明三选一）、引导目标、难度设定
   ========================================================================== */
(function () {
  const AE = window.AE, U = AE.U;

  AE.DIFFICULTY = {
    easy: { key: 'easy', name: '休闲', desc: '突袭规模更小，消耗更低，适合熟悉玩法。', raid: 0.6, upkeep: 0.75, food: 1.3 },
    normal: { key: 'normal', name: '标准', desc: '推荐的体验：资源紧张，威胁逐日升级。', raid: 1, upkeep: 1, food: 1 },
    hard: { key: 'hard', name: '残酷', desc: '大规模突袭与饥荒。只有最坚韧的帝国能撑过寒冬。', raid: 1.45, upkeep: 1.2, food: 0.8 },
  };

  AE.defaultMods = () => ({
    hpMul: 1, atkMul: 1, speedMul: 1, digMul: 1, devMul: 1, granaryMul: 1, upkeepMul: 1, winterMul: 1,
    highway: 0, nocturnal: false, waxy: false, royal: false, queenHp: 1, warCry: 0, strongBacks: false,
    acid: false, majors: false, fungus: false, regen: false, vision: 1, feedMul: 1, amberBonus: 0,
  });

  const scaleAnts = (G, key, f) => { for (const a of G.ants) { a[key] *= f; if (key === 'maxHp') a.hp *= f; } };

  // tag: atk | def | eco | util —— 决定卡面图标与配色
  AE.CARDS = [
    { id: 'mandibles', name: '锋利大颚', tag: 'atk', rarity: 'common', max: 3, desc: '所有蚂蚁攻击力 +20%。', apply(G) { G.mods.atkMul += 0.2; } },
    { id: 'chitin', name: '几丁质甲壳', tag: 'def', rarity: 'common', max: 3, desc: '所有蚂蚁生命上限 +25%。', apply(G) { const f = (G.mods.hpMul + 0.25) / G.mods.hpMul; G.mods.hpMul += 0.25; scaleAnts(G, 'maxHp', f); } },
    { id: 'swift', name: '迅捷步足', tag: 'util', rarity: 'common', max: 3, desc: '所有蚂蚁移动速度 +12%。', apply(G) { const f = (G.mods.speedMul + 0.12) / G.mods.speedMul; G.mods.speedMul += 0.12; scaleAnts(G, 'speed', f); } },
    { id: 'diggers', name: '掘地专家', tag: 'eco', rarity: 'common', max: 2, desc: '挖掘速度 +50%。', apply(G) { G.mods.digMul += 0.5; } },
    { id: 'repletes', name: '蜜罐蚁', tag: 'eco', rarity: 'common', max: 3, desc: '粮仓每格容量 +40%。部分工蚁把腹部撑成活体储罐。', apply(G) { G.mods.granaryMul += 0.4; } },
    { id: 'highway', name: '信息素高速路', tag: 'util', rarity: 'common', max: 2, desc: '在信息素轨迹上移动速度额外 +15%。', apply(G) { G.mods.highway += 0.15; } },
    { id: 'warcry', name: '战争号角', tag: 'atk', rarity: 'common', max: 3, desc: '兵力上限 +3。', apply(G) { G.mods.warCry += 3; } },
    { id: 'ambersense', name: '琥珀嗅觉', tag: 'eco', rarity: 'common', max: 2, desc: '立即获得 3 琥珀；每挖到琥珀额外 +1。', apply(G) { G.colony.amber += 3; G.mods.amberBonus += 1; } },
    { id: 'emergency', name: '应急孵化', tag: 'eco', rarity: 'common', max: 99, desc: '蚁后的储备卵立即孵出 4 只工蚁。', apply(G) { for (let k = 0; k < 4; k++) G.spawnAnt('worker'); } },
    { id: 'harvest', name: '丰收储备', tag: 'eco', rarity: 'common', max: 99, desc: '立即获得 40 食物（受粮仓容量限制）。', apply(G) { G.colony.addFood(40); } },
    { id: 'veterans', name: '老兵归巢', tag: 'atk', rarity: 'common', max: 99, desc: '立即获得 2 只兵蚁（无视兵力上限）。', apply(G) { G.spawnAnt('soldier'); G.spawnAnt('soldier'); } },
    { id: 'fertile', name: '高产蚁后', tag: 'eco', rarity: 'rare', max: 2, desc: '卵、幼虫、蛹的发育时间 -25%。', apply(G) { G.mods.devMul *= 0.75; } },
    { id: 'thrifty', name: '节俭代谢', tag: 'eco', rarity: 'rare', max: 2, desc: '每日食物消耗 -20%。', apply(G) { G.mods.upkeepMul *= 0.8; } },
    { id: 'nocturnal', name: '夜行适应', tag: 'util', rarity: 'rare', max: 1, desc: '夜间地表不再减速，狼蛛更难发现你的工蚁。', apply(G) { G.mods.nocturnal = true; } },
    { id: 'waxy', name: '防水蜡层', tag: 'def', rarity: 'rare', max: 1, desc: '蚂蚁不会溺水；土壤渗水速度 ×2.5。', apply(G) { G.mods.waxy = true; } },
    { id: 'royal', name: '皇家卫队', tag: 'def', rarity: 'rare', max: 1, desc: '蚁后生命上限 +50%，并持续回复生命。', apply(G) { G.mods.royal = true; G.mods.queenHp *= 1.5; if (G.queen) { G.queen.maxHp *= 1.5; G.queen.hp *= 1.5; } } },
    { id: 'hivemind', name: '群体智慧', tag: 'util', rarity: 'rare', max: 1, desc: '蚂蚁视野 +60%，并立即感知巢穴周边的地下结构。', apply(G) { G.mods.vision = 1.6; const w = G.world; w.reveal(w.nestX, w.surf[w.nestX] + 14, 26); } },
    { id: 'strongbacks', name: '双倍负重', tag: 'eco', rarity: 'rare', max: 1, desc: '觅食蚁一次能搬运 2 份食物。', apply(G) { G.mods.strongBacks = true; } },
    { id: 'hibernation', name: '冬眠本能', tag: 'def', rarity: 'rare', max: 1, desc: '冬季的额外消耗 -60%。', apply(G) { G.mods.winterMul = 0.4; } },
    { id: 'rapidlarvae', name: '野蛮生长', tag: 'eco', rarity: 'rare', max: 1, desc: '幼虫所需喂食次数减半。', apply(G) { G.mods.feedMul = 0.5; } },
    { id: 'regen', name: '再生腺体', tag: 'def', rarity: 'rare', max: 1, desc: '脱离战斗的蚂蚁会缓慢回复生命。', apply(G) { G.mods.regen = true; } },
    { id: 'fungus', name: '菌圃农业', tag: 'eco', rarity: 'epic', max: 1, desc: '解锁「菌圃」房间：每格每天稳定产出食物，即使在冬季。', apply(G) { G.mods.fungus = true; } },
    { id: 'majors', name: '大型兵蚁', tag: 'atk', rarity: 'epic', max: 1, desc: '解锁「大型兵蚁」：巨颚、厚甲，还能凿穿岩石。', apply(G) { G.mods.majors = true; } },
    { id: 'acid', name: '蚁酸喷射', tag: 'atk', rarity: 'epic', max: 1, desc: '兵蚁获得远程蚁酸攻击。', apply(G) { G.mods.acid = true; } },
  ];
  const RW = { common: 60, rare: 30, epic: 12 };
  AE.RARITY = { common: { name: '普通', col: '#c9b48a' }, rare: { name: '稀有', col: '#5ab0ff' }, epic: { name: '史诗', col: '#c77dff' } };

  AE.drawCards = function (G, n = 3) {
    const pool = AE.CARDS.filter((c) => (G.cards[c.id] || 0) < c.max).map((c) => {
      let w = RW[c.rarity];
      if (c.id === 'hibernation' && G.day >= 9 && G.day <= 13) w *= 3;
      if ((c.id === 'emergency' || c.id === 'harvest' || c.id === 'veterans') && G.day < 3) w *= 0.5;
      return { c, w };
    });
    const out = [];
    while (out.length < n && pool.length) {
      const it = U.weighted(pool);
      out.push(it.c); pool.splice(pool.indexOf(it), 1);
    }
    return out;
  };

  /* ----------------------------- 引导目标 ----------------------------- */
  AE.OBJECTIVES = [
    { id: 'dig', text: '规划挖掘：开辟 12 格新隧道', hint: '选择「挖掘」工具（快捷键 1），在土层上按住左键拖动。工蚁会自动前往挖掘。', goal: 12, prog: (G) => G.stats.dug, reward: { amber: 1 } },
    { id: 'granary', text: '扩建粮仓到 14 格', hint: '选择「粮仓」（快捷键 4）涂在隧道或土层上；未挖空的格子会自动规划挖掘。', goal: 14, prog: (G) => G.colony.rooms.granary.length, reward: { amber: 1 } },
    { id: 'breed', text: '孵化 4 只新蚂蚁', hint: '在左下角「蚁后」面板排队产卵。卵需要保姆蚁喂食才能长大。', goal: 4, prog: (G) => G.stats.hatched, reward: { food: 20 } },
    { id: 'army', text: '组建 4 只兵蚁的卫队', hint: '用「兵营」（快捷键 5）扩建兵营以提高兵力上限，然后产兵蚁。', goal: 4, prog: (G) => G.ants.filter((a) => a.caste !== 'worker').length, reward: { amber: 2 } },
    { id: 'stock', text: '为寒冬储备 80 份食物', hint: '多派觅食蚁（左下角职责分配），在地表食物附近插上「觅食旗」（F）。', goal: 80, prog: (G) => Math.floor(G.colony.food), reward: { amber: 2 } },
    { id: 'repel', text: '击退一次红蚁突袭', hint: '突袭在夜间到来。兵蚁会自动迎敌；可以用「集结旗」（R）指定集结点。', goal: 1, prog: (G) => G.stats.raids, reward: { amber: 2 } },
    { id: 'explore', text: '找到红蚁巢穴', hint: '红蚁巢在地图东侧。向东挖掘，或把集结旗插在那里的洞口派兵侦察。', goal: 1, prog: (G) => (G.world.fog[G.world.rivalTile] ? 1 : 0), reward: { amber: 3 } },
    { id: 'conquer', text: '击杀红蚁女王（征服胜利）', hint: '组建强大的军队，把集结旗插进红蚁巢深处。或者坚守到第二年春天。', goal: 1, prog: (G) => (G.stats.rqueenDead ? 1 : 0), reward: {} },
  ];
})();
