import * as THREE from 'three'
import { createGlowMaterial, createGlowSprite, createRadialTexture } from './glowSprite.ts'
import type { HallLayout, YardHouse } from './nicheLayout.ts'
import { CJK_FONT } from './silhouette.ts'

const TIMBER = 0x6b4330
const TIMBER_DARK = 0x3a281c
const ROOF = 0x4a3428

/**
 * 一楼纪念大厅：木地板、圆形广场、两侧大窗，北面一串拱门通向里面。
 * 拱门是可走的开口，实墙仍挡住镜头。
 */
export class HallShell {
  readonly object = new THREE.Group()
  private floorMeshes: THREE.Mesh[] = []
  private blockerMeshes: THREE.Object3D[] = []
  private geometries: THREE.BufferGeometry[] = []
  private materials: THREE.Material[] = []
  private textures: THREE.Texture[] = []

  constructor(layout: HallLayout) {
    this.object.name = 'hall-shell'
    this.rebuild(layout)
  }

  get floors(): readonly THREE.Mesh[] {
    return this.floorMeshes
  }

  get blockers(): readonly THREE.Object3D[] {
    return this.blockerMeshes
  }

  rebuild(layout: HallLayout): void {
    this.disposeContents()
    this.build(layout)
  }

  dispose(): void {
    this.disposeContents()
    this.object.removeFromParent()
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
    this.blockerMeshes = []
  }

