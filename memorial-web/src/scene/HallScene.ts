import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { fetchWall } from '../api/client.ts'
import type { WallItem } from '../api/types.ts'
import { setCurrentFloor } from '../state/index.ts'
import { AvatarController } from './AvatarController.ts'
import {
  classifyProp,
  disposeCourtyardProps,
  isPropCandleLit,
  lightPropCandle,
  mountCourtyardProps,
  setFeaturedMemorial,
} from './courtyardProps.ts'
import { createGlowMaterial, createGlowSprite, createRadialTexture } from './glowSprite.ts'
import { HallShell } from './HallShell.ts'
import { HearthShell } from './HearthShell.ts'
import { NicheCandles } from './nicheCandles.ts'
import { NicheWall } from './NicheWall.ts'
import { buildNicheLayout, DEFAULT_FLOOR_CAPACITY, ringPoint, WINDOW_SEGMENTS, type HallLayout } from './nicheLayout.ts'
import { SnowField } from './snowField.ts'

export interface HallSceneOptions {
  floor?: number
  onOpenMemorial?: (memorialId: number) => void
  onWallStatus?: (message: string | null) => void
  onCandle?: (memorialId: number) => void
  onEmptyCandle?: () => void
}

/**
 * 1 楼夜间庭院，2 楼室内温暖炉边。
 * 网络请求只经过 src/api。
 */
export class HallScene {
  readonly scene: THREE.Scene
  readonly camera: THREE.PerspectiveCamera
  readonly renderer: THREE.WebGLRenderer

  private readonly container: HTMLElement
  private readonly courtyardShell: HallShell
  private hearthShell: HearthShell | null = null
  private readonly nicheWall: NicheWall
  private readonly avatar: AvatarController
  private readonly props = new THREE.Group()
  private readonly sky = new THREE.Group()
  private readonly snow: SnowField
  private readonly nightLights = new THREE.Group()
  private readonly composer: EffectComposer
  private readonly bloom: UnrealBloomPass
  private readonly timer = new THREE.Timer()
  private readonly raycaster = new THREE.Raycaster()
  private readonly pointer = new THREE.Vector2()
  private readonly resizeObserver: ResizeObserver
  private readonly onOpenMemorial?: (memorialId: number) => void
  private readonly onWallStatus?: (message: string | null) => void
  private readonly onCandle?: (memorialId: number) => void
  private readonly onEmptyCandle?: () => void
  private readonly nicheCandles = new NicheCandles()
  private featuredId: number | null = null
  private layout: HallLayout
  private floor: number
  private animationId = 0
  private pointerId: number | null = null
  private readonly pointers = new Map<number, { x: number; y: number }>()
  private pinchDistance: number | null = null
  private pinching = false
  private downX = 0
  private downY = 0
  private lastX = 0
  private lastY = 0
  private downButton = 0
  private dragging = false
  private disposed = false
  private paused = false
  private switching = false
  private wallToken = 0
  private courtyardMounted = false

