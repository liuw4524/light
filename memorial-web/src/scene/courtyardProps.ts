import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { WallItem } from '../api/types.ts'
import {
  BENCHES,
  CANDLE_COUNT,
  CANDLE_SCALE,
  CHRISTMAS_TREE,
  LAMPS,
  STANDING_FRAME,
  candleSlot,
  type PlacedProp,
} from './hallPlan.ts'
import { createGlowMaterial, createGlowSprite, createRadialTexture } from './glowSprite.ts'
import type { HallLayout } from './nicheLayout.ts'
import { CJK_FONT, silhouetteTexture } from './silhouette.ts'

const loader = new GLTFLoader()

export type PropPick =
  | { type: 'candle'; index: number }
  | { type: 'detail'; memorialId: number }
  | { type: 'inert' }

interface OwnedBag {
  textures: THREE.Texture[]
  materials: THREE.Material[]
  geometries: THREE.BufferGeometry[]
}

interface CandleRig {
  index: number
  unlit: THREE.Object3D
  lit: THREE.Object3D
  litState: boolean
}

let mountToken = 0

export async function mountCourtyardProps(parent: THREE.Group, layout: HallLayout): Promise<void> {
  void layout
  const token = ++mountToken
  const featured = parent.userData.featured as WallItem | null | undefined
  disposeCourtyardProps(parent)
  const bag = createBag(parent)
  parent.userData.featured = featured ?? null

  const [tree, frame, bench, lamp, candle, candleLit] = await Promise.all([
    loadTemplate('/models/hall/christmas_tree.glb'),
    loadTemplate('/models/hall/standing_frame.glb'),
    loadTemplate('/models/hall/bench.glb'),
    loadTemplate('/models/hall/street_lamp.glb'),
    loadTemplate('/models/hall/candle.glb'),
    loadTemplate('/models/hall/candle_lit.glb'),
  ])

  if (token !== mountToken || parent.userData.disposed === true) {
    return
  }

  const glowTexture = createRadialTexture()
  bag.textures.push(glowTexture)

  if (tree) {
    placeTree(parent, tree, bag, glowTexture)
  }
  if (frame) {
    placeStandingFrame(parent, frame, bag)
  }
  if (bench) {
    for (const spot of BENCHES) {
      placeProp(parent, bench, spot, 'bench')
    }
  }
  if (lamp) {
    for (const spot of LAMPS) {
      placeLamp(parent, lamp, spot, bag, glowTexture)
    }
  }
  if (candle) {
    placeCandles(parent, candle, candleLit, bag, glowTexture)
  }

  const apply = parent.userData.applyFeature as ((item: WallItem | null) => void) | undefined
  apply?.(parent.userData.featured as WallItem | null)
}

export function disposeCourtyardProps(parent: THREE.Group): void {
  const bag = parent.userData.furnishings as OwnedBag | undefined
  if (bag) {
    for (const texture of bag.textures) {
      texture.dispose()
    }
    for (const material of bag.materials) {
      material.dispose()
    }
    for (const geometry of bag.geometries) {
      geometry.dispose()
    }
  }
  parent.userData.furnishings = undefined
  parent.userData.applyFeature = undefined
  parent.userData.candles = undefined
  parent.clear()
}

export function setFeaturedMemorial(parent: THREE.Group, item: WallItem | null): void {
  parent.userData.featured = item
  const apply = parent.userData.applyFeature as ((next: WallItem | null) => void) | undefined
  apply?.(item)
}

export function classifyProp(object: THREE.Object3D): PropPick | null {
  let current: THREE.Object3D | null = object
  while (current) {
    const kind = current.userData.kind
    if (kind === 'candle' && typeof current.userData.candleIndex === 'number') {
      return { type: 'candle', index: current.userData.candleIndex }
    }
    if (kind === 'frame' && typeof current.userData.memorialId === 'number') {
      return { type: 'detail', memorialId: current.userData.memorialId }
    }
    if (kind === 'inert') {
      return { type: 'inert' }
    }
    current = current.parent
  }
  return null
}

export function togglePropCandle(parent: THREE.Group, index: number): void {
  const candles = parent.userData.candles as CandleRig[] | undefined
  const candle = candles?.find((entry) => entry.index === index)
  if (!candle) {
    return
  }
  candle.litState = !candle.litState
  candle.unlit.visible = !candle.litState
  candle.lit.visible = candle.litState
}

