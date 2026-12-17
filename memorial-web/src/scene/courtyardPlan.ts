import type { HallLayout } from './nicheLayout.ts'

export interface GroundSpot {
  x: number
  z: number
}

export interface BenchSpot extends GroundSpot {
  yaw: number
}

/** 圆形广场四角的路灯，避开正南北的行走中线。 */
export function lampPosts(layout: HallLayout): GroundSpot[] {
  const radius = layout.plaza.radius + 0.95
  const turns = [0.28, 0.72, 1.28, 1.72]
  return turns.map((turn) => {
    const angle = turn * Math.PI
    return {
      x: layout.plaza.x + Math.sin(angle) * radius,
      z: layout.plaza.z + Math.cos(angle) * radius,
    }
  })
}

/** 长椅围着树，朝向广场中心。 */
export function benchSpots(layout: HallLayout): BenchSpot[] {
  const radius = layout.plaza.radius - 0.7
  const turns = [0.35, 0.65, 1.35, 1.65]
  return turns.map((turn) => {
    const angle = turn * Math.PI
    const x = layout.plaza.x + Math.sin(angle) * radius
    const z = layout.plaza.z + Math.cos(angle) * radius
    return {
      x,
      z,
      yaw: Math.atan2(layout.plaza.x - x, layout.plaza.z - z),
    }
  })
}

