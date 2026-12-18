import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { WallItem } from '../api/types.ts'
import type { HallLayout, NicheAnchor } from './nicheLayout.ts'
import { createWallEternalMark, type EternalLamp } from './eternalLantern.ts'
import { nameplateTexture, silhouetteTexture } from './silhouette.ts'

export type NichePick =
  | { type: 'detail'; memorialId: number }
  | { type: 'inert' }

const BATCH = 24
const loader = new GLTFLoader()

let polaroidTemplate: Promise<THREE.Object3D | null> | null = null

/**
 * 锚点铺满这一层的容量。空位是白边拍立得，
 * 已有纪念才铺照片和名字。
 */
export class NicheWall {
  readonly root = new THREE.Group()
  private layout: HallLayout | null = null
  private frames: THREE.InstancedMesh[] = []
  private readonly byNiche = new Map<number, WallItem>()
  private itemGroups: THREE.Group[] = []
  private eternalLamps: EternalLamp[] = []
  private ownedTextures: THREE.Texture[] = []
  private ownedMaterials: THREE.Material[] = []
  private ownedGeometries: THREE.BufferGeometry[] = []
  private frameToken = 0
  private itemToken = 0
  private readonly textureLoader = new THREE.TextureLoader()
  private readonly dummy = new THREE.Object3D()
  private photoGeo: THREE.PlaneGeometry
  private nameGeo: THREE.PlaneGeometry

  constructor() {
    this.root.name = 'niche-wall'
    this.textureLoader.setCrossOrigin('anonymous')
    this.photoGeo = new THREE.PlaneGeometry(0.198, 0.198)
    this.nameGeo = new THREE.PlaneGeometry(0.155, 0.046)
    this.ownedGeometries.push(this.photoGeo, this.nameGeo)
  }

  mount(layout: HallLayout): void {
    this.frameToken += 1
    this.itemToken += 1
    this.clearItems()
    this.disposeFrames()
    this.layout = layout
    void this.installFrames(layout.anchors, this.frameToken)
    console.info(`爪迹大厅：拍立得锚点 ${layout.anchors.length} 个，单层容量 ${layout.capacity}`)
  }

