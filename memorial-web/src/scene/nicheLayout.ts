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

const PITCH_X = 1.32
const PITCH_Y = 1.22
const SPARSE_ROWS = 2
const BASE_Y = 1.58
const WALL_HEIGHT = 4.7
const UP = new THREE.Vector3(0, 1, 0)

const NORTH_Z = 1.55
const NORTH_HALF_Z = 2.2
const FLANK_X = 23.2
const FLANK_HALF_X = 2.2
const FLANK_HALF_Z = 4.55
const FLANK_Z0 = 8.5
const FLANK_SPACING = 10.8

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

function flankHouses(count: number): YardHouse[] {
  const houses: YardHouse[] = []
  for (const side of [-1, 1]) {
    for (let index = 0; index < count; index += 1) {
      houses.push({
        x: side * FLANK_X,
        z: FLANK_Z0 - index * FLANK_SPACING,
        halfX: FLANK_HALF_X,
        halfZ: FLANK_HALF_Z,
        courtYaw: side > 0 ? -Math.PI / 2 : Math.PI / 2,
      })
    }
  }
  return houses
}

function buildHouses(): YardHouse[] {
  const north: YardHouse[] = []
  for (let index = -2; index <= 2; index += 1) {
    north.push({
      x: index * 7.05,
      z: NORTH_Z,
      halfX: 3.62,
      halfZ: NORTH_HALF_Z,
      courtYaw: 0,
    })
  }

  let flankCount = 6
  while (flankCount < 80 && budget([...north, ...flankHouses(flankCount)]) < DEFAULT_FLOOR_CAPACITY + 32) {
    flankCount += 1
  }
  return [...north, ...flankHouses(flankCount)]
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
    total += slotsOnFace(length, PITCH_X, SPARSE_ROWS)
    total += slotsOnFace(length, PITCH_X, SPARSE_ROWS)
  }
  return total
}

function buildFaces(houses: YardHouse[]): FacePlan[] {
  const faces: FacePlan[] = []
  for (const house of houses) {
    const length = faceLength(house, house.courtYaw)
    const towardCourt = Math.abs(house.courtYaw) < 0.2 && Math.abs(house.x) < 18
    const courtOffset = faceOffset(house, house.courtYaw)
    faces.push({
      x: house.x + Math.sin(house.courtYaw) * courtOffset,
      z: house.z + Math.cos(house.courtYaw) * courtOffset,
      yaw: house.courtYaw,
      length,
      rows: SPARSE_ROWS,
      pitch: PITCH_X,
      priority: towardCourt ? (Math.abs(house.x) < 0.1 ? 0 : 1) : 2,
      sort: Math.abs(house.x) + Math.abs(house.z - 9),
    })
    const outerYaw = house.courtYaw + Math.PI
    const outerOffset = faceOffset(house, outerYaw)
    faces.push({
      x: house.x + Math.sin(outerYaw) * outerOffset,
      z: house.z + Math.cos(outerYaw) * outerOffset,
      yaw: outerYaw,
      length,
      rows: SPARSE_ROWS,
      pitch: PITCH_X,
      priority: 3,
      sort: Math.abs(house.x) + Math.abs(house.z - 9),
    })
  }
  faces.sort((a, b) => a.priority - b.priority || a.sort - b.sort)
  return faces
}

/**
 * 朝向庭院、齐眼高的位置先编号，已有纪念仍出现在广场正对的木屋墙上。
 */
export function buildNicheLayout(capacity: number = DEFAULT_FLOOR_CAPACITY): HallLayout {
  const safeCapacity = normalizeCapacity(capacity)
  const houses = buildHouses()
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
    const columns = Array.from({ length: cols }, (_, column) => column)
    columns.sort((a, b) => {
      const mid = (cols - 1) / 2
      const da = Math.abs(a - mid)
      const db = Math.abs(b - mid)
      if (Math.abs(da - db) > 0.01) {
        return da - db
      }
      return b - a
    })
    const normalX = Math.sin(face.yaw)
    const normalZ = Math.cos(face.yaw)
    const tangentX = Math.cos(face.yaw)
    const tangentZ = -Math.sin(face.yaw)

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
    minX: houseMinX - 8,
    maxX: houseMaxX + 8,
    minZ: houseMinZ - 14,
    maxZ: 20,
  }

  return {
    capacity: safeCapacity,
    anchors,
    rows: SPARSE_ROWS,
    sideColumns: 8,
    pitchX: PITCH_X,
    pitchY: PITCH_Y,
    baseY: BASE_Y,
    doorHalf: 0,
    frameMargin: 0.4,
    wallThickness: 0.4,
    bayClear: 0,
    pitchZ: 0,
    wallCount: 0,
    hallHalfWidth: 26,
    wallHeight: WALL_HEIGHT,
    doorHeight: 0,
    bounds,
    court,
    plaza,
    walls: [],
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

function segmentHitsAabb(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): boolean {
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
    return false
  }
  return t0 <= t1
}

function houseBlocking(from: { x: number; z: number }, to: { x: number; z: number }, houses: readonly YardHouse[]): YardHouse | null {
  for (const house of houses) {
    const pad = 0.4
    if (segmentHitsAabb(
      from.x,
      from.z,
      to.x,
      to.z,
      house.x - house.halfX - pad,
      house.x + house.halfX + pad,
      house.z - house.halfZ - pad,
      house.z + house.halfZ + pad,
    )) {
      return house
    }
  }
  return null
}

/**
 * 北面木屋连成一面实墙。要到墙后，从两侧的露天空隙绕过去。
 */
function routeAroundHouses(
  from: { x: number; z: number },
  goal: WalkPoint,
  layout: HallLayout,
): WalkPoint[] {
  const points: WalkPoint[] = []
  let cursor = { x: from.x, z: from.z }
  if (houseBlocking(cursor, goal, layout.houses)) {
    const west = -19.4
    const east = 19.4
    const westScore = Math.abs(cursor.x - west) + Math.abs(goal.x - west)
    const eastScore = Math.abs(cursor.x - east) + Math.abs(goal.x - east)
    const lane = westScore <= eastScore ? west : east
    const beside = clampWalkPoint({ x: lane, z: cursor.z }, layout)
    const across = clampWalkPoint({ x: lane, z: goal.z }, layout)
    points.push(beside, across)
    cursor = across
  }
  const blocking = houseBlocking(cursor, goal, layout.houses)
  if (blocking) {
    const pad = 1.4
    const zSide = cursor.z < blocking.z ? blocking.z - blocking.halfZ - pad : blocking.z + blocking.halfZ + pad
    points.push(clampWalkPoint({ x: cursor.x, z: zSide }, layout))
    points.push(clampWalkPoint({ x: goal.x, z: zSide }, layout))
  }
  points.push(goal)
  return points
}

/**
 * 木屋是实心的，走路从屋外绕过去。广场中心的树干也会把直线拨开。
 */
export function buildWalkRoute(
  from: { x: number; z: number },
  to: { x: number; z: number },
  layout: HallLayout,
): WalkPoint[] {
  const goal = clampWalkPoint(to, layout)
  return routeAroundPlaza(from, routeAroundHouses(from, goal, layout), layout)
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
