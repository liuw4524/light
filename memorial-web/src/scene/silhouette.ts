import * as THREE from 'three'

export const CJK_FONT = '"WenQuanYi Micro Hei", "Droid Sans Fallback", "Noto Sans SC", sans-serif'

type SilhouetteKind = 'cat' | 'dog' | 'paw'

const textureCache = new Map<SilhouetteKind, THREE.CanvasTexture>()
const canvasCache = new Map<SilhouetteKind, HTMLCanvasElement>()

function silhouetteKind(species: string | null | undefined): SilhouetteKind {
  const text = (species ?? '').toLowerCase()
  if (text.includes('猫') || text.includes('cat')) {
    return 'cat'
  }
  if (text.includes('狗') || text.includes('dog') || text.includes('犬')) {
    return 'dog'
  }
  return 'paw'
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + width, y, x + width, y + height, r)
  ctx.arcTo(x + width, y + height, x, y + height, r)
  ctx.arcTo(x, y + height, x, y, r)
  ctx.arcTo(x, y, x + width, y, r)
  ctx.closePath()
}

function drawPaw(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#5c4536'
  ctx.beginPath()
  ctx.ellipse(128, 168, 48, 34, 0, 0, Math.PI * 2)
  ctx.fill()

  const toes: Array<[number, number, number]> = [
    [74, 112, 16],
    [106, 90, 18],
    [150, 90, 18],
    [182, 112, 16],
  ]
  for (const [x, y, radius] of toes) {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawCat(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#5c4536'
  ctx.beginPath()
  ctx.moveTo(86, 118)
  ctx.lineTo(78, 62)
  ctx.lineTo(118, 96)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(170, 118)
  ctx.lineTo(178, 62)
  ctx.lineTo(138, 96)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.arc(128, 132, 46, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(128, 196, 38, 28, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f3e7d6'
  ctx.beginPath()
  ctx.arc(112, 128, 5, 0, Math.PI * 2)
  ctx.arc(144, 128, 5, 0, Math.PI * 2)
  ctx.fill()
}

function drawDog(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#5c4536'
  ctx.beginPath()
  ctx.ellipse(78, 118, 22, 34, -0.4, 0, Math.PI * 2)
  ctx.ellipse(178, 118, 22, 34, 0.4, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(128, 136, 48, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(128, 198, 40, 26, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f3e7d6'
  ctx.beginPath()
  ctx.ellipse(128, 150, 16, 12, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#5c4536'
  ctx.beginPath()
  ctx.arc(128, 150, 4, 0, Math.PI * 2)
  ctx.fill()
}

export function silhouetteCanvas(species: string | null | undefined): HTMLCanvasElement {
  const kind = silhouetteKind(species)
  const cached = canvasCache.get(kind)
  if (cached) {
    return cached
  }

  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    canvasCache.set(kind, canvas)
    return canvas
  }

  ctx.fillStyle = '#f4e7d4'
  ctx.fillRect(0, 0, 256, 256)
  ctx.fillStyle = '#e7d3b8'
  roundedRect(ctx, 18, 18, 220, 220, 28)
  ctx.fill()

  if (kind === 'cat') {
    drawCat(ctx)
  } else if (kind === 'dog') {
    drawDog(ctx)
  } else {
    drawPaw(ctx)
  }

  canvasCache.set(kind, canvas)
  return canvas
}

export function silhouetteTexture(species: string | null | undefined): THREE.CanvasTexture {
  const kind = silhouetteKind(species)
  const cached = textureCache.get(kind)
  if (cached) {
    return cached
  }

  const texture = new THREE.CanvasTexture(silhouetteCanvas(species))
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  textureCache.set(kind, texture)
  return texture
}

export function silhouetteDataUrl(species: string | null | undefined): string {
  return silhouetteCanvas(species).toDataURL('image/png')
}

export function nameplateTexture(name: string, species: string | null | undefined): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 160
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8

  if (!ctx) {
    return texture
  }

  ctx.fillStyle = '#f7f1e6'
  ctx.fillRect(0, 0, 512, 160)
  ctx.fillStyle = '#8d6244'
  ctx.fillRect(0, 0, 512, 8)
  ctx.fillRect(0, 152, 512, 8)

  const label = name.trim() || '未名'
  const kind = species?.trim() ?? ''
  ctx.fillStyle = '#3a2c22'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let size = 68
  ctx.font = `600 ${size}px ${CJK_FONT}`
  while (size > 30 && ctx.measureText(label).width > 460) {
    size -= 4
    ctx.font = `600 ${size}px ${CJK_FONT}`
  }

  if (kind) {
    ctx.fillText(label, 256, 62)
    ctx.font = `400 32px ${CJK_FONT}`
    ctx.fillStyle = '#7a5b45'
    const speciesLabel = kind.length > 10 ? `${kind.slice(0, 10)}…` : kind
    ctx.fillText(speciesLabel, 256, 116)
  } else {
    ctx.fillText(label, 256, 84)
  }

  texture.needsUpdate = true
  return texture
}