  constructor(container: HTMLElement, options: HallSceneOptions = {}) {
    this.container = container
    this.floor = options.floor ?? 1
    this.onOpenMemorial = options.onOpenMemorial
    this.onWallStatus = options.onWallStatus
    this.onCandle = options.onCandle
    this.onEmptyCandle = options.onEmptyCandle

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x140e32)
    this.scene.fog = new THREE.Fog(0x1a1240, 42, 92)

    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 180)
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.92
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.domElement.setAttribute('aria-label', '爪迹一楼庭院')
    this.renderer.domElement.style.touchAction = 'none'
    container.appendChild(this.renderer.domElement)

    this.layout = buildNicheLayout(DEFAULT_FLOOR_CAPACITY)
    this.nightLights.name = 'night-lights'
    this.scene.add(this.nightLights)
    this.addNightLights()
    this.addSky()
    this.snow = new SnowField()
    this.scene.add(this.snow.object)
    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.16, 0.42, 0.94)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    this.courtyardShell = new HallShell(this.layout)
    this.scene.add(this.courtyardShell.object)

    this.nicheWall = new NicheWall()
    this.scene.add(this.nicheWall.root)
    this.nicheWall.mount(this.layout)
    this.scene.add(this.nicheCandles.root)
    this.nicheCandles.mount(this.layout)

    this.avatar = new AvatarController(this.layout)
    this.scene.add(this.avatar.object)
    this.scene.add(this.avatar.marker)
    void this.avatar.loadModel()

    this.props.name = 'courtyard-props'
    this.scene.add(this.props)
    this.courtyardMounted = true
    void mountCourtyardProps(this.props, this.layout)

    this.publish(this.layout)
    this.timer.connect(document)
    this.avatar.writeCamera(this.camera, 1)
    this.publishDebug()

    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown)
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove)
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp)
    this.renderer.domElement.addEventListener('pointercancel', this.onPointerUp)
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu)
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: false })

    this.resizeObserver = new ResizeObserver(this.handleResize)
    this.resizeObserver.observe(container)
    window.addEventListener('resize', this.handleResize)
    this.handleResize()
    this.applyTheme(1)
    this.animate()
    void this.loadWall()
  }

  currentFloor(): number {
    return this.floor
  }

  reload(): Promise<void> {
    return this.loadWall()
  }

  async switchFloor(floor: number): Promise<void> {
    if (floor !== 1 && floor !== 2) {
      return
    }
    if (floor === this.floor) {
      await this.loadWall()
      return
    }
    this.switching = true
    this.floor = floor
    this.applyTheme(floor)
    this.restoreEntrance()
    await this.loadWall()
    this.switching = false
  }

  /** 展示柜打开时停住大厅，避免两套画面抢着画。返回后再继续走。 */
  setPaused(paused: boolean): void {
    this.paused = paused
  }

  /** 从纪念详情回到大厅时，恢复当前层的默认进场。 */
  restoreEntrance(): void {
    this.avatar.restoreEntrance()
    this.avatar.writeCamera(this.camera, 1)
    this.applyHallFov()
  }

  dispose(): void {
    if (this.disposed) {
      return
    }
    this.disposed = true
    cancelAnimationFrame(this.animationId)
    this.resizeObserver.disconnect()
    window.removeEventListener('resize', this.handleResize)
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown)
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove)
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp)
    this.renderer.domElement.removeEventListener('pointercancel', this.onPointerUp)
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu)
    this.renderer.domElement.removeEventListener('wheel', this.onWheel)
    this.timer.disconnect()
    this.props.userData.disposed = true
    disposeCourtyardProps(this.props)
    this.courtyardShell.dispose()
    this.hearthShell?.dispose()
    this.nicheWall.dispose()
    this.nicheCandles.dispose()
    this.avatar.dispose()
    this.snow.dispose()
    this.disposeSky()
    this.props.removeFromParent()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  private applyTheme(floor: number): void {
    const hearth = floor === 2
    this.courtyardShell.object.visible = !hearth
    this.snow.object.visible = !hearth
    this.nightLights.visible = !hearth
    this.props.visible = !hearth
    if (hearth) {
      if (!this.hearthShell) {
        this.hearthShell = new HearthShell(this.layout)
        this.scene.add(this.hearthShell.object)
      }
      this.hearthShell.object.visible = true
      this.scene.background = new THREE.Color(0x1a100c)
      this.scene.fog = new THREE.Fog(0x2a1a12, 28, 78)
      this.renderer.domElement.setAttribute('aria-label', '爪迹二楼温暖炉边')
    } else {
      if (this.hearthShell) {
        this.hearthShell.object.visible = false
      }
      this.scene.background = new THREE.Color(0x140e32)
      this.scene.fog = new THREE.Fog(0x1a1240, 42, 92)
      this.renderer.domElement.setAttribute('aria-label', '爪迹一楼庭院')
      if (!this.courtyardMounted) {
        this.courtyardMounted = true
        void mountCourtyardProps(this.props, this.layout)
      }
    }
    this.applyBloom()
  }

  private applyBloom(): void {
    const mobile = isMobileView()
    if (this.floor === 2) {
      this.bloom.strength = mobile ? 0.08 : 0.12
      this.bloom.threshold = 0.9
      this.nicheCandles.setGlowScale(mobile ? 0.2 : 0.24)
      return
    }
    this.bloom.strength = mobile ? 0.08 : 0.13
    this.bloom.threshold = 0.96
    this.nicheCandles.setGlowScale(mobile ? 0.2 : 0.26)
  }

  private publish(layout: HallLayout): void {
    this.container.dataset.anchorCount = String(layout.anchors.length)
    this.container.dataset.floorCapacity = String(layout.capacity)
    this.container.dataset.floor = String(this.floor)
  }

  private async loadWall(): Promise<void> {
    const token = ++this.wallToken
    const floor = this.floor
    try {
      const wall = await fetchWall(floor)
      if (this.disposed || token !== this.wallToken) {
        return
      }
      setCurrentFloor(wall.floor)
      if (wall.capacity !== this.layout.capacity) {
        this.layout = buildNicheLayout(wall.capacity)
        this.courtyardShell.rebuild(this.layout)
        this.hearthShell?.rebuild(this.layout)
        this.nicheWall.mount(this.layout)
        this.nicheCandles.setLayout(this.layout)
        this.avatar.setLayout(this.layout)
        this.publish(this.layout)
        if (this.floor === 1) {
          this.courtyardMounted = true
          void mountCourtyardProps(this.props, this.layout)
        }
      }
      this.nicheWall.setItems(wall.items)
      this.nicheCandles.setItems(wall.items)
      const featured = latestMemorial(wall.items)
      this.featuredId = featured?.id ?? null
      setFeaturedMemorial(this.props, featured)
      this.publish(this.layout)
      this.onWallStatus?.(null)
    } catch (error) {
      if (this.disposed || token !== this.wallToken) {
        return
      }
      const message = error instanceof Error ? error.message : '壁龛暂时没有加载'
      console.warn(message)
      this.onWallStatus?.(message)
    }
  }

  private addNightLights(): void {
    const hemisphere = new THREE.HemisphereLight(0x8ea4e6, 0x241910, 0.46)
    this.nightLights.add(hemisphere)

    const ambient = new THREE.AmbientLight(0x1c1840, 0.1)
    this.nightLights.add(ambient)

    const moon = new THREE.DirectionalLight(0xc5d4ff, 0.36)
    moon.position.set(-12, 24, 14)
    moon.castShadow = true
    moon.shadow.mapSize.set(2048, 2048)
    moon.shadow.bias = -0.0004
    const shadowCamera = moon.shadow.camera
    if (shadowCamera instanceof THREE.OrthographicCamera) {
      shadowCamera.near = 0.5
      shadowCamera.far = 60
      shadowCamera.left = -20
      shadowCamera.right = 20
      shadowCamera.top = 20
      shadowCamera.bottom = -20
      shadowCamera.updateProjectionMatrix()
    }
    moon.target.position.set(0, 0.6, 0)
    this.nightLights.add(moon)
    this.nightLights.add(moon.target)

    for (const index of WINDOW_SEGMENTS) {
      const point = ringPoint(index, 9.4, 0)
      const light = new THREE.PointLight(0xffc48a, 2.4, 6.5, 2)
      light.position.set(point.x, 1.85, point.z)
      this.nightLights.add(light)
    }

    const entry = new THREE.PointLight(0xffd7ae, 1.6, 8, 2)
    entry.position.set(0, 2.4, 11.2)
    this.nightLights.add(entry)
  }

  private addSky(): void {
    this.sky.name = 'night-sky'
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(96, 28, 20),
      new THREE.MeshBasicMaterial({
        map: createSkyTexture(),
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      }),
    )
    dome.name = 'sky-dome'
    dome.frustumCulled = false
    this.sky.add(dome)
    this.sky.add(createStarField(820, 0.18, 0xf7f8ff))
    this.sky.add(createStarField(140, 0.36, 0xfff6dd))
    this.sky.add(createStarField(28, 0.62, 0xffffff))

    const glowTexture = createRadialTexture()
    const moonGlow = createGlowSprite(createGlowMaterial(glowTexture, 0xd5d0f2, 0.42), 11)
    moonGlow.position.set(9.5, 22, -8)
    const moon = createGlowSprite(createGlowMaterial(glowTexture, 0xfff4d8, 1), 3.1)
    moon.position.copy(moonGlow.position)
    this.sky.add(moonGlow, moon)
    this.scene.add(this.sky)
  }

  private disposeSky(): void {
    const seen = new Set<THREE.Material | THREE.Texture>()
    this.sky.traverse((child) => {
      const geometry = 'geometry' in child && child.geometry instanceof THREE.BufferGeometry ? child.geometry : null
      geometry?.dispose()
      const material = 'material' in child ? child.material : null
      const list = Array.isArray(material) ? material : material ? [material] : []
      for (const entry of list) {
        if (seen.has(entry)) {
          continue
        }
        seen.add(entry)
        if (entry.map && !seen.has(entry.map)) {
          seen.add(entry.map)
          entry.map.dispose()
        }
        entry.dispose()
      }
    })
    this.sky.removeFromParent()
  }

  private readonly handleResize = (): void => {
    const parent = this.renderer.domElement.parentElement
    const width = parent?.clientWidth || window.innerWidth
    const height = parent?.clientHeight || window.innerHeight
    const safeWidth = Math.max(width, 1)
    const safeHeight = Math.max(height, 1)
    this.camera.aspect = safeWidth / safeHeight
    this.applyHallFov()
    this.camera.updateProjectionMatrix()
    const pixelRatio = Math.min(window.devicePixelRatio || 1, isMobileView() ? 1.5 : 2)
    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(safeWidth, safeHeight)
    this.composer.setPixelRatio(pixelRatio)
    this.composer.setSize(safeWidth, safeHeight)
    this.bloom.resolution.set(safeWidth, safeHeight)
    this.applyBloom()
  }

  private readonly onContextMenu = (event: Event): void => {
    event.preventDefault()
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.switching) {
      return
    }
    if (event.button !== 0 && event.button !== 2) {
      return
    }
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (this.pointers.size >= 2) {
      this.pinching = true
      this.pointerId = null
      this.dragging = false
      this.pinchDistance = this.currentPinchDistance()
      return
    }
    this.pointerId = event.pointerId
    this.downButton = event.button
    this.downX = event.clientX
    this.downY = event.clientY
    this.lastX = event.clientX
    this.lastY = event.clientY
    this.dragging = false
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (this.pointers.has(event.pointerId)) {
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    }
    if (this.pinching && this.pointers.size >= 2) {
      const next = this.currentPinchDistance()
      if (this.pinchDistance !== null && next !== null) {
        this.avatar.applyZoom((this.pinchDistance - next) * 1.8)
        this.applyHallFov()
      }
      this.pinchDistance = next
      return
    }
    if (this.pointerId === null || event.pointerId !== this.pointerId) {
      return
    }
    const dx = event.clientX - this.lastX
    const dy = event.clientY - this.lastY
    this.lastX = event.clientX
    this.lastY = event.clientY
    if (Math.hypot(event.clientX - this.downX, event.clientY - this.downY) > 5) {
      this.dragging = true
    }
    if (this.dragging) {
      this.avatar.applyLook(dx, dy)
    }
  }

  private readonly onPointerUp = (event: PointerEvent): void => {
    const wasPinching = this.pinching
    this.pointers.delete(event.pointerId)
    if (this.pointers.size < 2) {
      this.pinchDistance = null
    }
    if (wasPinching) {
      if (this.pointers.size === 0) {
        this.pinching = false
      }
      this.pointerId = null
      this.dragging = false
      return
    }
    if (this.pointerId === null || event.pointerId !== this.pointerId) {
      return
    }
    const dragged = this.dragging
    const button = this.downButton
    this.pointerId = null
    this.dragging = false
    if (!dragged && button === 0) {
      this.pick(event)
    }
  }

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault()
    this.avatar.applyZoom(event.deltaY)
    this.applyHallFov()
  }

  private currentPinchDistance(): number | null {
    if (this.pointers.size < 2) {
      return null
    }
    const points = [...this.pointers.values()]
    const first = points[0]
    const second = points[1]
    if (!first || !second) {
      return null
    }
    return Math.hypot(first.x - second.x, first.y - second.y)
  }

  private applyHallFov(): void {
    const next = hallFov(this.camera.aspect) + this.avatar.widenFov()
    if (Math.abs(this.camera.fov - next) < 0.001) {
      this.camera.updateProjectionMatrix()
      return
    }
    this.camera.fov = next
    this.camera.updateProjectionMatrix()
  }

  private pick(event: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) {
      return
    }
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const shell = this.floor === 2 && this.hearthShell ? this.hearthShell.object : this.courtyardShell.object
    const pickRoots = this.floor === 2
      ? [this.nicheCandles.root, this.nicheWall.root, shell]
      : [this.nicheCandles.root, this.nicheWall.root, this.props, shell]
    const hits = this.raycaster.intersectObjects(pickRoots, true)
    for (const hit of hits) {
      const nicheCandle = this.nicheCandles.classify(hit.object, hit.instanceId)
      if (nicheCandle) {
        this.nicheCandles.light(nicheCandle.niche)
        if (nicheCandle.memorialId !== null) {
          this.onCandle?.(nicheCandle.memorialId)
        } else {
          this.onEmptyCandle?.()
        }
        return
      }
      const prop = classifyProp(hit.object)
      if (prop?.type === 'candle') {
        lightPropCandle(this.props, prop.index)
        return
      }
      if (prop?.type === 'detail') {
        this.onOpenMemorial?.(prop.memorialId)
        return
      }
      if (prop?.type === 'inert') {
        return
      }
      const niche = this.nicheWall.classify(hit)
      if (niche?.type === 'detail') {
        this.onOpenMemorial?.(niche.memorialId)
        return
      }
      if (niche?.type === 'inert') {
        return
      }
      if (hasKind(hit.object, 'floor')) {
        this.avatar.walkTo(hit.point)
        return
      }
      if (hasKind(hit.object, 'scenery') || hasKind(hit.object, 'inert')) {
        return
      }
    }
  }

  private publishDebug(): void {
    if (!import.meta.env.DEV) {
      return
    }

    const scene = this
    Object.assign(globalThis, {
      __zhaoj: {
        anchorCount: () => scene.layout.anchors.length,
        capacity: () => scene.layout.capacity,
        floor: () => scene.floor,
        pose: () => ({
          x: scene.avatar.object.position.x,
          y: scene.avatar.object.position.y,
          z: scene.avatar.object.position.z,
          cameraX: scene.camera.position.x,
          cameraY: scene.camera.position.y,
          cameraZ: scene.camera.position.z,
          distance: Math.hypot(
            scene.camera.position.x - scene.avatar.object.position.x,
            scene.camera.position.y - scene.avatar.object.position.y,
            scene.camera.position.z - scene.avatar.object.position.z,
          ),
          fov: scene.camera.fov,
          zoomDistance: scene.avatar.widenFov(),
        }),
        project: (x: number, y: number, z: number) => {
          const vector = new THREE.Vector3(x, y, z).project(scene.camera)
          const rect = scene.renderer.domElement.getBoundingClientRect()
          return {
            x: (vector.x * 0.5 + 0.5) * rect.width,
            y: (-vector.y * 0.5 + 0.5) * rect.height,
            visible: vector.z < 1,
          }
        },
        candleLit: (index: number) => isPropCandleLit(scene.props, index),
        candlesReady: () =>
          Array.isArray(scene.props.userData.candles) && scene.props.userData.candles.length > 0,
        nicheCandle: (niche: number) => scene.nicheCandles.spot(niche),
        pause: (paused: boolean) => scene.setPaused(paused),
        hideVisitor: (hide: boolean) => {
          scene.avatar.object.visible = !hide
        },
        faceNiche: (niche: number) => {
          const anchor = scene.layout.anchors.find((item) => item.index === niche)
          if (!anchor) {
            return false
          }
          const front = new THREE.Vector3(0, 0, -1).applyQuaternion(anchor.quaternion)
          const side = new THREE.Vector3(1, 0, 0).applyQuaternion(anchor.quaternion)
          const standX = anchor.position.x + front.x * 2.85 + side.x * 0.72
          const standZ = anchor.position.z + front.z * 2.85 + side.z * 0.72
          scene.avatar.halt()
          scene.avatar.object.position.set(standX, 0, standZ)
          const dirX = anchor.position.x - standX
          const dirZ = anchor.position.z - standZ
          scene.avatar.frame(Math.atan2(-dirX, -dirZ), 0.22, 3.5)
          scene.avatar.writeCamera(scene.camera, 1)
          scene.composer.render()
          return true
        },
        featuredId: () => scene.featuredId,
        focusNiche: (niche: number) => {
          const anchor = scene.layout.anchors.find((item) => item.index === niche)
          if (!anchor) {
            return false
          }
          scene.avatar.halt()
          const len = Math.hypot(anchor.position.x, anchor.position.z) || 1
          const stand = Math.max(len - 2.8, 1.8)
          const sx = (anchor.position.x / len) * stand
          const sz = (anchor.position.z / len) * stand
          scene.avatar.object.position.set(sx, 0, sz)
          const dx = anchor.position.x - sx
          const dz = anchor.position.z - sz
          scene.avatar.frame(Math.atan2(-dx, -dz), 0.42, 3.6)
          scene.avatar.writeCamera(scene.camera, 1)
          scene.composer.render()
          return true
        },
        anchors: (limit = 8) =>
          scene.layout.anchors.slice(0, limit).map((anchor) => ({
            index: anchor.index,
            x: Number(anchor.position.x.toFixed(2)),
            y: Number(anchor.position.y.toFixed(2)),
            z: Number(anchor.position.z.toFixed(2)),
          })),
        stand: (x: number, z: number, yaw: number) => {
          scene.avatar.halt()
          scene.avatar.object.position.set(x, 0, z)
          scene.avatar.frame(yaw, 0.42, 5.2)
          scene.avatar.writeCamera(scene.camera, 1)
          scene.composer.render()
        },
        place: (x: number, z: number) => {
          scene.avatar.walkTo(new THREE.Vector3(x, 0, z))
        },
        zoom: (delta: number) => {
          scene.avatar.applyZoom(delta)
          scene.applyHallFov()
        },
        frame: (yaw: number, pitch: number, distance: number) => {
          scene.avatar.frame(yaw, pitch, distance)
          scene.avatar.writeCamera(scene.camera, 1)
          scene.composer.render()
        },
        step: (frames: number) => {
          const dt = 1 / 60
          const count = Math.max(0, Math.min(frames, 600))
          for (let index = 0; index < count; index += 1) {
            scene.avatar.update(dt)
            scene.avatar.writeCamera(scene.camera, dt)
          }
          scene.composer.render()
        },
      },
    })
  }

  private animate = (): void => {
    if (this.disposed) {
      return
    }
    this.animationId = window.requestAnimationFrame(this.animate)
    if (this.paused) {
      return
    }
    this.timer.update()
    const dt = Math.min(this.timer.getDelta(), 0.05)
    this.avatar.update(dt)
    this.avatar.writeCamera(this.camera, dt)
    this.applyHallFov()
    const elapsed = this.timer.getElapsed()
    if (this.floor === 1) {
      this.snow.update(dt, elapsed, this.avatar.object.position.x, this.avatar.object.position.z)
    } else {
      this.hearthShell?.update(elapsed)
    }
    this.nicheWall.update(elapsed)
    this.nicheCandles.update(this.camera)
    this.nicheCandles.faceGlow(this.camera)
    this.composer.render()
  }
}

