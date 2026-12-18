import * as THREE from 'three'
import { CJK_FONT, silhouetteTexture } from './silhouette.ts'
import { createEternalLantern, type EternalLamp } from './eternalLantern.ts'

const NEAR_DISTANCE = 2.05
const FAR_DISTANCE = 4.85
const DEFAULT_DISTANCE = 3.35
const ZOOM_STEP = 0.55

export interface VitrinePortrait {
  petName: string
  species: string | null
  born: string | null
  passed: string | null
  message: string | null
  photoUrl: string | null
  candles: number
  flowers: number
  eternal: boolean
}

export interface VitrineZoom {
  distance: number
  atNear: boolean
  atFar: boolean
}

/**
 * 一只宠物自己的玻璃展示柜。柜体、花瓶、蜡烛和铭牌都是程序化原创，
 * 不加载外部纪念馆的模型。请求不从这里发出。
 */
export class DetailVitrine {
  private readonly scene = new THREE.Scene()
  private readonly camera: THREE.PerspectiveCamera
  private readonly renderer: THREE.WebGLRenderer
  private readonly stage: HTMLElement
  private readonly resizeObserver: ResizeObserver
  private readonly textureLoader = new THREE.TextureLoader()
  private readonly ownedGeometry: THREE.BufferGeometry[] = []
  private readonly ownedMaterial: THREE.Material[] = []
  private readonly photoMaterial: THREE.MeshBasicMaterial
  private readonly plaqueMaterial: THREE.MeshBasicMaterial
  private readonly inscriptionMaterial: THREE.MeshBasicMaterial
  private readonly inscription: THREE.Mesh
  private readonly candleFlame: THREE.Mesh
  private readonly candleLight: THREE.PointLight
  private readonly extraBlooms: THREE.Object3D[] = []
  private readonly eternal: EternalLamp
  private readonly nightMap: THREE.Texture
  private distance = DEFAULT_DISTANCE
  private photoToken = 0
  private ownedPhoto: THREE.Texture | null = null
  private frameId = 0
  private running = false
  private disposed = false
  private onZoom: () => void
  private onPhoto: (kind: 'photo' | 'silhouette' | 'loading') => void

