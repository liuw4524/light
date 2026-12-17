import * as THREE from 'three'

/**
 * 单层壁龛容量与后端 FLOOR_CAPACITY 对齐，默认 2068。
 * 锚点铺在户外木屋朝向庭院和朝向外侧的墙面上，不进室内走廊。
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

export interface HallPlaza {
  x: number
  z: number
  radius: number
  trunk: number
}

export interface YardHouse {
  x: number
  z: number
  halfX: number
  halfZ: number
  /** 朝向庭院的墙面法线偏航。 */
  courtYaw: number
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
  plaza: HallPlaza
  walls: WallPlane[]
  houses: YardHouse[]
  spawn: THREE.Vector3
}

export interface WalkPoint {
  x: number
  y: number
  z: number
}

const PITCH_X = 0.84
const PITCH_Y = 0.98
const GROUP_ROWS = 3
const BASE_Y = 1.52
const WALL_HEIGHT = 4.6
const UP = new THREE.Vector3(0, 1, 0)

const ARCH_HALF = 1.72
const HALL_HALF = 9.6
const WALL_T = 0.52
const BAY = 6.8
const FIRST_ARCH_Z = 3.15

interface FacePlan {
  x: number
  z: number
  yaw: number
  length: number
  rows: number
  pitch: number
  priority: number
  sort: number
}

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

function slotsOnFace(length: number, pitch: number, rows: number): number {
  const cols = Math.max(1, Math.floor((length - 1.5) / pitch))
  return cols * rows
}

function pierHouses(z: number): YardHouse[] {
  const pier = HALL_HALF - ARCH_HALF
  const center = ARCH_HALF + pier / 2
  return [-1, 1].map((side) => ({
    x: side * center,
    z,
    halfX: pier / 2,
    halfZ: WALL_T / 2,
    courtYaw: 0,
  }))
}

function sideHouse(z: number, depth: number, side: number): YardHouse {
  return {
    x: side * (HALL_HALF + 0.28),
    z,
    halfX: 0.34,
    halfZ: depth / 2,
    courtYaw: side > 0 ? -Math.PI / 2 : Math.PI / 2,
  }
}

function buildStructures(): { houses: YardHouse[]; walls: WallPlane[] } {
  const houses: YardHouse[] = []
  const walls: WallPlane[] = []
  let arches = 6
  const pack = (count: number): { houses: YardHouse[]; walls: WallPlane[] } => {
    const nextHouses: YardHouse[] = [
      sideHouse(9.4, 12.2, 1),
      sideHouse(9.4, 12.2, -1),
    ]
    const nextWalls: WallPlane[] = []
    for (let index = 0; index < count; index += 1) {
      const z = FIRST_ARCH_Z - index * BAY
      nextWalls.push({ index, z, halfDepth: WALL_T / 2 })
      nextHouses.push(...pierHouses(z))
      if (index < count - 1) {
        const mid = z - BAY / 2
        nextHouses.push(sideHouse(mid, BAY - WALL_T - 0.35, 1))
        nextHouses.push(sideHouse(mid, BAY - WALL_T - 0.35, -1))
      }
    }
    return { houses: nextHouses, walls: nextWalls }
  }
  while (arches < 28 && budget(pack(arches).houses) < DEFAULT_FLOOR_CAPACITY + 40) {
    arches += 1
  }
  const built = pack(arches)
  houses.push(...built.houses)
  walls.push(...built.walls)
  return { houses, walls }
}

function faceLength(house: YardHouse, yaw: number): number {
  return Math.abs(Math.cos(yaw)) > 0.5 ? house.halfX * 2 : house.halfZ * 2
}

function faceOffset(house: YardHouse, yaw: number): number {
  return Math.abs(Math.cos(yaw)) > 0.5 ? house.halfZ : house.halfX
}