/** 点亮后保持烛火和暖光。模型还在加载时先记下，装好后再亮。 */
export function lightPropCandle(parent: THREE.Group, index: number): void {
  const pending = pendingCandles(parent)
  pending.add(index)
  const candles = parent.userData.candles as CandleRig[] | undefined
  const candle = candles?.find((entry) => entry.index === index)
  if (!candle) {
    return
  }
  candle.litState = true
  candle.unlit.visible = false
  candle.lit.visible = true
}

function pendingCandles(parent: THREE.Group): Set<number> {
  const existing = parent.userData.pendingCandles
  if (existing instanceof Set) {
    return existing
  }
  const created = new Set<number>()
  parent.userData.pendingCandles = created
  return created
}

export function isPropCandleLit(parent: THREE.Group, index: number): boolean {
  const candles = parent.userData.candles as CandleRig[] | undefined
  return candles?.find((entry) => entry.index === index)?.litState === true
}

function createBag(parent: THREE.Group): OwnedBag {
  const bag: OwnedBag = { textures: [], materials: [], geometries: [] }
  parent.userData.furnishings = bag
  return bag
}

async function loadTemplate(url: string): Promise<THREE.Object3D | null> {
  try {
    const gltf = await loader.loadAsync(url)
    return gltf.scene
  } catch (error) {
    console.warn('庭院模型没有载入', url, error)
    return null
  }
}

function placeProp(parent: THREE.Group, template: THREE.Object3D, spot: PlacedProp, name: string): THREE.Object3D {
  const model = template.clone(true)
  model.name = name
  model.position.set(spot.x, spot.y, spot.z)
  model.rotation.y = THREE.MathUtils.degToRad(spot.rotY)
  model.scale.setScalar(spot.scale)
  model.userData = { kind: 'scenery' }
  model.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true
      child.receiveShadow = true
      if (!child.userData.kind) {
        child.userData = { kind: 'scenery' }
      }
    }
  })
  parent.add(model)
  return model
}

function placeTree(parent: THREE.Group, template: THREE.Object3D, bag: OwnedBag, glowTexture: THREE.Texture): void {
  const model = placeProp(parent, template, CHRISTMAS_TREE, 'christmas-tree')
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) {
      return
    }
    const materials = Array.isArray(child.material) ? child.material : [child.material]
    for (const material of materials) {
      if (!(material instanceof THREE.MeshStandardMaterial)) {
        continue
      }
      if (material.name === 'TreeLight') {
        material.emissive.set(0xfff6c8)
        material.emissiveIntensity = 2.8
      } else if (material.name === 'TreeStar') {
        material.emissive.set(0xfff0a0)
        material.emissiveIntensity = 2.4
      }
    }
  })

  const starGlow = createGlowMaterial(glowTexture, 0xffe7a4, 0.7)
  const bodyGlow = createGlowMaterial(glowTexture, 0xffb15c, 0.14)
  bag.materials.push(starGlow, bodyGlow)
  const star = createGlowSprite(starGlow, 1.35)
  star.position.set(CHRISTMAS_TREE.x, 5.75, CHRISTMAS_TREE.z)
  const body = createGlowSprite(bodyGlow, 3.6)
  body.position.set(CHRISTMAS_TREE.x, 2.8, CHRISTMAS_TREE.z)
  parent.add(star, body)

  const low = new THREE.PointLight(0xffb36a, 3.2, 7, 2)
  low.position.set(0, 2.2, 0)
  const top = new THREE.PointLight(0xffe1a8, 1.6, 5.5, 2)
  top.position.set(0, 5.4, 0)
  parent.add(low, top)
}

function placeLamp(
  parent: THREE.Group,
  template: THREE.Object3D,
  spot: PlacedProp,
  bag: OwnedBag,
  glowTexture: THREE.Texture,
): void {
  const model = placeProp(parent, template, spot, 'street-lamp')
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) {
      return
    }
    const materials = Array.isArray(child.material) ? child.material : [child.material]
    for (const material of materials) {
      if (material instanceof THREE.MeshStandardMaterial && material.name === 'LampShade') {
        material.emissive.set(0xffe3a4)
        material.emissiveIntensity = 2.6
      }
    }
  })
  const glow = createGlowMaterial(glowTexture, 0xffc27a, 0.48)
  bag.materials.push(glow)
  const sprite = createGlowSprite(glow, 1.35)
  sprite.position.set(spot.x, 2.45, spot.z)
  const light = new THREE.PointLight(0xffc27a, 3.4, 7.5, 2)
  light.position.set(spot.x, 2.45, spot.z)
  parent.add(sprite, light)
}

