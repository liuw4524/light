import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { WallItem } from '../api/types.ts'
import { createGlowMaterial, createRadialTexture } from './glowSprite.ts'
import type { HallLayout, NicheAnchor } from './nicheLayout.ts'

const LARGE_FRAME_SCALE = 2.2
const CANDLE_SCALE = 0.72
const LIGHT_POOL = 5
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0)

const loader = new GLTFLoader()

export interface NicheCandlePick {
  niche: number
  memorialId: number | null
}

interface MeshPart {
  geometry: THREE.BufferGeometry
  material: THREE.Material | THREE.Material[]
}

interface CandleSlot {
  niche: number
  memorialId: number | null
  position: THREE.Vector3
  lit: boolean
}

/**
 * 每只看得见的大壁龛旁放一支蜡烛。
 * 模型合成实例，点亮后的暖光只留给靠近镜头的几支，避免蜡烛一多就卡住。
 */
export class NicheCandles {
  readonly root = new THREE.Group()
  private layout: HallLayout | null = null
  private items: WallItem[] = []
  private slots: CandleSlot[] = []
  private unlitParts: MeshPart[] = []
  private litParts: MeshPart[] = []
  private unlitMeshes: THREE.InstancedMesh[] = []
  private litMeshes: THREE.InstancedMesh[] = []
  private glowMesh: THREE.InstancedMesh | null = null
  private hitMesh: THREE.InstancedMesh | null = null
  private glowTexture: THREE.Texture | null = null
  private glowMaterial: THREE.MeshBasicMaterial | null = null
  private hitGeometry: THREE.BoxGeometry | null = null
  private hitMaterial: THREE.MeshBasicMaterial | null = null
  private readonly lights: THREE.PointLight[] = []
  private readonly dummy = new THREE.Object3D()
  private readonly glowDummy = new THREE.Object3D()
  private loadToken = 0
  private ready = false
  private glowScale = 0.26

  constructor() {
    this.root.name = 'niche-candles'
    for (let index = 0; index < LIGHT_POOL; index += 1) {
      const light = new THREE.PointLight(0xffb15a, 0, 1.15, 2)
      light.visible = false
      this.lights.push(light)
      this.root.add(light)
    }
  }

  setGlowScale(scale: number): void {
    this.glowScale = scale
    this.writeGlowMatrices()
  }

  setLayout(layout: HallLayout): void {
    this.layout = layout
    if (this.ready) {
      this.rebuild()
    }
  }

  setItems(items: WallItem[]): void {
    this.items = items
    if (this.ready) {
      this.rebuild()
    }
  }

  mount(layout: HallLayout): void {
    this.layout = layout
    this.loadToken += 1
    const token = this.loadToken
    void this.load(token)
  }

  spot(niche: number): { x: number; y: number; z: number; memorialId: number | null; lit: boolean } | null {
    const slot = this.slots.find((entry) => entry.niche === niche)
    if (!slot) {
      return null
    }
    return {
      x: slot.position.x,
      y: slot.position.y,
      z: slot.position.z,
      memorialId: slot.memorialId,
      lit: slot.lit,
    }
  }

  classify(object: THREE.Object3D, instanceId?: number): NicheCandlePick | null {
    if (object.userData.kind === 'niche-candle' && typeof instanceId === 'number') {
      const slot = this.slots[instanceId]
      if (!slot) {
        return null
      }
      return { niche: slot.niche, memorialId: slot.memorialId }
    }
    let current: THREE.Object3D | null = object
    while (current) {
      if (current.userData.kind === 'niche-candle' && typeof current.userData.niche === 'number') {
        const memorialId = current.userData.memorialId
        return {
          niche: current.userData.niche,
          memorialId: typeof memorialId === 'number' ? memorialId : null,
        }
      }
      current = current.parent
    }
    return null
  }

  light(niche: number): void {
    const slot = this.slots.find((entry) => entry.niche === niche)
    if (!slot || slot.lit) {
      return
    }
    slot.lit = true
    this.writeSlotMatrices()
  }

  update(camera: THREE.Camera): void {
    const lit = this.slots.filter((slot) => slot.lit)
    lit.sort((left, right) => camera.position.distanceToSquared(left.position) - camera.position.distanceToSquared(right.position))
    for (let index = 0; index < this.lights.length; index += 1) {
      const light = this.lights[index]
      const slot = lit[index]
      if (!light) {
        continue
      }
      if (!slot) {
        light.visible = false
        light.intensity = 0
        continue
      }
      light.visible = true
      light.intensity = 1.45
      light.position.set(slot.position.x, slot.position.y + 0.32 * CANDLE_SCALE, slot.position.z)
    }
  }