  constructor(
    stage: HTMLElement,
    hooks: {
      onZoom: () => void
      onPhoto: (kind: 'photo' | 'silhouette' | 'loading') => void
    },
  ) {
    this.stage = stage
    this.onZoom = hooks.onZoom
    this.onPhoto = hooks.onPhoto
    this.textureLoader.setCrossOrigin('anonymous')

    this.scene.background = new THREE.Color(0x141028)
    this.scene.fog = new THREE.Fog(0x141028, 7.5, 16)

    this.camera = new THREE.PerspectiveCamera(36, 1, 0.08, 40)
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.domElement.setAttribute('aria-label', '玻璃展示柜')
    this.renderer.domElement.style.touchAction = 'none'
    stage.appendChild(this.renderer.domElement)

    this.photoMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff })
    this.plaqueMaterial = new THREE.MeshBasicMaterial({ color: 0xf7f1e6 })
    this.inscriptionMaterial = new THREE.MeshBasicMaterial({ color: 0xfffaf3 })
    this.ownedMaterial.push(this.photoMaterial, this.plaqueMaterial, this.inscriptionMaterial)
    this.nightMap = nightTexture()

    this.addRoom()
    this.addCabinet()
    const photo = new THREE.Mesh(this.geo(new THREE.PlaneGeometry(0.5, 0.5)), this.photoMaterial)
    photo.name = 'vitrine-photo'
    photo.position.set(0, 1.16, -0.045)
    this.scene.add(photo)
    this.addFrame(0, 1.16, -0.09, 0.56)

    const plaque = new THREE.Mesh(this.geo(new THREE.PlaneGeometry(0.62, 0.2)), this.plaqueMaterial)
    plaque.name = 'vitrine-name'
    plaque.position.set(0, 0.78, 0.02)
    this.scene.add(plaque)

    this.inscription = new THREE.Mesh(this.geo(new THREE.PlaneGeometry(0.7, 0.28)), this.inscriptionMaterial)
    this.inscription.name = 'vitrine-inscription'
    this.inscription.position.set(0, 0.52, 0.16)
    this.inscription.visible = false
    this.scene.add(this.inscription)

    this.addVase(-0.36, -0.02)
    const candle = this.addCandle(0.48, 0.16)
    this.candleFlame = candle.flame
    this.candleLight = candle.light
    this.addShelf()

    this.eternal = createEternalLantern(1.15)
    this.eternal.object.position.set(-0.5, 0.16, 0.18)
    this.eternal.object.visible = false
    this.scene.add(this.eternal.object)

    this.applyCamera()
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: false })
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(stage)
  }

  start(): void {
    if (this.disposed) {
      return
    }
    this.resize()
    if (this.running) {
      return
    }
    this.running = true
    this.animate()
  }

  stop(): void {
    this.running = false
    cancelAnimationFrame(this.frameId)
  }

  resetView(): void {
    this.distance = DEFAULT_DISTANCE
    this.applyCamera()
    this.onZoom()
  }

  zoomIn(): void {
    this.zoomBy(-1)
  }

  zoomOut(): void {
    this.zoomBy(1)
  }

  zoomState(): VitrineZoom {
    return {
      distance: this.distance,
      atNear: this.distance <= NEAR_DISTANCE + 0.001,
      atFar: this.distance >= FAR_DISTANCE - 0.001,
    }
  }

  setContent(portrait: VitrinePortrait): void {
    this.applyPlaque(portrait.petName, portrait.species)
    this.applyInscription(portrait)
    this.applyPhoto(portrait.photoUrl, portrait.species)
    this.setCounts(portrait.candles, portrait.flowers)
    this.setEternal(portrait.eternal)
  }

  setCounts(candles: number, flowers: number): void {
    const lit = candles > 0
    this.candleFlame.visible = lit
    this.candleLight.visible = lit
    for (const bloom of this.extraBlooms) {
      bloom.visible = flowers > 0
    }
  }

  setEternal(on: boolean): void {
    this.eternal.object.visible = on
  }

  clearPortrait(): void {
    this.photoToken += 1
    this.photoMaterial.map = silhouetteTexture(null)
    this.photoMaterial.needsUpdate = true
    this.applyPlaque('纪念', null)
    this.inscription.visible = false
    this.setCounts(0, 0)
    this.setEternal(false)
    this.onPhoto('silhouette')
  }

  dispose(): void {
    if (this.disposed) {
      return
    }
    this.disposed = true
    this.stop()
    this.resizeObserver.disconnect()
    this.renderer.domElement.removeEventListener('wheel', this.onWheel)
    this.photoToken += 1
    this.ownedPhoto?.dispose()
    this.plaqueMaterial.map?.dispose()
    this.inscriptionMaterial.map?.dispose()
    this.nightMap.dispose()
    this.eternal.dispose()
    for (const geometry of this.ownedGeometry) {
      geometry.dispose()
    }
    for (const material of this.ownedMaterial) {
      material.dispose()
    }
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault()
    this.zoomBy(event.deltaY > 0 ? 1 : -1)
  }

  private zoomBy(direction: 1 | -1): void {
    const next = THREE.MathUtils.clamp(this.distance + direction * ZOOM_STEP, NEAR_DISTANCE, FAR_DISTANCE)
    if (Math.abs(next - this.distance) < 0.0001) {
      this.onZoom()
      return
    }
    this.distance = next
    this.applyCamera()
    this.onZoom()
  }

  private applyCamera(): void {
    this.camera.position.set(0, 1.02, this.distance)
    this.camera.lookAt(0, 0.96, 0)
  }

  private applyPhoto(url: string | null, species: string | null): void {
    this.photoToken += 1
    const token = this.photoToken
    const useSilhouette = (): void => {
      if (token !== this.photoToken) {
        return
      }
      this.photoMaterial.map = silhouetteTexture(species)
      this.photoMaterial.color.set(0xffffff)
      this.photoMaterial.needsUpdate = true
      this.onPhoto('silhouette')
    }

    this.photoMaterial.map = silhouetteTexture(species)
    this.photoMaterial.color.set(0xffffff)
    this.photoMaterial.needsUpdate = true
    if (!url) {
      this.onPhoto('silhouette')
      return
    }
    this.onPhoto('loading')

    this.textureLoader.load(
      url,
      (texture) => {
        if (token !== this.photoToken) {
          texture.dispose()
          return
        }
        texture.colorSpace = THREE.SRGBColorSpace
        texture.anisotropy = 8
        this.ownedPhoto?.dispose()
        this.ownedPhoto = texture
        this.photoMaterial.map = texture
        this.photoMaterial.needsUpdate = true
        this.onPhoto('photo')
      },
      undefined,
      () => {
        useSilhouette()
      },
    )
  }

  private applyPlaque(name: string, species: string | null): void {
    const texture = plaqueTexture(name, species)
    const previous = this.plaqueMaterial.map
    this.plaqueMaterial.map = texture
    this.plaqueMaterial.needsUpdate = true
    if (previous && previous !== texture) {
      previous.dispose()
    }
  }

  private applyInscription(portrait: VitrinePortrait): void {
    const lines = inscriptionLines(portrait)
    const previous = this.inscriptionMaterial.map
    if (lines.length === 0) {
      this.inscription.visible = false
      if (previous) {
        this.inscriptionMaterial.map = null
        previous.dispose()
      }
      return
    }
    const texture = inscriptionTexture(lines)
    this.inscriptionMaterial.map = texture
    this.inscriptionMaterial.needsUpdate = true
    this.inscription.visible = true
    if (previous && previous !== texture) {
      previous.dispose()
    }
  }

  private addRoom(): void {
    this.scene.add(new THREE.HemisphereLight(0x9aa7d6, 0x2a1a14, 0.55))
    this.scene.add(new THREE.AmbientLight(0x241838, 0.35))
    const moon = new THREE.DirectionalLight(0xc9d4ff, 0.28)
    moon.position.set(-3, 6, 4)
    this.scene.add(moon)

    const windowMaterial = new THREE.MeshBasicMaterial({ map: this.nightMap, fog: false })
    this.ownedMaterial.push(windowMaterial)
    const backdrop = new THREE.Mesh(this.geo(new THREE.PlaneGeometry(8, 4.2)), windowMaterial)
    backdrop.position.set(0, 1.6, -1.8)
    this.scene.add(backdrop)

    const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x1b1424, roughness: 0.9 })
    this.ownedMaterial.push(floorMaterial)
    const floor = new THREE.Mesh(this.geo(new THREE.CircleGeometry(2.4, 40)), floorMaterial)
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -0.001
    this.scene.add(floor)

    const fill = new THREE.PointLight(0xffc48a, 2.4, 5.5, 2)
    fill.position.set(0.2, 1.7, 0.8)
    this.scene.add(fill)
  }

  private addCabinet(): void {
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4330, roughness: 0.62, metalness: 0.05 })
    const brass = new THREE.MeshStandardMaterial({ color: 0xc6a15a, roughness: 0.32, metalness: 0.7 })
    const glass = new THREE.MeshStandardMaterial({
      color: 0xd5e4f2,
      roughness: 0.04,
      metalness: 0.02,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    this.ownedMaterial.push(wood, brass, glass)

    const base = new THREE.Mesh(this.geo(new THREE.BoxGeometry(1.46, 0.16, 0.78)), wood)
    base.position.y = 0.08
    const lid = new THREE.Mesh(this.geo(new THREE.BoxGeometry(1.38, 0.07, 0.7)), wood)
    lid.position.y = 1.78
    this.scene.add(base, lid)

    const panes: Array<[number, number, number, number, number, number]> = [
      [1.28, 1.5, 0.012, 0, 1.0, 0.33],
      [1.28, 1.5, 0.012, 0, 1.0, -0.33],
      [0.012, 1.5, 0.64, -0.64, 1.0, 0],
      [0.012, 1.5, 0.64, 0.64, 1.0, 0],
      [1.28, 0.012, 0.64, 0, 1.74, 0],
    ]
    for (const [width, height, depth, x, y, z] of panes) {
      const pane = new THREE.Mesh(this.geo(new THREE.BoxGeometry(width, height, depth)), glass)
      pane.position.set(x, y, z)
      this.scene.add(pane)
    }

    const bars: Array<[number, number, number, number, number, number]> = [
      [0.035, 1.56, 0.035, -0.64, 0.98, 0.33],
      [0.035, 1.56, 0.035, 0.64, 0.98, 0.33],
      [0.035, 1.56, 0.035, -0.64, 0.98, -0.33],
      [0.035, 1.56, 0.035, 0.64, 0.98, -0.33],
      [1.32, 0.03, 0.03, 0, 1.74, 0.33],
      [1.32, 0.03, 0.03, 0, 0.2, 0.33],
      [1.32, 0.03, 0.03, 0, 1.74, -0.33],
      [0.03, 0.03, 0.7, -0.64, 1.74, 0],
      [0.03, 0.03, 0.7, 0.64, 1.74, 0],
    ]
    for (const [width, height, depth, x, y, z] of bars) {
      const bar = new THREE.Mesh(this.geo(new THREE.BoxGeometry(width, height, depth)), brass)
      bar.position.set(x, y, z)
      this.scene.add(bar)
    }

    const innerFloor = new THREE.Mesh(
      this.geo(new THREE.BoxGeometry(1.2, 0.02, 0.58)),
      new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: 0.55 }),
    )
    const innerMaterial = innerFloor.material
    if (innerMaterial instanceof THREE.Material) {
      this.ownedMaterial.push(innerMaterial)
    }
    innerFloor.position.set(0, 0.17, 0)
    this.scene.add(innerFloor)
  }

  private addFrame(x: number, y: number, z: number, size: number): void {
    const wood = new THREE.MeshStandardMaterial({ color: 0x4e3428, roughness: 0.5 })
    this.ownedMaterial.push(wood)
    const border = size + 0.06
    const back = new THREE.Mesh(this.geo(new THREE.BoxGeometry(border, border, 0.03)), wood)
    back.position.set(x, y, z)
    this.scene.add(back)
  }

  private addVase(x: number, z: number): void {
    const ceramic = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.28, metalness: 0.04 })
    const leaf = new THREE.MeshStandardMaterial({ color: 0x3f6b45, roughness: 0.6 })
    this.ownedMaterial.push(ceramic, leaf)
    const points = [
      new THREE.Vector2(0.015, 0),
      new THREE.Vector2(0.075, 0.02),
      new THREE.Vector2(0.09, 0.12),
      new THREE.Vector2(0.055, 0.22),
      new THREE.Vector2(0.04, 0.28),
      new THREE.Vector2(0.062, 0.33),
    ]
    const vase = new THREE.Mesh(this.geo(new THREE.LatheGeometry(points, 18)), ceramic)
    vase.position.set(x, 0.16, z)
    vase.name = 'vitrine-vase'
    this.scene.add(vase)

    const blooms: Array<[number, number, number, number]> = [
      [0xff8ea3, 0, 0.52, 0],
      [0xfff3ea, -0.05, 0.46, 0.03],
      [0xf2c1c8, 0.05, 0.47, -0.02],
    ]
    for (const [color, dx, y, dz] of blooms) {
      this.scene.add(this.bloom(color, x + dx, y, z + dz, leaf))
    }
    const extra: Array<[number, number, number, number]> = [
      [0xffd0dc, -0.03, 0.58, 0.02],
      [0xfff7f2, 0.04, 0.56, 0.01],
    ]
    for (const [color, dx, y, dz] of extra) {
      const bloom = this.bloom(color, x + dx, y, z + dz, leaf)
      bloom.visible = false
      this.extraBlooms.push(bloom)
      this.scene.add(bloom)
    }
  }

  private bloom(color: number, x: number, y: number, z: number, leaf: THREE.Material): THREE.Group {
    const group = new THREE.Group()
    const petal = new THREE.MeshStandardMaterial({ color, roughness: 0.45 })
    this.ownedMaterial.push(petal)
    const head = new THREE.Mesh(this.geo(new THREE.SphereGeometry(0.045, 12, 10)), petal)
    const stem = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 6)), leaf)
    stem.position.y = -0.1
    group.add(head, stem)
    group.position.set(x, y, z)
    return group
  }

  private addCandle(x: number, z: number): { flame: THREE.Mesh; light: THREE.PointLight } {
    const wax = new THREE.MeshStandardMaterial({ color: 0xf7f1e4, roughness: 0.42 })
    const flameMaterial = new THREE.MeshStandardMaterial({
      color: 0xfff1c4,
      emissive: 0xff9a32,
      emissiveIntensity: 2.8,
      roughness: 0.4,
    })
    this.ownedMaterial.push(wax, flameMaterial)
    const body = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.032, 0.036, 0.16, 12)), wax)
    body.position.set(x, 0.26, z)
    body.name = 'vitrine-candle'
    const wick = new THREE.Mesh(
      this.geo(new THREE.CylinderGeometry(0.004, 0.004, 0.03, 6)),
      new THREE.MeshStandardMaterial({ color: 0x2b241c }),
    )
    const wickMaterial = wick.material
    if (wickMaterial instanceof THREE.Material) {
      this.ownedMaterial.push(wickMaterial)
    }
    wick.position.set(x, 0.35, z)
    const flame = new THREE.Mesh(this.geo(new THREE.SphereGeometry(0.028, 10, 8)), flameMaterial)
    flame.scale.set(0.7, 1.25, 0.7)
    flame.position.set(x, 0.39, z)
    flame.visible = false
    flame.name = 'vitrine-flame'
    const light = new THREE.PointLight(0xffb15a, 1.3, 1.1, 2)
    light.position.set(x, 0.42, z)
    light.visible = false
    this.scene.add(body, wick, flame, light)
    return { flame, light }
  }

  private addShelf(): void {
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a5340, roughness: 0.58 })
    this.ownedMaterial.push(wood)
    const shelf = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.28, 0.02, 0.16)), wood)
    shelf.position.set(0.46, 0.92, -0.12)
    shelf.name = 'vitrine-shelf'
    this.scene.add(shelf)
  }

  private geo(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
    this.ownedGeometry.push(geometry)
    return geometry
  }

  private resize(): void {
    const width = this.stage.clientWidth
    const height = this.stage.clientHeight
    if (width < 2 || height < 2) {
      return
    }
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(width, height, false)
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
  }

  private animate = (): void => {
    if (!this.running || this.disposed) {
      return
    }
    this.frameId = window.requestAnimationFrame(this.animate)
    const time = performance.now() / 1000
    if (this.candleFlame.visible) {
      const flicker = 0.92 + Math.sin(time * 9.5) * 0.08
      this.candleFlame.scale.set(0.7 * flicker, 1.25, 0.7 * flicker)
    }
    if (this.eternal.object.visible) {
      this.eternal.pulse(time)
    }
    this.renderer.render(this.scene, this.camera)
  }
}

