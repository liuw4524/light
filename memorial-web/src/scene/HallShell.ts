import * as THREE from 'three'
import { cottageSpots } from './courtyardPlan.ts'
import { createGlowMaterial, createGlowSprite, createRadialTexture } from './glowSprite.ts'
import type { HallLayout } from './nicheLayout.ts'
import { CJK_FONT } from './silhouette.ts'

const NIGHT_STONE = 0x524c44
const PLAZA_STONE = 0x7a7166
const TIMBER = 0x6b4330
const TIMBER_DARK = 0x2a1c14
const ROOF = 0x1c1410

/**
 * 一楼夜间庭院：开敞石坪、两侧木屋、北面挂拍立得的纪念屋。
 * 屋面只盖在房子上，中间走道露着夜空，不再是一条室内门洞走廊。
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
    const windowGlow = this.mat(createGlowMaterial(glowTexture, 0xffb15c, 0.72))
    const timberDark = this.mat(new THREE.MeshStandardMaterial({
      color: TIMBER_DARK,
      roughness: 0.84,
      metalness: 0,
    }))
    const roof = this.mat(new THREE.MeshStandardMaterial({
      color: ROOF,
      roughness: 0.9,
      metalness: 0.02,
      emissive: 0x100c0a,
      emissiveIntensity: 0.25,
      side: THREE.DoubleSide,
    }))
    const windowPane = this.mat(new THREE.MeshStandardMaterial({
      color: 0xffe1b5,
      emissive: 0xffb15a,
      emissiveIntensity: 2.4,
      roughness: 0.28,
      metalness: 0,
    }))
    const eaveLight = this.mat(new THREE.MeshStandardMaterial({
      color: 0xffd7a4,
      emissive: 0xffb15e,
      emissiveIntensity: 1.8,
      roughness: 0.4,
    }))

    this.buildGround(layout)
    this.buildWalls(layout, timberDark, roof, windowPane, windowGlow, eaveLight)
    this.buildCottages(layout, timberDark, roof, windowPane, windowGlow)
    this.addEntrance(layout, timberDark)
  }

  private buildGround(layout: HallLayout): void {
    const earth = new THREE.Mesh(
      this.geo(new THREE.CircleGeometry(46, 48)),
      this.mat(new THREE.MeshStandardMaterial({
        color: 0x141612,
        roughness: 1,
        metalness: 0,
      })),
    )
    earth.rotation.x = -Math.PI / 2
    earth.position.set(0, -0.02, layout.plaza.z)
    earth.receiveShadow = true
    earth.userData = { kind: 'floor' }
    earth.name = 'night-earth'
    this.object.add(earth)
    this.floorMeshes.push(earth)

    const width = layout.hallHalfWidth * 2 + 1.6
    const depth = layout.court.maxZ + 8 - layout.bounds.minZ
    const centerZ = (layout.court.maxZ + 8 + layout.bounds.minZ) / 2
    const pavingMap = this.tex(createPavingTexture())
    pavingMap.wrapS = THREE.RepeatWrapping
    pavingMap.wrapT = THREE.RepeatWrapping
    pavingMap.repeat.set(width / 3.4, depth / 3.4)
    const paving = new THREE.Mesh(
      this.geo(new THREE.PlaneGeometry(width, depth)),
      this.mat(new THREE.MeshStandardMaterial({
        map: pavingMap,
        color: NIGHT_STONE,
        roughness: 0.94,
        metalness: 0,
      })),
    )
    paving.rotation.x = -Math.PI / 2
    paving.position.set(0, 0.012, centerZ)
    paving.receiveShadow = true
    paving.userData = { kind: 'floor' }
    paving.name = 'hall-floor'
    this.object.add(paving)
    this.floorMeshes.push(paving)

    const plaza = new THREE.Mesh(
      this.geo(new THREE.CircleGeometry(layout.plaza.radius, 48)),
      this.mat(new THREE.MeshStandardMaterial({
        color: PLAZA_STONE,
        roughness: 0.82,
        metalness: 0.02,
      })),
    )
    plaza.rotation.x = -Math.PI / 2
    plaza.position.set(layout.plaza.x, 0.028, layout.plaza.z)
    plaza.receiveShadow = true
    plaza.userData = { kind: 'floor' }
    plaza.name = 'plaza'
    this.object.add(plaza)
    this.floorMeshes.push(plaza)

    const curb = new THREE.Mesh(
      this.geo(new THREE.TorusGeometry(layout.plaza.radius, 0.07, 8, 48)),
      this.mat(new THREE.MeshStandardMaterial({
        color: 0xb1a598,
        roughness: 0.7,
        metalness: 0.04,
      })),
    )
    curb.rotation.x = Math.PI / 2
    curb.position.set(layout.plaza.x, 0.07, layout.plaza.z)
    curb.raycast = () => {}
    curb.name = 'plaza-curb'
    this.object.add(curb)
  }

  private buildWalls(
    layout: HallLayout,
    timberDark: THREE.Material,
    roof: THREE.Material,
    windowPane: THREE.Material,
    windowGlow: THREE.SpriteMaterial,
    eaveLight: THREE.Material,
  ): void {
    const slabWidth = layout.sideColumns * layout.pitchX + layout.frameMargin
    const slabCenter = layout.doorHalf + slabWidth / 2
    const wood = this.woodMaterial(slabWidth / 1.15, layout.wallHeight / 1.15)

    for (const wall of layout.walls) {
      for (const side of [-1, 1]) {
        this.addBlocker(
          [slabWidth, layout.wallHeight, layout.wallThickness],
          [side * slabCenter, layout.wallHeight / 2, wall.z],
          wood,
        )
        const houseRoof = new THREE.Mesh(
          this.geo(createGableGeometry(slabWidth + 0.45, 1.15, 0.58)),
          roof,
        )
        houseRoof.position.set(side * slabCenter, layout.wallHeight, wall.z)
        houseRoof.castShadow = true
        this.object.add(houseRoof)

        const faceZ = wall.z + layout.wallThickness / 2 + 0.05
        if (wall.index === 0) {
          const eave = new THREE.Mesh(
            this.geo(new THREE.BoxGeometry(slabWidth * 0.92, 0.07, 0.1)),
            eaveLight,
          )
          eave.position.set(side * slabCenter, layout.wallHeight - 0.08, faceZ)
          this.object.add(eave)
          for (const along of [-0.34, 0, 0.34]) {
            const glow = createGlowSprite(windowGlow, 1.35)
            glow.position.set(side * slabCenter + along * slabWidth, layout.wallHeight - 0.02, faceZ + 0.08)
            this.object.add(glow)
          }
        }

        for (const along of [-1.5, 1.5]) {
          this.addGlowingWindow(
            [side * slabCenter + along, 3.58, faceZ],
            0,
            0.62,
            0.32,
            windowPane,
            timberDark,
            windowGlow,
          )
        }

        this.addGlowingWindow(
          [side * (layout.doorHalf - 0.2), 1.7, wall.z],
          side > 0 ? -Math.PI / 2 : Math.PI / 2,
          0.42,
          0.66,
          windowPane,
          timberDark,
          windowGlow,
        )
      }
    }

    const sideDepth = layout.court.maxZ - layout.bounds.minZ
    const sideCenterZ = (layout.court.maxZ + layout.bounds.minZ) / 2
    const sideWood = this.woodMaterial(sideDepth / 1.3, layout.wallHeight / 1.2)
    for (const side of [-1, 1]) {
      this.addBlocker(
        [0.36, layout.wallHeight, sideDepth],
        [side * layout.hallHalfWidth, layout.wallHeight / 2, sideCenterZ],
        sideWood,
      )
      const sideRoof = new THREE.Mesh(
        this.geo(createGableGeometry(sideDepth, 1.2, 0.62)),
        roof,
      )
      sideRoof.rotation.y = Math.PI / 2
      sideRoof.position.set(side * layout.hallHalfWidth, layout.wallHeight + 0.02, sideCenterZ)
      sideRoof.castShadow = true
      this.object.add(sideRoof)

      const innerX = side * (layout.hallHalfWidth - 0.24)
      const yaw = side > 0 ? -Math.PI / 2 : Math.PI / 2
      for (let z = layout.court.maxZ - 1.6; z > layout.bounds.minZ + 2.4; z -= 5.1) {
        this.addGlowingWindow(
          [innerX, 1.9, z],
          yaw,
          0.72,
          0.96,
          windowPane,
          timberDark,
          windowGlow,
        )
      }
    }

    const northWood = this.woodMaterial(layout.hallHalfWidth / 2.2, layout.wallHeight / 1.3)
    this.addBlocker(
      [layout.hallHalfWidth * 2, layout.wallHeight, 0.36],
      [0, layout.wallHeight / 2, layout.bounds.minZ - 0.2],
      northWood,
    )
    for (const x of [-4.2, 0, 4.2]) {
      this.addGlowingWindow(
        [x, 1.9, layout.bounds.minZ + 0.08],
        0,
        0.7,
        0.9,
        windowPane,
        timberDark,
        windowGlow,
      )
    }
  }

  private buildCottages(
    layout: HallLayout,
    timberDark: THREE.Material,
    roof: THREE.Material,
    windowPane: THREE.Material,
    windowGlow: THREE.SpriteMaterial,
  ): void {
    const wood = this.woodMaterial(2.2, 2.2)
    for (const spot of cottageSpots(layout)) {
      this.addCottage(spot.x, spot.z, wood, timberDark, roof, windowPane, windowGlow)
    }
  }

  private addCottage(
    x: number,
    z: number,
    wood: THREE.Material,
    timberDark: THREE.Material,
    roof: THREE.Material,
    windowPane: THREE.Material,
    windowGlow: THREE.SpriteMaterial,
  ): void {
    const width = 2.35
    const depth = 2.05
    const height = 2.25
    const body = this.addBlocker(
      [width, height, depth],
      [x, height / 2, z],
      wood,
    )
    body.name = 'cottage'
    body.castShadow = true

    const cap = new THREE.Mesh(this.geo(createGableGeometry(width + 0.28, depth + 0.28, 0.78)), roof)
    cap.position.set(x, height, z)
    cap.castShadow = true
    this.object.add(cap)

    const south = z + depth / 2 + 0.03
    const north = z - depth / 2 - 0.03
    for (const offset of [-0.48, 0.48]) {
      this.addGlowingWindow([x + offset, 1.45, south], 0, 0.42, 0.56, windowPane, timberDark, windowGlow)
      this.addGlowingWindow([x + offset, 1.45, north], Math.PI, 0.42, 0.56, windowPane, timberDark, windowGlow)
    }

    const door = new THREE.Mesh(
      this.geo(new THREE.PlaneGeometry(0.46, 0.92)),
      this.mat(new THREE.MeshStandardMaterial({
        color: 0x3a2418,
        emissive: 0xff9a45,
        emissiveIntensity: 0.35,
        roughness: 0.8,
      })),
    )
    door.position.set(x, 0.52, north - 0.01)
    door.rotation.y = Math.PI
    door.userData = { kind: 'scenery' }
    this.object.add(door)
  }

  private addEntrance(layout: HallLayout, timberDark: THREE.Material): void {
    const wall = layout.walls[0]
    if (!wall) {
      return
    }
    const z = wall.z + layout.wallThickness / 2 + 0.02
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.16, 3.05, 0.16)), timberDark)
      post.position.set(side * (layout.doorHalf + 0.02), 1.52, z)
      post.castShadow = true
      this.object.add(post)
    }

    const beam = new THREE.Mesh(
      this.geo(new THREE.BoxGeometry(layout.doorHalf * 2 + 0.36, 0.16, 0.18)),
      timberDark,
    )
    beam.position.set(0, 3.08, z)
    beam.castShadow = true
    this.object.add(beam)

    const texture = this.tex(createSignTexture())
    const sign = new THREE.Mesh(
      this.geo(new THREE.PlaneGeometry(1.7, 0.58)),
      this.mat(new THREE.MeshBasicMaterial({ map: texture })),
    )
    sign.position.set(0, 2.68, z + 0.12)
    sign.name = 'yard-sign'
    this.object.add(sign)

    const lanternMat = this.mat(new THREE.MeshStandardMaterial({
      color: 0xffe1b0,
      emissive: 0xffb15e,
      emissiveIntensity: 1.7,
      roughness: 0.35,
    }))
    const glowTexture = this.tex(createRadialTexture())
    const lanternGlow = this.mat(createGlowMaterial(glowTexture, 0xffc27a, 0.8))
    for (const side of [-1, 1]) {
      const lantern = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.14, 0.2, 0.14)), lanternMat)
      lantern.position.set(side * 0.72, 2.86, z + 0.12)
      this.object.add(lantern)
      const glow = createGlowSprite(lanternGlow, 0.85)
      glow.position.set(side * 0.72, 2.86, z + 0.2)
      this.object.add(glow)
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
    const pane = new THREE.Mesh(this.geo(new THREE.PlaneGeometry(width, height)), paneMaterial)
    pane.position.z = 0.035
    const muntinV = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.035, height, 0.02)), frameMaterial)
    muntinV.position.z = 0.05
    const muntinH = new THREE.Mesh(this.geo(new THREE.BoxGeometry(width, 0.035, 0.02)), frameMaterial)
    muntinH.position.z = 0.05
    const glow = createGlowSprite(glowMaterial, Math.max(width, height) * 2.15)
    glow.position.z = 0.1
    group.add(frame, pane, muntinV, muntinH, glow)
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
      metalness: 0,
      emissive: 0x3a2216,
      emissiveIntensity: 0.5,
    }))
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
    mesh.castShadow = true
    mesh.userData = { kind: blocks ? 'scenery' : 'trim' }
    this.object.add(mesh)
    if (blocks) {
      this.blockerMeshes.push(mesh)
    }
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

  ctx.fillStyle = '#5a534a'
  ctx.fillRect(0, 0, 256, 256)
  const tones = ['#6a6258', '#4e4840', '#756c62', '#5c564c']
  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      const offset = (row % 2) * 16
      ctx.fillStyle = tones[(row + column) % tones.length] ?? '#3a342e'
      ctx.fillRect(column * 64 + offset, row * 64, 56, 56)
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

  ctx.fillStyle = '#3a2418'
  ctx.fillRect(0, 0, 640, 220)
  ctx.fillStyle = '#f3e6d2'
  ctx.fillRect(12, 12, 616, 196)
  ctx.fillStyle = '#3a2a20'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `600 52px ${CJK_FONT}`
  ctx.fillText('爪迹', 320, 74)
  ctx.font = `600 64px ${CJK_FONT}`
  ctx.fillText('一楼庭院', 320, 146)
  texture.needsUpdate = true
  return texture
}
