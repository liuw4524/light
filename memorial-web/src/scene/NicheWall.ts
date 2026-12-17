import * as THREE from 'three'
import type { WallItem } from '../api/types.ts'
import type { HallLayout, NicheAnchor } from './nicheLayout.ts'
import { nameplateTexture, silhouetteTexture } from './silhouette.ts'

export type NichePick =
  | { type: 'candle'; memorialId: number }
  | { type: 'detail'; memorialId: number }
  | { type: 'inert' }

interface CandleView {
  memorialId: number
  group: THREE.Group
  wax: THREE.MeshStandardMaterial
  flame: THREE.Mesh
  lit: boolean
}

const BATCH = 24

/**
 * 锚点铺满这一层的容量。空龛用一份 InstancedMesh，
 * 照片、名牌、蜡烛只按墙列表逐批生成，避免一次堆出上千个物件。
 */
export class NicheWall {
  readonly root = new THREE.Group()
  private layout: HallLayout | null = null
  private frames: THREE.InstancedMesh | null = null
  private insets: THREE.InstancedMesh | null = null
  private readonly byNiche = new Map<number, WallItem>()
  private readonly candles = new Map<number, CandleView>()
  private itemGroups: THREE.Group[] = []
  private ownedTextures: THREE.Texture[] = []
  private ownedMaterials: THREE.Material[] = []
  private sharedGeometries: THREE.BufferGeometry[] = []
  private token = 0
  private glow: THREE.PointLight
  private glowTarget = 0
  private activeCandle: CandleView | null = null
  private readonly loader = new THREE.TextureLoader()
  private readonly dummy = new THREE.Object3D()
  private photoGeo!: THREE.PlaneGeometry
  private nameGeo!: THREE.PlaneGeometry
  private candleGeo!: THREE.CylinderGeometry
  private flameGeo!: THREE.SphereGeometry
  private hitGeo!: THREE.BoxGeometry
  private hitMaterial!: THREE.MeshBasicMaterial

  constructor() {
    this.root.name = 'niche-wall'
    this.loader.setCrossOrigin('anonymous')
    this.glow = new THREE.PointLight(0xffb15a, 0, 4.5, 2)
    this.glow.position.set(0, 1.4, 1)
    this.root.add(this.glow)
    this.photoGeo = new THREE.PlaneGeometry(0.32, 0.36)
    this.nameGeo = new THREE.PlaneGeometry(0.46, 0.16)
    this.candleGeo = new THREE.CylinderGeometry(0.035, 0.042, 0.14, 8)
    this.flameGeo = new THREE.SphereGeometry(0.04, 8, 8)
    this.hitGeo = new THREE.BoxGeometry(0.2, 0.26, 0.16)
    this.hitMaterial = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
    this.sharedGeometries.push(this.photoGeo, this.nameGeo, this.candleGeo, this.flameGeo, this.hitGeo)
  }

  mount(layout: HallLayout): void {
    this.token += 1
    this.clearItems()
    this.disposeFrames()
    this.layout = layout
    this.buildFrames(layout.anchors)
    console.info(`爪迹大厅：壁龛锚点 ${layout.anchors.length} 个，单层容量 ${layout.capacity}`)
  }

  setItems(items: WallItem[]): void {
    const layout = this.layout
    if (!layout) {
      return
    }

    this.token += 1
    const token = this.token
    this.clearItems()

    const anchors = new Map<number, NicheAnchor>()
    for (const anchor of layout.anchors) {
      anchors.set(anchor.index, anchor)
    }

    const visible = items.filter((item) => anchors.has(item.niche))
    const step = async (): Promise<void> => {
      for (let start = 0; start < visible.length; start += BATCH) {
        if (token !== this.token) {
          return
        }
        const slice = visible.slice(start, start + BATCH)
        for (const item of slice) {
          const anchor = anchors.get(item.niche)
          if (anchor) {
            this.addItem(item, anchor)
          }
        }
        await nextFrame()
      }
    }

    void step()
  }

