import * as THREE from 'three'

export function createRadialTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  if (!ctx) {
    return texture
  }

  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.18, 'rgba(255,255,255,0.72)')
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.18)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  texture.needsUpdate = true
  return texture
}

export function createGlowMaterial(
  texture: THREE.Texture,
  color: number,
  opacity: number,
): THREE.SpriteMaterial {
  return new THREE.SpriteMaterial({
    map: texture,
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  })
}

export function createGlowSprite(material: THREE.SpriteMaterial, size: number): THREE.Sprite {
  const sprite = new THREE.Sprite(material)
  sprite.scale.set(size, size, 1)
  sprite.raycast = () => {}
  return sprite
}
