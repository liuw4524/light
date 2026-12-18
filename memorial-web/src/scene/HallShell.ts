import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createGlowMaterial, createGlowSprite, createRadialTexture } from './glowSprite.ts'
import { ringPoint, segmentAngle, WINDOW_SEGMENTS, type HallLayout } from './nicheLayout.ts'

const loader = new GLTFLoader()

const FLOOR_MATERIALS = new Set([
  'FloorWoodA',
  'FloorWoodB',
  'FloorWoodC',
  'FloorWoodSeam',
  'PlazaBlue',
  'PlazaRim',
])

/**
 * 一楼露天环形大厅。主体直接加载 hall_floor1，不再用墙段拼房间。
 * 模型没载入时留一块夜间地面，避免退回白天室内。
 */
export class HallShell {
  readonly object = new THREE.Group()
  private floorMeshes: THREE.Mesh[] = []
  private geometries: THREE.BufferGeometry[] = []
  private materials: THREE.Material[] = []
  private textures: THREE.Texture[] = []
  private token = 0
  private ready = false

  constructor(layout: HallLayout) {
    void layout
    this.object.name = 'hall-shell'
    this.buildPlaceholder()
    void this.loadShell()
  }

  get floors(): readonly THREE.Mesh[] {
    return this.floorMeshes
  }

  rebuild(layout: HallLayout): void {
    void layout
    if (this.ready) {
      return
    }
    void this.loadShell()
  }

  dispose(): void {
    this.token += 1
    this.disposeContents()
    this.object.removeFromParent()
  }

  private async loadShell(): Promise<void> {
    const token = ++this.token
    try {
      const gltf = await loader.loadAsync('/models/hall/hall_floor1.glb')
      if (token !== this.token) {
        return
      }
      this.disposeContents()
      this.adopt(gltf.scene)
      this.addWindowHalos()
      this.ready = true
    } catch (error) {
      console.warn('大厅外壳没有载入，先留下夜间地面。', error)
      if (token !== this.token) {
        return
      }
      this.disposeContents()
      this.buildFallback()
      this.ready = true
    }
  }

  private adopt(root: THREE.Object3D): void {
    root.name = 'hall-floor1'
    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) {
        return
      }
      const materials = Array.isArray(child.material) ? child.material : [child.material]
      let walkable = false
      for (const material of materials) {
        if (material.name && FLOOR_MATERIALS.has(material.name)) {
          walkable = true
        }
        tuneShellMaterial(material)
        if (!this.materials.includes(material)) {
          this.materials.push(material)
        }
      }
      if (child.geometry && !this.geometries.includes(child.geometry)) {
        this.geometries.push(child.geometry)
      }
      child.castShadow = !walkable
      child.receiveShadow = true
      child.userData = { kind: walkable ? 'floor' : 'scenery' }
      if (walkable) {
        this.floorMeshes.push(child)
      }
    })
    this.object.add(root)
  }

  private addWindowHalos(): void {
    const texture = createRadialTexture()
    this.textures.push(texture)
    const material = createGlowMaterial(texture, 0xffc48a, 0.22)
    this.materials.push(material)
    for (const index of WINDOW_SEGMENTS) {
      const point = ringPoint(index, 10.55, 0)
      const halo = createGlowSprite(material, 2.2)
      halo.position.set(point.x, 1.85, point.z)
      halo.name = 'window-halo'
      this.object.add(halo)
    }
  }

  private buildPlaceholder(): void {
    const ground = new THREE.Mesh(
      this.geo(new THREE.CircleGeometry(16.5, 40)),
      this.mat(new THREE.MeshStandardMaterial({ color: 0x2c241c, roughness: 1 })),
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.02
    ground.userData = { kind: 'floor' }
    ground.name = 'night-placeholder'
    this.object.add(ground)
    this.floorMeshes.push(ground)
  }

  private buildFallback(): void {
    this.buildPlaceholder()
    const plaza = new THREE.Mesh(
      this.geo(new THREE.CircleGeometry(5, 40)),
      this.mat(new THREE.MeshStandardMaterial({
        color: 0x6169a2,
        emissive: 0x24315f,
        emissiveIntensity: 0.5,
        roughness: 0.84,
      })),
    )
    plaza.rotation.x = -Math.PI / 2
    plaza.position.y = 0.01
    plaza.userData = { kind: 'floor' }
    plaza.name = 'fallback-plaza'
    this.object.add(plaza)
    this.floorMeshes.push(plaza)

    const wallMat = this.mat(new THREE.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.88 }))
    const openings = new Set([0, 5, 7, 12, 15])
    for (let index = 0; index < 20; index += 1) {
      if (openings.has(index)) {
        continue
      }
      const point = ringPoint(index, 11, 0)
      const angle = segmentAngle(index)
      const wall = new THREE.Mesh(this.geo(new THREE.BoxGeometry(3.2, 3.8, 0.42)), wallMat)
      wall.position.set(point.x, 1.9, point.z)
      wall.rotation.y = Math.atan2(Math.cos(angle), -Math.sin(angle))
      wall.userData = { kind: 'scenery' }
      wall.castShadow = true
      wall.receiveShadow = true
      this.object.add(wall)
    }
  }

  private disposeContents(): void {
    this.object.clear()
    for (const geometry of this.geometries) {
      geometry.dispose()
    }
    for (const material of this.materials) {
      material.dispose()
    }
    for (const texture of this.textures) {
      texture.dispose()
    }
    this.geometries = []
    this.materials = []
    this.textures = []
    this.floorMeshes = []
  }

  private geo<T extends THREE.BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry)
    return geometry
  }

  private mat<T extends THREE.Material>(material: T): T {
    this.materials.push(material)
    return material
  }
}

function tuneShellMaterial(material: THREE.Material): void {
  if (!(material instanceof THREE.MeshStandardMaterial)) {
    return
  }
  material.roughness = Math.max(material.roughness, 0.45)
  if (material.name === 'WindowGlow') {
    material.color.set(0xfff0c8)
    material.emissive.set(0xffd7a0)
      material.emissiveIntensity = 1.65
    material.roughness = 0.28
  } else if (material.name === 'PlazaRim') {
    material.emissive.set(0xfff6e4)
    material.emissiveIntensity = 0.42
  } else if (material.name === 'PlazaBlue') {
    material.color.set(0x4d5ea8)
    material.emissive.set(0x31408a)
    material.emissiveIntensity = 0.72
    material.roughness = 0.8
  } else if (material.name === 'CorridorSign') {
    material.emissive.set(0x6a645c)
    material.emissiveIntensity = 0.35
  }
}
