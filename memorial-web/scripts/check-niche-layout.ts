import assert from 'node:assert/strict'
import { buildNicheLayout, buildWalkRoute, cameraPullScale, clampWalkPoint, DEFAULT_FLOOR_CAPACITY } from '../src/scene/nicheLayout.ts'

const layout = buildNicheLayout()
assert.equal(DEFAULT_FLOOR_CAPACITY, 2068)
assert.equal(layout.capacity, 2068)
assert.equal(layout.anchors.length, 2068)
assert.ok(layout.anchors.length >= 24)
assert.notEqual(layout.anchors.length, 24)
assert.ok(layout.walls.length >= 4, '环形大厅应有多条走廊')
assert.ok(layout.houses.length >= 8)

const indexes = new Set<string>()
let minGap = Infinity
for (const anchor of layout.anchors) {
  assert.equal(anchor.index, layout.anchors.indexOf(anchor))
  assert.ok(Number.isFinite(anchor.position.x))
  assert.ok(Number.isFinite(anchor.position.y))
  assert.ok(Number.isFinite(anchor.position.z))
  assert.ok(anchor.scale > 0.8)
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
  for (let other = index + 1; other < Math.min(index + 8, layout.anchors.length); other += 1) {
    const next = layout.anchors[other]
    if (!next) {
      continue
    }
    minGap = Math.min(minGap, anchor.position.distanceTo(next.position))
  }
}
assert.ok(minGap > 0.3, `拍立得中心间距过近：${minGap}`)

const first = layout.anchors[0]
assert.ok(first)
assert.equal(first.index, 0)
assert.ok(first.position.z > 8, '最早的拍立得应在进场能看见的走廊墙上')
assert.ok(Math.abs(first.position.x) < 3)
assert.ok(first.scale >= 3.5)
assert.ok(first.position.y > 0.6 && first.position.y < 1.6)

const visible = layout.anchors.filter((anchor) => anchor.scale >= 3.2 && anchor.position.z > -4)
assert.ok(visible.length >= 6, '进场附近应有一组大拍立得')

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
assert.ok(Math.max(maxZ - minZ, maxX - minX) > 20, '默认容量要铺开，而不是挤在一面短墙上')
assert.ok(maxX - minX > 20)

const small = buildNicheLayout(24)
assert.equal(small.anchors.length, 24)
assert.equal(small.capacity, 24)

const wall = clampWalkPoint({ x: 0, z: -12 }, layout)
assert.ok(wall.z > -10.6, '北侧实墙不能走进去')
const east = clampWalkPoint({ x: 14, z: 0.2 }, layout)
assert.ok(east.x > 12 && Math.abs(east.z) < 1.3, '东走廊里可以站')
const south = clampWalkPoint({ x: 0, z: 13.4 }, layout)
assert.ok(south.z > 12 && Math.abs(south.x) < 1.3, '入口走廊里可以站')
const tree = clampWalkPoint({ x: 0.05, z: 0.05 }, layout)
assert.ok(Math.hypot(tree.x, tree.z) >= layout.plaza.trunk - 0.02, '树座挡住行走')
const court = clampWalkPoint({ x: layout.spawn.x, z: layout.spawn.z }, layout)
assert.ok(Math.hypot(court.x - layout.spawn.x, court.z - layout.spawn.z) < 0.05, '进场站位可以站住')
assert.ok(layout.spawn.z > layout.plaza.trunk + 1.2, '进场站位要离开树座，镜头才能退到小人后方')
assert.ok(Math.hypot(layout.spawn.x, layout.spawn.z) < 8.2, '进场站位要留在庭院里')

const route = buildWalkRoute({ x: 0, z: 5.75 }, { x: 14, z: 0 }, layout)
assert.ok(route.length >= 1)
const arrived = route[route.length - 1]
assert.ok(arrived && arrived.x > 12)
let cursor = { x: 0, z: 5.75 }
for (const point of route) {
  assert.equal(segmentHitsHouse(cursor, point, layout.houses), false, '路线不能穿墙或长椅')
  cursor = point
}

const pull = cameraPullScale(0, 4, 0, -12, layout.houses)
assert.ok(pull < 0.92, '镜头不该穿进环形木墙')

console.log(`拍立得锚点 ${layout.anchors.length} 个，单层容量 ${layout.capacity}，大拍立得 ${visible.length} 个`)

function segmentHitsHouse(
  from: { x: number; z: number },
  to: { x: number; z: number },
  houses: typeof layout.houses,
): boolean {
  for (const house of houses) {
    const cos = Math.cos(house.courtYaw)
    const sin = Math.sin(house.courtYaw)
    const into = (x: number, z: number): { x: number; z: number } => {
      const dx = x - house.x
      const dz = z - house.z
      return { x: dx * cos - dz * sin, z: dx * sin + dz * cos }
    }
    const a = into(from.x, from.z)
    const b = into(to.x, to.z)
    if (hits(a.x, a.z, b.x, b.z, -house.halfX - 0.05, house.halfX + 0.05, -house.halfZ - 0.05, house.halfZ + 0.05)) {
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