  setItems(items: WallItem[]): void {
    const layout = this.layout
    if (!layout) {
      return
    }

    this.itemToken += 1
    const token = this.itemToken
    this.clearItems()

    const anchors = new Map<number, NicheAnchor>()
    for (const anchor of layout.anchors) {
      anchors.set(anchor.index, anchor)
    }

    const visible = items.filter((item) => anchors.has(item.niche))
    const step = async (): Promise<void> => {
      for (let start = 0; start < visible.length; start += BATCH) {
        if (token !== this.itemToken) {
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
      if (kind === 'frame' && typeof memorialId === 'number') {
        return { type: 'detail', memorialId }
      }
      if (kind === 'nameplate' && typeof memorialId === 'number') {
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

  update(time: number): void {
    for (const lamp of this.eternalLamps) {
      lamp.pulse(time)
    }
  }

  dispose(): void {
    this.frameToken += 1
    this.itemToken += 1
    this.clearItems()
    this.disposeFrames()
    for (const geometry of this.ownedGeometries) {
      geometry.dispose()
    }
    this.ownedGeometries = []
    this.root.removeFromParent()
  }

  private async installFrames(anchors: NicheAnchor[], token: number): Promise<void> {
    const template = await loadPolaroid()
    if (token !== this.frameToken) {
      return
    }
    if (!template) {
      this.buildFallbackCards(anchors)
      return
    }
    this.buildInstanced(template, anchors)
  }

  private buildInstanced(template: THREE.Object3D, anchors: NicheAnchor[]): void {
    const count = Math.max(anchors.length, 1)
    template.updateMatrixWorld(true)
    const rootInverse = new THREE.Matrix4().copy(template.matrixWorld).invert()
    template.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) {
        return
      }
      const sourceMaterial = Array.isArray(child.material) ? child.material[0] : child.material
      if (!sourceMaterial) {
        return
      }
      const geometry = child.geometry.clone()
      geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(rootInverse, child.matrixWorld))
      const material = blankPolaroidMaterial(sourceMaterial)
      const mesh = new THREE.InstancedMesh(geometry, material, count)
      mesh.count = anchors.length
      mesh.frustumCulled = false
      mesh.userData = { kind: 'niche-slot' }
      mesh.name = child.name || 'polaroid'
      this.writeMatrices(mesh, anchors)
      this.root.add(mesh)
      this.frames.push(mesh)
    })
  }

  private buildFallbackCards(anchors: NicheAnchor[]): void {
    const borderGeo = new THREE.PlaneGeometry(0.3, 0.36)
    borderGeo.translate(0, 0.18, -0.004)
    borderGeo.rotateY(Math.PI)
    const photoGeo = new THREE.PlaneGeometry(0.2, 0.2)
    photoGeo.translate(0, 0.225, -0.008)
    photoGeo.rotateY(Math.PI)
    const borderMat = new THREE.MeshStandardMaterial({
      color: 0xfdfdfa,
      roughness: 0.48,
      emissive: 0xf4efe6,
      emissiveIntensity: 0.2,
    })
    const photoMat = new THREE.MeshStandardMaterial({
      color: 0x95b8cb,
      roughness: 0.6,
    })
    const count = Math.max(anchors.length, 1)
    for (const [geometry, material, name] of [
      [borderGeo, borderMat, 'polaroid-border'],
      [photoGeo, photoMat, 'polaroid-photo'],
    ] as const) {
      const mesh = new THREE.InstancedMesh(geometry, material, count)
      mesh.count = anchors.length
      mesh.frustumCulled = false
      mesh.userData = { kind: 'niche-slot' }
      mesh.name = name
      this.writeMatrices(mesh, anchors)
      this.root.add(mesh)
      this.frames.push(mesh)
    }
  }

  private writeMatrices(mesh: THREE.InstancedMesh, anchors: NicheAnchor[]): void {
    for (let index = 0; index < anchors.length; index += 1) {
      const anchor = anchors[index]
      if (!anchor) {
        continue
      }
      this.dummy.position.copy(anchor.position)
      this.dummy.quaternion.copy(anchor.quaternion)
      this.dummy.scale.setScalar(anchor.scale)
      this.dummy.updateMatrix()
      mesh.setMatrixAt(index, this.dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }

  private addItem(item: WallItem, anchor: NicheAnchor): void {
    this.byNiche.set(item.niche, item)
    const group = new THREE.Group()
    group.position.copy(anchor.position)
    group.quaternion.copy(anchor.quaternion)
    group.scale.setScalar(anchor.scale)

    const photoMaterial = new THREE.MeshBasicMaterial({
      map: silhouetteTexture(item.species),
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
    this.ownedMaterials.push(photoMaterial)
    const photo = new THREE.Mesh(this.photoGeo, photoMaterial)
    photo.position.set(0, 0.225, -0.012)
    photo.rotation.y = Math.PI
    photo.userData = { kind: 'frame', memorialId: item.id, handle: item.handle }
    group.add(photo)
    if (item.has_photo && item.photo_url) {
      this.loadPhoto(photo, item.photo_url, item.species)
    }

    const plateTexture = nameplateTexture(item.pet_name, item.species)
    this.ownedTextures.push(plateTexture)
    const plateMaterial = new THREE.MeshBasicMaterial({
      map: plateTexture,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
    this.ownedMaterials.push(plateMaterial)
    const plate = new THREE.Mesh(this.nameGeo, plateMaterial)
    plate.position.set(0, 0.056, -0.012)
    plate.rotation.y = Math.PI
    plate.userData = { kind: 'nameplate', memorialId: item.id, handle: item.handle }
    group.add(plate)

    if (item.eternal) {
      const lamp = createWallEternalMark()
      lamp.object.traverse((child) => {
        child.userData = { kind: 'frame', memorialId: item.id, handle: item.handle }
      })
      group.add(lamp.object)
      this.eternalLamps.push(lamp)
    }

    this.itemGroups.push(group)
    this.root.add(group)
  }

  private loadPhoto(mesh: THREE.Mesh, url: string, species: string | null): void {
    const material = mesh.material
    if (!(material instanceof THREE.MeshBasicMaterial)) {
      return
    }

    const token = this.itemToken
    this.textureLoader.load(
      url,
      (texture) => {
        if (token !== this.itemToken) {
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
        if (token !== this.itemToken) {
          return
        }
        material.map = silhouetteTexture(species)
        material.needsUpdate = true
      },
    )
  }

  private clearItems(): void {
    for (const lamp of this.eternalLamps) {
      lamp.dispose()
    }
    this.eternalLamps = []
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
    this.byNiche.clear()
  }

  private disposeFrames(): void {
    for (const frame of this.frames) {
      frame.geometry.dispose()
      const material = frame.material
      if (Array.isArray(material)) {
        for (const entry of material) {
          entry.dispose()
        }
      } else {
        material.dispose()
      }
      frame.removeFromParent()
    }
    this.frames = []
  }
}

function blankPolaroidMaterial(source: THREE.Material): THREE.Material {
  if (source.name === 'Photo') {
    return new THREE.MeshBasicMaterial({
      color: 0xd5e3ea,
      side: THREE.DoubleSide,
    })
  }
  if (source.name === 'Nameplate') {
    return new THREE.MeshBasicMaterial({
      color: 0xf6f1e6,
      side: THREE.DoubleSide,
    })
  }
  const material = source.clone()
  if (material instanceof THREE.MeshStandardMaterial && material.name === 'PolaroidBorder') {
    material.emissive.set(0xf7f1e6)
    material.emissiveIntensity = 0.16
  }
  return material
}

function loadPolaroid(): Promise<THREE.Object3D | null> {
  if (!polaroidTemplate) {
    polaroidTemplate = loader.loadAsync('/models/hall/polaroid_frame.glb')
      .then((gltf) => gltf.scene)
      .catch((error: unknown) => {
        console.warn('拍立得没有载入', error)
        return null
      })
  }
  return polaroidTemplate
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve())
  })
}
