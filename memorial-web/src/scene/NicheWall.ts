import * as THREE from 'three'
import type { WallItem } from '../api/types.ts'
import { createGlowMaterial, createGlowSprite, createRadialTexture } from './glowSprite.ts'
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
  flame: THREE.Group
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
  private wickGeo!: THREE.CylinderGeometry
  private flameOuterGeo!: THREE.ConeGeometry
  private flameInnerGeo!: THREE.ConeGeometry
  private hitGeo!: THREE.BoxGeometry
  private hitMaterial!: THREE.MeshBasicMaterial
  private flameOuterMat!: THREE.MeshBasicMaterial
  private flameInnerMat!: THREE.MeshBasicMaterial
  private flameGlow!: THREE.SpriteMaterial
  private flameTexture!: THREE.Texture
  private wickMat!: THREE.MeshBasicMaterial

  constructor() {
    this.root.name = 'niche-wall'
    this.loader.setCrossOrigin('anonymous')
    this.glow = new THREE.PointLight(0xffb15a, 0, 3.2, 2)
    this.glow.position.set(0, 1.4, 1)
    this.root.add(this.glow)
    this.photoGeo = new THREE.PlaneGeometry(0.31, 0.31)
    this.nameGeo = new THREE.PlaneGeometry(0.32, 0.11)
    this.candleGeo = new THREE.CylinderGeometry(0.03, 0.038, 0.2, 10)
    this.wickGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.03, 6)
    this.flameOuterGeo = new THREE.ConeGeometry(0.058, 0.24, 10)
    this.flameInnerGeo = new THREE.ConeGeometry(0.028, 0.13, 8)
    this.hitGeo = new THREE.BoxGeometry(0.2, 0.5, 0.2)
    this.hitMaterial = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
    this.flameOuterMat = new THREE.MeshBasicMaterial({
      color: 0xff7a18,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    this.flameInnerMat = new THREE.MeshBasicMaterial({ color: 0xfff1a8 })
    this.wickMat = new THREE.MeshBasicMaterial({ color: 0x2a2118 })
    this.flameTexture = createRadialTexture()
    this.flameGlow = createGlowMaterial(this.flameTexture, 0xffb15a, 0.92)
    this.sharedGeometries.push(
      this.photoGeo,
      this.nameGeo,
      this.candleGeo,
      this.wickGeo,
      this.flameOuterGeo,
      this.flameInnerGeo,
      this.hitGeo,
    )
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
    candle.wax.color.set(candle.lit ? 0xffe6c4 : 0xf3e0c4)
    candle.wax.emissive.set(candle.lit ? 0xffa24a : 0x000000)
    candle.wax.emissiveIntensity = candle.lit ? 0.45 : 0
    this.activeCandle = candle.lit ? candle : this.findLitCandle()
    this.glowTarget = this.activeCandle ? 2.4 : 0
    if (this.activeCandle) {
      this.activeCandle.group.getWorldPosition(this.glow.position)
      this.glow.position.y += 0.16
    }
  }

  update(time: number): void {
    for (const candle of this.candles.values()) {
      const target = candle.lit ? 1.04 : 1
      const next = candle.group.scale.x + (target - candle.group.scale.x) * 0.22
      candle.group.scale.setScalar(next)
      if (candle.lit) {
        const flicker = 0.84 + Math.sin(time * 11 + candle.memorialId) * 0.16
        const stretch = 0.9 + Math.sin(time * 8.4 + candle.memorialId * 1.7) * 0.18
        candle.flame.scale.set(flicker, stretch, flicker)
        candle.flame.rotation.z = Math.sin(time * 7 + candle.memorialId) * 0.16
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
    this.flameOuterMat.dispose()
    this.flameInnerMat.dispose()
    this.flameGlow.dispose()
    this.wickMat.dispose()
    this.flameTexture.dispose()
    this.sharedGeometries = []
    this.root.removeFromParent()
  }

  private buildFrames(anchors: NicheAnchor[]): void {
    const woodGeo = new THREE.BoxGeometry(0.4, 0.52, 0.028)
    woodGeo.translate(0, 0, 0.02)
    const insetGeo = new THREE.BoxGeometry(0.31, 0.31, 0.01)
    insetGeo.translate(0, 0.055, 0.034)
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xfffbf6,
      roughness: 0.58,
      metalness: 0,
      emissive: 0xf3ece2,
      emissiveIntensity: 0.62,
    })
    const insetMat = new THREE.MeshStandardMaterial({
      color: 0xc9bfb0,
      roughness: 0.84,
      metalness: 0,
      emissive: 0xb3a898,
      emissiveIntensity: 0.28,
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
    photo.position.set(0, 0.055, 0.046)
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
    plate.position.set(0, -0.155, 0.048)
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
    group.position.set(0.22, -0.18, 0.1)
    const wax = new THREE.MeshStandardMaterial({
      color: 0xf3e0c4,
      roughness: 0.55,
      metalness: 0.02,
      emissive: 0x000000,
      emissiveIntensity: 0,
    })
    this.ownedMaterials.push(wax)
    const body = new THREE.Mesh(this.candleGeo, wax)
    const wick = new THREE.Mesh(this.wickGeo, this.wickMat)
    wick.position.y = 0.115
    const flame = new THREE.Group()
    flame.position.y = 0.12
    flame.visible = false
    flame.renderOrder = 2
    const outer = new THREE.Mesh(this.flameOuterGeo, this.flameOuterMat)
    outer.position.y = 0.11
    const inner = new THREE.Mesh(this.flameInnerGeo, this.flameInnerMat)
    inner.position.y = 0.1
    const halo = createGlowSprite(this.flameGlow, 0.78)
    halo.position.y = 0.16
    flame.add(outer, inner, halo)
    const hit = new THREE.Mesh(this.hitGeo, this.hitMaterial)
    hit.position.y = 0.16
    hit.userData = { kind: 'candle', memorialId: item.id, handle: item.handle }
    group.add(body, wick, flame, hit)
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
