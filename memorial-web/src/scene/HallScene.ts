import * as THREE from 'three'
import { fetchWall } from '../api/client.ts'
import { setCurrentFloor } from '../state/index.ts'
import { AvatarController } from './AvatarController.ts'
import { mountCourtyardProps } from './courtyardProps.ts'
import { HallShell } from './HallShell.ts'
import { NicheWall } from './NicheWall.ts'
import { buildNicheLayout, DEFAULT_FLOOR_CAPACITY, type HallLayout } from './nicheLayout.ts'

export interface HallSceneOptions {
  floor?: number
  onOpenMemorial?: (memorialId: number) => void
  onWallStatus?: (message: string | null) => void
}

/**
 * 1 楼纪念廊：建筑壳、壁龛墙、点击行走。
 * 网络请求只经过 src/api。
 */
export class HallScene {
  readonly scene: THREE.Scene
  readonly camera: THREE.PerspectiveCamera
  readonly renderer: THREE.WebGLRenderer

  private readonly container: HTMLElement
  private readonly shell: HallShell
  private readonly nicheWall: NicheWall
  private readonly avatar: AvatarController
  private readonly props = new THREE.Group()
  private readonly timer = new THREE.Timer()
  private readonly raycaster = new THREE.Raycaster()
  private readonly pointer = new THREE.Vector2()
  private readonly resizeObserver: ResizeObserver
  private readonly onOpenMemorial?: (memorialId: number) => void
  private readonly onWallStatus?: (message: string | null) => void
  private layout: HallLayout
  private readonly floor: number
  private animationId = 0
  private pointerId: number | null = null
  private downX = 0
  private downY = 0
  private lastX = 0
  private lastY = 0
  private downButton = 0
  private dragging = false
  private disposed = false