  private geo<T extends THREE.BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry)
    return geometry
  }

  private mat<T extends THREE.Material>(material: T): T {
    this.materials.push(material)
    return material
  }

  private tex(texture: THREE.Texture): THREE.Texture {
    this.textures.push(texture)
    return texture
  }

  private build(layout: HallLayout): void {
    const glowTexture = this.tex(createRadialTexture())
    const windowGlow = this.mat(createGlowMaterial(glowTexture, 0xffb15c, 0.78))
    const timberDark = this.mat(new THREE.MeshStandardMaterial({
      color: TIMBER_DARK,
      roughness: 0.84,
    }))
    const roof = this.mat(new THREE.MeshStandardMaterial({
      color: ROOF,
      roughness: 0.88,
      emissive: 0x2a1a12,
      emissiveIntensity: 0.35,
      side: THREE.DoubleSide,
    }))
    const windowPane = this.mat(new THREE.MeshStandardMaterial({
      color: 0xffe1b5,
      emissive: 0xffb15a,
      emissiveIntensity: 2.4,
      roughness: 0.28,
    }))
    const wood = this.woodMaterial(2.4, 2.2)
    this.buildGround(layout)
    this.buildHouses(layout, wood, timberDark, roof, windowPane, windowGlow)
    this.buildArches(layout, timberDark, glowTexture)
    this.buildLanterns(layout, glowTexture)
    this.buildCourtTrees(layout)
    this.buildStringLights(layout)
  }

  private buildGround(layout: HallLayout): void {
    const width = layout.bounds.maxX - layout.bounds.minX + 30
    const depth = layout.bounds.maxZ - layout.bounds.minZ + 20
    const centerZ = (layout.bounds.maxZ + layout.bounds.minZ) / 2
    const earth = new THREE.Mesh(
      this.geo(new THREE.PlaneGeometry(width, depth)),
      this.mat(new THREE.MeshStandardMaterial({
        color: 0x3a3228,
        roughness: 1,
      })),
    )
    earth.rotation.x = -Math.PI / 2
    earth.position.set(0, -0.03, centerZ)
    earth.receiveShadow = true
    earth.userData = { kind: 'floor' }
    earth.name = 'night-earth'
    this.object.add(earth)
    this.floorMeshes.push(earth)

    const archZ = layout.walls[0]?.z ?? layout.plaza.z
    const floorWidth = Math.min(width, 28)
    const grassMap = this.tex(createGrassTexture())
    grassMap.wrapS = THREE.RepeatWrapping
    grassMap.wrapT = THREE.RepeatWrapping
    grassMap.repeat.set(8, 8)
    const grassDepth = Math.max(8, layout.bounds.maxZ - archZ + 8)
    const grass = new THREE.Mesh(
      this.geo(new THREE.PlaneGeometry(floorWidth, grassDepth)),
      this.mat(new THREE.MeshStandardMaterial({
        map: grassMap,
        color: 0x3f7a46,
        roughness: 0.92,
      })),
    )
    grass.rotation.x = -Math.PI / 2
    grass.position.set(0, 0.012, (layout.bounds.maxZ + archZ) / 2 + 2)
    grass.receiveShadow = true
    grass.userData = { kind: 'floor' }
    grass.name = 'court-grass'
    this.object.add(grass)
    this.floorMeshes.push(grass)

    const pavingMap = this.tex(createWoodFloorTexture())
    pavingMap.wrapS = THREE.RepeatWrapping
    pavingMap.wrapT = THREE.RepeatWrapping
    const woodDepth = Math.max(12, archZ - layout.bounds.minZ)
    pavingMap.repeat.set(floorWidth / 2.4, woodDepth / 2.4)
    const paving = new THREE.Mesh(
      this.geo(new THREE.PlaneGeometry(floorWidth, woodDepth)),
      this.mat(new THREE.MeshStandardMaterial({
        map: pavingMap,
        color: 0xc49262,
        roughness: 0.72,
        emissive: 0x5a3418,
        emissiveIntensity: 0.18,
      })),
    )
    paving.rotation.x = -Math.PI / 2
    paving.position.set(0, 0.014, archZ - woodDepth / 2)
    paving.receiveShadow = true
    paving.userData = { kind: 'floor' }
    paving.name = 'hall-floor'
    this.object.add(paving)
    this.floorMeshes.push(paving)

    const path = new THREE.Mesh(
      this.geo(new THREE.RingGeometry(layout.plaza.radius - 0.85, layout.plaza.radius + 0.55, 48)),
      this.mat(new THREE.MeshStandardMaterial({
        color: 0xb7a48c,
        roughness: 0.78,
        emissive: 0x4a3a2c,
        emissiveIntensity: 0.12,
      })),
    )
    path.rotation.x = -Math.PI / 2
    path.position.set(layout.plaza.x, 0.03, layout.plaza.z)
    path.receiveShadow = true
    path.userData = { kind: 'floor' }
    path.name = 'stone-path'
    this.object.add(path)
    this.floorMeshes.push(path)

    this.buildFountain(layout.plaza.x + 2.5, layout.plaza.z + 2.4)

    const northHouses = layout.houses.filter((house) => Math.abs(house.courtYaw) < 0.2)
    if (northHouses.length > 0) {
      const backZ = Math.min(...northHouses.map((house) => house.z - house.halfZ)) - 4.2
      const backYard = new THREE.Mesh(
        this.geo(new THREE.CircleGeometry(18, 40)),
        this.mat(new THREE.MeshStandardMaterial({
          color: 0x6a5e52,
          roughness: 0.86,
          emissive: 0x2c2218,
          emissiveIntensity: 0.22,
        })),
      )
      backYard.rotation.x = -Math.PI / 2
      backYard.position.set(0, 0.016, backZ)
      backYard.receiveShadow = true
      backYard.userData = { kind: 'floor' }
      backYard.name = 'back-yard'
      this.object.add(backYard)
      this.floorMeshes.push(backYard)
    }
  }

  private buildHouses(
    layout: HallLayout,
    wood: THREE.Material,
    timberDark: THREE.Material,
    roof: THREE.Material,
    windowPane: THREE.Material,
    windowGlow: THREE.SpriteMaterial,
  ): void {
    for (const house of layout.houses) {
      const body = this.addBlocker(
        [house.halfX * 2, layout.wallHeight, house.halfZ * 2],
        [house.x, layout.wallHeight / 2, house.z],
        wood,
      )
      body.castShadow = true
      body.name = 'yard-house'

      const beam = new THREE.Mesh(
        this.geo(new THREE.BoxGeometry(house.halfX * 2 + 0.12, 0.28, house.halfZ * 2 + 0.12)),
        roof,
      )
      beam.position.set(house.x, layout.wallHeight + 0.1, house.z)
      beam.castShadow = true
      beam.userData = { kind: 'scenery' }
      this.object.add(beam)
      this.addHouseWindows(house, windowPane, timberDark, windowGlow)
    }
  }

  private addHouseWindows(
    house: YardHouse,
    pane: THREE.Material,
    frame: THREE.Material,
    glow: THREE.SpriteMaterial,
  ): void {
    if (house.halfX > 1) {
      return
    }
    const yaw = house.courtYaw
    const normalX = Math.sin(yaw)
    const normalZ = Math.cos(yaw)
    const tangentX = Math.cos(yaw)
    const tangentZ = -Math.sin(yaw)
    const length = house.halfZ * 2
    const count = length > 8 ? 3 : 2
    const faceX = house.x + normalX * (house.halfX + 0.05)
    const faceZ = house.z + normalZ * (house.halfX + 0.05)
    for (let index = 0; index < count; index += 1) {
      const along = (index - (count - 1) / 2) * (length / (count + 0.35))
      this.addGlowingWindow(
        [faceX + tangentX * along, 3.55, faceZ + tangentZ * along],
        yaw,
        1.55,
        1.7,
        pane,
        frame,
        glow,
      )
    }
  }

  private buildFountain(x: number, z: number): void {
    const stone = this.mat(new THREE.MeshStandardMaterial({ color: 0xcbbba6, roughness: 0.7 }))
    const water = this.mat(new THREE.MeshStandardMaterial({
      color: 0x6ea4d4,
      roughness: 0.25,
      emissive: 0x245880,
      emissiveIntensity: 0.35,
    }))
    const basin = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(1.15, 1.25, 0.28, 20)), stone)
    basin.position.set(x, 0.16, z)
    const pool = new THREE.Mesh(this.geo(new THREE.CircleGeometry(0.95, 20)), water)
    pool.rotation.x = -Math.PI / 2
    pool.position.set(x, 0.31, z)
    const stem = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.12, 0.16, 0.7, 10)), stone)
    stem.position.set(x, 0.55, z)
    const ball = new THREE.Mesh(this.geo(new THREE.SphereGeometry(0.22, 12, 10)), stone)
    ball.position.set(x, 0.98, z)
    const group = new THREE.Group()
    group.name = 'fountain'
    group.userData = { kind: 'scenery' }
    group.add(basin, pool, stem, ball)
    this.object.add(group)
  }

  private buildCourtTrees(layout: HallLayout): void {
    const trunkMat = this.mat(new THREE.MeshStandardMaterial({ color: 0x6a4630, roughness: 0.8 }))
    const leafMat = this.mat(new THREE.MeshStandardMaterial({
      color: 0x3e8a48,
      roughness: 0.7,
      emissive: 0x1a4a24,
      emissiveIntensity: 0.25,
    }))
    const trunkGeo = this.geo(new THREE.CylinderGeometry(0.12, 0.16, 1.3, 8))
    const leafGeo = this.geo(new THREE.SphereGeometry(0.72, 10, 8))
    const spots = [
      [-7.4, layout.plaza.z + 3.2],
      [7.5, layout.plaza.z + 3.6],
      [-7.2, layout.plaza.z - 1.2],
      [7.3, layout.plaza.z - 0.6],
    ]
    for (const [x, z] of spots) {
      const group = new THREE.Group()
      group.position.set(x, 0, z)
      group.name = 'court-tree'
      group.userData = { kind: 'scenery' }
      const trunk = new THREE.Mesh(trunkGeo, trunkMat)
      trunk.position.y = 0.65
      const crown = new THREE.Mesh(leafGeo, leafMat)
      crown.position.y = 1.7
      crown.scale.set(1.15, 0.85, 1.05)
      group.add(trunk, crown)
      this.object.add(group)
    }
  }

  private buildStringLights(layout: HallLayout): void {
    const bulbGeo = this.geo(new THREE.SphereGeometry(0.06, 6, 6))
    const bulb = this.mat(new THREE.MeshBasicMaterial({ color: 0xffe0a8 }))
    const archZ = layout.walls[0]?.z ?? layout.plaza.z
    for (const side of [-1, 1]) {
      for (let step = 0; step < 14; step += 1) {
        const light = new THREE.Mesh(bulbGeo, bulb)
        light.position.set(side * (layout.hallHalfWidth - 0.35), 4.15, archZ + 0.8 + step * 0.85)
        light.userData = { kind: 'scenery' }
        light.raycast = () => {}
        this.object.add(light)
      }
    }
  }

  private buildArches(layout: HallLayout, timber: THREE.Material, glowTexture: THREE.Texture): void {
    const spring = 2.05
    for (const wall of layout.walls) {
      const arch = new THREE.Mesh(
        this.geo(new THREE.TorusGeometry(layout.doorHalf, 0.16, 8, 28, Math.PI)),
        timber,
      )
      arch.position.set(0, spring, wall.z)
      arch.name = 'hall-arch'
      arch.userData = { kind: 'scenery' }
      this.object.add(arch)

      const header = new THREE.Mesh(
        this.geo(new THREE.BoxGeometry(layout.hallHalfWidth * 2, 0.42, 0.7)),
        timber,
      )
      header.position.set(0, layout.wallHeight + 0.05, wall.z)
      header.userData = { kind: 'scenery' }
      this.object.add(header)

      if (wall.index === 0) {
        const sign = new THREE.Mesh(
          this.geo(new THREE.PlaneGeometry(2.4, 0.42)),
          this.mat(new THREE.MeshBasicMaterial({ map: this.tex(createSignTexture('一楼纪念廊')), transparent: true })),
        )
        sign.position.set(0, spring + layout.doorHalf + 0.38, wall.z + 0.38)
        sign.name = 'hall-sign'
        sign.userData = { kind: 'scenery' }
        this.object.add(sign)
        const glow = createGlowSprite(this.mat(createGlowMaterial(glowTexture, 0xffc27a, 0.45)), 3.2)
        glow.position.set(0, spring + 0.4, wall.z + 0.5)
        this.object.add(glow)
      }
    }
  }

  private buildLanterns(layout: HallLayout, glowTexture: THREE.Texture): void {
    const paper = this.mat(new THREE.MeshStandardMaterial({
      color: 0xffe2b8,
      emissive: 0xff9a3c,
      emissiveIntensity: 1.6,
      roughness: 0.42,
    }))
    const cap = this.mat(new THREE.MeshStandardMaterial({ color: 0x6a3d24, roughness: 0.7 }))
    const glow = this.mat(createGlowMaterial(glowTexture, 0xffb15a, 0.7))
    const bodyGeo = this.geo(new THREE.CylinderGeometry(0.18, 0.24, 0.42, 8))
    const capGeo = this.geo(new THREE.CylinderGeometry(0.08, 0.12, 0.08, 8))
    const spots: Array<[number, number, number]> = []
    for (let index = 0; index < 18; index += 1) {
      const angle = index * 0.9
      const ring = 3.2 + (index % 3) * 2.4
      spots.push([
        Math.sin(angle) * ring,
        6.2 + (index % 5) * 0.7,
        layout.plaza.z + Math.cos(angle) * ring * 0.7,
      ])
    }
    for (let index = 0; index < 16; index += 1) {
      spots.push([
        ((index * 5) % 7) - 3,
        5.8 + (index % 4) * 0.65,
        layout.walls[0] ? layout.walls[0].z - index * 6.2 : -index * 6,
      ])
    }
    for (const [x, y, z] of spots) {
      const group = new THREE.Group()
      group.position.set(x, y, z)
      group.name = 'sky-lantern'
      group.userData = { kind: 'scenery' }
      const body = new THREE.Mesh(bodyGeo, paper)
      const top = new THREE.Mesh(capGeo, cap)
      top.position.y = 0.24
      const halo = createGlowSprite(glow, 2.6)
      group.add(body, top, halo)
      group.raycast = () => {}
      this.object.add(group)
    }
  }

  private addGlowingWindow(
    position: [number, number, number],
    yaw: number,
    width: number,
    height: number,
    paneMaterial: THREE.Material,
    frameMaterial: THREE.Material,
    glowMaterial: THREE.SpriteMaterial,
  ): void {
    const group = new THREE.Group()
    group.position.set(position[0], position[1], position[2])
    group.rotation.y = yaw
    group.name = 'glow-window'
    const frame = new THREE.Mesh(
      this.geo(new THREE.BoxGeometry(width + 0.1, height + 0.1, 0.06)),
      frameMaterial,
    )
    const paneMesh = new THREE.Mesh(this.geo(new THREE.PlaneGeometry(width, height)), paneMaterial)
    paneMesh.position.z = 0.035
    if (height > 1.2) {
      const crown = new THREE.Mesh(
        this.geo(new THREE.CircleGeometry(width / 2, 18, 0, Math.PI)),
        paneMaterial,
      )
      crown.position.set(0, height / 2, 0.035)
      group.add(crown)
    }
    const muntinV = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.035, height, 0.02)), frameMaterial)
    muntinV.position.z = 0.05
    const muntinH = new THREE.Mesh(this.geo(new THREE.BoxGeometry(width, 0.035, 0.02)), frameMaterial)
    muntinH.position.z = 0.05
    const halo = createGlowSprite(glowMaterial, Math.max(width, height) * 2.2)
    halo.position.z = 0.1
    group.add(frame, paneMesh, muntinV, muntinH, halo)
    group.userData = { kind: 'scenery' }
    this.object.add(group)
  }

  private woodMaterial(repeatX: number, repeatY: number): THREE.MeshStandardMaterial {
    const map = this.tex(createWoodTexture())
    map.wrapS = THREE.RepeatWrapping
    map.wrapT = THREE.RepeatWrapping
    map.repeat.set(Math.max(repeatX, 0.4), Math.max(repeatY, 0.4))
    return this.mat(new THREE.MeshStandardMaterial({
      map,
      color: TIMBER,
      roughness: 0.86,
      emissive: 0x3a2216,
      emissiveIntensity: 0.42,
    }))
  }

  private addBlocker(
    size: [number, number, number],
    position: [number, number, number],
    material: THREE.Material,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geo(new THREE.BoxGeometry(...size)), material)
    mesh.position.set(position[0], position[1], position[2])
    mesh.receiveShadow = true
    mesh.castShadow = true
    mesh.userData = { kind: 'scenery' }
    this.object.add(mesh)
    this.blockerMeshes.push(mesh)
    return mesh
  }
}

function createWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  if (!ctx) {
    return texture
  }
  ctx.fillStyle = '#6a4330'
  ctx.fillRect(0, 0, 128, 256)
  const tones = ['#7a4e34', '#5c3824', '#8a5a3a', '#4e301c', '#70462e']
  for (let column = 0; column < 4; column += 1) {
    ctx.fillStyle = tones[column % tones.length] ?? '#6a4330'
    ctx.fillRect(column * 32 + 1, 0, 30, 256)
    ctx.fillStyle = 'rgba(20, 10, 6, 0.28)'
    ctx.fillRect(column * 32 + 30, 0, 2, 256)
  }
  texture.needsUpdate = true
  return texture
}

function createGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  if (!ctx) {
    return texture
  }
  ctx.fillStyle = '#3d7a45'
  ctx.fillRect(0, 0, 128, 128)
  const tones = ['#4e8c52', '#2f6a3c', '#5a9a58', '#356b40']
  for (let index = 0; index < 40; index += 1) {
    ctx.fillStyle = tones[index % tones.length] ?? '#3d7a45'
    ctx.fillRect((index * 17) % 120, (index * 29) % 120, 10, 6)
  }
  texture.needsUpdate = true
  return texture
}

function createWoodFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  if (!ctx) {
    return texture
  }
  ctx.fillStyle = '#c48952'
  ctx.fillRect(0, 0, 128, 256)
  const tones = ['#d09a62', '#b57945', '#c48952', '#a56b38']
  for (let column = 0; column < 4; column += 1) {
    ctx.fillStyle = tones[column % tones.length] ?? '#c48952'
    ctx.fillRect(column * 32 + 1, 0, 30, 256)
    ctx.fillStyle = 'rgba(62, 32, 14, 0.55)'
    ctx.fillRect(column * 32 + 30, 0, 2, 256)
  }
  ctx.strokeStyle = 'rgba(120, 72, 36, 0.28)'
  for (let line = 0; line < 10; line += 1) {
    ctx.beginPath()
    ctx.moveTo((line % 4) * 32 + 8, 0)
    ctx.lineTo((line % 4) * 32 + 14, 256)
    ctx.stroke()
  }
  texture.needsUpdate = true
  return texture
}

function createSignTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 96
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  if (!ctx) {
    return texture
  }
  ctx.fillStyle = '#f3e2c4'
  ctx.fillRect(0, 0, 512, 96)
  ctx.strokeStyle = '#6a4330'
  ctx.lineWidth = 8
  ctx.strokeRect(6, 6, 500, 84)
  ctx.fillStyle = '#3a2416'
  ctx.font = `600 42px ${CJK_FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 256, 50)
  texture.needsUpdate = true
  return texture
}
