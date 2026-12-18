import * as THREE from 'three'
import { createGlowMaterial, createGlowSprite, createRadialTexture } from './glowSprite.ts'

/**
 * 庭院上空的飘雪，外加少量柔和光斑。雪花围着访客回收。
 */
export class SnowField {
  readonly object = new THREE.Group()
  private readonly layers: FlakeLayer[]
  private readonly bokeh: THREE.Sprite[]
  private readonly textures: THREE.Texture[] = []

  constructor() {
    this.object.name = 'snowfall'
    const texture = createRadialTexture()
    this.textures.push(texture)
    this.layers = [
      new FlakeLayer(texture, 1500, 0.16, 0.9, 16),
      new FlakeLayer(texture, 280, 0.38, 0.72, 15),
    ]
    for (const layer of this.layers) {
      this.object.add(layer.points)
    }

    this.bokeh = []
    const specs: Array<[number, number, number, number, number]> = [
      [-6.2, 6.4, 4.2, 2.4, 0xfff6ea],
      [5.4, 7.1, 1.5, 1.8, 0xf4f7ff],
      [-2.8, 8.2, -4.6, 2.8, 0xfff8ef],
      [7.2, 5.6, -6.1, 1.6, 0xe7ecff],
      [-8.4, 6.8, -2.2, 2.1, 0xfff4e2],
      [1.8, 9.4, 6.8, 2.6, 0xf7f4ff],
      [-4.6, 5.2, 8.4, 1.5, 0xfff7ee],
      [9.1, 7.6, 7.2, 2.2, 0xeef2ff],
      [0.8, 8.8, -8.5, 1.9, 0xfff3dd],
      [-9.2, 4.8, 6.5, 1.4, 0xf3f6ff],
    ]
    for (const [x, y, z, size, color] of specs) {
      const material = createGlowMaterial(texture, color, 0.22)
      const sprite = createGlowSprite(material, size)
      sprite.position.set(x, y, z)
      sprite.name = 'bokeh'
      sprite.userData = {
        originX: x,
        originY: y,
        originZ: z,
        phase: Math.random() * Math.PI * 2,
        spin: 0.15 + Math.random() * 0.2,
      }
      this.bokeh.push(sprite)
      this.object.add(sprite)
    }
  }

  update(dt: number, time: number, focusX: number, focusZ: number): void {
    for (const layer of this.layers) {
      layer.update(dt, time, focusX, focusZ)
    }
    for (const sprite of this.bokeh) {
      const phase = Number(sprite.userData.phase)
      const spin = Number(sprite.userData.spin)
      const originX = Number(sprite.userData.originX)
      const originY = Number(sprite.userData.originY)
      const originZ = Number(sprite.userData.originZ)
      sprite.position.set(
        originX + Math.sin(time * spin + phase) * 0.8,
        originY + Math.sin(time * spin * 0.6 + phase) * 0.35,
        originZ + Math.cos(time * spin * 0.8 + phase) * 0.6,
      )
    }
  }

  dispose(): void {
    for (const layer of this.layers) {
      layer.dispose()
    }
    for (const sprite of this.bokeh) {
      const material = sprite.material
      if (material instanceof THREE.Material) {
        material.dispose()
      }
    }
    for (const texture of this.textures) {
      texture.dispose()
    }
    this.object.removeFromParent()
  }
}

class FlakeLayer {
  readonly points: THREE.Points
  private readonly positions: Float32Array
  private readonly speeds: Float32Array
  private readonly drift: Float32Array
  private readonly half: number

  constructor(texture: THREE.Texture, count: number, size: number, opacity: number, half: number) {
    this.half = half
    this.positions = new Float32Array(count * 3)
    this.speeds = new Float32Array(count)
    this.drift = new Float32Array(count)
    for (let index = 0; index < count; index += 1) {
      this.reset(index, 0, 0, true)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
    this.points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        color: 0xf7f9ff,
        size,
        map: texture,
        transparent: true,
        opacity,
        depthWrite: false,
        sizeAttenuation: true,
        fog: false,
      }),
    )
    this.points.frustumCulled = false
    this.points.raycast = () => {}
    this.points.name = 'snow-flakes'
  }

  update(dt: number, time: number, focusX: number, focusZ: number): void {
    const positions = this.positions
    for (let index = 0; index < this.speeds.length; index += 1) {
      const offset = index * 3
      const x = (positions[offset] ?? 0) + Math.sin(time * 0.65 + (this.drift[index] ?? 0)) * 0.45 * dt
      const y = (positions[offset + 1] ?? 0) - (this.speeds[index] ?? 1) * dt
      const z = (positions[offset + 2] ?? 0) + Math.cos(time * 0.4 + (this.drift[index] ?? 0)) * 0.2 * dt
      const outside =
        y < 0.15 ||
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
  }

  private reset(index: number, focusX: number, focusZ: number, fillHeight: boolean): void {
    const offset = index * 3
    this.positions[offset] = focusX + (Math.random() - 0.5) * this.half * 2
    this.positions[offset + 1] = fillHeight ? 0.4 + Math.random() * 10 : 8.4 + Math.random() * 2.8
    this.positions[offset + 2] = focusZ + (Math.random() - 0.5) * this.half * 2
    this.speeds[index] = 1.15 + Math.random() * 1.7
    this.drift[index] = Math.random() * Math.PI * 2
  }
}
