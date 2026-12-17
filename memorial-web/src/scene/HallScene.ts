import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

/**
 * M0 大厅空场景：灯光、地面、轨道控制。
 * 不在这里发网络请求，数据一律走 src/api。
 */
export class HallScene {
  readonly scene: THREE.Scene
  readonly camera: THREE.PerspectiveCamera
  readonly renderer: THREE.WebGLRenderer
  readonly controls: OrbitControls

  private animationId = 0
  private readonly resizeObserver: ResizeObserver

  constructor(container: HTMLElement) {
    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x1e2836)
    this.scene.fog = new THREE.Fog(0x1e2836, 16, 42)

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200)
    this.camera.position.set(7.2, 5.4, 8.4)

    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.shadowMap.enabled = true
    // r187 起 PCFShadowMap 本身已是软阴影。PCFSoftShadowMap 已移除，继续赋值只会在控制台报警。
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    container.appendChild(this.renderer.domElement)

    const ambient = new THREE.AmbientLight(0xd5e2f2, 0.45)
    this.scene.add(ambient)

    const directional = new THREE.DirectionalLight(0xffe4c2, 2.2)
    directional.position.set(8, 12, 5)
    directional.castShadow = true
    directional.shadow.mapSize.set(1024, 1024)
    const shadowCamera = directional.shadow.camera
    if (shadowCamera instanceof THREE.OrthographicCamera) {
      shadowCamera.near = 0.5
      shadowCamera.far = 40
      shadowCamera.left = -12
      shadowCamera.right = 12
      shadowCamera.top = 12
      shadowCamera.bottom = -12
      shadowCamera.updateProjectionMatrix()
    }
    this.scene.add(directional)

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.MeshStandardMaterial({
        color: 0xb7a892,
        roughness: 0.92,
        metalness: 0,
      }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    this.scene.add(ground)

    // 灯光参照体：让平行光的明暗和投影在空场景里看得见。不是纪念物。
    const marker = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.5, 1.5),
      new THREE.MeshStandardMaterial({
        color: 0xd08a4c,
        roughness: 0.7,
        metalness: 0.04,
      }),
    )
    marker.position.y = 0.25
    marker.castShadow = true
    marker.receiveShadow = true
    this.scene.add(marker)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.target.set(0, 0.2, 0)
    this.controls.maxPolarAngle = Math.PI / 2 - 0.08
    this.controls.minDistance = 3
    this.controls.maxDistance = 28
    this.controls.update()

    this.resizeObserver = new ResizeObserver(this.handleResize)
    this.resizeObserver.observe(container)
    window.addEventListener('resize', this.handleResize)
    this.handleResize()
    this.animate()
  }

  dispose(): void {
    cancelAnimationFrame(this.animationId)
    this.resizeObserver.disconnect()
    window.removeEventListener('resize', this.handleResize)
    this.controls.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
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

  private animate = (): void => {
    this.animationId = window.requestAnimationFrame(this.animate)
    this.controls.update()
    this.renderer.render(this.scene, this.camera)
  }
}