function latestMemorial(items: WallItem[]): WallItem | null {
  let latest: WallItem | null = null
  for (const item of items) {
    if (!latest || item.niche > latest.niche) {
      latest = item
    }
  }
  return latest
}

function createSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 16
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  if (!ctx) {
    return texture
  }

    const gradient = ctx.createLinearGradient(0, 0, 0, 512)
    gradient.addColorStop(0, '#07061c')
    gradient.addColorStop(0.16, '#16124e')
    gradient.addColorStop(0.38, '#2a1c72')
    gradient.addColorStop(0.58, '#3c2a86')
    gradient.addColorStop(0.78, '#4d3a78')
    gradient.addColorStop(1, '#241838')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 16, 512)
  texture.needsUpdate = true
  return texture
}

function createStarField(count: number, size: number, color: number): THREE.Points {
  const positions = new Float32Array(count * 3)
  let seed = 2068 + count
  const random = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  for (let index = 0; index < count; index += 1) {
    const theta = random() * Math.PI * 2
    const lift = random()
    const radius = 42 + random() * 28
    positions[index * 3] = Math.cos(theta) * radius * (0.35 + lift)
    positions[index * 3 + 1] = 8 + lift * 36
    positions[index * 3 + 2] = Math.sin(theta) * radius
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const stars = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color,
      size,
      sizeAttenuation: true,
      fog: false,
      transparent: true,
      opacity: 0.95,
    }),
  )
  stars.name = 'night-stars'
  stars.frustumCulled = false
  stars.raycast = () => {}
  return stars
}

function hallFov(aspect: number): number {
  if (aspect < 0.72) {
    return 82
  }
  if (aspect < 1) {
    return 76
  }
  return 70
}

function hasKind(object: THREE.Object3D, kind: string): boolean {
  let current: THREE.Object3D | null = object
  while (current) {
    if (current.userData.kind === kind) {
      return true
    }
    current = current.parent
  }
  return false
}

function isMobileView(): boolean {
  return window.matchMedia('(max-width: 800px), (pointer: coarse)').matches
}
