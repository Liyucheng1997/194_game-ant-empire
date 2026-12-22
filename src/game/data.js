// 数值与剧情数据
export const UNIT = {
  hero: { name: '先锋蚁', crowd: 'worker', hp: 120, atk: 9, spd: 5.0, r: 0.42, scale: 1.14 },
  worker: { name: '工蚁', crowd: 'worker', hp: 26, atk: 3.6, spd: 4.3, r: 0.38, cd: 0.75 },
  soldier: { name: '兵蚁', crowd: 'soldier', hp: 85, atk: 10, spd: 4.0, r: 0.55, cd: 0.8 },
  major: { name: '巨颚兵蚁', crowd: 'soldier', hp: 210, atk: 24, spd: 3.7, r: 0.75, cd: 1.0, scale: 1.42 },
  red: { name: '红蚁', crowd: 'red', hp: 26, atk: 4.6, spd: 4.0, r: 0.4, cd: 0.8, value: 8, need: 2 },
  redmajor: { name: '红蚁重甲兵', crowd: 'red', hp: 95, atk: 12, spd: 3.5, r: 0.65, cd: 1.0, scale: 1.6, value: 18, need: 3 },
  lady: { name: '七星瓢虫', crowd: 'lady', hp: 130, atk: 9, spd: 2.0, r: 0.85, cd: 1.3, value: 50, need: 6, big: [[0, 0.02, -0.05], [0.62, 0.52, 0.74]] },
  cater: { name: '菜青虫', crowd: 'cater', hp: 150, atk: 0, spd: 0.75, r: 0.55, value: 70, need: 8, cd: 9, chain: true },
  stag: { name: '锹甲 · 披甲之王', crowd: 'stag', hp: 2400, atk: 20, spd: 2.6, r: 2.1, cd: 2.2, value: 220, need: 14, boss: true, big: [[0, 0.02, -0.55], [0.86, 0.56, 1.7]] },
  spider: { name: '狼蛛 · 暗夜猎手', crowd: 'spider', hp: 3600, atk: 24, spd: 4.4, r: 1.9, cd: 1.8, value: 260, need: 16, boss: true, big: [[0, 0.0, -0.5], [0.64, 0.42, 1.25]] },
  redqueen: { name: '红蚁女王 · 赤潮之母', crowd: 'redqueen', hp: 6000, atk: 16, spd: 2.4, r: 1.35, cd: 1.7, value: 400, need: 18, boss: true, big: [[0, 0.05, -0.02], [0.24, 0.24, 0.42]] },
};
export const DIFF = { easy: { name: '悠闲', desc: '敌人更弱，适合欣赏风景与故事', raid: 0.55, hp: 0.7, dmg: 0.6 }, normal: { name: '标准', desc: '推荐的初次体验', raid: 1, hp: 1, dmg: 1 }, hard: { name: '残酷', desc: '每一个夜晚都是考验', raid: 1.6, hp: 1.35, dmg: 1.4 } };

export const ROOMS = {
  queen: { name: '王室', desc: '蚁后的居所。她是帝国唯一的心跳。', cost: 0, max: 1, col: [1.0, 0.62, 0.26] },
  granary: { name: '粮仓', desc: '每级使食物上限 +120。', cost: 25, max: 3, col: [1.0, 0.72, 0.30] },
  nursery: { name: '育婴室', desc: '每级使同时孵化数 +4，孵化速度 +15%。', cost: 30, max: 3, col: [1.0, 0.80, 0.58] },
  barracks: { name: '兵营', desc: '解锁兵蚁。每级使兵力上限 +6。', cost: 45, max: 3, col: [1.0, 0.42, 0.22] },
  honey: { name: '蜜罐厅', desc: '蜜罐蚁把自己变成活体储罐。蜜露上限 +60，先锋回复加快。', cost: 40, max: 3, col: [1.0, 0.60, 0.10] },
  fungus: { name: '菌圃', desc: '切叶为床，养菌为食。每级每分钟产出 12 食物。', cost: 60, max: 3, col: [0.36, 0.95, 0.78] },
};
export const BROOD = { worker: { name: '工蚁', food: 8, honey: 0, t: 16, desc: '觅食、搬运、挖掘' }, soldier: { name: '兵蚁', food: 20, honey: 2, t: 26, desc: '巢穴守护者' }, major: { name: '巨颚兵蚁', food: 45, honey: 12, t: 42, desc: '击败锹甲后解锁' } };

