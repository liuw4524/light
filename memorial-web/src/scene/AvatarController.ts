import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {
  buildWalkRoute,
  cameraPullScale,
  isInsideHouse,
  type HallLayout,
  type WalkPoint,
} from './nicheLayout.ts'

const LOOK_PITCH_MIN = 0.16
const LOOK_PITCH_MAX = 0.92
const DISTANCE_MIN = 3.5
const DEFAULT_LOOK_PITCH = 0.34
const DEFAULT_DISTANCE = 7
const DISTANCE_MAX = 10.5
const FOV_WIDEN_MAX = 12
const WALK_SPEED = 4.4
const COURT_CAMERA_LIMIT = 10.38
const COURT_VISITOR_LIMIT = 9.6

const loader = new GLTFLoader()

/**
 * 点击地面后沿廊道走到落点，镜头留在角色后上方。
 * 拖拽只改环顾角，不会把镜头带到地面以下。
 */
export class AvatarController {
  readonly object = new THREE.Group()
  readonly marker: THREE.Mesh
  private layout: HallLayout
  private route: WalkPoint[] = []
  private routeIndex = 0
  private lookYaw = 0
  private lookPitch = DEFAULT_LOOK_PITCH
  private distance = DEFAULT_DISTANCE
  private fovWiden = 0
  private bob = 0
  private moving = false
  private followBehind = false
  private readonly fallback: THREE.Group
  private readonly cameraTarget = new THREE.Vector3()
  private readonly desiredCamera = new THREE.Vector3()

