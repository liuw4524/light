import * as THREE from 'three'
import { BENCHES, HERO_POLAROIDS } from './hallPlan.ts'

/**
 * 单层容量与后端 FLOOR_CAPACITY 对齐，默认 2068。
 * 进场能看见的实墙和走廊口用大拍立得，其余位置在四条走廊里和主视角之外。
 */
export const DEFAULT_FLOOR_CAPACITY = 2068

export const SEGMENT_COUNT = 20
const ARC = (Math.PI * 2) / SEGMENT_COUNT
const ANGLE0 = -Math.PI / 2
const UP = new THREE.Vector3(0, 1, 0)

/** 实墙内侧可站到的径向距离。墙面大约在 10.7 米。 */
const COURT_LIMIT = 10.42
const WALK_HALF = 1.16
const TREE_RADIUS = 1.46

const OPENINGS = new Set([0, 5, 7, 12, 15])
const SOLIDS = [1, 3, 10, 14, 16, 18]
export const WINDOW_SEGMENTS = [2, 4, 6, 8, 9, 11, 13, 17, 19]
const DEEP_CORRIDORS = [5, 7, 12, 15]

export interface NicheAnchor {
  index: number
  position: THREE.Vector3
  quaternion: THREE.Quaternion
  scale: number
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
  /** 盒子局部 +X 相对世界 +X 的偏航。局部 +Z 朝外。 */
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

interface Draft {
  x: number
  y: number
  z: number
  rotY: number
  scale: number
}

interface Located {
  k: number
  along: number
  side: number
}

export function segmentAngle(index: number): number {
  return ANGLE0 + index * ARC
}

export function ringPoint(index: number, along: number, side: number): { x: number; z: number } {
  const angle = segmentAngle(index)
  const ox = Math.cos(angle)
  const oz = -Math.sin(angle)
  const tx = -Math.sin(angle)
  const tz = -Math.cos(angle)
  return {
    x: ox * along + tx * side,
    z: oz * along + tz * side,
  }
}

function outwardOf(index: number): { x: number; z: number } {
  const angle = segmentAngle(index)
  return { x: Math.cos(angle), z: -Math.sin(angle) }
}

function tangentOf(index: number): { x: number; z: number } {
  const angle = segmentAngle(index)
  return { x: -Math.sin(angle), z: -Math.cos(angle) }
}

function yawFromForward(fx: number, fz: number): number {
  return Math.atan2(-fx, -fz)
}

function boxYaw(index: number): number {
  const angle = segmentAngle(index)
  return Math.atan2(Math.cos(angle), -Math.sin(angle))
}

function locate(x: number, z: number): Located {
  const angle = Math.atan2(-z, x)
  let k = Math.round((angle - ANGLE0) / ARC)
  k = ((k % SEGMENT_COUNT) + SEGMENT_COUNT) % SEGMENT_COUNT
  const origin = outwardOf(k)
  const tangent = tangentOf(k)
  return {
    k,
    along: x * origin.x + z * origin.z,
    side: x * tangent.x + z * tangent.z,
  }
}

function endInner(index: number): number {
  return index === 0 ? 15.02 : 15.62
}

function walkEnd(index: number): number {
  return endInner(index) - 0.4
}

function normalizeCapacity(capacity: number): number {
  if (Number.isInteger(capacity) && capacity >= 1) {
    return capacity
  }
  return DEFAULT_FLOOR_CAPACITY
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function toAnchor(draft: Draft, index: number): NicheAnchor {
  return {
    index,
    position: new THREE.Vector3(draft.x, draft.y, draft.z),
    quaternion: new THREE.Quaternion().setFromAxisAngle(UP, THREE.MathUtils.degToRad(draft.rotY)),
    scale: draft.scale,
  }
}

function buildAnchors(capacity: number): NicheAnchor[] {
  const drafts: Draft[] = []
  const seen = new Set<string>()

  const push = (x: number, y: number, z: number, rotY: number, scale: number): boolean => {
    if (drafts.length >= capacity) {
      return false
    }
    const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`
    if (seen.has(key)) {
      return true
    }
    seen.add(key)
    drafts.push({ x, y, z, rotY, scale })
    return true
  }

  addHeroes(push)
  addSolidCompanions(push)
  addDoorwayFrames(push)
  addSouthGallery(push)
  addCorridorGalleries(push)
  addHiddenFrames(push)

  return drafts.slice(0, capacity).map(toAnchor)
}

function addHeroes(push: (x: number, y: number, z: number, rotY: number, scale: number) => boolean): void {
  for (const hero of HERO_POLAROIDS) {
    push(hero.x, hero.y, hero.z, hero.rotY, hero.scale)
  }
  const north = inwardPose(10, 0, 1.05, 10.78)
  push(north.x, north.y, north.z, north.rotY, 3.4)
}

function addSolidCompanions(push: (x: number, y: number, z: number, rotY: number, scale: number) => boolean): void {
  const companions = [
    { side: -1.02, y: 0.42, scale: 2.45 },
    { side: 0.98, y: 1.62, scale: 2.25 },
  ]
  for (const index of SOLIDS) {
    for (const spot of companions) {
      const pose = inwardPose(index, spot.side, spot.y, 10.78)
      if (!push(pose.x, pose.y, pose.z, pose.rotY, spot.scale)) {
        return
      }
    }
  }
}

function addDoorwayFrames(push: (x: number, y: number, z: number, rotY: number, scale: number) => boolean): void {
  for (const index of DEEP_CORRIDORS) {
    const side = index === 12 ? -1.55 : -1.55
    const pose = corridorFace(index, 11.48, side, false)
    if (!push(pose.x, 0.82, pose.z, pose.rotY, 3.15)) {
      return
    }
  }
}

function addSouthGallery(push: (x: number, y: number, z: number, rotY: number, scale: number) => boolean): void {
  const spots = [
    { along: 12.2, side: -1.54, y: 1.02, scale: 3.25 },
    { along: 13.15, side: 1.5, y: 1.68, scale: 2.5 },
    { along: 13.55, side: -1.48, y: 0.46, scale: 2.65 },
    { along: 14.15, side: 1.46, y: 0.72, scale: 2.4 },
  ]
  for (const spot of spots) {
    const pose = corridorFace(0, spot.along, spot.side, false)
    if (!push(pose.x, spot.y, pose.z, pose.rotY, spot.scale)) {
      return
    }
  }
}

function addCorridorGalleries(push: (x: number, y: number, z: number, rotY: number, scale: number) => boolean): void {
  const rows = [0.42, 1.32, 2.18]
  for (const index of DEEP_CORRIDORS) {
    for (const side of [-1.55, 1.55]) {
      for (let row = 0; row < rows.length; row += 1) {
        const y = rows[row] ?? 0.4
        for (let step = 0; step < 4; step += 1) {
          const along = 12.35 + step * 0.72 + (row % 2) * 0.16
          if (index === 12 && side > 0 && along < 13.15) {
            continue
          }
          const pose = corridorFace(index, along, side, false)
          if (!push(pose.x, y + (step % 2) * 0.06, pose.z, pose.rotY, 1.9)) {
            return
          }
        }
      }
    }
    for (let row = 0; row < rows.length; row += 1) {
      const y = rows[row] ?? 0.4
      for (let step = 0; step < 3; step += 1) {
        const side = (step - 1) * 0.78 + (row % 2) * 0.12
        const pose = endFace(index, endInner(index) - 0.05, side, false)
        if (!push(pose.x, y, pose.z, pose.rotY, 1.85)) {
          return
        }
      }
    }
  }
}

function addHiddenFrames(
  push: (x: number, y: number, z: number, rotY: number, scale: number) => boolean,
): void {
  const pitchX = 0.34
  const pitchY = 0.385
  const rows = 9
  const scale = 1.02
  const baseY = 0.16
  let full = false

  const placeRow = (
    length: number,
    put: (offset: number, y: number) => { x: number; z: number; rotY: number } | null,
  ): void => {
    if (full) {
      return
    }
    const cols = Math.max(1, Math.floor(length / pitchX))
    for (let row = 0; row < rows; row += 1) {
      const y = baseY + row * pitchY
      const shift = row % 2 === 0 ? 0 : 0.02
      for (let col = 0; col < cols; col += 1) {
        const offset = (col - (cols - 1) / 2) * pitchX + shift
        const pose = put(offset, y)
        if (!pose) {
          continue
        }
        if (!push(pose.x, y, pose.z, pose.rotY, scale)) {
          full = true
          return
        }
      }
    }
  }

  const still = (): boolean => !full

  for (let index = 0; index < SEGMENT_COUNT && still(); index += 1) {
    if (OPENINGS.has(index)) {
      continue
    }
    placeRow(2.55, (offset) => {
      if (Math.abs(offset) > 1.28) {
        return null
      }
      const point = ringPoint(index, 11.34, offset)
      const outward = outwardOf(index)
      return {
        x: point.x,
        z: point.z,
        rotY: THREE.MathUtils.radToDeg(yawFromForward(outward.x, outward.z)),
      }
    })
  }

  for (const index of DEEP_CORRIDORS) {
    if (!still()) {
      break
    }
    for (const side of [-1.9, 1.9]) {
      placeRow(3.5, (offset) => {
        const along = 12.05 + (offset + 1.75)
        if (along < 11.9 || along > 15.25) {
          return null
        }
        const pose = corridorFace(index, along, side, true)
        return { x: pose.x, z: pose.z, rotY: pose.rotY }
      })
    }
    placeRow(2.5, (offset) => {
      if (Math.abs(offset) > 1.2) {
        return null
      }
      const pose = endFace(index, endInner(index) + 0.28, offset, true)
      return { x: pose.x, z: pose.z, rotY: pose.rotY }
    })
  }

  if (still()) {
    for (const side of [-1.9, 1.9]) {
      placeRow(3.3, (offset) => {
        const along = 11.7 + (offset + 1.65)
        if (along < 11.5 || along > 14.7) {
          return null
        }
        const pose = corridorFace(0, along, side, true)
        return { x: pose.x, z: pose.z, rotY: pose.rotY }
      })
    }
    placeRow(2.4, (offset) => {
      const pose = endFace(0, endInner(0) + 0.26, offset, true)
      return { x: pose.x, z: pose.z, rotY: pose.rotY }
    })
  }
}

function inwardPose(index: number, side: number, y: number, radius: number): Draft {
  const point = ringPoint(index, radius, side)
  const outward = outwardOf(index)
  return {
    x: point.x,
    y,
    z: point.z,
    rotY: THREE.MathUtils.radToDeg(yawFromForward(-outward.x, -outward.z)),
    scale: 1,
  }
}

function corridorFace(
  index: number,
  along: number,
  side: number,
  exterior: boolean,
): { x: number; z: number; rotY: number } {
  const point = ringPoint(index, along, side)
  const tangent = tangentOf(index)
  const sign = side >= 0 ? 1 : -1
  const face = exterior ? sign : -sign
  return {
    x: point.x,
    z: point.z,
    rotY: THREE.MathUtils.radToDeg(yawFromForward(face * tangent.x, face * tangent.z)),
  }
}

function endFace(
  index: number,
  along: number,
  side: number,
  exterior: boolean,
): { x: number; z: number; rotY: number } {
  const point = ringPoint(index, along, side)
  const outward = outwardOf(index)
  const face = exterior ? 1 : -1
  return {
    x: point.x,
    z: point.z,
    rotY: THREE.MathUtils.radToDeg(yawFromForward(face * outward.x, face * outward.z)),
  }
}

function buildBlockers(): YardHouse[] {
  const houses: YardHouse[] = []
  for (let index = 0; index < SEGMENT_COUNT; index += 1) {
    if (OPENINGS.has(index)) {
      continue
    }
    const center = ringPoint(index, 10.96, 0)
    houses.push({
      x: center.x,
      z: center.z,
      halfX: 1.68,
      halfZ: 0.4,
      courtYaw: boxYaw(index),
    })
  }

  for (const index of [0, ...DEEP_CORRIDORS]) {
    const start = 11.15
    const end = endInner(index) + 0.16
    const mid = (start + end) / 2
    const halfLen = (end - start) / 2
    for (const side of [-1.74, 1.74]) {
      const center = ringPoint(index, mid, side)
      houses.push({
        x: center.x,
        z: center.z,
        halfX: 0.24,
        halfZ: halfLen,
        courtYaw: boxYaw(index),
      })
    }
    const cap = ringPoint(index, endInner(index) + 0.16, 0)
    houses.push({
      x: cap.x,
      z: cap.z,
      halfX: 1.9,
      halfZ: 0.22,
      courtYaw: boxYaw(index),
    })
  }

  for (const bench of BENCHES) {
    houses.push({
      x: bench.x,
      z: bench.z,
      halfX: 0.78,
      halfZ: 0.4,
      courtYaw: THREE.MathUtils.degToRad(bench.rotY),
    })
  }

  return houses
}

function buildWalls(): WallPlane[] {
  return [...OPENINGS].map((index) => {
    const point = ringPoint(index, 10.87, 0)
    return { index, z: point.z, halfDepth: 0.2 }
  })
}

export function buildNicheLayout(capacity: number = DEFAULT_FLOOR_CAPACITY): HallLayout {
  const safeCapacity = normalizeCapacity(capacity)
  const anchors = buildAnchors(safeCapacity)
  const houses = buildBlockers()
  const walls = buildWalls()
  const plaza: HallPlaza = {
    x: 0,
    z: 0,
    radius: 5,
    trunk: TREE_RADIUS,
  }

  return {
    capacity: safeCapacity,
    anchors,
    rows: 3,
    sideColumns: 6,
    pitchX: 0.72,
    pitchY: 0.9,
    baseY: 0.95,
    doorHalf: 1.6,
    frameMargin: 0.2,
    wallThickness: 0.42,
    bayClear: 3.2,
    pitchZ: 0,
    wallCount: walls.length,
    hallHalfWidth: 11.2,
    wallHeight: 3.82,
    doorHeight: 3.2,
    bounds: {
      minX: -16.2,
      maxX: 16.2,
      minZ: -16.2,
      maxZ: 15.45,
    },
    court: {
      minX: -10.3,
      maxX: 10.3,
      minZ: -10.3,
      maxZ: 10.3,
    },
    plaza,
    walls,
    houses,
    spawn: new THREE.Vector3(1.15, 0, 3.65),
  }
}

function toLocal(x: number, z: number, house: YardHouse): { lx: number; lz: number } {
  const dx = x - house.x
  const dz = z - house.z
  const cos = Math.cos(house.courtYaw)
  const sin = Math.sin(house.courtYaw)
  return {
    lx: dx * cos - dz * sin,
    lz: dx * sin + dz * cos,
  }
}

function fromLocal(lx: number, lz: number, house: YardHouse): { x: number; z: number } {
  const cos = Math.cos(house.courtYaw)
  const sin = Math.sin(house.courtYaw)
  return {
    x: house.x + lx * cos + lz * sin,
    z: house.z - lx * sin + lz * cos,
  }
}

function pushOutOfHouses(x: number, z: number, houses: readonly YardHouse[], pad: number): { x: number; z: number } {
  let nextX = x
  let nextZ = z
  for (const house of houses) {
    const local = toLocal(nextX, nextZ, house)
    const halfX = house.halfX + pad
    const halfZ = house.halfZ + pad
    if (Math.abs(local.lx) >= halfX || Math.abs(local.lz) >= halfZ) {
      continue
    }
    const left = halfX + local.lx
    const right = halfX - local.lx
    const back = halfZ + local.lz
    const front = halfZ - local.lz
    const nearest = Math.min(left, right, back, front)
    let lx = local.lx
    let lz = local.lz
    if (nearest === left) {
      lx = -halfX
    } else if (nearest === right) {
      lx = halfX
    } else if (nearest === back) {
      lz = -halfZ
    } else {
      lz = halfZ
    }
    const world = fromLocal(lx, lz, house)
    nextX = world.x
    nextZ = world.z
  }
  return { x: nextX, z: nextZ }
}

function projectWalkable(x: number, z: number): { x: number; z: number } {
  const spot = locate(x, z)
  if (OPENINGS.has(spot.k) && spot.along > COURT_LIMIT - 0.35 && Math.abs(spot.side) < 2.6) {
    const along = clamp(Math.max(spot.along, COURT_LIMIT - 0.2), 0, walkEnd(spot.k))
    const side = clamp(spot.side, -WALK_HALF, WALK_HALF)
    if (spot.along <= COURT_LIMIT && Math.abs(spot.side) <= 1.7) {
      return { x, z }
    }
    return ringPoint(spot.k, along, side)
  }
  if (spot.along > COURT_LIMIT) {
    return ringPoint(spot.k, COURT_LIMIT, clamp(spot.side, -1.5, 1.5))
  }
  return { x, z }
}

function pushOutOfTree(x: number, z: number): { x: number; z: number } {
  const dist = Math.hypot(x, z)
  if (dist >= TREE_RADIUS) {
    return { x, z }
  }
  if (dist < 0.0001) {
    return { x: TREE_RADIUS, z: 0 }
  }
  const scale = TREE_RADIUS / dist
  return { x: x * scale, z: z * scale }
}

export function clampWalkPoint(point: { x: number; z: number }, layout: HallLayout): WalkPoint {
  let x = clamp(point.x, layout.bounds.minX, layout.bounds.maxX)
  let z = clamp(point.z, layout.bounds.minZ, layout.bounds.maxZ)
  for (let pass = 0; pass < 3; pass += 1) {
    const walkable = projectWalkable(x, z)
    const outside = pushOutOfHouses(walkable.x, walkable.z, layout.houses, 0.28)
    const tree = pushOutOfTree(outside.x, outside.z)
    x = tree.x
    z = tree.z
  }
  x = clamp(x, layout.bounds.minX, layout.bounds.maxX)
  z = clamp(z, layout.bounds.minZ, layout.bounds.maxZ)
  return { x, y: 0, z }
}

function segmentHitsBox(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  house: YardHouse,
  pad: number,
): boolean {
  const a = toLocal(ax, az, house)
  const b = toLocal(bx, bz, house)
  return hits(
    a.lx,
    a.lz,
    b.lx,
    b.lz,
    -house.halfX - pad,
    house.halfX + pad,
    -house.halfZ - pad,
    house.halfZ + pad,
  )
}

export function isInsideHouse(x: number, z: number, houses: readonly YardHouse[]): boolean {
  for (const house of houses) {
    const local = toLocal(x, z, house)
    if (Math.abs(local.lx) < house.halfX + 0.12 && Math.abs(local.lz) < house.halfZ + 0.12) {
      return true
    }
  }
  return false
}

/**
 * 跟随镜头若会穿进墙、长椅或树座，就停在外面。返回 0 到 1。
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
  const backup = 1.15 / travel
  let limit = 1
  for (const house of houses) {
    const entry = segmentEntryT(ax, az, bx, bz, house, 0.15)
    if (entry === null) {
      continue
    }
    const stop = entry <= 0 ? 0.02 : Math.max(0.02, entry - backup)
    if (stop < limit) {
      limit = stop
    }
  }
  const tree = circleEntryT(ax, az, bx, bz, TREE_RADIUS + 0.35)
  if (tree !== null) {
    const stop = tree <= 0 ? 0.02 : Math.max(0.02, tree - backup)
    if (stop < limit) {
      limit = stop
    }
  }
  return limit
}

function segmentEntryT(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  house: YardHouse,
  pad: number,
): number | null {
  const a = toLocal(ax, az, house)
  const b = toLocal(bx, bz, house)
  return entryT(
    a.lx,
    a.lz,
    b.lx,
    b.lz,
    -house.halfX - pad,
    house.halfX + pad,
    -house.halfZ - pad,
    house.halfZ + pad,
  )
}

function circleEntryT(ax: number, az: number, bx: number, bz: number, radius: number): number | null {
  const abx = bx - ax
  const abz = bz - az
  const a = abx * abx + abz * abz
  if (a < 1e-8) {
    return Math.hypot(ax, az) < radius ? 0 : null
  }
  const b = 2 * (ax * abx + az * abz)
  const c = ax * ax + az * az - radius * radius
  const disc = b * b - 4 * a * c
  if (disc < 0) {
    return null
  }
  const root = Math.sqrt(disc)
  const t0 = (-b - root) / (2 * a)
  const t1 = (-b + root) / (2 * a)
  if (t1 < 0 || t0 > 1) {
    return null
  }
  return t0 < 0 ? 0 : t0
}

function entryT(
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
    const ratio = q / p
    if (p < 0) {
      if (ratio > t1) {
        return false
      }
      if (ratio > t0) {
        t0 = ratio
      }
    } else {
      if (ratio < t0) {
        return false
      }
      if (ratio < t1) {
        t1 = ratio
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

function hits(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): boolean {
  return entryT(ax, az, bx, bz, minX, maxX, minZ, maxZ) !== null
}

function segmentClear(from: { x: number; z: number }, to: { x: number; z: number }, layout: HallLayout): boolean {
  if (segmentHitsCircle(from, to, 0, 0, layout.plaza.trunk)) {
    return false
  }
  for (const house of layout.houses) {
    if (segmentHitsBox(from.x, from.z, to.x, to.z, house, 0.2)) {
      return false
    }
  }
  return true
}

function corridorMouth(point: { x: number; z: number }): WalkPoint | null {
  const spot = locate(point.x, point.z)
  if (!OPENINGS.has(spot.k) || spot.along < COURT_LIMIT + 0.2) {
    return null
  }
  const mouth = ringPoint(spot.k, 8.4, 0)
  return { x: mouth.x, y: 0, z: mouth.z }
}

export function buildWalkRoute(
  from: { x: number; z: number },
  to: { x: number; z: number },
  layout: HallLayout,
): WalkPoint[] {
  const goal = clampWalkPoint(to, layout)
  const raw: WalkPoint[] = []
  if (!segmentClear(from, goal, layout)) {
    const mouth = corridorMouth(goal)
    if (mouth && Math.hypot(mouth.x - from.x, mouth.z - from.z) > 0.4) {
      raw.push(clampWalkPoint(mouth, layout))
    }
  }
  raw.push(goal)
  return routeAroundPlaza(from, raw, layout).map((point) => clampWalkPoint(point, layout))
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
      const pad = layout.plaza.trunk + 0.7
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
