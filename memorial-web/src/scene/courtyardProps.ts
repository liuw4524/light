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
import { nameplateTexture, silhouetteTexture } from './silhouette.ts'

const loader = new GLTFLoader()

export type PropPick =
  | { type: 'candle'; index: number }
  | { type: 'detail'; memorialId: number }
  | { type: 'inert' }

interface OwnedBag {
  textures: THREE.Texture[]
  materials: THREE.Material[]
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

export function isPropCandleLit(parent: THREE.Group, index: number): boolean {
  const candles = parent.userData.candles as CandleRig[] | undefined
  return candles?.find((entry) => entry.index === index)?.litState === true
}

function createBag(parent: THREE.Group): OwnedBag {
  const bag: OwnedBag = { textures: [], materials: [] }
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
    lit.visible = litTemplate !== null ? false : false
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
    parent.add(rig)
    rigs.push({ index, unlit, lit, litState: false })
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
  tagFrame(model, null)
  parent.add(model)

  const photoLoader = new THREE.TextureLoader()
  photoLoader.setCrossOrigin('anonymous')
  let photoToken = 0

  const apply = (item: WallItem | null): void => {
    photoToken += 1
    const token = photoToken
    tagFrame(model, item?.id ?? null)
    const photo = findMesh(model, 'Photo')
    const plate = findMesh(model, 'Nameplate')
    if (photo) {
      const material = basicSurface(photo, bag, 0x95b8cb)
      if (!item) {
        material.map = null
        material.color.set(0x95b8cb)
        material.needsUpdate = true
      } else if (item.has_photo && item.photo_url) {
        material.map = silhouetteTexture(item.species)
        material.color.set(0xffffff)
        material.needsUpdate = true
        photoLoader.load(
          item.photo_url,
          (texture) => {
            if (token !== photoToken) {
              texture.dispose()
              return
            }
            texture.colorSpace = THREE.SRGBColorSpace
            texture.anisotropy = 8
            bag.textures.push(texture)
            material.map = texture
            material.color.set(0xffffff)
            material.needsUpdate = true
          },
          undefined,
          () => {
            if (token !== photoToken) {
              return
            }
            material.map = silhouetteTexture(item.species)
            material.needsUpdate = true
          },
        )
      } else {
        material.map = silhouetteTexture(item.species)
        material.color.set(0xffffff)
        material.needsUpdate = true
      }
    }
    if (plate) {
      const material = basicSurface(plate, bag, 0xe7d4b3)
      if (!item) {
        material.map = null
        material.color.set(0xe7d4b3)
        material.needsUpdate = true
      } else {
        const texture = nameplateTexture(item.pet_name, item.species)
        bag.textures.push(texture)
        material.map = texture
        material.color.set(0xffffff)
        material.needsUpdate = true
      }
    }
  }

  parent.userData.applyFeature = apply
}

function basicSurface(mesh: THREE.Mesh, bag: OwnedBag, color: number): THREE.MeshBasicMaterial {
  const current = mesh.material
  if (current instanceof THREE.MeshBasicMaterial && current.userData.owned === true) {
    return current
  }
  const material = new THREE.MeshBasicMaterial({
    color,
    side: THREE.DoubleSide,
  })
  material.userData.owned = true
  bag.materials.push(material)
  mesh.material = material
  return material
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