  dispose(): void {
    this.loadToken += 1
    this.clearMeshes()
    this.disposeParts(this.unlitParts)
    this.disposeParts(this.litParts)
    this.unlitParts = []
    this.litParts = []
    this.glowTexture?.dispose()
    this.glowMaterial?.dispose()
    this.hitGeometry?.dispose()
    this.hitMaterial?.dispose()
    this.glowTexture = null
    this.glowMaterial = null
    this.hitGeometry = null
    this.hitMaterial = null
    this.root.removeFromParent()
  }

  private async load(token: number): Promise<void> {
    const [unlit, lit] = await Promise.all([
      loader.loadAsync('/models/hall/candle.glb').then((gltf) => gltf.scene),
      loader.loadAsync('/models/hall/candle_lit.glb').then((gltf) => gltf.scene).catch(() => null),
    ])
    if (token !== this.loadToken) {
      return
    }
    this.unlitParts = extractParts(unlit, false)
    this.litParts = extractParts(lit ?? unlit, true)
    this.glowTexture = createRadialTexture()
    const spriteMaterial = createGlowMaterial(this.glowTexture, 0xffb15a, 0.92)
    this.glowMaterial = new THREE.MeshBasicMaterial({
      map: this.glowTexture,
      color: 0xffb15a,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      side: THREE.DoubleSide,
    })
    spriteMaterial.dispose()
    this.hitGeometry = new THREE.BoxGeometry(0.16, 0.28, 0.16)
    this.hitMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    this.ready = true
    this.rebuild()
  }

  private rebuild(): void {
    const layout = this.layout
    if (!layout || this.unlitParts.length === 0 || !this.hitGeometry || !this.hitMaterial || !this.glowMaterial) {
      return
    }
    const previous = new Map(this.slots.map((slot) => [slot.niche, slot.lit]))
    this.clearMeshes()
    const byNiche = new Map<number, WallItem>()
    for (const item of this.items) {
      byNiche.set(item.niche, item)
    }
    this.slots = []
    for (const anchor of layout.anchors) {
      const item = byNiche.get(anchor.index) ?? null
      if (!item && anchor.scale < LARGE_FRAME_SCALE) {
        continue
      }
      const already = previous.get(anchor.index) === true
      const counted = (item?.candles ?? 0) > 0 || item?.eternal === true
      this.slots.push({
        niche: anchor.index,
        memorialId: item?.id ?? null,
        position: candlePosition(anchor),
        lit: already || counted,
      })
    }
    const count = Math.max(this.slots.length, 1)
    this.unlitMeshes = this.makeMeshes(this.unlitParts, count, 'unlit')
    this.litMeshes = this.makeMeshes(this.litParts, count, 'lit')
    this.glowMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.glowMaterial, count)
    this.glowMesh.frustumCulled = false
    this.glowMesh.raycast = () => {}
    this.glowMesh.name = 'candle-glow'
    this.glowMesh.count = this.slots.length
    this.root.add(this.glowMesh)
    this.hitMesh = new THREE.InstancedMesh(this.hitGeometry, this.hitMaterial, count)
    this.hitMesh.frustumCulled = false
    this.hitMesh.userData = { kind: 'niche-candle' }
    this.hitMesh.name = 'candle-hit'
    this.hitMesh.count = this.slots.length
    this.root.add(this.hitMesh)
    this.writeSlotMatrices()
  }

  private makeMeshes(parts: MeshPart[], count: number, label: string): THREE.InstancedMesh[] {
    const meshes: THREE.InstancedMesh[] = []
    for (const part of parts) {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, count)
      mesh.frustumCulled = false
      mesh.castShadow = false
      mesh.receiveShadow = false
      mesh.userData = { kind: 'niche-candle' }
      mesh.raycast = () => {}
      mesh.name = `candle-${label}`
      mesh.count = this.slots.length
      this.root.add(mesh)
      meshes.push(mesh)
    }
    return meshes
  }

  private writeSlotMatrices(): void {
    for (let index = 0; index < this.slots.length; index += 1) {
      const slot = this.slots[index]
      if (!slot) {
        continue
      }
      this.dummy.position.copy(slot.position)
      this.dummy.quaternion.identity()
      this.dummy.scale.setScalar(CANDLE_SCALE)
      this.dummy.updateMatrix()
      const shown = this.dummy.matrix
      for (const mesh of this.unlitMeshes) {
        mesh.setMatrixAt(index, slot.lit ? HIDDEN : shown)
      }
      for (const mesh of this.litMeshes) {
        mesh.setMatrixAt(index, slot.lit ? shown : HIDDEN)
      }
      this.dummy.position.y += 0.12
      this.dummy.scale.setScalar(1)
      this.dummy.updateMatrix()
      this.hitMesh?.setMatrixAt(index, this.dummy.matrix)
    }
    for (const mesh of [...this.unlitMeshes, ...this.litMeshes]) {
      mesh.instanceMatrix.needsUpdate = true
    }
    if (this.hitMesh) {
      this.hitMesh.instanceMatrix.needsUpdate = true
    }
    this.writeGlowMatrices()
  }

  private writeGlowMatrices(): void {
    if (!this.glowMesh) {
      return
    }
    for (let index = 0; index < this.slots.length; index += 1) {
      const slot = this.slots[index]
      if (!slot || !slot.lit) {
        this.glowMesh.setMatrixAt(index, HIDDEN)
        continue
      }
      this.glowDummy.position.set(slot.position.x, slot.position.y + 0.28 * CANDLE_SCALE, slot.position.z)
      this.glowDummy.quaternion.identity()
      this.glowDummy.scale.setScalar(this.glowScale)
      this.glowDummy.updateMatrix()
      this.glowMesh.setMatrixAt(index, this.glowDummy.matrix)
    }
    this.glowMesh.instanceMatrix.needsUpdate = true
  }

  /** 光晕朝向镜头，避免侧看时缩成一条线。 */
  faceGlow(camera: THREE.Camera): void {
    if (!this.glowMesh) {
      return
    }
    for (let index = 0; index < this.slots.length; index += 1) {
      const slot = this.slots[index]
      if (!slot || !slot.lit) {
        continue
      }
      this.glowDummy.position.set(slot.position.x, slot.position.y + 0.28 * CANDLE_SCALE, slot.position.z)
      this.glowDummy.quaternion.copy(camera.quaternion)
      this.glowDummy.scale.setScalar(this.glowScale)
      this.glowDummy.updateMatrix()
      this.glowMesh.setMatrixAt(index, this.glowDummy.matrix)
    }
    this.glowMesh.instanceMatrix.needsUpdate = true
  }

  private clearMeshes(): void {
    for (const mesh of [...this.unlitMeshes, ...this.litMeshes]) {
      mesh.removeFromParent()
    }
    this.unlitMeshes = []
    this.litMeshes = []
    if (this.glowMesh) {
      this.glowMesh.geometry.dispose()
      this.glowMesh.removeFromParent()
      this.glowMesh = null
    }
    this.hitMesh?.removeFromParent()
    this.hitMesh = null
    this.slots = []
  }

  private disposeParts(parts: MeshPart[]): void {
    const seen = new Set<THREE.Material>()
    for (const part of parts) {
      part.geometry.dispose()
      const list = Array.isArray(part.material) ? part.material : [part.material]
      for (const material of list) {
        if (seen.has(material)) {
          continue
        }
        seen.add(material)
        material.dispose()
      }
    }
  }
}