function budget(houses: YardHouse[]): number {
  let total = 0
  for (const house of houses) {
    const length = faceLength(house, house.courtYaw)
    const rows = house.halfX < 1 ? 2 : GROUP_ROWS
    total += slotsOnFace(length, PITCH_X, rows)
    if (house.halfX > 1) {
      total += slotsOnFace(length, PITCH_X, rows)
    }
  }
  return total
}

function buildFaces(houses: YardHouse[]): FacePlan[] {
  const faces: FacePlan[] = []
  for (const house of houses) {
    const length = faceLength(house, house.courtYaw)
    const rows = house.halfX < 1 ? 2 : GROUP_ROWS
    const facesOfHouse = house.halfX > 1 ? [house.courtYaw, house.courtYaw + Math.PI] : [house.courtYaw]
    for (const yaw of facesOfHouse) {
      const offset = faceOffset(house, yaw)
      const facingCourt = Math.cos(yaw) > 0.5 && Math.abs(house.z - FIRST_ARCH_Z) < 0.2
      faces.push({
        x: house.x + Math.sin(yaw) * offset,
        z: house.z + Math.cos(yaw) * offset,
        yaw,
        length,
        rows,
        pitch: PITCH_X,
        priority: facingCourt ? 0 : Math.cos(yaw) > 0 ? 1 : 2,
        sort: Math.abs(house.z - FIRST_ARCH_Z) * 4 + Math.abs(house.x),
      })
    }
  }
  faces.sort((a, b) => a.priority - b.priority || a.sort - b.sort)
  return faces
}

/**
 * 朝向庭院、齐眼高的位置先编号，已有纪念仍出现在广场正对的木屋墙上。
 */
export function buildNicheLayout(capacity: number = DEFAULT_FLOOR_CAPACITY): HallLayout {
  const safeCapacity = normalizeCapacity(capacity)
  const built = buildStructures()
  const houses = built.houses
  const walls = built.walls
  const faces = buildFaces(houses)
  const anchors: NicheAnchor[] = []

  const place = (x: number, y: number, z: number, yaw: number): boolean => {
    if (anchors.length >= safeCapacity) {
      return false
    }
    anchors.push({
      index: anchors.length,
      position: new THREE.Vector3(x, y, z),
      quaternion: yawQuaternion(yaw),
    })
    return true
  }

  let filled = false
  for (const face of faces) {
    const cols = Math.max(1, Math.floor((face.length - 1.5) / face.pitch))
    const normalX = Math.sin(face.yaw)
    const normalZ = Math.cos(face.yaw)
    const tangentX = Math.cos(face.yaw)
    const tangentZ = -Math.sin(face.yaw)
    const columns = Array.from({ length: cols }, (_, column) => column)
    columns.sort((a, b) => {
      const ax = Math.abs(face.x + tangentX * ((a - (cols - 1) / 2) * face.pitch))
      const bx = Math.abs(face.x + tangentX * ((b - (cols - 1) / 2) * face.pitch))
      return ax - bx
    })

    for (let row = 0; row < face.rows; row += 1) {
      const y = BASE_Y + row * PITCH_Y
      for (const column of columns) {
        const along = (column - (cols - 1) / 2) * face.pitch
        const x = face.x + tangentX * along + normalX * 0.06
        const z = face.z + tangentZ * along + normalZ * 0.06
        if (!place(x, y, z, face.yaw)) {
          filled = true
          break
        }
      }
      if (filled) {
        break
      }
    }
    if (filled) {
      break
    }
  }

  const plaza: HallPlaza = {
    x: 0,
    z: 9.6,
    radius: 4.35,
    trunk: 1.15,
  }
  const court: HallCourt = {
    minX: -20.2,
    maxX: 20.2,
    minZ: 4.15,
    maxZ: 16.2,
  }
  let houseMinZ = 0
  let houseMinX = 0
  let houseMaxX = 0
  for (const house of houses) {
    houseMinZ = Math.min(houseMinZ, house.z - house.halfZ)
    houseMinX = Math.min(houseMinX, house.x - house.halfX)
    houseMaxX = Math.max(houseMaxX, house.x + house.halfX)
  }
  const bounds: HallBounds = {
    minX: houseMinX - 6,
    maxX: houseMaxX + 6,
    minZ: houseMinZ - 8,
    maxZ: 18,
  }

  return {
    capacity: safeCapacity,
    anchors,
    rows: GROUP_ROWS,
    sideColumns: 8,
    pitchX: PITCH_X,
    pitchY: PITCH_Y,
    baseY: BASE_Y,
    doorHalf: ARCH_HALF,
    frameMargin: 0.4,
    wallThickness: 0.4,
    bayClear: 0,
    pitchZ: 0,
    wallCount: walls.length,
    hallHalfWidth: HALL_HALF + 0.8,
    wallHeight: WALL_HEIGHT,
    doorHeight: 0,
    bounds,
    court,
    plaza,
    walls,
    houses,
    spawn: new THREE.Vector3(0, 0, plaza.z + 3.55),
  }
}

