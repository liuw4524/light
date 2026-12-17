import * as THREE from 'three'

/**
 * 单层壁龛容量与后端 FLOOR_CAPACITY 对齐，默认 2068。
 * 24 只是任务书里的最低可见数量，不是一层的龛位上限。
 * 锚点是纯数据；网格按隔墙铺开，真正的相框网格用 InstancedMesh，
 * 照片、名牌和蜡烛只为墙上已有的纪念生成。
 */
export const DEFAULT_FLOOR_CAPACITY = 2068

export interface NicheAnchor {
  index: number
  position: THREE.Vector3
  quaternion: THREE.Quaternion
}

export interface WallPlane {
  index: number
  z: number
  halfDepth: number
}

export interface HallBounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface HallCourt {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface HallLayout {
  capacity: number
  anchors: NicheAnchor[]
  rows: number
  sideColumns: number
  pitchX: number
  pitchY: number
  baseY: number
  doorHalf: number
  frameMargin: number
  wallThickness: number
  bayClear: number
  pitchZ: number
  wallCount: number
  hallHalfWidth: number
  wallHeight: number
  doorHeight: number
  bounds: HallBounds
  court: HallCourt
  walls: WallPlane[]
  spawn: THREE.Vector3
}

export interface WalkPoint {
  x: number
  y: number
  z: number
}

const ROWS = 4
const SIDE_COLUMNS = 16
const PITCH_X = 0.5
const PITCH_Y = 0.68
const BASE_Y = 1.02
const DOOR_HALF = 1.25
const FRAME_MARGIN = 0.2
const WALL_THICKNESS = 0.46
const BAY_CLEAR = 3.2
const WALL_HEIGHT = 3.92
const DOOR_HEIGHT = 2.5

const UP = new THREE.Vector3(0, 1, 0)

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function yawQuaternion(yaw: number): THREE.Quaternion {
  return new THREE.Quaternion().setFromAxisAngle(UP, yaw)
}

function normalizeCapacity(capacity: number): number {
  if (Number.isInteger(capacity) && capacity >= 1) {
    return capacity
  }

  return DEFAULT_FLOOR_CAPACITY
}

/**
 * 隔墙南北两面都排龛。靠门、齐眼高的位置先编号，
 * 这样 1 楼最早的纪念会出现在前院正对的主壁上。
 */
export function buildNicheLayout(capacity: number = DEFAULT_FLOOR_CAPACITY): HallLayout {
  const safeCapacity = normalizeCapacity(capacity)
  const nichesPerFace = ROWS * SIDE_COLUMNS * 2
  const nichesPerWall = nichesPerFace * 2
  const wallCount = Math.max(1, Math.ceil(safeCapacity / nichesPerWall))
  const pitchZ = WALL_THICKNESS + BAY_CLEAR
  const hallHalfWidth = DOOR_HALF + FRAME_MARGIN + SIDE_COLUMNS * PITCH_X + 0.85
  const anchors: NicheAnchor[] = []
  const walls: WallPlane[] = []
  const rowOrder = [1, 2, 0, 3]
  let index = 0

  const place = (x: number, y: number, z: number, quaternion: THREE.Quaternion): boolean => {
    if (index >= safeCapacity) {
      return false
    }

    anchors.push({
      index,
      position: new THREE.Vector3(x, y, z),
      quaternion: quaternion.clone(),
    })
    index += 1
    return true
  }

  for (let wallIndex = 0; wallIndex < wallCount; wallIndex += 1) {
    const z = -wallIndex * pitchZ
    walls.push({
      index: wallIndex,
      z,
      halfDepth: WALL_THICKNESS / 2,
    })

    for (const face of [1, -1]) {
      const quaternion = yawQuaternion(face === 1 ? 0 : Math.PI)
      const zFace = z + face * (WALL_THICKNESS / 2 + 0.04)

      for (const row of rowOrder) {
        const y = BASE_Y + row * PITCH_Y
        let filled = false

        for (let column = 0; column < SIDE_COLUMNS; column += 1) {
          const xRight = DOOR_HALF + FRAME_MARGIN + PITCH_X / 2 + column * PITCH_X
          if (!place(xRight, y, zFace, quaternion) || !place(-xRight, y, zFace, quaternion)) {
            filled = true
            break
          }
        }

        if (filled) {
          break
        }
      }

      if (index >= safeCapacity) {
        break
      }
    }

    if (index >= safeCapacity) {
      break
    }
  }

  const firstWall = walls[0]
  const lastWall = walls[walls.length - 1]
  const southFace = (firstWall?.z ?? 0) + WALL_THICKNESS / 2
  const northEnd = (lastWall?.z ?? 0) - WALL_THICKNESS / 2 - BAY_CLEAR * 0.9
  const innerX = hallHalfWidth - 0.62
  const court: HallCourt = {
    minX: -innerX,
    maxX: innerX,
    minZ: southFace + 0.7,
    maxZ: southFace + 13.2,
  }
  const bounds: HallBounds = {
    minX: -innerX,
    maxX: innerX,
    minZ: northEnd,
    maxZ: court.maxZ - 0.35,
  }

  return {
    capacity: safeCapacity,
    anchors,
    rows: ROWS,
    sideColumns: SIDE_COLUMNS,
    pitchX: PITCH_X,
    pitchY: PITCH_Y,
    baseY: BASE_Y,
    doorHalf: DOOR_HALF,
    frameMargin: FRAME_MARGIN,
    wallThickness: WALL_THICKNESS,
    bayClear: BAY_CLEAR,
    pitchZ,
    wallCount: walls.length,
    hallHalfWidth,
    wallHeight: WALL_HEIGHT,
    doorHeight: DOOR_HEIGHT,
    bounds,
    court,
    walls,
    spawn: new THREE.Vector3(0, 0, southFace + 4.15),
  }
}

export function clampWalkPoint(point: { x: number; z: number }, layout: HallLayout): WalkPoint {
  let x = clamp(point.x, layout.bounds.minX, layout.bounds.maxX)
  let z = clamp(point.z, layout.bounds.minZ, layout.bounds.maxZ)

  for (const wall of layout.walls) {
    const south = wall.z + wall.halfDepth + 0.16
    const north = wall.z - wall.halfDepth - 0.16
    if (z >= south || z <= north) {
      continue
    }

    if (Math.abs(x) <= layout.doorHalf - 0.2) {
      continue
    }

    z = Math.abs(z - south) <= Math.abs(z - north) ? south : north
  }

  return { x, y: 0, z }
}

/**
 * 隔墙只在门洞可穿行。先收到中线，再逐道穿过门洞，最后走向落点。
 */
export function buildWalkRoute(
  from: { x: number; z: number },
  to: { x: number; z: number },
  layout: HallLayout,
): WalkPoint[] {
  const goal = clampWalkPoint(to, layout)
  const points: WalkPoint[] = []
  const direction = Math.sign(goal.z - from.z)

  if (direction !== 0) {
    const between = layout.walls.filter((wall) => {
      if (direction > 0) {
        return wall.z > from.z + 0.05 && wall.z < goal.z - 0.05
      }

      return wall.z < from.z - 0.05 && wall.z > goal.z + 0.05
    })
    between.sort((a, b) => (a.z - b.z) * direction)

    if (between.length > 0 && Math.abs(from.x) > 0.08) {
      points.push(clampWalkPoint({ x: 0, z: from.z }, layout))
    }

    for (const wall of between) {
      const exitZ = wall.z + direction * (wall.halfDepth + 0.62)
      points.push(clampWalkPoint({ x: 0, z: exitZ }, layout))
    }
  }

  points.push(goal)
  return points
}