function placeCandles(
  parent: THREE.Group,
  unlitTemplate: THREE.Object3D,
  litTemplate: THREE.Object3D | null,
  bag: OwnedBag,
  glowTexture: THREE.Texture,
): void {
  const hitGeo = new THREE.BoxGeometry(0.3, 0.48, 0.3)
  const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  bag.materials.push(hitMat)
  const haloMat = createGlowMaterial(glowTexture, 0xffb15a, 0.95)
  bag.materials.push(haloMat)
  const rigs: CandleRig[] = []

  for (let index = 0; index < CANDLE_COUNT; index += 1) {
    const slot = candleSlot(index)
    const rig = new THREE.Group()
    rig.name = `candle-${index}`
    rig.position.set(slot.x, slot.y, slot.z)
    rig.scale.setScalar(CANDLE_SCALE)
    rig.userData = { kind: 'candle', candleIndex: index }

    const unlit = unlitTemplate.clone(true)
    unlit.userData = { kind: 'candle', candleIndex: index }
    const lit = (litTemplate ?? unlitTemplate).clone(true)
    const litState = pendingCandles(parent).has(index)
    lit.visible = litState
    unlit.visible = !litState
    lit.userData = { kind: 'candle', candleIndex: index }
    boostFlame(lit)

    const halo = createGlowSprite(haloMat, 0.85)
    halo.position.y = 0.2
    lit.add(halo)
    const light = new THREE.PointLight(0xffa24a, 1.7, 2.6, 2)
    light.position.y = 0.22
    lit.add(light)

    const hit = new THREE.Mesh(hitGeo, hitMat)
    hit.position.y = 0.12
    hit.userData = { kind: 'candle', candleIndex: index }
    rig.add(unlit, lit, hit)
    // 树边这一圈是庭院装饰，不对应某一只壁龛。点壁龛旁的蜡烛才记数。
    const ignoreRaycast = () => {}
    rig.traverse((child) => {
      child.raycast = ignoreRaycast
    })
    parent.add(rig)
    rigs.push({ index, unlit, lit, litState })
  }

  parent.userData.candles = rigs
}

function boostFlame(root: THREE.Object3D): void {
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) {
      return
    }
    const materials = Array.isArray(child.material) ? child.material : [child.material]
    for (const material of materials) {
      if (!(material instanceof THREE.MeshStandardMaterial)) {
        continue
      }
      if (material.name === 'CandleFlame') {
        material.emissive.set(0xff9a32)
        material.emissiveIntensity = 4.2
      } else if (material.name === 'CandleFlameTip') {
        material.emissive.set(0xfff6b0)
        material.emissiveIntensity = 6
      }
    }
    child.userData = { kind: 'candle', candleIndex: root.userData.candleIndex }
  })
}