function pushOutOfHouses(x: number, z: number, houses: readonly YardHouse[]): { x: number; z: number } {
  let nextX = x
  let nextZ = z
  for (const house of houses) {
    const pad = 0.55
    const minX = house.x - house.halfX - pad
    const maxX = house.x + house.halfX + pad
    const minZ = house.z - house.halfZ - pad
    const maxZ = house.z + house.halfZ + pad
    if (nextX <= minX || nextX >= maxX || nextZ <= minZ || nextZ >= maxZ) {
      continue
    }
    const left = nextX - minX
    const right = maxX - nextX
    const south = nextZ - minZ
    const north = maxZ - nextZ
    const nearest = Math.min(left, right, south, north)
    if (nearest === left) {
      nextX = minX
    } else if (nearest === right) {
      nextX = maxX
    } else if (nearest === south) {
      nextZ = minZ
    } else {
      nextZ = maxZ
    }
  }
  return { x: nextX, z: nextZ }
}

export function clampWalkPoint(point: { x: number; z: number }, layout: HallLayout): WalkPoint {
  let x = clamp(point.x, layout.bounds.minX, layout.bounds.maxX)
  let z = clamp(point.z, layout.bounds.minZ, layout.bounds.maxZ)
  const outside = pushOutOfHouses(x, z, layout.houses)
  x = outside.x
  z = outside.z

  const dx = x - layout.plaza.x
  const dz = z - layout.plaza.z
  const dist = Math.hypot(dx, dz)
  if (dist < layout.plaza.trunk) {
    if (dist < 0.0001) {
      x = layout.plaza.x + layout.plaza.trunk
    } else {
      const scale = layout.plaza.trunk / dist
      x = layout.plaza.x + dx * scale
      z = layout.plaza.z + dz * scale
    }
  }

  return { x, y: 0, z }
}

/**
 * 跟随镜头若会穿进木屋，就停在墙外。返回 0 到 1，1 表示原位置可用。
 */
export function cameraPullScale(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  houses: readonly YardHouse[],
): number {
  const travel = Math.hypot(bx - ax, bz - az)
  if (travel < 0.05) {
    return 1
  }
  const backup = 1.35 / travel
  let limit = 1
  for (const house of houses) {
    const entry = segmentEntryT(
      ax,
      az,
      bx,
      bz,
      house.x - house.halfX - 0.2,
      house.x + house.halfX + 0.2,
      house.z - house.halfZ - 0.2,
      house.z + house.halfZ + 0.2,
    )
    if (entry === null) {
      continue
    }
    const stop = entry <= 0 ? 0.02 : Math.max(0.02, entry - backup)
    if (stop < limit) {
      limit = stop
    }
  }
  return limit
}

export function isInsideHouse(x: number, z: number, houses: readonly YardHouse[]): boolean {
  for (const house of houses) {
    if (
      x > house.x - house.halfX - 0.15 &&
      x < house.x + house.halfX + 0.15 &&
      z > house.z - house.halfZ - 0.15 &&
      z < house.z + house.halfZ + 0.15
    ) {
      return true
    }
  }
  return false
}