function plaqueTexture(name: string, species: string | null): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 320
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  if (!ctx) {
    return texture
  }
  ctx.fillStyle = '#f7f1e6'
  ctx.fillRect(0, 0, 1024, 320)
  ctx.fillStyle = '#c6a15a'
  ctx.fillRect(0, 0, 1024, 14)
  ctx.fillRect(0, 306, 1024, 14)
  const label = name.trim() || '未名'
  ctx.fillStyle = '#3a2c22'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let size = 132
  ctx.font = `600 ${size}px ${CJK_FONT}`
  while (size > 56 && ctx.measureText(label).width > 940) {
    size -= 6
    ctx.font = `600 ${size}px ${CJK_FONT}`
  }
  const kind = species?.trim() ?? ''
  if (kind) {
    ctx.fillText(label, 512, 132)
    ctx.font = `400 52px ${CJK_FONT}`
    ctx.fillStyle = '#7a5b45'
    ctx.fillText(kind.length > 12 ? `${kind.slice(0, 12)}…` : kind, 512, 230)
  } else {
    ctx.fillText(label, 512, 168)
  }
  texture.needsUpdate = true
  return texture
}

function inscriptionLines(portrait: VitrinePortrait): string[] {
  const lines: string[] = []
  if (portrait.born) {
    lines.push(`出生 ${portrait.born}`)
  }
  if (portrait.passed) {
    lines.push(`离开 ${portrait.passed}`)
  }
  const message = portrait.message?.trim() ?? ''
  if (message) {
    const chunks = wrapChars(message, 16).slice(0, 2)
    if (chunks.length === 2 && message.length > 32) {
      chunks[1] = `${chunks[1]!.slice(0, 15)}…`
    }
    lines.push(...chunks)
  }
  return lines.slice(0, 4)
}

