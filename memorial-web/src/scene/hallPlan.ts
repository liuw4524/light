/**
 * 大卫一楼模型在 Three.js 里的摆放。
 * Blender Z-up 已换成 Y-up：x 不变，y = z，z = -y。
 */

export interface PlacedProp {
  x: number
  y: number
  z: number
  /** 绕竖直轴的角度，度。 */
  rotY: number
  scale: number
}

export const CHRISTMAS_TREE: PlacedProp = {
  x: 0,
  y: 0.18,
  z: 0,
  rotY: 180,
  scale: 2.4,
}

export const STANDING_FRAME: PlacedProp = {
  x: 0,
  y: 0.018,
  z: 2.18,
  rotY: 180,
  scale: 1.12,
}

export const BENCHES: PlacedProp[] = [
  { x: -2.955, y: 0.018, z: 2.309, rotY: -52, scale: 1.08 },
  { x: 2.955, y: 0.018, z: 2.309, rotY: 52, scale: 1.08 },
  { x: -2.955, y: 0.018, z: -2.309, rotY: 232, scale: 1.08 },
  { x: 2.955, y: 0.018, z: -2.309, rotY: 128, scale: 1.08 },
  { x: -3.75, y: 0.018, z: 0, rotY: 270, scale: 1.08 },
  { x: 3.75, y: 0.018, z: 0, rotY: 90, scale: 1.08 },
]

export const LAMPS: PlacedProp[] = [
  { x: -3.814, y: 0, z: -7.484, rotY: 0, scale: 1.05 },
  { x: 3.814, y: 0, z: -7.484, rotY: 0, scale: 1.05 },
  { x: -7.484, y: 0, z: -3.814, rotY: 0, scale: 1.05 },
  { x: 7.484, y: 0, z: -3.814, rotY: 0, scale: 1.05 },
  { x: 5.94, y: 0, z: 5.94, rotY: 0, scale: 1.05 },
  { x: -5.94, y: 0, z: 5.94, rotY: 0, scale: 1.05 },
]

/**
 * 树周围的蜡烛环。清单半径 1.15 会埋进 2.4 倍圣诞树的下层枝叶，
 * 所以环放在枝梢外沿，点得着、也看得见烛火。第 0 支在 +X。
 */
export const CANDLE_COUNT = 16
export const CANDLE_Y = 0.02
export const CANDLE_SCALE = 1.7

export function candleSlot(index: number): { x: number; y: number; z: number } {
  const angle = (index / CANDLE_COUNT) * Math.PI * 2
  return {
    x: Math.cos(angle) * 2.32,
    y: CANDLE_Y,
    z: -Math.sin(angle) * 2.32,
  }
}

/** 进场主视角能看见的大拍立得，顺序就是壁龛编号的前排。 */
export const HERO_POLAROIDS: PlacedProp[] = [
  { x: 1.54, y: 0.95, z: 11.42, rotY: 90, scale: 3.8 },
  { x: 3.342, y: 1.18, z: 10.285, rotY: 18, scale: 3.6 },
  { x: -6.357, y: 1.18, z: 8.749, rotY: 324, scale: 3.6 },
  { x: 8.749, y: 1.18, z: 6.357, rotY: 54, scale: 3.6 },
  { x: -10.285, y: 1.18, z: 3.342, rotY: 288, scale: 3.6 },
  { x: -10.285, y: 1.18, z: -3.342, rotY: 252, scale: 3.6 },
  { x: -8.586, y: 1.18, z: -9.231, rotY: 306, scale: 3.5 },
]
