import * as THREE from 'three'
import { createGlowMaterial, createGlowSprite, createRadialTexture } from './glowSprite.ts'
import { ringPoint, segmentAngle, WINDOW_SEGMENTS, type HallLayout } from './nicheLayout.ts'

const OPENINGS = new Set([0, 5, 7, 12, 15])
const SEGMENT_COUNT = 20

/**
 * 二楼室内「温暖炉边」：木色墙、地板和天花，窗洞外仍是夜间星空。
 * 尺寸跟着一楼环形大厅走，行走范围保持不变。
 */
export class HearthShell {
  readonly object = new THREE.Group()
  private geometries: THREE.BufferGeometry[] = []
  private materials: THREE.Material[] = []
  private textures: THREE.Texture[] = []
  private fire: THREE.Mesh | null = null

  constructor(layout: HallLayout) {
    this.object.name = 'hearth-shell'
    this.build(layout)
  }

  rebuild(layout: HallLayout): void {
    this.disposeContents()
    this.build(layout)
  }

  update(time: number): void {
    if (!this.fire) {
      return
    }
    const pulse = 0.86 + Math.sin(time * 7.2) * 0.08
    this.fire.scale.set(1, pulse, 1)
  }

  dispose(): void {
    this.disposeContents()
    this.object.removeFromParent()
  }