function segmentEntryT(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): number | null {
  const dx = bx - ax
  const dz = bz - az
  let t0 = 0
  let t1 = 1
  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-8) {
      return q >= 0
    }
    const r = q / p
    if (p < 0) {
      if (r > t1) {
        return false
      }
      if (r > t0) {
        t0 = r
      }
    } else {
      if (r < t0) {
        return false
      }
      if (r < t1) {
        t1 = r
      }
    }
    return true
  }
  if (!clip(-dx, ax - minX) || !clip(dx, maxX - ax) || !clip(-dz, az - minZ) || !clip(dz, maxZ - az)) {
    return null
  }
  if (t1 < 0 || t0 > 1) {
    return null
  }
  return t0 < 0 ? 0 : t0
}

/**
 * 拱门可以穿行。过墙时先收到拱门中线，再走进下一进。
 */
function routeThroughArches(
  from: { x: number; z: number },
  goal: WalkPoint,
  layout: HallLayout,
): WalkPoint[] {
  const points: WalkPoint[] = []
  const direction = Math.sign(goal.z - from.z)
  if (direction !== 0) {
    const crossed = layout.walls.filter((wall) => {
      if (direction > 0) {
        return wall.z > from.z + 0.05 && wall.z < goal.z - 0.05
      }
      return wall.z < from.z - 0.05 && wall.z > goal.z + 0.05
    })
    crossed.sort((a, b) => (a.z - b.z) * direction)
    if (crossed.length > 0 && Math.abs(from.x) > 0.2) {
      points.push(clampWalkPoint({ x: 0, z: from.z }, layout))
    }
    for (const wall of crossed) {
      points.push(clampWalkPoint({ x: 0, z: wall.z + direction * (wall.halfDepth + 0.85) }, layout))
    }
  }
  points.push(goal)
  return points
}

/**
 * 实墙不能穿，拱门可以过。广场中心的树干也会把直线拨开。
 */
export function buildWalkRoute(
  from: { x: number; z: number },
  to: { x: number; z: number },
  layout: HallLayout,
): WalkPoint[] {
  const goal = clampWalkPoint(to, layout)
  return routeAroundPlaza(from, routeThroughArches(from, goal, layout), layout)
}

function segmentHitsCircle(
  from: { x: number; z: number },
  to: { x: number; z: number },
  centerX: number,
  centerZ: number,
  radius: number,
): boolean {
  const abx = to.x - from.x
  const abz = to.z - from.z
  const len2 = abx * abx + abz * abz
  if (len2 < 1e-8) {
    return Math.hypot(from.x - centerX, from.z - centerZ) < radius
  }
  const t = Math.min(1, Math.max(0, ((centerX - from.x) * abx + (centerZ - from.z) * abz) / len2))
  const dx = from.x + abx * t - centerX
  const dz = from.z + abz * t - centerZ
  return dx * dx + dz * dz < radius * radius
}

function routeAroundPlaza(
  from: { x: number; z: number },
  points: WalkPoint[],
  layout: HallLayout,
): WalkPoint[] {
  const routed: WalkPoint[] = []
  let cursor = { x: from.x, z: from.z }
  for (const point of points) {
    if (segmentHitsCircle(cursor, point, layout.plaza.x, layout.plaza.z, layout.plaza.trunk)) {
      const side = Math.abs(cursor.x + point.x) < 0.3 ? 1 : Math.sign(cursor.x + point.x)
      const signed = side === 0 ? 1 : side
      const pad = layout.plaza.trunk + 0.55
      const south = { x: layout.plaza.x + signed * pad, z: layout.plaza.z + pad }
      const north = { x: layout.plaza.x + signed * pad, z: layout.plaza.z - pad }
      const bends = cursor.z >= point.z ? [south, north] : [north, south]
      for (const bend of bends) {
        routed.push(clampWalkPoint(bend, layout))
      }
    }
    routed.push(point)
    cursor = point
  }
  return routed
}