function extractParts(root: THREE.Object3D, lit: boolean): MeshPart[] {
  root.updateMatrixWorld(true)
  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const parts: MeshPart[] = []
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || !child.geometry) {
      return
    }
    const geometry = child.geometry.clone()
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, child.matrixWorld))
    const source = child.material
    const material = Array.isArray(source) ? source.map((entry) => entry.clone()) : source.clone()
    if (lit) {
      boostFlameMaterial(material)
    }
    parts.push({ geometry, material })
  })
  return parts
}

function boostFlameMaterial(material: THREE.Material | THREE.Material[]): void {
  const list = Array.isArray(material) ? material : [material]
  for (const entry of list) {
    if (!(entry instanceof THREE.MeshStandardMaterial)) {
      continue
    }
    if (entry.name === 'CandleFlame') {
      entry.emissive.set(0xff9a32)
      entry.emissiveIntensity = 4.2
    } else if (entry.name === 'CandleFlameTip') {
      entry.emissive.set(0xfff6b0)
      entry.emissiveIntensity = 6
    }
  }
}

/**
 * 贴在这只相框的名牌右侧、仍落在这张卡的白边上。
 * 不往外偏到旁边那只相框下面。
 */
function candlePosition(anchor: NicheAnchor): THREE.Vector3 {
  const side = new THREE.Vector3(1, 0, 0).applyQuaternion(anchor.quaternion)
  const front = new THREE.Vector3(0, 0, -1).applyQuaternion(anchor.quaternion)
  const position = anchor.position.clone()
  position.addScaledVector(side, 0.09 * anchor.scale)
  position.addScaledVector(front, 0.055 * anchor.scale)
  position.y += 0.055 * anchor.scale
  return position
}
