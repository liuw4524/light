import assert from 'node:assert/strict'
import { buildNicheLayout, buildWalkRoute, clampWalkPoint, DEFAULT_FLOOR_CAPACITY } from '../src/scene/nicheLayout.ts'

const layout = buildNicheLayout()
assert.equal(DEFAULT_FLOOR_CAPACITY, 2068)
assert.equal(layout.capacity, 2068)
assert.equal(layout.anchors.length, 2068)
assert.ok(layout.anchors.length >= 24)
assert.notEqual(layout.anchors.length, 24)

const indexes = new Set<string>()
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

const first = layout.anchors[0]
assert.ok(first)
assert.equal(first.index, 0)
assert.ok(first.position.z > 0, '最早的壁龛应在朝向前院的墙面上')
assert.ok(first.position.y > 1.4 && first.position.y < 2.1, '最早的壁龛应靠近视线高度')

const front = layout.anchors.filter((anchor) => anchor.position.z > 0)
assert.ok(front.length >= 24, '朝向前院的一面就应该多于最低验收数量')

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
assert.ok(maxZ - minZ > 20, '默认容量要铺进多道隔墙，而不是挤在一面短墙上')
assert.ok(maxX - minX > 8)

const small = buildNicheLayout(24)
assert.equal(small.anchors.length, 24)
assert.equal(small.capacity, 24)

const pushed = clampWalkPoint({ x: 4, z: 0 }, layout)
assert.ok(Math.abs(pushed.z) > layout.wallThickness / 2)
const doorway = clampWalkPoint({ x: 0, z: 0 }, layout)
assert.equal(doorway.x, 0)

const route = buildWalkRoute({ x: 0, z: layout.spawn.z }, { x: 2, z: -5 }, layout)
assert.ok(route.length >= 2)
assert.ok(route.some((point) => Math.abs(point.x) < 0.2 && point.z < 0))

assert.ok(layout.spawn.z > layout.plaza.z)
assert.ok(layout.spawn.z < layout.court.maxZ)
let cursor = { x: 0, z: layout.spawn.z }
for (const point of route) {
  assert.ok(segmentClearance(cursor, point, layout.plaza.x, layout.plaza.z) >= layout.plaza.trunk - 0.04)
  cursor = point
}

console.log(`壁龛锚点 ${layout.anchors.length} 个，单层容量 ${layout.capacity}，前院正面 ${front.length} 个`)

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
