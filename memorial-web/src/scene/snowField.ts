import * as THREE from 'three'
import { createRadialTexture } from './glowSprite.ts'

/**
 * 庭院上空的飘雪。雪花围着访客回收，走到纪念廊深处也还能看见。
 */
export class SnowField {
  readonly points: THREE.Points
  private readonly positions: Float32Array
  private readonly speeds: Float32Array
  private readonly drift: Float32Array
  private readonly texture: THREE.Texture
  private readonly half = 9

  constructor(count = 1100) {
    this.positions = new Float32Array(count * 3)
    this.speeds = new Float32Array(count)
    this.drift = new Float32Array(count)
    for (let index = 0; index < count; index += 1) {
      this.reset(index, 0, 0, true)
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
    this.texture = createRadialTexture()
    const material = new THREE.PointsMaterial({
      color: 0xf4f7ff,
      size: 0.13,
      map: this.texture,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      sizeAttenuation: true,
      fog: false,
    })
    this.points = new THREE.Points(geometry, material)
    this.points.name = 'snowfall'
    this.points.frustumCulled = false
    this.points.raycast = () => {}
  }

  update(dt: number, time: number, focusX: number, focusZ: number): void {
    const positions = this.positions
    for (let index = 0; index < this.speeds.length; index += 1) {
      const offset = index * 3
      const x = (positions[offset] ?? 0) + Math.sin(time * 0.7 + this.drift[index]!) * 0.28 * dt
      let y = (positions[offset + 1] ?? 0) - (this.speeds[index] ?? 1) * dt
      const z = positions[offset + 2] ?? 0
      const outside =
        y < 0.05 ||
        Math.abs(x - focusX) > this.half ||
        Math.abs(z - focusZ) > this.half
      if (outside) {
        this.reset(index, focusX, focusZ, false)
        continue
      }
      positions[offset] = x
      positions[offset + 1] = y
      positions[offset + 2] = z
    }
    const attribute = this.points.geometry.getAttribute('position')
    if (attribute) {
      attribute.needsUpdate = true
    }
  }

  dispose(): void {
    this.points.geometry.dispose()
    const material = this.points.material
    if (material instanceof THREE.Material) {
      material.dispose()
    }
    this.texture.dispose()
    this.points.removeFromParent()
  }

  private reset(index: number, focusX: number, focusZ: number, fillHeight: boolean): void {
    const offset = index * 3
    this.positions[offset] = focusX + (Math.random() - 0.5) * this.half * 2
    this.positions[offset + 1] = fillHeight ? Math.random() * 9.5 : 8.2 + Math.random() * 2.4
    this.positions[offset + 2] = focusZ + (Math.random() - 0.5) * this.half * 2
    this.speeds[index] = 0.85 + Math.random() * 1.35
    this.drift[index] = Math.random() * Math.PI * 2
  }
}