  constructor(container: HTMLElement, options: HallSceneOptions = {}) {
    this.container = container
    this.floor = options.floor ?? 1
    this.onOpenMemorial = options.onOpenMemorial
    this.onWallStatus = options.onWallStatus

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x243447)
    this.scene.fog = new THREE.Fog(0x243447, 24, 72)

    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 180)
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.domElement.setAttribute('aria-label', '爪迹纪念廊')
    this.renderer.domElement.style.touchAction = 'none'
    container.appendChild(this.renderer.domElement)

    this.addLights()
    this.addStars()

    this.layout = buildNicheLayout(DEFAULT_FLOOR_CAPACITY)
    this.shell = new HallShell(this.layout)
    this.scene.add(this.shell.object)

    this.nicheWall = new NicheWall()
    this.scene.add(this.nicheWall.root)
    this.nicheWall.mount(this.layout)

    this.avatar = new AvatarController(this.layout)
    this.scene.add(this.avatar.object)
    this.scene.add(this.avatar.marker)
    void this.avatar.loadModel()

    this.props.name = 'courtyard-props'
    this.scene.add(this.props)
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
    this.animate()
    void this.loadWall()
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
    this.shell.dispose()
    this.nicheWall.dispose()
    this.avatar.dispose()
    this.props.removeFromParent()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  private publish(layout: HallLayout): void {
    this.container.dataset.anchorCount = String(layout.anchors.length)
    this.container.dataset.floorCapacity = String(layout.capacity)
  }

  private async loadWall(): Promise<void> {
    try {
      const wall = await fetchWall(this.floor)
      if (this.disposed) {
        return
      }
      setCurrentFloor(wall.floor)
      if (wall.capacity !== this.layout.capacity) {
        this.layout = buildNicheLayout(wall.capacity)
        this.shell.rebuild(this.layout)
        this.nicheWall.mount(this.layout)
        this.avatar.setLayout(this.layout)
        this.publish(this.layout)
      }
      this.nicheWall.setItems(wall.items)
      this.onWallStatus?.(null)
    } catch (error) {
      if (this.disposed) {
        return
      }
      const message = error instanceof Error ? error.message : '壁龛暂时没有加载'
      console.warn(message)
      this.onWallStatus?.(message)
    }
  }

  private addLights(): void {
    const hemisphere = new THREE.HemisphereLight(0xd5e2f2, 0x8d6a45, 0.72)
    this.scene.add(hemisphere)

    const ambient = new THREE.AmbientLight(0xf4eadf, 0.38)
    this.scene.add(ambient)

    const directional = new THREE.DirectionalLight(0xffe4c4, 2.6)
    directional.position.set(6, 14, 16)
    directional.castShadow = true
    directional.shadow.mapSize.set(2048, 2048)
    directional.shadow.bias = -0.00035
    const shadowCamera = directional.shadow.camera
    if (shadowCamera instanceof THREE.OrthographicCamera) {
      shadowCamera.near = 0.5
      shadowCamera.far = 52
      shadowCamera.left = -18
      shadowCamera.right = 18
      shadowCamera.top = 18
      shadowCamera.bottom = -18
      shadowCamera.updateProjectionMatrix()
    }
    directional.target.position.set(0, 1.4, 1)
    this.scene.add(directional)
    this.scene.add(directional.target)

    const court = new THREE.PointLight(0xffc48a, 7, 18, 2)
    court.position.set(0, 3.4, 8)
    this.scene.add(court)

    const eave = new THREE.PointLight(0xffd2a4, 5, 14, 2)
    eave.position.set(0, 3.15, 1.4)
    this.scene.add(eave)
  }

  private addStars(): void {
    const count = 160
    const positions = new Float32Array(count * 3)
    let seed = 2068
    const random = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }

    for (let index = 0; index < count; index += 1) {
      const theta = random() * Math.PI * 2
      const lift = 0.2 + random() * 0.8
      const radius = 46 + random() * 20
      positions[index * 3] = Math.cos(theta) * radius
      positions[index * 3 + 1] = 10 + lift * 32
      positions[index * 3 + 2] = Math.sin(theta) * radius
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const stars = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        color: 0xf7f2e8,
        size: 0.15,
        sizeAttenuation: true,
      }),
    )
    stars.name = 'night-stars'
    this.scene.add(stars)
  }

  private readonly handleResize = (): void => {
    const parent = this.renderer.domElement.parentElement
    const width = parent?.clientWidth || window.innerWidth
    const height = parent?.clientHeight || window.innerHeight
    const safeWidth = Math.max(width, 1)
    const safeHeight = Math.max(height, 1)
    this.camera.aspect = safeWidth / safeHeight
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(safeWidth, safeHeight)
  }

  private readonly onContextMenu = (event: Event): void => {
    event.preventDefault()
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 && event.button !== 2) {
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
  }

  private pick(event: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) {
      return
    }
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hits = this.raycaster.intersectObjects([this.nicheWall.root, this.shell.object], true)
    const hit = hits[0]
    if (!hit) {
      return
    }

    const niche = this.nicheWall.classify(hit)
    if (niche?.type === 'candle') {
      this.nicheWall.toggleCandle(niche.memorialId)
      return
    }
    if (niche?.type === 'detail') {
      this.onOpenMemorial?.(niche.memorialId)
      return
    }
    if (niche?.type === 'inert') {
      return
    }
    if (hasKind(hit.object, 'floor')) {
      this.avatar.walkTo(hit.point)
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
        pose: () => ({
          x: scene.avatar.object.position.x,
          y: scene.avatar.object.position.y,
          z: scene.avatar.object.position.z,
          cameraX: scene.camera.position.x,
          cameraY: scene.camera.position.y,
          cameraZ: scene.camera.position.z,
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
        candleLit: (id: number) => scene.nicheWall.isCandleLit(id),
      },
    })
  }

  private animate = (): void => {
    if (this.disposed) {
      return
    }
    this.animationId = window.requestAnimationFrame(this.animate)
    this.timer.update()
    const dt = Math.min(this.timer.getDelta(), 0.05)
    this.avatar.update(dt)
    this.avatar.writeCamera(this.camera, dt)
    this.nicheWall.update(this.timer.getElapsed())
    this.renderer.render(this.scene, this.camera)
  }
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