  private build(layout: HallLayout): void {
    void layout
    const wood = this.mat(new THREE.MeshStandardMaterial({
      color: 0x8a5a34,
      roughness: 0.78,
      metalness: 0.04,
    }))
    const woodDark = this.mat(new THREE.MeshStandardMaterial({
      color: 0x5c3a22,
      roughness: 0.82,
    }))
    const floorMat = this.mat(new THREE.MeshStandardMaterial({
      color: 0x7a4e2c,
      roughness: 0.7,
    }))
    const plaster = this.mat(new THREE.MeshStandardMaterial({
      color: 0xc4a07a,
      roughness: 0.9,
    }))
    const stone = this.mat(new THREE.MeshStandardMaterial({
      color: 0x6d6258,
      roughness: 0.88,
    }))

    const floor = new THREE.Mesh(this.geo(new THREE.CircleGeometry(10.55, 48)), floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.position.y = 0.01
    floor.receiveShadow = true
    floor.userData = { kind: 'floor' }
    floor.name = 'hearth-floor'
    this.object.add(floor)

    for (const index of OPENINGS) {
      const along = index === 0 ? 13.4 : 13.6
      const corridor = new THREE.Mesh(this.geo(new THREE.BoxGeometry(2.5, 0.08, 5.2)), floorMat)
      const point = ringPoint(index, along, 0)
      corridor.position.set(point.x, 0.01, point.z)
      corridor.rotation.y = segmentAngle(index)
      corridor.receiveShadow = true
      corridor.userData = { kind: 'floor' }
      this.object.add(corridor)
    }

    const ceiling = new THREE.Mesh(this.geo(new THREE.CircleGeometry(11.4, 40)), woodDark)
    ceiling.rotation.x = Math.PI / 2
    ceiling.position.y = 4.15
    ceiling.userData = { kind: 'scenery' }
    ceiling.name = 'hearth-ceiling'
    this.object.add(ceiling)

    for (let beam = 0; beam < 8; beam += 1) {
      const plank = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.22, 0.16, 20.4)), wood)
      plank.position.y = 4.02
      plank.rotation.y = (beam / 8) * Math.PI
      plank.userData = { kind: 'scenery' }
      this.object.add(plank)
    }

    for (let index = 0; index < SEGMENT_COUNT; index += 1) {
      if (OPENINGS.has(index)) {
        this.addCorridorWalls(index, wood, woodDark)
        continue
      }
      if (WINDOW_SEGMENTS.includes(index)) {
        this.addWindowWall(index, wood, plaster)
        continue
      }
      this.addSolidWall(index, wood, woodDark)
    }

    this.addFireplace(stone, woodDark)
    this.addHearthLights()
  }

  private addSolidWall(index: number, wood: THREE.Material, trim: THREE.Material): void {
    const point = ringPoint(index, 11.58, 0)
    const yaw = Math.atan2(Math.cos(segmentAngle(index)), -Math.sin(segmentAngle(index)))
    const wall = new THREE.Mesh(this.geo(new THREE.BoxGeometry(3.35, 4.05, 0.38)), wood)
    wall.position.set(point.x, 2.02, point.z)
    wall.rotation.y = yaw
    wall.castShadow = true
    wall.receiveShadow = true
    wall.userData = { kind: 'scenery' }
    this.object.add(wall)

    const rail = new THREE.Mesh(this.geo(new THREE.BoxGeometry(3.4, 0.12, 0.46)), trim)
    rail.position.set(point.x, 1.05, point.z)
    rail.rotation.y = yaw
    rail.userData = { kind: 'scenery' }
    this.object.add(rail)
  }

  private addWindowWall(index: number, wood: THREE.Material, plaster: THREE.Material): void {
    const point = ringPoint(index, 11.58, 0)
    const yaw = Math.atan2(Math.cos(segmentAngle(index)), -Math.sin(segmentAngle(index)))
    const sill = new THREE.Mesh(this.geo(new THREE.BoxGeometry(3.35, 1.15, 0.38)), wood)
    sill.position.set(point.x, 0.58, point.z)
    sill.rotation.y = yaw
    sill.userData = { kind: 'scenery' }
    this.object.add(sill)

    const lintel = new THREE.Mesh(this.geo(new THREE.BoxGeometry(3.35, 0.85, 0.38)), wood)
    lintel.position.set(point.x, 3.62, point.z)
    lintel.rotation.y = yaw
    lintel.userData = { kind: 'scenery' }
    this.object.add(lintel)

    for (const side of [-1.28, 1.28]) {
      const jambPoint = ringPoint(index, 11.58, side)
      const jamb = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.72, 2.2, 0.38)), wood)
      jamb.position.set(jambPoint.x, 2.25, jambPoint.z)
      jamb.rotation.y = yaw
      jamb.userData = { kind: 'scenery' }
      this.object.add(jamb)
    }

    const pane = new THREE.Mesh(
      this.geo(new THREE.PlaneGeometry(1.7, 2.05)),
      this.mat(new THREE.MeshBasicMaterial({
        color: 0x8ea0e8,
        transparent: true,
        opacity: 0.06,
        depthWrite: false,
        side: THREE.DoubleSide,
      })),
    )
    const inward = ringPoint(index, 11.38, 0)
    pane.position.set(inward.x, 2.22, inward.z)
    pane.lookAt(0, 2.22, 0)
    pane.userData = { kind: 'scenery' }
    pane.name = 'hearth-window'
    this.object.add(pane)

    const texture = this.textures[0] ?? createRadialTexture()
    if (!this.textures.includes(texture)) {
      this.textures.push(texture)
    }
    const glow = createGlowMaterial(texture, 0x9eb0ff, 0.16)
    this.materials.push(glow)
    const halo = createGlowSprite(glow, 1.8)
    halo.position.set(inward.x, 2.22, inward.z)
    halo.name = 'window-star-glow'
    this.object.add(halo)

    void plaster
  }

  private addCorridorWalls(index: number, wood: THREE.Material, trim: THREE.Material): void {
    const start = 11.2
    const end = index === 0 ? 15.1 : 15.7
    const mid = (start + end) / 2
    const length = end - start
    for (const side of [-1.72, 1.72]) {
      const point = ringPoint(index, mid, side)
      const wall = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.28, 3.6, length)), wood)
      wall.position.set(point.x, 1.8, point.z)
      wall.rotation.y = segmentAngle(index)
      wall.userData = { kind: 'scenery' }
      this.object.add(wall)
    }
    const cap = ringPoint(index, end + 0.12, 0)
    const back = new THREE.Mesh(this.geo(new THREE.BoxGeometry(3.6, 3.6, 0.28)), trim)
    back.position.set(cap.x, 1.8, cap.z)
    back.rotation.y = Math.atan2(Math.cos(segmentAngle(index)), -Math.sin(segmentAngle(index)))
    back.userData = { kind: 'scenery' }
    this.object.add(back)
  }

  private addFireplace(stone: THREE.Material, wood: THREE.Material): void {
    const hearth = new THREE.Group()
    hearth.name = 'hearth-fireplace'
    const base = new THREE.Mesh(this.geo(new THREE.BoxGeometry(2.4, 0.28, 1.5)), stone)
    base.position.set(0, 0.14, -0.15)
    base.userData = { kind: 'inert' }
    const body = new THREE.Mesh(this.geo(new THREE.BoxGeometry(2.1, 1.7, 1.15)), stone)
    body.position.set(0, 1.05, -0.2)
    body.castShadow = true
    body.userData = { kind: 'inert' }
    const mantel = new THREE.Mesh(this.geo(new THREE.BoxGeometry(2.5, 0.16, 1.35)), wood)
    mantel.position.set(0, 1.95, -0.15)
    mantel.userData = { kind: 'inert' }
    const opening = new THREE.Mesh(
      this.geo(new THREE.BoxGeometry(1.15, 0.85, 0.2)),
      this.mat(new THREE.MeshStandardMaterial({ color: 0x1a100c, roughness: 1 })),
    )
    opening.position.set(0, 0.78, 0.42)
    opening.userData = { kind: 'inert' }
    const flame = new THREE.Mesh(
      this.geo(new THREE.ConeGeometry(0.28, 0.7, 8)),
      this.mat(new THREE.MeshStandardMaterial({
        color: 0xffb15a,
        emissive: 0xff8a2a,
        emissiveIntensity: 2.8,
        roughness: 0.4,
      })),
    )
    flame.position.set(0, 0.85, 0.38)
    flame.userData = { kind: 'inert' }
    this.fire = flame
    hearth.add(base, body, mantel, opening, flame)
    hearth.traverse((child) => {
      if (child.userData.kind === undefined) {
        child.userData = { kind: 'inert' }
      }
    })
    this.object.add(hearth)

    const texture = createRadialTexture()
    this.textures.push(texture)
    const glow = createGlowMaterial(texture, 0xff9a3c, 0.55)
    this.materials.push(glow)
    const sprite = createGlowSprite(glow, 2.4)
    sprite.position.set(0, 1.05, 0.55)
    this.object.add(sprite)
  }

  private addHearthLights(): void {
    const hemisphere = new THREE.HemisphereLight(0xffe0b8, 0x3a2418, 0.72)
    this.object.add(hemisphere)
    const fire = new THREE.PointLight(0xff9a48, 4.2, 9, 2)
    fire.position.set(0, 1.2, 0.4)
    this.object.add(fire)
    const fill = new THREE.PointLight(0xffd2a0, 1.6, 16, 2)
    fill.position.set(0, 3.2, 0)
    this.object.add(fill)
    for (const index of [1, 3, 10, 14, 16, 18]) {
      const point = ringPoint(index, 9.2, 0)
      const wallLight = new THREE.PointLight(0xffc48a, 1.5, 5.5, 2)
      wallLight.position.set(point.x, 1.9, point.z)
      this.object.add(wallLight)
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
    this.fire = null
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