  classify(hit: THREE.Intersection): NichePick | null {
    let current: THREE.Object3D | null = hit.object
    while (current) {
      const kind = current.userData.kind
      const memorialId = current.userData.memorialId
      if (kind === 'candle' && typeof memorialId === 'number') {
        return { type: 'candle', memorialId }
      }
      if ((kind === 'frame' || kind === 'nameplate') && typeof memorialId === 'number') {
        return { type: 'detail', memorialId }
      }
      if (kind === 'niche-slot') {
        if (typeof hit.instanceId !== 'number') {
          return { type: 'inert' }
        }
        const item = this.byNiche.get(hit.instanceId)
        if (!item) {
          return { type: 'inert' }
        }
        return { type: 'detail', memorialId: item.id }
      }
      current = current.parent
    }
    return null
  }

  isCandleLit(memorialId: number): boolean {
    return this.candles.get(memorialId)?.lit === true
  }

  toggleCandle(memorialId: number): void {
    const candle = this.candles.get(memorialId)
    if (!candle) {
      return
    }

    candle.lit = !candle.lit
    candle.flame.visible = candle.lit
    candle.wax.color.set(candle.lit ? 0xffe2b8 : 0xf1d7b4)
    candle.wax.emissive.set(candle.lit ? 0xff7a1a : 0x000000)
    candle.wax.emissiveIntensity = candle.lit ? 1.05 : 0
    this.activeCandle = candle.lit ? candle : this.findLitCandle()
    this.glowTarget = this.activeCandle ? 5.5 : 0
    if (this.activeCandle) {
      this.activeCandle.group.getWorldPosition(this.glow.position)
      this.glow.position.y += 0.16
    }
  }

  update(time: number): void {
    for (const candle of this.candles.values()) {
      const target = candle.lit ? 1.32 : 1
      const next = candle.group.scale.x + (target - candle.group.scale.x) * 0.22
      candle.group.scale.setScalar(next)
      if (candle.lit) {
        const flicker = 0.82 + Math.sin(time * 10 + candle.memorialId) * 0.18
        candle.flame.scale.setScalar(flicker)
      }
    }

    this.glow.intensity += (this.glowTarget - this.glow.intensity) * 0.18
  }

  dispose(): void {
    this.token += 1
    this.clearItems()
    this.disposeFrames()
    for (const geometry of this.sharedGeometries) {
      geometry.dispose()
    }
    this.hitMaterial.dispose()
    this.sharedGeometries = []
    this.root.removeFromParent()
  }

