import assert from 'node:assert/strict'
import { buildNicheLayout, buildWalkRoute, cameraPullScale, clampWalkPoint, DEFAULT_FLOOR_CAPACITY } from '../src/scene/nicheLayout.ts'

const layout = buildNicheLayout()
assert.equal(DEFAULT_FLOOR_CAPACITY, 2068)
assert.equal(layout.capacity, 2068)
assert.equal(layout.anchors.length, 2068)
assert.ok(layout.anchors.length >= 24)
assert.notEqual(layout.anchors.length, 24)
assert.ok(layout.walls.length >= 2, '大厅里应有一串拱门')
assert.ok(layout.houses.length >= 5)

const indexes = new Set<string>()
let minGap = Infinity
for (const anchor of layout.anchors) {
  assert.equal(anchor.index, layout.anchors.indexOf(anchor))
  assert.ok(Number.isFinite(anchor.position.x))
  assert.ok(Number.isFinite(anchor.position.y))
  assert.ok(Number.isFinite(anchor.position.z))
  const length = Math.hypot(anchor.quaternion.x, anchor.quaternion.y, anchor.quaternion.z, anchor.quaternion.w)
  assert.ok(Math.abs(length - 1) < 1e-6)
  const key = [
    anchor.position.x.toFixed(3),
    anchor.position.y.toFixed(3),
    anchor.position.z.toFixed(3),
  ].join(',')
  assert.equal(indexes.has(key), false)
  indexes.add(key)
}

for (let index = 0; index < layout.anchors.length; index += 1) {
  const anchor = layout.anchors[index]
  if (!anchor) {
    continue
  }
  for (let other = index + 1; other < Math.min(index + 12, layout.anchors.length); other += 1) {
    const next = layout.anchors[other]
    if (!next) {
      continue
    }
    minGap = Math.min(minGap, anchor.position.distanceTo(next.position))
  }
}
assert.ok(minGap > 0.62, `拍立得中心间距过近：${minGap}`)

const first = layout.anchors[0]
assert.ok(first)
assert.equal(first.index, 0)
assert.ok(first.position.z > 2, '最早的壁龛应在朝向庭院的木屋外墙上')
assert.ok(first.position.y > 1.4 && first.position.y < 2.1, '最早的壁龛应靠近视线高度')
assert.ok(Math.abs(first.position.x) < 4.2, '最早的壁龛应靠近拱门')

const front = layout.anchors.filter((anchor) => anchor.position.z > 2 && Math.abs(anchor.position.x) < 20)
assert.ok(front.length >= 24, '朝向庭院的墙面应多于最低验收数量')

let minZ = Infinity
let maxZ = -Infinity
let minX = Infinity
let maxX = -Infinity
for (const anchor of layout.anchors) {
  minZ = Math.min(minZ, anchor.position.z)
  maxZ = Math.max(maxZ, anchor.position.z)
  minX = Math.min(minX, anchor.position.x)
  maxX = Math.max(maxX, anchor.position.x)
}
assert.ok(Math.max(maxZ - minZ, maxX - minX) > 20, '默认容量要铺开在庭院外墙上，而不是挤在一面短墙上')
assert.ok(maxX - minX > 8)

const small = buildNicheLayout(24)
assert.equal(small.anchors.length, 24)
assert.equal(small.capacity, 24)

const firstWall = layout.walls[0]
assert.ok(firstWall)
const pier = layout.houses.find((house) => house.halfX > 2 && Math.abs(house.z - firstWall.z) < 0.2)
assert.ok(pier)
const blocked = clampWalkPoint({ x: pier.x, z: pier.z }, layout)
assert.ok(Math.abs(blocked.x - pier.x) > pier.halfX * 0.5 || Math.abs(blocked.z - pier.z) > pier.halfZ)
const opening = clampWalkPoint({ x: 0, z: firstWall.z }, layout)
assert.equal(opening.x, 0, '拱门中间可以站人')

const around = buildWalkRoute({ x: 0, z: layout.spawn.z }, { x: 0, z: firstWall.z - 8 }, layout)
assert.ok(around.length >= 2)
assert.ok(around.some((point) => Math.abs(point.x) < 0.2 && point.z < firstWall.z))
let cursor = { x: 0, z: layout.spawn.z }
for (const point of around) {
  assert.equal(segmentHitsHouse(cursor, point, layout.houses), false)
  assert.ok(segmentClearance(cursor, point, layout.plaza.x, layout.plaza.z) >= layout.plaza.trunk - 0.04)
  cursor = point
}

const pull = cameraPullScale(pier.x, firstWall.z - 6, pier.x, firstWall.z + 4, layout.houses)
assert.ok(pull < 0.92, '镜头不该穿进拱门两侧的实墙')

const route = buildWalkRoute({ x: 0, z: layout.spawn.z }, { x: 2.2, z: layout.plaza.z - 1 }, layout)
assert.ok(route.length >= 1)
cursor = { x: 0, z: layout.spawn.z }
for (const point of route) {
  assert.ok(segmentClearance(cursor, point, layout.plaza.x, layout.plaza.z) >= layout.plaza.trunk - 0.04)
  cursor = point
}

console.log(`壁龛锚点 ${layout.anchors.length} 个，单层容量 ${layout.capacity}，朝向庭院 ${front.length} 个，木屋 ${layout.houses.length} 座`)

function segmentClearance(
  from: { x: number; z: number },
  to: { x: number; z: number },
  centerX: number,
  centerZ: number,
): number {
  const abx = to.x - from.x
  const abz = to.z - from.z
  const len2 = abx * abx + abz * abz
  if (len2 < 1e-8) {
    return Math.hypot(from.x - centerX, from.z - centerZ)
  }
  const t = Math.min(1, Math.max(0, ((centerX - from.x) * abx + (centerZ - from.z) * abz) / len2))
  return Math.hypot(from.x + abx * t - centerX, from.z + abz * t - centerZ)
}

function segmentHitsHouse(
  from: { x: number; z: number },
  to: { x: number; z: number },
  houses: typeof layout.houses,
): boolean {
  for (const house of houses) {
    const pad = 0.35
    if (hits(
      from.x,
      from.z,
      to.x,
      to.z,
      house.x - house.halfX - pad,
      house.x + house.halfX + pad,
      house.z - house.halfZ - pad,
      house.z + house.halfZ + pad,
    )) {
      return true
    }
  }
  return false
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
    return false
  }
  return t0 <= t1
}
