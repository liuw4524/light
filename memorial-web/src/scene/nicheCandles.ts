import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { WallItem } from '../api/types.ts'
import { createGlowMaterial, createGlowSprite, createRadialTexture } from './glowSprite.ts'
import type { HallLayout, NicheAnchor } from './nicheLayout.ts'

const LARGE_FRAME_SCALE = 2.2
const CANDLE_SCALE = 0.72

const loader = new GLTFLoader()

export interface NicheCandlePick {
  niche: number
  memorialId: number | null
}

interface CandleRig {
  niche: number
  memorialId: number | null
  position: THREE.Vector3
  unlit: THREE.Object3D
  lit: THREE.Object3D
  litState: boolean
}

/**
 * 每只看得见的大壁龛旁放一支蜡烛。
 * 有纪念的记到那一只；空位只亮火，不记到别的纪念。
 */
export class NicheCandles {
  readonly root = new THREE.Group()
  private layout: HallLayout | null = null
  private items: WallItem[] = []
  private rigs = new Map<number, CandleRig>()
  private unlitTemplate: THREE.Object3D | null = null
  private litTemplate: THREE.Object3D | null = null
  private glowTexture: THREE.Texture | null = null
  private haloMaterial: THREE.SpriteMaterial | null = null
  private hitGeometry: THREE.BoxGeometry | null = null
  private hitMaterial: THREE.MeshBasicMaterial | null = null
  private loadToken = 0
  private ready = false

  constructor() {
    this.root.name = 'niche-candles'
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
    const rig = this.rigs.get(niche)
    if (!rig) {
      return null
    }
    return {
      x: rig.position.x,
      y: rig.position.y,
      z: rig.position.z,
      memorialId: rig.memorialId,
      lit: rig.litState,
    }
  }

  classify(object: THREE.Object3D): NicheCandlePick | null {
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
    const rig = this.rigs.get(niche)
    if (!rig) {
      return
    }
    rig.litState = true
    rig.unlit.visible = false
    rig.lit.visible = true
  }

  dispose(): void {
    this.loadToken += 1
    this.clearRigs()
    this.glowTexture?.dispose()
    this.haloMaterial?.dispose()
    this.hitGeometry?.dispose()
    this.hitMaterial?.dispose()
    this.glowTexture = null
    this.haloMaterial = null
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
    this.unlitTemplate = unlit
    this.litTemplate = lit
    this.glowTexture = createRadialTexture()
    this.haloMaterial = createGlowMaterial(this.glowTexture, 0xffb15a, 0.95)
    this.hitGeometry = new THREE.BoxGeometry(0.42, 0.72, 0.42)
    this.hitMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    this.ready = true
    this.rebuild()
  }

  private rebuild(): void {
    const layout = this.layout
    const unlitTemplate = this.unlitTemplate
    if (!layout || !unlitTemplate || !this.hitGeometry || !this.hitMaterial || !this.haloMaterial) {
      return
    }
    this.clearRigs()
    const byNiche = new Map<number, WallItem>()
    for (const item of this.items) {
      byNiche.set(item.niche, item)
    }
    for (const anchor of layout.anchors) {
      const item = byNiche.get(anchor.index) ?? null
      if (!item && anchor.scale < LARGE_FRAME_SCALE) {
        continue
      }
      this.addCandle(anchor, item?.id ?? null, unlitTemplate)
    }
  }

  private addCandle(anchor: NicheAnchor, memorialId: number | null, unlitTemplate: THREE.Object3D): void {
    const position = candlePosition(anchor)
    const rig = new THREE.Group()
    rig.name = `niche-candle-${anchor.index}`
    rig.position.copy(position)
    rig.scale.setScalar(CANDLE_SCALE)
    tag(rig, anchor.index, memorialId)

    const unlit = unlitTemplate.clone(true)
    const lit = (this.litTemplate ?? unlitTemplate).clone(true)
    unlit.visible = true
    lit.visible = false
    tag(unlit, anchor.index, memorialId)
    tag(lit, anchor.index, memorialId)
    boostFlame(lit)

    if (this.haloMaterial) {
      const halo = createGlowSprite(this.haloMaterial, 0.42)
      halo.position.y = 0.28
      halo.raycast = () => {}
      lit.add(halo)
    }
    const light = new THREE.PointLight(0xffb15a, 1.6, 0.85, 2)
    light.position.y = 0.32
    lit.add(light)

    const hit = new THREE.Mesh(this.hitGeometry ?? undefined, this.hitMaterial ?? undefined)
    hit.position.y = 0.16
    tag(hit, anchor.index, memorialId)

    rig.add(unlit, lit, hit)
    this.root.add(rig)
    this.rigs.set(anchor.index, {
      niche: anchor.index,
      memorialId,
      position,
      unlit,
      lit,
      litState: false,
    })
  }

  private clearRigs(): void {
    this.rigs.clear()
    this.root.clear()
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

function tag(object: THREE.Object3D, niche: number, memorialId: number | null): void {
  object.userData = {
    kind: 'niche-candle',
    niche,
    memorialId,
  }
  object.traverse((child) => {
    if (child === object) {
      return
    }
    child.userData = {
      kind: 'niche-candle',
      niche,
      memorialId,
    }
  })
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
  })
}
