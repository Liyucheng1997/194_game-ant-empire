// 骨架定义：烘焙工具与运行时共用。单位：1 = 工蚁体长
// 昆虫是外骨骼，每个体节都是刚体，因此每块骨骼直接驱动一段刚性网格
const S = 0.1;

export function antParams(kind) {
  const base = { kind, scale: S, head: 1, headW: 1, mand: 1, thorax: [1, 1, 1], gaster: [1.18, 1.08, 3.5], node: 1, spines: 0, ocelli: 0, wingScars: 0, legThick: 1,
    legs: [{ coxa: 0.85, femur: 2.0, tibia: 1.75, tarsus: 1.9 }, { coxa: 0.7, femur: 2.05, tibia: 1.9, tarsus: 2.0 }, { coxa: 0.75, femur: 2.55, tibia: 2.6, tarsus: 2.6 }],
    scape: 2.0, fun: [0.95, 0.85, 0.75], stand: 1.75 };
  if (kind === 'soldier') return { ...base, scale: S * 1.42, head: 1.36, headW: 1.16, mand: 1.25, thorax: [1.12, 1.08, 1], legThick: 1.12, scape: 1.9, stand: 1.8 };
  if (kind === 'queen') return { ...base, scale: S * 1.75, head: 1.05, headW: 1.08, thorax: [1.42, 1.42, 1.18], gaster: [1.95, 1.8, 6.2], ocelli: 1, wingScars: 1, legThick: 1.1, stand: 1.9 };
  if (kind === 'red') return { ...base, scale: S * 1.06, head: 1.12, headW: 1.04, mand: 1.3, gaster: [1.05, 0.98, 2.9], node: 1.15, spines: 1 };
  if (kind === 'redqueen') return { ...base, scale: S * 2.3, head: 1.2, headW: 1.12, mand: 1.4, thorax: [1.4, 1.35, 1.15], gaster: [1.7, 1.6, 4.9], ocelli: 1, spines: 1.35, wingScars: 1, legThick: 1.2, stand: 2.0 };
  return base;
}

export const ANT_BONES = ['body', 'petiole', 'gaster', 'head', 'mandL', 'mandR', 'scapeL', 'scapeR', 'fun1L', 'fun1R', 'fun2L', 'fun2R', 'fun3L', 'fun3R'];
for (let i = 0; i < 6; i++) for (const p of ['coxa', 'femur', 'tibia', 'tarsus']) ANT_BONES.push(p + i); // 0,1=前腿左右 2,3=中腿 4,5=后腿

// 关节位置（以 0.1 体长为单位，乘 scale 后为世界单位）
export function antJoints(P) {
  const [tx, ty, tz] = P.thorax, h = P.head;
  return {
    neck: [0, 0.22 * ty, 1.72 * tz], petiole: [0, -0.10 * ty, -1.62 * tz], gaster: [0, 0.04, -0.80],
    mand: [0.36 * h * P.headW, -0.10 * h, 1.80 * h], scape: [0.30 * h * P.headW, 0.46 * h, 1.42 * h],
    coxa: [[0.36 * tx, -0.46 * ty, 1.02 * tz], [0.38 * tx, -0.60 * ty, -0.08 * tz], [0.36 * tx, -0.54 * ty, -1.02 * tz]],
  };
}

export const SPIDER = {
  scale: 0.62, bones: ['body', 'abdomen', 'chelL', 'chelR', 'palpL', 'palpR', ...Array.from({ length: 8 }, (_, i) => ['coxa', 'femur', 'tibia', 'tarsus'].map((p) => p + i)).flat()],
  legs: [{ coxa: 0.55, femur: 2.3, tibia: 2.7, tarsus: 2.9 }, { coxa: 0.55, femur: 2.2, tibia: 2.5, tarsus: 2.7 }, { coxa: 0.55, femur: 2.0, tibia: 2.2, tarsus: 2.6 }, { coxa: 0.6, femur: 2.5, tibia: 3.0, tarsus: 3.5 }],
  coxa: [[0.62, -0.32, 0.72], [0.76, -0.34, 0.22], [0.76, -0.34, -0.30], [0.60, -0.32, -0.80]],
  chel: [0.27, -0.05, 1.32], palp: [0.52, -0.2, 1.15], abdomen: [0, 0.0, -1.12], stand: 1.15,
};
export const STAG = {
  scale: 0.95, bones: ['body', 'head', 'mandL', 'mandR', 'antL', 'antR', ...Array.from({ length: 6 }, (_, i) => ['coxa', 'femur', 'tibia', 'tarsus'].map((p) => p + i)).flat()],
  legs: [{ coxa: 0.4, femur: 1.15, tibia: 1.2, tarsus: 1.1 }, { coxa: 0.4, femur: 1.15, tibia: 1.2, tarsus: 1.2 }, { coxa: 0.45, femur: 1.3, tibia: 1.4, tarsus: 1.3 }],
  coxa: [[0.62, -0.38, 0.95], [0.66, -0.42, -0.1], [0.6, -0.42, -0.85]], head: [0, -0.02, 1.62], mand: [0.36, 0.0, 0.62], ant: [0.5, 0.02, 0.45], stand: 0.78,
};
export const LADY = {
  scale: 0.72, bones: ['body', 'head', 'antL', 'antR', ...Array.from({ length: 6 }, (_, i) => ['coxa', 'femur', 'tibia', 'tarsus'].map((p) => p + i)).flat()],
  legs: [{ coxa: 0.2, femur: 0.6, tibia: 0.55, tarsus: 0.4 }, { coxa: 0.2, femur: 0.62, tibia: 0.58, tarsus: 0.42 }, { coxa: 0.2, femur: 0.66, tibia: 0.62, tarsus: 0.45 }],
  coxa: [[0.42, -0.22, 0.55], [0.5, -0.24, 0.05], [0.46, -0.24, -0.4]], head: [0, -0.06, 1.02], ant: [0.17, 0.02, 0.2], stand: 0.42,
};
export const CATER = { scale: 0.42, segs: 12, seg: 0.92, bones: ['head', ...Array.from({ length: 12 }, (_, i) => 'seg' + i)] };
