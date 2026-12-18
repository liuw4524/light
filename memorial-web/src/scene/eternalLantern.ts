import * as THREE from 'three'
import { createGlowMaterial, createGlowSprite, createRadialTexture } from './glowSprite.ts'

export interface EternalLamp {
  object: THREE.Group
  pulse: (time: number) => void
  dispose: () => void
}

/**
 * 原创长明灯：方玻璃灯笼，和细蜡烛不是同一种东西。
 * 调用方决定放在哪一只纪念上，避免亮到旁边。
 */
export function createEternalLantern(lightDistance = 0.45): EternalLamp {
  const object = new THREE.Group()
  object.name = 'eternal-lantern'

  const ownedGeometry: THREE.BufferGeometry[] = []
  const ownedMaterial: THREE.Material[] = []
  const glowTexture = createRadialTexture()

  const metal = new THREE.MeshStandardMaterial({
    color: 0x8c6239,
    roughness: 0.38,
    metalness: 0.64,
  })
  const glass = new THREE.MeshStandardMaterial({
    color: 0xffe1a8,
    emissive: 0xffb03a,
    emissiveIntensity: 2.4,
    roughness: 0.22,
    metalness: 0,
    transparent: true,
    opacity: 0.92,
  })
  ownedMaterial.push(metal, glass)

  const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.07, 0.03, 8), ownedGeometry), metal)
  base.position.y = 0.015
  const cap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.07, 0.05, 0.04, 8), ownedGeometry), metal)
  cap.position.y = 0.3
  const roof = new THREE.Mesh(track(new THREE.ConeGeometry(0.09, 0.07, 8), ownedGeometry), metal)
  roof.position.y = 0.35
  const body = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, 0.16, 0.09), ownedGeometry), glass)
  body.position.y = 0.18
  const halo = createGlowSprite(createGlowMaterial(glowTexture, 0xffc56a, 0.9), 0.34)
  halo.position.y = 0.18
  const light = new THREE.PointLight(0xffc56a, 1.15, lightDistance, 2)
  light.position.y = 0.18
  light.castShadow = false

  object.add(base, cap, roof, body, halo, light)

  const pulse = (time: number): void => {
    const wave = 0.9 + Math.sin(time * 2.1) * 0.1
    glass.emissiveIntensity = 2.15 + wave * 0.55
    light.intensity = 0.95 + wave * 0.35
  }

  const dispose = (): void => {
    object.removeFromParent()
    for (const geometry of ownedGeometry) {
      geometry.dispose()
    }
    for (const material of ownedMaterial) {
      material.dispose()
    }
    halo.material.dispose()
    glowTexture.dispose()
  }

  return { object, pulse, dispose }
}

/**
 * 贴在这一只相框上的常亮：照片一圈暖边，左下角一盏小灯笼。
 * 坐标落在这张拍立得里面，不伸到旁边那一只。
 */
export function createWallEternalMark(): EternalLamp {
  const object = new THREE.Group()
  object.name = 'wall-eternal'
  const lantern = createEternalLantern(0.22)
  lantern.object.scale.setScalar(0.48)
  lantern.object.position.set(-0.1, 0.04, -0.06)

  const rimMaterial = new THREE.MeshStandardMaterial({
    color: 0x6a3c16,
    emissive: 0xffc56a,
    emissiveIntensity: 3.4,
    roughness: 0.35,
  })
  const bars: THREE.Mesh[] = []
  const specs: Array<[number, number, number, number, number]> = [
    [0.24, 0.022, 0.012, 0, 0.346],
    [0.24, 0.022, 0.012, 0, 0.104],
    [0.022, 0.264, 0.012, -0.12, 0.225],
    [0.022, 0.264, 0.012, 0.12, 0.225],
  ]
  for (const [width, height, depth, x, y] of specs) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), rimMaterial)
    bar.position.set(x, y, -0.02)
    bars.push(bar)
    object.add(bar)
  }
  const glowTexture = createRadialTexture()
  const halo = createGlowSprite(createGlowMaterial(glowTexture, 0xffb15a, 0.85), 0.42)
  halo.position.set(0, 0.225, -0.004)
  object.add(halo, lantern.object)

  const pulse = (time: number): void => {
    lantern.pulse(time)
    rimMaterial.emissiveIntensity = 1.85 + Math.sin(time * 2.1) * 0.25
  }

  const dispose = (): void => {
    object.removeFromParent()
    for (const bar of bars) {
      bar.geometry.dispose()
    }
    rimMaterial.dispose()
    halo.material.dispose()
    glowTexture.dispose()
    lantern.dispose()
  }

  return { object, pulse, dispose }
}

function track(geometry: THREE.BufferGeometry, owned: THREE.BufferGeometry[]): THREE.BufferGeometry {
  owned.push(geometry)
  return geometry
}
