import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { HallLayout } from './nicheLayout.ts'

const loader = new GLTFLoader()

interface PropPlacement {
  url: string
  height: number
  x: number
  z: number
  rotation: number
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

async function loadTemplate(url: string, height: number): Promise<THREE.Object3D | null> {
  try {
    const gltf = await loader.loadAsync(url)
    const template = gltf.scene
    fitHeight(template, height)
    template.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true
        child.receiveShadow = true
      }
    })
    return template
  } catch (error) {
    console.warn(`陈设没有载入：${url}`, error)
    return null
  }
}

/**
 * 前院陈设只用仓库里的 CC0 模型。不放需要署名的 CC-BY 礼物。
 */
export async function mountCourtyardProps(parent: THREE.Group, layout: HallLayout): Promise<void> {
  const z = layout.spawn.z
  const gate = layout.court.maxZ
  const placements: PropPlacement[] = [
    { url: '/models/furniture/bench.glb', height: 0.72, x: 4.7, z: z + 1.35, rotation: -Math.PI / 2 },
    { url: '/models/furniture/bench.glb', height: 0.72, x: 4.7, z: z - 1.15, rotation: -Math.PI / 2 },
    { url: '/models/nature/tree-round.glb', height: 3.1, x: -7.4, z: gate - 2.5, rotation: 0.4 },
    { url: '/models/nature/tree-round.glb', height: 2.7, x: 7.2, z: gate - 2.8, rotation: -0.2 },
    { url: '/models/nature/lamp-post.glb', height: 2.45, x: -3.15, z: gate - 3.6, rotation: 0 },
    { url: '/models/nature/lamp-post.glb', height: 2.45, x: 3.15, z: gate - 3.6, rotation: 0 },
    { url: '/models/furniture/potted-plant.glb', height: 0.72, x: -3.55, z: z - 1.7, rotation: 0.6 },
    { url: '/models/furniture/potted-plant.glb', height: 0.64, x: 3.7, z: z + 2.3, rotation: -0.4 },
    { url: '/models/nature/bush.glb', height: 0.55, x: -6.6, z: z + 1.8, rotation: 0.2 },
    { url: '/models/nature/bush.glb', height: 0.48, x: 6.4, z: z - 2.1, rotation: 1 },
  ]

  const templates = new Map<string, THREE.Object3D>()
  for (const placement of placements) {
    const key = `${placement.url}:${placement.height}`
    if (!templates.has(key)) {
      const template = await loadTemplate(placement.url, placement.height)
      if (template) {
        templates.set(key, template)
      }
    }

    const template = templates.get(key)
    if (!template) {
      continue
    }

    const clone = template.clone(true)
    clone.position.x = placement.x
    clone.position.z = placement.z
    clone.rotation.y = placement.rotation
    parent.add(clone)
  }
}
