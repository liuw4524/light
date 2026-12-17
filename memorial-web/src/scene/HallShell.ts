import * as THREE from 'three'
import { createGlowMaterial, createGlowSprite, createRadialTexture } from './glowSprite.ts'
import type { HallLayout, YardHouse } from './nicheLayout.ts'

const NIGHT_STONE = 0x6a6156
const PLAZA_STONE = 0x8d7b68
const APRON_STONE = 0x9a846c
const TIMBER = 0x6b4330
const TIMBER_DARK = 0x3a281c
const ROOF = 0x4a3428

/**
 * 一楼户外庭院：圆形广场四周是实心木屋，没有门洞，也没有室内走廊。
 * 屋面压得很低，避免站在广场里向侧面看时被屋顶挡住。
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

    const pavingMap = this.tex(createPavingTexture())
    pavingMap.wrapS = THREE.RepeatWrapping
    pavingMap.wrapT = THREE.RepeatWrapping
    pavingMap.repeat.set(width / 4, depth / 4)
    const paving = new THREE.Mesh(
      this.geo(new THREE.PlaneGeometry(Math.min(width, 70), Math.min(depth, 80))),
      this.mat(new THREE.MeshStandardMaterial({
        map: pavingMap,
        color: NIGHT_STONE,
        roughness: 0.9,
      })),
    )
    paving.rotation.x = -Math.PI / 2
    paving.position.set(0, 0.012, layout.plaza.z - 6)
    paving.receiveShadow = true
    paving.userData = { kind: 'floor' }
    paving.name = 'hall-floor'
    this.object.add(paving)
    this.floorMeshes.push(paving)

    const apron = new THREE.Mesh(
      this.geo(new THREE.CircleGeometry(8.6, 48)),
      this.mat(new THREE.MeshStandardMaterial({
        color: APRON_STONE,
        roughness: 0.78,
        emissive: 0x4a3020,
        emissiveIntensity: 0.18,
      })),
    )
    apron.rotation.x = -Math.PI / 2
    apron.position.set(0, 0.02, (layout.plaza.z + layout.spawn.z) / 2 + 0.4)
    apron.receiveShadow = true
    apron.userData = { kind: 'floor' }
    apron.name = 'warm-apron'
    this.object.add(apron)
    this.floorMeshes.push(apron)

    const plaza = new THREE.Mesh(
      this.geo(new THREE.CircleGeometry(layout.plaza.radius, 48)),
      this.mat(new THREE.MeshStandardMaterial({
        color: PLAZA_STONE,
        roughness: 0.74,
        emissive: 0x5a3a22,
        emissiveIntensity: 0.16,
      })),
    )
    plaza.rotation.x = -Math.PI / 2
    plaza.position.set(layout.plaza.x, 0.03, layout.plaza.z)
    plaza.receiveShadow = true
    plaza.userData = { kind: 'floor' }
    plaza.name = 'plaza'
    this.object.add(plaza)
    this.floorMeshes.push(plaza)

    const curb = new THREE.Mesh(
      this.geo(new THREE.TorusGeometry(layout.plaza.radius, 0.07, 8, 48)),
      this.mat(new THREE.MeshStandardMaterial({ color: 0xc4b09a, roughness: 0.68 })),
    )
    curb.rotation.x = Math.PI / 2
    curb.position.set(layout.plaza.x, 0.07, layout.plaza.z)
    curb.raycast = () => {}
    curb.name = 'plaza-curb'
    this.object.add(curb)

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

      const longX = house.halfX >= house.halfZ
      const cap = new THREE.Mesh(
        this.geo(createGableGeometry(
          (longX ? house.halfX : house.halfZ) * 2 + 0.3,
          (longX ? house.halfZ : house.halfX) * 2 + 0.35,
          0.32,
        )),
        roof,
      )
      if (!longX) {
        cap.rotation.y = Math.PI / 2
      }
      cap.position.set(house.x, layout.wallHeight - 0.02, house.z)
      cap.castShadow = true
      this.object.add(cap)
      this.addHouseWindows(house, windowPane, timberDark, windowGlow, layout.plaza)
    }
  }

  private addHouseWindows(
    house: YardHouse,
    pane: THREE.Material,
    frame: THREE.Material,
    glow: THREE.SpriteMaterial,
    plaza: HallLayout['plaza'],
  ): void {
    const near = Math.hypot(house.x - plaza.x, house.z - plaza.z) < 28 || Math.abs(house.courtYaw) < 0.2
    const yaw = house.courtYaw
    const normalX = Math.sin(yaw)
    const normalZ = Math.cos(yaw)
    const tangentX = Math.cos(yaw)
    const tangentZ = -Math.sin(yaw)
    const depth = Math.abs(normalZ) > 0.5 ? house.halfZ : house.halfX
    const length = Math.abs(normalZ) > 0.5 ? house.halfX * 2 : house.halfZ * 2
    const faceX = house.x + normalX * (depth + 0.04)
    const faceZ = house.z + normalZ * (depth + 0.04)
    for (const side of [-1, 1]) {
      const along = side * (length / 2 - 0.55)
      const x = faceX + tangentX * along
      const z = faceZ + tangentZ * along
      if (near) {
        this.addGlowingWindow([x, 2.15, z], yaw, 0.58, 0.78, pane, frame, glow)
      } else {
        const simple = new THREE.Mesh(
          this.geo(new THREE.PlaneGeometry(0.5, 0.66)),
          pane,
        )
        simple.position.set(x, 2.15, z)
        simple.rotation.y = yaw
        simple.userData = { kind: 'scenery' }
        this.object.add(simple)
      }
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

function createGableGeometry(width: number, depth: number, rise: number): THREE.BufferGeometry {
  const hw = width / 2
  const hd = depth / 2
  const positions = [
    -hw, 0, -hd, -hw, 0, hd, 0, rise, hd,
    -hw, 0, -hd, 0, rise, hd, 0, rise, -hd,
    hw, 0, hd, hw, 0, -hd, 0, rise, -hd,
    hw, 0, hd, 0, rise, -hd, 0, rise, hd,
    -hw, 0, hd, hw, 0, hd, 0, rise, hd,
    hw, 0, -hd, -hw, 0, -hd, 0, rise, -hd,
  ]
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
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

function createPavingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  if (!ctx) {
    return texture
  }
  ctx.fillStyle = '#6a6158'
  ctx.fillRect(0, 0, 256, 256)
  const tones = ['#7a7268', '#5c564c', '#867c70', '#6e675e']
  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      const offset = (row % 2) * 16
      ctx.fillStyle = tones[(row + column) % tones.length] ?? '#6a6158'
      ctx.fillRect(column * 64 + offset, row * 64, 56, 56)
    }
  }
  texture.needsUpdate = true
  return texture
}