  private buildFrames(anchors: NicheAnchor[]): void {
    const woodGeo = new THREE.BoxGeometry(0.44, 0.6, 0.045)
    woodGeo.translate(0, 0.02, 0.01)
    const insetGeo = new THREE.BoxGeometry(0.3, 0.34, 0.018)
    insetGeo.translate(0, 0.08, 0.036)
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xa56b42,
      roughness: 0.68,
      metalness: 0.03,
      emissive: 0x3a2418,
      emissiveIntensity: 0.12,
    })
    const insetMat = new THREE.MeshStandardMaterial({
      color: 0x2c221c,
      roughness: 0.9,
      metalness: 0,
    })
    const count = Math.max(anchors.length, 1)
    const frames = new THREE.InstancedMesh(woodGeo, woodMat, count)
    const insets = new THREE.InstancedMesh(insetGeo, insetMat, count)
    frames.count = anchors.length
    insets.count = anchors.length
    frames.frustumCulled = false
    insets.frustumCulled = false
    frames.userData = { kind: 'niche-slot' }
    insets.userData = { kind: 'niche-slot' }
    frames.name = 'niche-frames'
    insets.name = 'niche-insets'

    for (let index = 0; index < anchors.length; index += 1) {
      const anchor = anchors[index]
      if (!anchor) {
        continue
      }
      this.dummy.position.copy(anchor.position)
      this.dummy.quaternion.copy(anchor.quaternion)
      this.dummy.scale.set(1, 1, 1)
      this.dummy.updateMatrix()
      frames.setMatrixAt(index, this.dummy.matrix)
      insets.setMatrixAt(index, this.dummy.matrix)
    }

    frames.instanceMatrix.needsUpdate = true
    insets.instanceMatrix.needsUpdate = true
    this.root.add(frames, insets)
    this.frames = frames
    this.insets = insets
  }

  private addItem(item: WallItem, anchor: NicheAnchor): void {
    this.byNiche.set(item.niche, item)
    const group = new THREE.Group()
    group.position.copy(anchor.position)
    group.quaternion.copy(anchor.quaternion)
    group.userData = {
      memorialId: item.id,
      handle: item.handle,
      niche: item.niche,
    }

    const photoMaterial = new THREE.MeshBasicMaterial({ map: silhouetteTexture(item.species) })
    this.ownedMaterials.push(photoMaterial)
    const photo = new THREE.Mesh(this.photoGeo, photoMaterial)
    photo.position.set(0, 0.08, 0.055)
    photo.userData = { kind: 'frame', memorialId: item.id, handle: item.handle }
    group.add(photo)
    if (item.has_photo && item.photo_url) {
      this.loadPhoto(photo, item.photo_url, item.species)
    }

    const plateTexture = nameplateTexture(item.pet_name, item.species)
    this.ownedTextures.push(plateTexture)
    const plateMaterial = new THREE.MeshBasicMaterial({ map: plateTexture })
    this.ownedMaterials.push(plateMaterial)
    const plate = new THREE.Mesh(this.nameGeo, plateMaterial)
    plate.position.set(0, -0.28, 0.06)
    plate.userData = { kind: 'nameplate', memorialId: item.id, handle: item.handle }
    group.add(plate)

    const candle = this.createCandle(item)
    group.add(candle.group)
    this.candles.set(item.id, candle)
    this.itemGroups.push(group)
    this.root.add(group)
  }

  private createCandle(item: WallItem): CandleView {
    const group = new THREE.Group()
    group.position.set(0.18, -0.22, 0.07)
    const wax = new THREE.MeshStandardMaterial({
      color: 0xf1d7b4,
      roughness: 0.55,
      metalness: 0.02,
      emissive: 0x000000,
      emissiveIntensity: 0,
    })
    this.ownedMaterials.push(wax)
    const body = new THREE.Mesh(this.candleGeo, wax)
    body.castShadow = false
    const flameMaterial = new THREE.MeshBasicMaterial({ color: 0xffd27a })
    this.ownedMaterials.push(flameMaterial)
    const flame = new THREE.Mesh(this.flameGeo, flameMaterial)
    flame.position.y = 0.1
    flame.visible = false
    const hit = new THREE.Mesh(this.hitGeo, this.hitMaterial)
    hit.userData = { kind: 'candle', memorialId: item.id, handle: item.handle }
    group.add(body, flame, hit)
    group.userData = { kind: 'candle', memorialId: item.id, handle: item.handle }
    return {
      memorialId: item.id,
      group,
      wax,
      flame,
      lit: false,
    }
  }

  private loadPhoto(mesh: THREE.Mesh, url: string, species: string | null): void {
    const material = mesh.material
    if (!(material instanceof THREE.MeshBasicMaterial)) {
      return
    }

    const token = this.token
    this.loader.load(
      url,
      (texture) => {
        if (token !== this.token) {
          texture.dispose()
          return
        }
        texture.colorSpace = THREE.SRGBColorSpace
        texture.anisotropy = 8
        this.ownedTextures.push(texture)
        material.map = texture
        material.needsUpdate = true
      },
      undefined,
      () => {
        if (token !== this.token) {
          return
        }
        material.map = silhouetteTexture(species)
        material.needsUpdate = true
      },
    )
  }

  private findLitCandle(): CandleView | null {
    for (const candle of this.candles.values()) {
      if (candle.lit) {
        return candle
      }
    }
    return null
  }

  private clearItems(): void {
    for (const group of this.itemGroups) {
      group.removeFromParent()
    }
    for (const texture of this.ownedTextures) {
      texture.dispose()
    }
    for (const material of this.ownedMaterials) {
      material.dispose()
    }
    this.itemGroups = []
    this.ownedTextures = []
    this.ownedMaterials = []
    this.candles.clear()
    this.byNiche.clear()
    this.activeCandle = null
    this.glowTarget = 0
    this.glow.intensity = 0
  }

  private disposeFrames(): void {
    if (this.frames) {
      this.frames.geometry.dispose()
      disposeMaterial(this.frames.material)
      this.frames.removeFromParent()
      this.frames = null
    }
    if (this.insets) {
      this.insets.geometry.dispose()
      disposeMaterial(this.insets.material)
      this.insets.removeFromParent()
      this.insets = null
    }
  }
}

function disposeMaterial(material: THREE.Material | THREE.Material[]): void {
  if (Array.isArray(material)) {
    for (const entry of material) {
      entry.dispose()
    }
    return
  }
  material.dispose()
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve())
  })
}