  constructor(layout: HallLayout) {
    this.layout = layout
    this.object.name = 'visitor'
    this.object.position.set(layout.spawn.x, 0, layout.spawn.z)
    this.fallback = createFallbackVisitor()
    this.object.add(this.fallback)

    const markerMaterial = new THREE.MeshBasicMaterial({
      color: 0xe2a15a,
      transparent: true,
      opacity: 0.9,
    })
    this.marker = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 8, 24), markerMaterial)
    this.marker.rotation.x = Math.PI / 2
    this.marker.visible = false
    this.marker.raycast = () => {}
  }

  setLayout(layout: HallLayout): void {
    this.layout = layout
    this.route = []
    this.routeIndex = 0
    this.moving = false
    this.marker.visible = false
    const clamped = {
      x: THREE.MathUtils.clamp(this.object.position.x, layout.bounds.minX, layout.bounds.maxX),
      z: THREE.MathUtils.clamp(this.object.position.z, layout.bounds.minZ, layout.bounds.maxZ),
    }
    this.object.position.x = clamped.x
    this.object.position.z = clamped.z
  }

  async loadModel(): Promise<void> {
    try {
      const gltf = await loader.loadAsync('/models/characters/visitor-female-a.glb')
      const model = gltf.scene
      fitHeight(model, 1.32)
      model.rotation.y = Math.PI
      model.traverse((child) => {
        if (child.name === 'arm-left') {
          child.rotation.z = -1.15
        }
        if (child.name === 'arm-right') {
          child.rotation.z = 1.15
        }
        if (child instanceof THREE.Mesh) {
          child.castShadow = true
          child.receiveShadow = true
        }
      })
      this.object.add(model)
      this.fallback.visible = false
    } catch (error) {
      console.warn('访客模型没有载入，改用简影。', error)
    }
  }

  walkTo(point: THREE.Vector3): void {
    const route = buildWalkRoute(this.object.position, point, this.layout)
    this.route = route
    this.routeIndex = 0
    this.moving = route.length > 0
    this.followBehind = this.moving
    const last = route[route.length - 1]
    if (last) {
      this.marker.position.set(last.x, 0.04, last.z)
      this.marker.visible = true
    }
  }

  applyLook(dx: number, dy: number): void {
    this.followBehind = false
    this.lookYaw -= dx * 0.005
    this.lookPitch = THREE.MathUtils.clamp(
      this.lookPitch + dy * 0.0035,
      LOOK_PITCH_MIN,
      LOOK_PITCH_MAX,
    )
  }

  applyZoom(deltaY: number): void {
    if (deltaY > 0) {
      if (this.distance < DEFAULT_DISTANCE) {
        this.distance = Math.min(DEFAULT_DISTANCE, this.distance + deltaY * 0.0045)
        return
      }
      this.distance = THREE.MathUtils.clamp(this.distance + deltaY * 0.0045, DISTANCE_MIN, DISTANCE_MAX)
      this.fovWiden = THREE.MathUtils.clamp(this.fovWiden + deltaY * 0.012, 0, FOV_WIDEN_MAX)
      return
    }
    if (this.fovWiden > 0) {
      this.fovWiden = THREE.MathUtils.clamp(this.fovWiden + deltaY * 0.012, 0, FOV_WIDEN_MAX)
      if (this.fovWiden > 0) {
        return
      }
    }
    this.distance = THREE.MathUtils.clamp(this.distance + deltaY * 0.0045, DISTANCE_MIN, DISTANCE_MAX)
  }

  widenFov(): number {
    return this.fovWiden
  }

  frame(yaw: number, pitch: number, distance: number): void {
    this.lookYaw = yaw
    this.lookPitch = THREE.MathUtils.clamp(pitch, LOOK_PITCH_MIN, LOOK_PITCH_MAX)
    this.distance = THREE.MathUtils.clamp(distance, DISTANCE_MIN, DISTANCE_MAX)
    this.fovWiden = 0
  }

  /** 回到一楼默认进场：站回出生点，镜头停在后上方的默认距离。 */
  restoreEntrance(): void {
    this.halt()
    this.object.position.set(this.layout.spawn.x, 0, this.layout.spawn.z)
    this.object.rotation.y = 0
    this.lookYaw = 0
    this.lookPitch = DEFAULT_LOOK_PITCH
    this.distance = DEFAULT_DISTANCE
    this.fovWiden = 0
    this.followBehind = false
  }

  halt(): void {
    this.route = []
    this.routeIndex = 0
    this.moving = false
    this.marker.visible = false
    this.object.position.y = 0
  }

  update(dt: number): void {
    const waypoint = this.route[this.routeIndex]
    if (!waypoint) {
      this.moving = false
      this.object.position.y = 0
      this.marker.visible = false
      return
    }

    const dx = waypoint.x - this.object.position.x
    const dz = waypoint.z - this.object.position.z
    const distance = Math.hypot(dx, dz)
    if (distance < 0.07) {
      this.object.position.x = waypoint.x
      this.object.position.z = waypoint.z
      this.routeIndex += 1
      if (this.routeIndex >= this.route.length) {
        this.moving = false
        this.marker.visible = false
        this.object.position.y = 0
      }
      return
    }

    const step = Math.min(distance, WALK_SPEED * dt)
    this.object.position.x += (dx / distance) * step
    this.object.position.z += (dz / distance) * step
    this.object.rotation.y = Math.atan2(-dx, -dz)
    if (this.followBehind) {
      this.lookYaw = lerpAngle(this.lookYaw, this.object.rotation.y, 1 - Math.exp(-10 * dt))
    }
    this.bob += dt * 9
    this.object.position.y = Math.abs(Math.sin(this.bob)) * 0.035
    this.moving = true
  }

  writeCamera(camera: THREE.PerspectiveCamera, dt: number): void {
    const horizontal = Math.cos(this.lookPitch) * this.distance
    this.desiredCamera.set(
      this.object.position.x + Math.sin(this.lookYaw) * horizontal,
      this.object.position.y + Math.sin(this.lookPitch) * this.distance,
      this.object.position.z + Math.cos(this.lookYaw) * horizontal,
    )
    if (this.desiredCamera.y < 0.7) {
      this.desiredCamera.y = 0.7
    }

    this.keepCameraOutside(horizontal)
    this.keepCameraInCourtyard()

    const inside = isInsideHouse(camera.position.x, camera.position.z, this.layout.houses)
    const blend = inside ? 1 : 1 - Math.exp(-12 * dt)
    camera.position.lerp(this.desiredCamera, blend)
    if (camera.position.y < 0.7) {
      camera.position.y = 0.7
    }

    const lookAhead = 5.2
    this.cameraTarget.set(
      this.object.position.x - Math.sin(this.lookYaw) * lookAhead,
      2.35,
      this.object.position.z - Math.cos(this.lookYaw) * lookAhead,
    )
    camera.lookAt(this.cameraTarget)
  }

  private keepCameraOutside(horizontal: number): void {
    const houses = this.layout.houses
    const clear = (x: number, z: number): boolean =>
      cameraPullScale(this.object.position.x, this.object.position.z, x, z, houses) > 0.98
    if (clear(this.desiredCamera.x, this.desiredCamera.z)) {
      return
    }

    const y = this.desiredCamera.y
    for (const scale of [0.92, 0.84, 0.76, 0.68, 0.6, 0.52]) {
      const pulled = horizontal * scale
      const x = this.object.position.x + Math.sin(this.lookYaw) * pulled
      const z = this.object.position.z + Math.cos(this.lookYaw) * pulled
      if (clear(x, z)) {
        this.desiredCamera.set(x, y, z)
        return
      }
    }

    for (const offset of [0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) {
      const yaw = this.lookYaw + offset
      const x = this.object.position.x + Math.sin(yaw) * horizontal
      const z = this.object.position.z + Math.cos(yaw) * horizontal
      if (clear(x, z)) {
        this.lookYaw = yaw
        this.desiredCamera.set(x, y, z)
        return
      }
    }

    const pull = cameraPullScale(
      this.object.position.x,
      this.object.position.z,
      this.desiredCamera.x,
      this.desiredCamera.z,
      houses,
    )
    this.desiredCamera.x = this.object.position.x + (this.desiredCamera.x - this.object.position.x) * pull
    this.desiredCamera.z = this.object.position.z + (this.desiredCamera.z - this.object.position.z) * pull
    if (this.desiredCamera.y < 1.2) {
      this.desiredCamera.y = 1.2
    }
  }

  private keepCameraInCourtyard(): void {
    const visitorRadius = Math.hypot(this.object.position.x, this.object.position.z)
    if (visitorRadius > COURT_VISITOR_LIMIT) {
      return
    }
    const cameraRadius = Math.hypot(this.desiredCamera.x, this.desiredCamera.z)
    if (cameraRadius <= COURT_CAMERA_LIMIT) {
      return
    }

    const dx = this.desiredCamera.x - this.object.position.x
    const dz = this.desiredCamera.z - this.object.position.z
    const span = Math.hypot(dx, dz)
    if (span < 0.05) {
      return
    }

    let low = 0
    let high = 1
    for (let step = 0; step < 14; step += 1) {
      const mid = (low + high) / 2
      const x = this.object.position.x + dx * mid
      const z = this.object.position.z + dz * mid
      if (Math.hypot(x, z) <= COURT_CAMERA_LIMIT) {
        low = mid
      } else {
        high = mid
      }
    }
    this.desiredCamera.x = this.object.position.x + dx * low
    this.desiredCamera.z = this.object.position.z + dz * low
  }

  get isMoving(): boolean {
    return this.moving
  }

  dispose(): void {
    this.marker.geometry.dispose()
    const material = this.marker.material
    if (material instanceof THREE.Material) {
      material.dispose()
    }
    this.object.removeFromParent()
    this.marker.removeFromParent()
  }
}

function lerpAngle(from: number, to: number, t: number): number {
  let delta = to - from
  while (delta > Math.PI) {
    delta -= Math.PI * 2
  }
  while (delta < -Math.PI) {
    delta += Math.PI * 2
  }
  return from + delta * t
}

function fitHeight(object: THREE.Object3D, height: number): void {
  object.position.set(0, 0, 0)
  object.scale.set(1, 1, 1)
  object.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(object)
  const size = box.getSize(new THREE.Vector3())
  const factor = height / Math.max(size.y, 0.0001)
  object.scale.multiplyScalar(factor)
  object.updateMatrixWorld(true)
  const fitted = new THREE.Box3().setFromObject(object)
  object.position.y -= fitted.min.y
}

function createFallbackVisitor(): THREE.Group {
  const group = new THREE.Group()
  const cloth = new THREE.MeshStandardMaterial({ color: 0xc47b4a, roughness: 0.7 })
  const skin = new THREE.MeshStandardMaterial({ color: 0xe6c2a2, roughness: 0.65 })
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.62, 4, 8), cloth)
  body.position.y = 0.78
  body.castShadow = true
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), skin)
  head.position.y = 1.32
  head.castShadow = true
  group.add(body, head)
  return group
}