export const CARDS = [
  { id: 'mand', name: '锋利大颚', d: '全体蚂蚁攻击 +25%', max: 4, w: 5, f: (g) => { g.mods.atk += 0.25; } },
  { id: 'chitin', name: '几丁质甲壳', d: '全体蚂蚁生命上限 +25%', max: 4, w: 5, f: (g) => { const k = (g.mods.hp + 0.25) / g.mods.hp; g.mods.hp += 0.25; for (const u of g.units) if (!u.side && !u.dead) { u.max *= k; u.hp *= k; } } },
  { id: 'swift', name: '迅捷步足', d: '全体蚂蚁移动速度 +12%', max: 3, w: 4, f: (g) => { g.mods.spd += 0.12; } },
  { id: 'double', name: '双倍负重', d: '工蚁每次搬回的食物 +1 份', max: 2, w: 4, f: (g) => { g.mods.carry += 1; } },
  { id: 'fertile', name: '高产蚁后', d: '孵化速度 +35%', max: 3, w: 4, f: (g) => { g.mods.hatch += 0.35; } },
  { id: 'acid', name: '浓缩蚁酸', d: '先锋的蚁酸伤害 +60%，消耗 -20%', max: 3, w: 3, f: (g) => { g.mods.acid += 0.6; g.mods.acidCost *= 0.8; } },
  { id: 'spray', name: '蚁酸齐射', d: '兵蚁获得远程蚁酸喷射', max: 1, w: 2, rare: 1, f: (g) => { g.mods.spray = 1; } },
  { id: 'rally', name: '信息素共鸣', d: '召集范围 +50%，先锋附近的蚂蚁攻速 +20%', max: 2, w: 3, f: (g) => { g.mods.rally += 0.5; } },
  { id: 'hero', name: '先锋之血', d: '先锋生命 +60，撕咬伤害 +40%', max: 3, w: 4, f: (g) => { g.hero.max += 60; g.hero.hp = g.hero.max; g.mods.hero += 0.4; } },
  { id: 'regen', name: '再生腺体', d: '脱离战斗的蚂蚁持续回复生命', max: 1, w: 3, rare: 1, f: (g) => { g.mods.regen = 1; } },
  { id: 'grip', name: '钩爪', d: '攀附在巨兽身上的蚂蚁伤害 +50%，更难被甩落', max: 2, w: 3, rare: 1, f: (g) => { g.mods.grip += 0.5; } },
  { id: 'feast', name: '丰饶之日', d: '立即获得 80 食物与 15 蜜露', max: 99, w: 3, f: (g) => { g.gain('food', 80); g.gain('honey', 15); } },
  { id: 'swarm', name: '紧急孵化', d: '立即孵出 6 只工蚁', max: 99, w: 3, f: (g) => { for (let i = 0; i < 6; i++) g.hatch('worker'); } },
  { id: 'veteran', name: '老兵归巢', d: '立即获得 3 只兵蚁（无视上限）', max: 99, w: 2, f: (g) => { for (let i = 0; i < 3; i++) g.hatch('soldier'); } },
];

// 剧情目标：prog 返回 [当前, 目标]；at 为指引标记
export const GOALS = [
  { t: '初次觅食', d: '沿着光亮的地方走，用 E 衔起草籽，带回蚁丘洞口。', n: 2, k: 'heroD', at: 'food', r: { food: 10 }, hint: 'WASD 移动 · 鼠标环视 · E 衔取 / 放入洞口' },
  { t: '信息素召唤', d: '按住 Q 释放集结信息素，召来 5 只同伴。', n: 5, k: 'squad', at: 'home', r: { food: 10 }, hint: '按住 Q，光环越大召集越远' },
  { t: '众蚁之力', d: '一只蚂蚁搬不动树莓。瞄准它，按 F 派出小队。', n: 1, k: 'hauled', at: 'berry', r: { food: 15 }, hint: '看准目标按 F · C 开启蚁感视觉寻找食物' },
  { t: '地下王国', d: '按 Tab 进入蚁巢，挖掘一间育婴室。', n: 1, k: 'rooms', at: 'home', r: { food: 20 }, hint: '点击暗处的巢位即可挖掘' },
  { t: '生生不息', d: '让蚁后产卵，孵化 6 只新蚂蚁。', n: 6, k: 'hatched', at: 'home', r: { honey: 5 }, hint: '在蚁巢中选中王室，安排产卵' },
  { t: '蜜露牧场', d: '蚜虫在西侧的三叶草丛。派小队采集 12 份蜜露。', n: 12, k: 'milked', at: 'aphid', r: { food: 30 }, hint: '瓢虫会捕食蚜虫，赶走它们' },
  { t: '铸剑', d: '挖掘兵营，培育 5 只兵蚁。', n: 5, k: 'soldiers', at: 'home', r: { food: 40, honey: 10 }, hint: '兵蚁会自动守卫蚁丘，按 Q 可召入小队' },
  { t: '披甲之王', d: '南方石阵里的锹甲挡住了去路。带上大军击败它。', n: 1, k: 'stag', at: 'arena', r: { food: 60, honey: 15 }, hint: '它冲锋落空后会露出破绽，趁机攀上它的背' },
  { t: '暗夜猎手', d: '狼蛛每晚带走我们的同伴。去西北的枯木下终结它。', n: 1, k: 'spider', at: 'lair', r: { food: 80, honey: 20 }, hint: '它抬起前足时立刻闪避（空格）' },
  { t: '赤潮远征', d: '攻入东北的红蚁丘，击杀红蚁女王。', n: 1, k: 'redqueen', at: 'red', r: {}, hint: '先清空守军，女王才会现身' },
];
export const LINES = { start: '春分。冻土刚刚苏醒，蚁后产下了第一批卵。', night: '夜幕降临，掠食者开始活动。', dawn: '新的一天。', storm: '暴雨将至——对我们来说，每一滴都是陨石。', raid: '红蚁军团正在逼近蚁丘！', reborn: '一只先锋倒下了，另一只接过了它的气味。' };