function placeStandingFrame(parent: THREE.Group, template: THREE.Object3D, bag: OwnedBag): void {
  const model = template.clone(true)
  model.name = 'standing-frame'
  model.position.set(STANDING_FRAME.x, STANDING_FRAME.y, STANDING_FRAME.z)
  model.rotation.y = THREE.MathUtils.degToRad(STANDING_FRAME.rotY)
  model.scale.setScalar(STANDING_FRAME.scale)
  model.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true
      child.receiveShadow = true
    }
  })

  const photo = findMesh(model, 'Photo')
  const plate = findMesh(model, 'Nameplate')
  const photoFace = photo ? addFaceOverlay(photo, bag, 0xd5e3ea, 1) : null
  const plateFace = plate ? addFaceOverlay(plate, bag, 0xf4ecdf, 1) : null
  tagFrame(model, null)
  parent.add(model)

  const photoLoader = new THREE.TextureLoader()
  photoLoader.setCrossOrigin('anonymous')
  let photoToken = 0
  let photoMap: THREE.Texture | null = null
  let plateMap: THREE.Texture | null = null

  const drop = (texture: THREE.Texture | null): void => {
    if (!texture) {
      return
    }
    const index = bag.textures.indexOf(texture)
    if (index >= 0) {
      bag.textures.splice(index, 1)
    }
    texture.dispose()
  }

  const showPhoto = (source: CanvasImageSource, width: number, height: number): void => {
    if (!photoFace) {
      return
    }
    drop(photoMap)
    photoMap = fittedTexture(source, width, height, '#d5e3ea')
    bag.textures.push(photoMap)
    const material = photoFace.material
    if (material instanceof THREE.MeshBasicMaterial) {
      material.map = photoMap
      material.color.set(0xffffff)
      material.needsUpdate = true
    }
    photoFace.visible = true
  }

  const apply = (item: WallItem | null): void => {
    photoToken += 1
    const token = photoToken
    tagFrame(model, item?.id ?? null)
    if (!item) {
      if (photoFace) {
        photoFace.visible = false
      }
      if (plateFace) {
        plateFace.visible = false
      }
      drop(photoMap)
      drop(plateMap)
      photoMap = null
      plateMap = null
      return
    }

    const silhouette = silhouetteTexture(item.species)
    const silhouetteImage = silhouette.image
    if (silhouetteImage instanceof HTMLCanvasElement) {
      showPhoto(silhouetteImage, silhouetteImage.width, silhouetteImage.height)
    }
    if (item.has_photo && item.photo_url) {
      photoLoader.load(
        item.photo_url,
        (texture) => {
          const image = texture.image
          texture.dispose()
          if (token !== photoToken || !(image instanceof HTMLImageElement)) {
            return
          }
          showPhoto(image, image.naturalWidth || image.width, image.naturalHeight || image.height)
        },
        undefined,
        () => {
          if (token !== photoToken || !(silhouetteImage instanceof HTMLCanvasElement)) {
            return
          }
          showPhoto(silhouetteImage, silhouetteImage.width, silhouetteImage.height)
        },
      )
    }

    if (plateFace) {
      drop(plateMap)
      plateMap = standingNameTexture(item.pet_name)
      bag.textures.push(plateMap)
      const material = plateFace.material
      if (material instanceof THREE.MeshBasicMaterial) {
        material.map = plateMap
        material.color.set(0xffffff)
        material.needsUpdate = true
      }
      plateFace.visible = true
    }
  }

  parent.userData.applyFeature = apply
}

