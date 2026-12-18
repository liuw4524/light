import type {
  MemorialCreated,
  MemorialDetail,
  MemorialInput,
  Tribute,
  TributeKind,
  TributeResult,
  WallItem,
  WallListing,
} from './types.ts'

const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000'

export interface HealthStatus {
  ok: boolean
  service: string
}

export type {
  MemorialCreated,
  MemorialDetail,
  MemorialInput,
  Tribute,
  TributeKind,
  TributeResult,
  WallItem,
  WallListing,
} from './types.ts'

export class ApiError extends Error {
  readonly status: number
  readonly fields: Readonly<Record<string, string>>

  constructor(message: string, status: number, fields: Record<string, string> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fields = fields
  }
}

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

export async function createMemorial(input: MemorialInput): Promise<MemorialCreated> {
  const body = await requestJson('/api/memorials', {
    method: 'POST',
    body: JSON.stringify(input),
  }, '纪念没有创建成功，请再试一次。')
  const created = parseMemorialCreated(body)
  if (!created) {
    throw new ApiError('纪念创建后的内容无法识别。', 201)
  }
  return created
}

export async function updateMemorial(
  id: number,
  input: MemorialInput,
  editKey: string,
): Promise<MemorialDetail> {
  const body = await requestJson(`/api/memorials/${encodeURIComponent(String(id))}`, {
    method: 'PATCH',
    body: JSON.stringify({ ...input, edit_key: editKey }),
  }, '修改没有保存，请再试一次。')
  const detail = parseMemorialDetail(body)
  if (!detail) {
    throw new ApiError('修改后的纪念内容无法识别。', 200)
  }
  return detail
}

export async function deleteMemorial(id: number, editKey: string): Promise<void> {
  await requestJson(`/api/memorials/${encodeURIComponent(String(id))}`, {
    method: 'DELETE',
    body: JSON.stringify({ edit_key: editKey }),
  }, '没有删除成功，请再试一次。')
}

export async function fetchTributes(id: number): Promise<Tribute[]> {
  const body = await requestJson(`/api/memorials/${encodeURIComponent(String(id))}/tributes?limit=50`, {
    method: 'GET',
  }, '留言暂时没有加载')
  return parseTributes(body)
}

export async function postTribute(
  id: number,
  input: { kind: TributeKind; author?: string; text?: string; visitor_id: string },
): Promise<TributeResult> {
  const body = await requestJson(`/api/memorials/${encodeURIComponent(String(id))}/tributes`, {
    method: 'POST',
    body: JSON.stringify(input),
  }, '这次没有送出，请再试一次。')
  const result = parseTributeResult(body)
  if (!result) {
    throw new ApiError('祭奠结果无法识别。', 201)
  }
  return result
}

async function requestJson(path: string, init: RequestInit, fallback: string): Promise<unknown> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      headers,
    })
  } catch {
    throw new ApiError('网络不太稳定，请再试一次。', 0)
  }

  const body = await readBody(response)
  if (!response.ok) {
    throw toApiError(body, response.status, fallback)
  }
  return body
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text()
  if (text.trim() === '') {
    return null
  }
  try {
    return JSON.parse(text) as unknown
  } catch {
    return null
  }
}

function toApiError(body: unknown, status: number, fallback: string): ApiError {
  const record = isRecord(body) ? body : null
  const rawMessage = record && typeof record.message === 'string' ? record.message.trim() : ''
  const message = hasHan(rawMessage) ? rawMessage : fallback
  const fields: Record<string, string> = {}
  const errors = record?.errors
  if (isRecord(errors)) {
    for (const [key, value] of Object.entries(errors)) {
      const first = Array.isArray(value) ? value[0] : value
      if (typeof first === 'string' && hasHan(first)) {
        fields[key] = first
      }
    }
  }
  return new ApiError(message, status, fields)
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

function parseMemorialCreated(value: unknown): MemorialCreated | null {
  const detail = parseMemorialDetail(value)
  if (!detail || !isRecord(value) || typeof value.edit_key !== 'string' || value.edit_key.trim() === '') {
    return null
  }
  return {
    ...detail,
    edit_key: value.edit_key.trim(),
  }
}

function parseTributes(value: unknown): Tribute[] {
  if (!isRecord(value) || !Array.isArray(value.items)) {
    throw new ApiError('留言列表返回了无法识别的内容', 200)
  }
  const items: Tribute[] = []
  for (const entry of value.items) {
    const tribute = parseTribute(entry)
    if (!tribute) {
      throw new ApiError('留言列表返回了无法识别的内容', 200)
    }
    items.push(tribute)
  }
  return items
}

function parseTributeResult(value: unknown): TributeResult | null {
  if (!isRecord(value)) {
    return null
  }
  const tribute = parseTribute(value.tribute)
  if (!tribute || typeof value.candles !== 'number' || typeof value.flowers !== 'number') {
    return null
  }
  return {
    tribute,
    candles: value.candles,
    flowers: value.flowers,
  }
}

function parseTribute(value: unknown): Tribute | null {
  if (!isRecord(value) || typeof value.id !== 'number' || typeof value.author !== 'string') {
    return null
  }
  if (value.kind !== 'candle' && value.kind !== 'flower' && value.kind !== 'message') {
    return null
  }
  return {
    id: value.id,
    kind: value.kind,
    author: value.author,
    text: optionalString(value.text),
    created_at: optionalString(value.created_at),
  }
}

function hasHan(value: string): boolean {
  return /\p{Script=Han}/u.test(value)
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
