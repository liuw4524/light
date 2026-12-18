import type { MemorialDetail, WallItem, WallListing } from './types.ts'

const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000'

export interface HealthStatus {
  ok: boolean
  service: string
}

export type { MemorialDetail, WallItem, WallListing } from './types.ts'

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL
  const raw =
    typeof configured === 'string' && configured.trim() !== ''
      ? configured.trim()
      : DEFAULT_API_BASE_URL

  return raw.replace(/\/+$/, '')
}

export async function checkHealth(): Promise<HealthStatus> {
  const response = await fetch(`${getApiBaseUrl()}/api/health`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error(`健康检查失败（${response.status}）`)
  }

  const body: unknown = await response.json()
  if (!isHealthStatus(body)) {
    throw new Error('健康检查返回了无法识别的内容')
  }

  return body
}

export async function fetchWall(floor: number): Promise<WallListing> {
  const response = await fetch(`${getApiBaseUrl()}/api/wall?floor=${encodeURIComponent(String(floor))}`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error(await errorMessage(response, '壁龛暂时没有加载'))
  }

  const body: unknown = await response.json()
  const listing = parseWallListing(body)
  if (!listing) {
    throw new Error('墙列表返回了无法识别的内容')
  }

  return listing
}

export async function fetchMemorial(id: number | string): Promise<MemorialDetail> {
  const response = await fetch(`${getApiBaseUrl()}/api/memorials/${encodeURIComponent(String(id))}`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error(await errorMessage(response, '暂时打不开这份纪念'))
  }

  const body: unknown = await response.json()
  const detail = parseMemorialDetail(body)
  if (!detail) {
    throw new Error('纪念详情返回了无法识别的内容')
  }

  return detail
}

function resolveResourceUrl(value: string): string {
  if (value.startsWith('http://') || value.startsWith('https://')) {
    return value
  }
  if (value.startsWith('/')) {
    return `${getApiBaseUrl()}${value}`
  }
  return value
}

async function errorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body: unknown = await response.json()
    if (isRecord(body) && typeof body.message === 'string' && body.message.trim() !== '') {
      return body.message
    }
  } catch {
    // 错误页不一定是 JSON。
  }

  return `${fallback}（${response.status}）`
}

function parseWallListing(value: unknown): WallListing | null {
  if (!isRecord(value) || !Array.isArray(value.items)) {
    return null
  }
  if (typeof value.floor !== 'number' || typeof value.capacity !== 'number' || value.capacity < 1) {
    return null
  }

  const items: WallItem[] = []
  for (const entry of value.items) {
    const item = parseWallItem(entry)
    if (!item) {
      return null
    }
    items.push(item)
  }

  return {
    floor: value.floor,
    capacity: value.capacity,
    items,
  }
}

function parseWallItem(value: unknown): WallItem | null {
  if (!isRecord(value)) {
    return null
  }
  if (typeof value.id !== 'number' || typeof value.niche !== 'number' || typeof value.pet_name !== 'string') {
    return null
  }
  if (typeof value.handle !== 'string' || typeof value.has_photo !== 'boolean') {
    return null
  }

  return {
    id: value.id,
    niche: value.niche,
    pet_name: value.pet_name,
    species: optionalString(value.species),
    has_photo: value.has_photo,
    photo_url: optionalUrl(value.photo_url),
    candles: typeof value.candles === 'number' ? value.candles : 0,
    flowers: typeof value.flowers === 'number' ? value.flowers : 0,
    handle: value.handle,
    eternal: value.eternal === true,
  }
}

function parseMemorialDetail(value: unknown): MemorialDetail | null {
  if (!isRecord(value)) {
    return null
  }
  if (typeof value.id !== 'number' || typeof value.niche !== 'number' || typeof value.pet_name !== 'string') {
    return null
  }
  if (typeof value.handle !== 'string' || typeof value.has_photo !== 'boolean') {
    return null
  }

  return {
    id: value.id,
    floor: typeof value.floor === 'number' ? value.floor : null,
    niche: value.niche,
    pet_name: value.pet_name,
    species: optionalString(value.species),
    born: optionalString(value.born),
    passed: optionalString(value.passed),
    message: optionalString(value.message),
    sex: optionalString(value.sex),
    owner_name: optionalString(value.owner_name),
    candles: typeof value.candles === 'number' ? value.candles : 0,
    flowers: typeof value.flowers === 'number' ? value.flowers : 0,
    has_photo: value.has_photo,
    photo_url: optionalUrl(value.photo_url),
    photo_v: typeof value.photo_v === 'number' ? value.photo_v : null,
    eternal: value.eternal === true,
    handle: value.handle,
    cc: optionalString(value.cc),
  }
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

function optionalUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') {
    return null
  }
  return resolveResourceUrl(value)
}

function isHealthStatus(value: unknown): value is HealthStatus {
  if (!isRecord(value)) {
    return false
  }

  return typeof value.ok === 'boolean' && typeof value.service === 'string'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