/** Photo 正面的 UV 只盖住贴图中间一小块，所以改贴一块标准 [0,1] 的面。 */
function addFaceOverlay(mesh: THREE.Mesh, bag: OwnedBag, color: number, expand: number): THREE.Mesh {
  const geometry = viewerFaceGeometry(mesh.geometry, 0.0016, expand)
  bag.geometries.push(geometry)
  const material = new THREE.MeshBasicMaterial({
    color,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  bag.materials.push(material)
  const face = new THREE.Mesh(geometry, material)
  face.name = `${mesh.name}-face`
  face.visible = false
  face.castShadow = false
  face.raycast = () => {}
  mesh.add(face)
  return face
}

function viewerFaceGeometry(geometry: THREE.BufferGeometry, lift: number, expand: number): THREE.BufferGeometry {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const corners: THREE.Vector3[] = []
  const seen = new Set<string>()
  const normal = new THREE.Vector3()
  if (!position || !index) {
    return new THREE.PlaneGeometry(0.2, 0.2)
  }
  for (let triangle = 0; triangle < index.count; triangle += 3) {
    const ids = [index.getX(triangle), index.getX(triangle + 1), index.getX(triangle + 2)]
    const verts = ids.map((id) => new THREE.Vector3().fromBufferAttribute(position, id))
    const edge = verts[1]!.clone().sub(verts[0]!).cross(verts[2]!.clone().sub(verts[0]!))
    const faceNormal = edge.normalize()
    if (faceNormal.z > -0.5) {
      continue
    }
    normal.copy(faceNormal)
    for (const vertex of verts) {
      const key = vertex.toArray().map((value) => value.toFixed(4)).join(',')
      if (seen.has(key)) {
        continue
      }
      seen.add(key)
      corners.push(vertex)
    }
  }

  const axisU = new THREE.Vector3(1, 0, 0).addScaledVector(normal, -normal.x)
  if (axisU.lengthSq() < 1e-8) {
    axisU.set(1, 0, 0)
  }
  axisU.normalize()
  if (axisU.x < 0) {
    axisU.negate()
  }
  const axisV = new THREE.Vector3().crossVectors(normal, axisU).normalize()
  if (axisV.y < 0) {
    axisV.negate()
  }

  const projected = corners.map((vertex) => {
    return { vertex, u: vertex.dot(axisU), v: vertex.dot(axisV) }
  })
  let minU = Infinity
  let maxU = -Infinity
  let minV = Infinity
  let maxV = -Infinity
  for (const entry of projected) {
    minU = Math.min(minU, entry.u)
    maxU = Math.max(maxU, entry.u)
    minV = Math.min(minV, entry.v)
    maxV = Math.max(maxV, entry.v)
  }
  const spanU = Math.max(maxU - minU, 0.0001)
  const spanV = Math.max(maxV - minV, 0.0001)
  const positions = new Float32Array(projected.length * 3)
  const uvs = new Float32Array(projected.length * 2)
  projected.forEach((entry, entryIndex) => {
    const midU = (minU + maxU) / 2
    const midV = (minV + maxV) / 2
    const point = entry.vertex.clone()
      .addScaledVector(axisU, ((entry.u - midU) * (expand - 1)))
      .addScaledVector(axisV, ((entry.v - midV) * (expand - 1)))
      .addScaledVector(normal, lift)
    positions[entryIndex * 3] = point.x
    positions[entryIndex * 3 + 1] = point.y
    positions[entryIndex * 3 + 2] = point.z
    uvs[entryIndex * 2] = (entry.u - minU) / spanU
    uvs[entryIndex * 2 + 1] = (entry.v - minV) / spanV
  })
  const order = projected
    .map((entry, entryIndex) => ({ entryIndex, u: entry.u, v: entry.v }))
    .sort((a, b) => a.v - b.v || a.u - b.u)
  const bottomLeft = order[0]?.entryIndex ?? 0
  const bottomRight = order[1]?.entryIndex ?? 1
  const topLeft = order[2]?.entryIndex ?? 2
  const topRight = order[3]?.entryIndex ?? 3
  const face = new THREE.BufferGeometry()
  face.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  face.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  face.setIndex([bottomLeft, topLeft, topRight, bottomLeft, topRight, bottomRight])
  face.computeVertexNormals()
  return face
}

function fittedTexture(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  background: string,
): THREE.CanvasTexture {
  const width = 1024
  const height = 1146
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 16
  if (!ctx || sourceWidth <= 0 || sourceHeight <= 0) {
    texture.needsUpdate = true
    return texture
  }
  ctx.fillStyle = background
  ctx.fillRect(0, 0, width, height)
  const scale = Math.min(width / sourceWidth, height / sourceHeight)
  const drawWidth = sourceWidth * scale
  const drawHeight = sourceHeight * scale
  ctx.drawImage(source, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight)
  texture.needsUpdate = true
  return texture
}

function standingNameTexture(name: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 310
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 16
  texture.generateMipmaps = false
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearFilter
  if (!ctx) {
    texture.needsUpdate = true
    return texture
  }
  ctx.fillStyle = '#f7f1e6'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#24180f'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const label = name.trim() || '未名'
  let size = 228
  ctx.font = `700 ${size}px ${CJK_FONT}`
  while (size > 96 && ctx.measureText(label).width > canvas.width * 0.84) {
    size -= 8
    ctx.font = `700 ${size}px ${CJK_FONT}`
  }
  ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 4)
  texture.needsUpdate = true
  return texture
}

function findMesh(root: THREE.Object3D, name: string): THREE.Mesh | null {
  let found: THREE.Mesh | null = null
  root.traverse((child) => {
    if (found) {
      return
    }
    if (child instanceof THREE.Mesh && child.name === name) {
      found = child
    }
  })
  return found
}

function tagFrame(root: THREE.Object3D, memorialId: number | null): void {
  const payload = memorialId === null
    ? { kind: 'inert' }
    : { kind: 'frame', memorialId }
  root.userData = payload
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.userData = payload
    }
  })
}
