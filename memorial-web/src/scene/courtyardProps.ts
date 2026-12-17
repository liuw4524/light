import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { benchSpots, lampPosts } from './courtyardPlan.ts'
import { createGlowMaterial, createGlowSprite, createRadialTexture } from './glowSprite.ts'
import type { HallLayout } from './nicheLayout.ts'

const loader = new GLTFLoader()

interface PropBag {
  geometries: THREE.BufferGeometry[]
  materials: THREE.Material[]
  textures: THREE.Texture[]
}

let mountToken = 0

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

/**
 * 庭院陈设：发光圣诞树、长椅、路灯。先放程序化物件，远处再补 CC0 松树。
 */
export async function mountCourtyardProps(parent: THREE.Group, layout: HallLayout): Promise<void> {
  const token = ++mountToken
  disposeCourtyardProps(parent)
  const bag = createBag(parent)
  addChristmasTree(parent, layout, bag)
  addBenches(parent, layout, bag)
  addLamps(parent, layout, bag)
  await addPines(parent, layout, token)
}

export function disposeCourtyardProps(parent: THREE.Group): void {
  const bag = parent.userData.furnishings as PropBag | undefined
  if (bag) {
    for (const geometry of bag.geometries) {
      geometry.dispose()
    }
    for (const material of bag.materials) {
      material.dispose()
    }
    for (const texture of bag.textures) {
      texture.dispose()
    }
  }
  parent.userData.furnishings = undefined
  parent.clear()
}

function createBag(parent: THREE.Group): PropBag {
  const bag: PropBag = { geometries: [], materials: [], textures: [] }
  parent.userData.furnishings = bag
  return bag
}

function geo<T extends THREE.BufferGeometry>(bag: PropBag, geometry: T): T {
  bag.geometries.push(geometry)
  return geometry
}

function mat<T extends THREE.Material>(bag: PropBag, material: T): T {
  bag.materials.push(material)
  return material
}

function addChristmasTree(parent: THREE.Group, layout: HallLayout, bag: PropBag): void {
  const group = new THREE.Group()
  group.name = 'christmas-tree'
  group.position.set(layout.plaza.x, 0, layout.plaza.z)
  group.userData = { kind: 'scenery' }

  const wood = mat(bag, new THREE.MeshStandardMaterial({
    color: 0x5a3a24,
    roughness: 0.8,
    emissive: 0x1a0c06,
    emissiveIntensity: 0.2,
  }))
  const leaf = mat(bag, new THREE.MeshStandardMaterial({
    color: 0x1b6a3c,
    roughness: 0.62,
    emissive: 0x145c30,
    emissiveIntensity: 0.85,
  }))
  const trunk = new THREE.Mesh(geo(bag, new THREE.CylinderGeometry(0.14, 0.2, 0.72, 8)), wood)
  trunk.position.y = 0.36
  trunk.castShadow = true
  group.add(trunk)

  const foliage = new THREE.Group()
  foliage.name = 'tree-foliage'
  const branch = geo(bag, new THREE.ConeGeometry(0.42, 1.15, 7))
  for (let index = 0; index < 28; index += 1) {
    const t = index / 28
    const y = 0.85 + t * 3.15
    const ring = 1.15 * (1 - t * 0.55)
    const angle = index * 2.399
    const cone = new THREE.Mesh(branch, leaf)
    cone.position.set(Math.cos(angle) * ring * 0.85, y, Math.sin(angle) * ring * 0.85)
    cone.rotation.z = Math.cos(angle) * 0.9
    cone.rotation.x = Math.sin(angle) * 0.75
    cone.castShadow = true
    foliage.add(cone)
  }
  group.add(foliage)

  const ornamentGeo = geo(bag, new THREE.SphereGeometry(0.09, 8, 8))
  const ornamentColors = [0xc4473a, 0xf2d48a, 0xefe7d8, 0xd4724a]
  const ornaments = ornamentColors.map((color) => mat(bag, new THREE.MeshStandardMaterial({
    color,
    roughness: 0.35,
    emissive: color,
    emissiveIntensity: 0.25,
  })))
  for (let index = 0; index < 16; index += 1) {
    const t = index / 16
    const y = 1.05 + t * 2.7
    const ring = 0.85 * (1 - t * 0.6)
    const angle = index * 2.1
    const ball = new THREE.Mesh(ornamentGeo, ornaments[index % ornaments.length] ?? ornaments[0]!)
    ball.position.set(Math.cos(angle) * ring, y, Math.sin(angle) * ring)
    foliage.add(ball)
  }

  const glowTexture = createRadialTexture()
  bag.textures.push(glowTexture)
  const bulbGeo = geo(bag, new THREE.SphereGeometry(0.055, 8, 8))
  const bulbColors = [0xffe7a8, 0xfff6d4, 0xffb15a, 0xffd27a]
  const bulbMaterials = bulbColors.map((color) => mat(bag, new THREE.MeshBasicMaterial({ color })))
  const stringGlow = mat(bag, createGlowMaterial(glowTexture, 0xffc27a, 0.72))
  for (let index = 0; index < 42; index += 1) {
    const t = index / 42
    const y = 0.78 + t * 3.35
    const radius = 1.22 * (1 - t * 0.78)
    const angle = t * Math.PI * 9.2
    const bulb = new THREE.Mesh(bulbGeo, bulbMaterials[index % bulbMaterials.length] ?? bulbMaterials[0]!)
    bulb.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
    const halo = createGlowSprite(stringGlow, 1.15)
    halo.position.copy(bulb.position)
    group.add(bulb, halo)
  }

  const bodyGlow = mat(bag, createGlowMaterial(glowTexture, 0xffb35a, 0.34))
  for (const [height, size] of [[1.45, 4.4], [2.45, 3.8], [3.35, 2.8]] as const) {
    const body = createGlowSprite(bodyGlow, size)
    body.position.y = height
    group.add(body)
  }

  const lowLight = new THREE.PointLight(0xffb15a, 5, 5.5, 2)
  lowLight.position.y = 1.55
  const midLight = new THREE.PointLight(0xffc98a, 6, 6, 2)
  midLight.position.y = 2.65
  group.add(lowLight, midLight)

  const star = new THREE.Mesh(
    geo(bag, new THREE.OctahedronGeometry(0.16, 0)),
    mat(bag, new THREE.MeshBasicMaterial({ color: 0xffe7a2 })),
  )
  star.position.y = 4.32
  star.rotation.y = 0.4
  group.add(star)

  const starGlow = mat(bag, createGlowMaterial(glowTexture, 0xffe3a0, 0.95))
  const starSprite = createGlowSprite(starGlow, 1.45)
  starSprite.position.y = 4.32
  group.add(starSprite)

  parent.add(group)
}

