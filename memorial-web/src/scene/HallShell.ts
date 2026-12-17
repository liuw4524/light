import * as THREE from 'three'
import { CJK_FONT } from './silhouette.ts'
import type { HallLayout } from './nicheLayout.ts'

const PLASTER = 0xf3e6d4
const TIMBER = 0x7b4d32
const TIMBER_DARK = 0x4a3022
const STONE = 0xcbb89a
const MOSS = 0x8ea486
const WATER = 0x7ea7a4
const EAVE = 0x2f3d52

/**
 * 月廊：开敞前院、月门、覆顶纪念廊。
 * 比例和构件都是爪迹自己的，不是默认灰平面。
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
    const plaster = this.mat(new THREE.MeshStandardMaterial({
      color: PLASTER,
      roughness: 0.9,
      metalness: 0,
    }))
    const timber = this.mat(new THREE.MeshStandardMaterial({
      color: TIMBER,
      roughness: 0.72,
      metalness: 0.02,
    }))
    const timberDark = this.mat(new THREE.MeshStandardMaterial({
      color: TIMBER_DARK,
      roughness: 0.8,
      metalness: 0,
    }))
    const stone = this.mat(new THREE.MeshStandardMaterial({
      color: STONE,
      roughness: 0.94,
      metalness: 0,
    }))
    const eave = this.mat(new THREE.MeshStandardMaterial({
      color: EAVE,
      roughness: 0.86,
      metalness: 0.04,
    }))

    this.buildFloor(layout)
    this.buildWalls(layout, plaster, timber)
    this.buildRoof(layout, eave, timberDark)
    this.buildCourt(layout, plaster, timber, timberDark, stone)
  }

  private buildFloor(layout: HallLayout): void {
    const width = layout.hallHalfWidth * 2 + 1.4
    const depth = layout.court.maxZ - layout.bounds.minZ + 1.6
    const centerZ = (layout.court.maxZ + layout.bounds.minZ) / 2
    const paving = this.tex(createPavingTexture())
    paving.wrapS = THREE.RepeatWrapping
    paving.wrapT = THREE.RepeatWrapping
    paving.repeat.set(width / 3.2, depth / 3.2)
    paving.anisotropy = 8

    const material = this.mat(new THREE.MeshStandardMaterial({
      map: paving,
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0,
    }))
    const floor = new THREE.Mesh(this.geo(new THREE.PlaneGeometry(width, depth)), material)
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, 0, centerZ)
    floor.receiveShadow = true
    floor.userData = { kind: 'floor' }
    floor.name = 'hall-floor'
    this.object.add(floor)
    this.floorMeshes.push(floor)

    const pathDepth = layout.court.maxZ - layout.court.minZ + 0.4
    const path = new THREE.Mesh(
      this.geo(new THREE.PlaneGeometry(2.35, pathDepth)),
      this.mat(new THREE.MeshStandardMaterial({
        color: 0xd5c3a6,
        roughness: 0.9,
        metalness: 0,
      })),
    )
    path.rotation.x = -Math.PI / 2
    path.position.set(0, 0.018, (layout.court.minZ + layout.court.maxZ) / 2)
    path.receiveShadow = true
    path.userData = { kind: 'floor' }
    this.object.add(path)
    this.floorMeshes.push(path)
  }

  private buildWalls(
    layout: HallLayout,
    plaster: THREE.Material,
    timber: THREE.Material,
  ): void {
    const slabWidth = layout.sideColumns * layout.pitchX + layout.frameMargin
    const slabCenter = layout.doorHalf + slabWidth / 2
    const lintelHeight = layout.wallHeight - layout.doorHeight

    for (const wall of layout.walls) {
      this.addBlocker(
        [slabWidth, layout.wallHeight, layout.wallThickness],
        [-slabCenter, layout.wallHeight / 2, wall.z],
        plaster,
      )
      this.addBlocker(
        [slabWidth, layout.wallHeight, layout.wallThickness],
        [slabCenter, layout.wallHeight / 2, wall.z],
        plaster,
      )
      this.addBlocker(
        [layout.doorHalf * 2, lintelHeight, layout.wallThickness],
        [0, layout.doorHeight + lintelHeight / 2, wall.z],
        plaster,
      )
      this.addBlocker(
        [slabWidth, 0.16, layout.wallThickness + 0.06],
        [-slabCenter, 0.08, wall.z],
        timber,
        false,
      )
      this.addBlocker(
        [slabWidth, 0.16, layout.wallThickness + 0.06],
        [slabCenter, 0.08, wall.z],
        timber,
        false,
      )
    }

    const sideDepth = layout.court.maxZ - layout.bounds.minZ
    const sideCenterZ = (layout.court.maxZ + layout.bounds.minZ) / 2
    for (const side of [-1, 1]) {
      this.addBlocker(
        [0.34, layout.wallHeight, sideDepth],
        [side * layout.hallHalfWidth, layout.wallHeight / 2, sideCenterZ],
        plaster,
      )
      this.addBlocker(
        [0.42, 0.22, sideDepth],
        [side * layout.hallHalfWidth, layout.wallHeight - 0.08, sideCenterZ],
        timber,
        false,
      )
    }

    this.addBlocker(
      [layout.hallHalfWidth * 2, layout.wallHeight, 0.34],
      [0, layout.wallHeight / 2, layout.bounds.minZ - 0.2],
      plaster,
    )

    if (layout.walls[0]) {
      this.addSign(layout)
    }
  }

  private addSign(layout: HallLayout): void {
    const texture = this.tex(createSignTexture())
    const sign = new THREE.Mesh(
      this.geo(new THREE.PlaneGeometry(2.15, 0.72)),
      this.mat(new THREE.MeshBasicMaterial({ map: texture })),
    )
    const z = layout.wallThickness / 2 + 0.07
    sign.position.set(0, layout.doorHeight + 0.62, z)
    sign.userData = { kind: 'scenery' }
    this.object.add(sign)
  }

  private buildRoof(layout: HallLayout, eave: THREE.Material, fascia: THREE.Material): void {
    const last = layout.walls[layout.walls.length - 1]
    const first = layout.walls[0]
    if (!last || !first) {
      return
    }

    const south = first.z + layout.wallThickness / 2 + 1.05
    const north = last.z - layout.wallThickness / 2 - layout.bayClear * 0.45
    const depth = south - north
    const roof = new THREE.Mesh(
      this.geo(new THREE.BoxGeometry(layout.hallHalfWidth * 2 + 0.8, 0.16, depth)),
      eave,
    )
    roof.position.set(0, layout.wallHeight + 0.08, (south + north) / 2)
    this.object.add(roof)

    const lip = new THREE.Mesh(
      this.geo(new THREE.BoxGeometry(layout.hallHalfWidth * 2 + 0.9, 0.38, 0.16)),
      fascia,
    )
    lip.position.set(0, layout.wallHeight - 0.12, south)
    this.object.add(lip)

    for (let index = 0; index < layout.walls.length - 1; index += 1) {
      const current = layout.walls[index]
      const next = layout.walls[index + 1]
      if (!current || !next) {
        continue
      }
      const beam = new THREE.Mesh(
        this.geo(new THREE.BoxGeometry(layout.hallHalfWidth * 2 - 0.4, 0.12, 0.16)),
        fascia,
      )
      beam.position.set(0, layout.wallHeight - 0.28, (current.z + next.z) / 2)
      this.object.add(beam)
    }
  }

  private buildCourt(
    layout: HallLayout,
    plaster: THREE.Material,
    timber: THREE.Material,
    timberDark: THREE.Material,
    stone: THREE.Material,
  ): void {
    const gateZ = layout.court.maxZ - 0.55
    const gate = new THREE.Mesh(
      this.geo(new THREE.TorusGeometry(2.05, 0.16, 12, 48)),
      plaster,
    )
    gate.position.set(0, 2.05, gateZ)
    gate.castShadow = true
    this.object.add(gate)

    for (const side of [-1, 1]) {
      const flank = new THREE.Mesh(
        this.geo(new THREE.BoxGeometry(layout.hallHalfWidth - 2.35, 1.35, 0.28)),
        plaster,
      )
      const centerX = side * (2.35 + (layout.hallHalfWidth - 2.35) / 2)
      flank.position.set(centerX, 0.68, gateZ)
      flank.userData = { kind: 'scenery' }
      this.object.add(flank)
      this.blockerMeshes.push(flank)
    }

    const basinZ = layout.spawn.z + 0.15
    const moss = new THREE.Mesh(
      this.geo(new THREE.CircleGeometry(2.35, 28)),
      this.mat(new THREE.MeshStandardMaterial({ color: MOSS, roughness: 1, metalness: 0 })),
    )
    moss.rotation.x = -Math.PI / 2
    moss.position.set(-5.35, 0.02, basinZ)
    moss.receiveShadow = true
    moss.userData = { kind: 'floor' }
    this.object.add(moss)
    this.floorMeshes.push(moss)

    const water = new THREE.Mesh(
      this.geo(new THREE.CircleGeometry(1.28, 28)),
      this.mat(new THREE.MeshStandardMaterial({
        color: WATER,
        roughness: 0.16,
        metalness: 0.08,
      })),
    )
    water.rotation.x = -Math.PI / 2
    water.position.set(-5.35, 0.045, basinZ)
    water.userData = { kind: 'floor' }
    this.object.add(water)
    this.floorMeshes.push(water)

    const rim = new THREE.Mesh(
      this.geo(new THREE.TorusGeometry(1.28, 0.08, 8, 28)),
      stone,
    )
    rim.rotation.x = Math.PI / 2
    rim.position.set(-5.35, 0.08, basinZ)
    this.object.add(rim)

    this.addStele(timberDark, layout.spawn.z - 1.55)
    this.addLanternPosts(layout, timber, timberDark)
  }

  private addStele(material: THREE.Material, z: number): void {
    const base = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.78, 0.14, 0.42)), material)
    base.position.set(-5.35, 0.07, z)
    base.castShadow = true
    base.receiveShadow = true
    this.object.add(base)

    const shaft = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.42, 1.2, 0.22)), material)
    shaft.position.set(-5.35, 0.74, z)
    shaft.castShadow = true
    shaft.receiveShadow = true
    this.object.add(shaft)

    const texture = this.tex(createSteleTexture())
    const mark = new THREE.Mesh(
      this.geo(new THREE.PlaneGeometry(0.28, 0.28)),
      this.mat(new THREE.MeshBasicMaterial({ map: texture, transparent: true })),
    )
    mark.position.set(-5.35, 0.92, z + 0.12)
    this.object.add(mark)
  }

  private addLanternPosts(layout: HallLayout, timber: THREE.Material, cap: THREE.Material): void {
    const spots: Array<[number, number]> = [
      [-2.7, layout.court.maxZ - 2.4],
      [2.7, layout.court.maxZ - 2.4],
      [-3.4, layout.court.minZ + 1.5],
      [3.4, layout.court.minZ + 1.5],
    ]

    for (const [x, z] of spots) {
      const post = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.14, 2.15, 0.14)), timber)
      post.position.set(x, 1.08, z)
      post.castShadow = true
      this.object.add(post)

      const head = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.28, 0.08, 0.28)), cap)
      head.position.set(x, 2.18, z)
      this.object.add(head)

      const glow = new THREE.Mesh(
        this.geo(new THREE.BoxGeometry(0.16, 0.22, 0.16)),
        this.mat(new THREE.MeshStandardMaterial({
          color: 0xffe0b0,
          emissive: 0xffb15e,
          emissiveIntensity: 0.85,
          roughness: 0.4,
        })),
      )
      glow.position.set(x, 2.02, z)
      this.object.add(glow)
    }
  }

  private addBlocker(
    size: [number, number, number],
    position: [number, number, number],
    material: THREE.Material,
    blocks = true,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geo(new THREE.BoxGeometry(...size)), material)
    mesh.position.set(position[0], position[1], position[2])
    mesh.receiveShadow = true
    mesh.userData = { kind: blocks ? 'scenery' : 'trim' }
    this.object.add(mesh)
    if (blocks) {
      this.blockerMeshes.push(mesh)
    }
    return mesh
  }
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

  ctx.fillStyle = '#e7d8c4'
  ctx.fillRect(0, 0, 256, 256)
  const tones = ['#f3e6d4', '#e3d0b8', '#efe0cc', '#d9c4aa']
  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      const offset = (row % 2) * 18
      ctx.fillStyle = tones[(row + column) % tones.length] ?? '#e7d8c4'
      ctx.fillRect(column * 64 + offset, row * 64, 58, 58)
    }
  }

  texture.needsUpdate = true
  return texture
}

function createSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 220
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  if (!ctx) {
    return texture
  }

  ctx.fillStyle = '#6b412c'
  ctx.fillRect(0, 0, 640, 220)
  ctx.fillStyle = '#f6ecdf'
  ctx.fillRect(10, 10, 620, 200)
  ctx.fillStyle = '#3a2a20'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `600 52px ${CJK_FONT}`
  ctx.fillText('爪迹', 320, 74)
  ctx.font = `600 64px ${CJK_FONT}`
  ctx.fillText('一楼纪念廊', 320, 142)
  texture.needsUpdate = true
  return texture
}

function createSteleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  if (!ctx) {
    return texture
  }

  ctx.clearRect(0, 0, 128, 128)
  ctx.fillStyle = '#f3e6d2'
  ctx.font = `600 84px ${CJK_FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('爪', 64, 68)
  texture.needsUpdate = true
  return texture
}