function wrapChars(text: string, size: number): string[] {
  const lines: string[] = []
  for (let index = 0; index < text.length; index += size) {
    lines.push(text.slice(index, index + size))
  }
  return lines
}

function inscriptionTexture(lines: string[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 420
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  if (!ctx) {
    return texture
  }
  ctx.fillStyle = '#fffaf3'
  ctx.fillRect(0, 0, 1024, 420)
  ctx.strokeStyle = '#e4d3c0'
  ctx.lineWidth = 12
  ctx.strokeRect(16, 16, 992, 388)
  ctx.fillStyle = '#4a382c'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `500 64px ${CJK_FONT}`
  const start = 210 - ((lines.length - 1) * 78) / 2
  lines.forEach((line, index) => {
    ctx.fillText(line, 512, start + index * 78)
  })
  texture.needsUpdate = true
  return texture
}

function nightTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  if (!ctx) {
    return texture
  }
  const gradient = ctx.createLinearGradient(0, 0, 0, 256)
  gradient.addColorStop(0, '#100c28')
  gradient.addColorStop(0.45, '#2a2160')
  gradient.addColorStop(1, '#3a2a58')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 64, 256)
  ctx.fillStyle = '#f7f4ff'
  const stars: Array<[number, number, number]> = [
    [8, 30, 1.2],
    [22, 48, 0.8],
    [40, 22, 1.1],
    [52, 70, 0.7],
    [14, 90, 0.9],
    [34, 110, 1.3],
    [48, 140, 0.8],
  ]
  for (const [x, y, radius] of stars) {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }
  texture.needsUpdate = true
  return texture
}