function addBenches(parent: THREE.Group, layout: HallLayout, bag: PropBag): void {
  const wood = mat(bag, new THREE.MeshStandardMaterial({
    color: 0x7a4b30,
    roughness: 0.78,
    emissive: 0x2a140c,
    emissiveIntensity: 0.18,
  }))
  const seatGeo = geo(bag, new THREE.BoxGeometry(1.08, 0.08, 0.36))
  const backGeo = geo(bag, new THREE.BoxGeometry(1.08, 0.38, 0.06))
  const legGeo = geo(bag, new THREE.BoxGeometry(0.08, 0.4, 0.08))

  for (const spot of benchSpots(layout)) {
    const group = new THREE.Group()
    group.position.set(spot.x, 0, spot.z)
    group.rotation.y = spot.yaw
    group.name = 'bench'
    group.userData = { kind: 'scenery' }

    const seat = new THREE.Mesh(seatGeo, wood)
    seat.position.y = 0.42
    seat.castShadow = true
    seat.receiveShadow = true
    const back = new THREE.Mesh(backGeo, wood)
    back.position.set(0, 0.68, -0.15)
    back.castShadow = true
    group.add(seat, back)
    for (const x of [-0.46, 0.46]) {
      for (const z of [-0.12, 0.12]) {
        const leg = new THREE.Mesh(legGeo, wood)
        leg.position.set(x, 0.2, z)
        leg.castShadow = true
        group.add(leg)
      }
    }
    parent.add(group)
  }
}

function addLamps(parent: THREE.Group, layout: HallLayout, bag: PropBag): void {
  const wood = mat(bag, new THREE.MeshStandardMaterial({
    color: 0x4a3020,
    roughness: 0.8,
  }))
  const lanternMat = mat(bag, new THREE.MeshStandardMaterial({
    color: 0xffe7c2,
    emissive: 0xffb15e,
    emissiveIntensity: 2.2,
    roughness: 0.32,
  }))
  const glowTexture = createRadialTexture()
  bag.textures.push(glowTexture)
  const glowMat = mat(bag, createGlowMaterial(glowTexture, 0xffc27a, 0.82))
  const postGeo = geo(bag, new THREE.CylinderGeometry(0.05, 0.07, 2.2, 8))
  const headGeo = geo(bag, new THREE.BoxGeometry(0.22, 0.3, 0.22))
  const capGeo = geo(bag, new THREE.BoxGeometry(0.32, 0.06, 0.32))

  for (const spot of lampPosts(layout)) {
    const group = new THREE.Group()
    group.position.set(spot.x, 0, spot.z)
    group.name = 'lamp-post'
    group.userData = { kind: 'scenery' }

    const post = new THREE.Mesh(postGeo, wood)
    post.position.y = 1.1
    post.castShadow = true
    const head = new THREE.Mesh(headGeo, lanternMat)
    head.position.y = 2.28
    const cap = new THREE.Mesh(capGeo, wood)
    cap.position.y = 2.48
    const glow = createGlowSprite(glowMat, 1.9)
    glow.position.y = 2.28
    group.add(post, head, cap, glow)
    parent.add(group)
  }
}

async function addPines(parent: THREE.Group, layout: HallLayout, token: number): Promise<void> {
  let template: THREE.Object3D | null = null
  try {
    const gltf = await loader.loadAsync('/models/nature/tree-pine.glb')
    template = gltf.scene
    fitHeight(template, 3.4)
    template.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true
        child.receiveShadow = true
      }
    })
  } catch (error) {
    console.warn('松树没有载入', error)
    return
  }

  if (token !== mountToken || parent.userData.disposed === true || !template) {
    return
  }

  const spots = [
    { x: -34, z: layout.plaza.z + 5, rot: 0.4 },
    { x: 35, z: layout.plaza.z - 8, rot: 1.1 },
    { x: -35, z: layout.plaza.z + 12, rot: 0.2 },
    { x: 36, z: layout.spawn.z + 3, rot: -0.4 },
  ]
  for (const spot of spots) {
    const pine = template.clone(true)
    pine.position.set(spot.x, 0, spot.z)
    pine.rotation.y = spot.rot
    pine.userData = { kind: 'scenery' }
    parent.add(pine)
  }
}
