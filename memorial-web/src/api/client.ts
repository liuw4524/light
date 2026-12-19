import type {
  AccountMemorial,
  AccountProfile,
  CandleActivity,
  ClaimResult,
  DeviceMemorialKey,
  FloorInfo,
  FloorListing,
  HallNow,
  MemorialCreated,
  MemorialDetail,
  MemorialInput,
  MergeRejection,
  SimIdentity,
  SimIdentityListing,
  SimLoginResult,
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
  AccountMemorial,
  AccountProfile,
  CandleActivity,
  ClaimResult,
  DeviceMemorialKey,
  FloorInfo,
  FloorListing,
  HallNow,
  MemorialCreated,
  MemorialDetail,
  MemorialInput,
  MergeRejection,
  SimIdentity,
  SimIdentityListing,
  SimLoginResult,
  Tribute,
  TributeKind,
  TributeResult,
  WallItem,
  WallListing,
} from './types.ts'

let authToken: string | null = null

export function setAuthToken(token: string | null): void {
  authToken = token && token.trim() !== '' ? token.trim() : null
}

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

export async function fetchFloors(): Promise<FloorListing> {
  const body = await requestJson('/api/floors', {
    method: 'GET',
  }, '楼层暂时没有加载')
  const listing = parseFloorListing(body)
  if (!listing) {
    throw new ApiError('楼层列表返回了无法识别的内容', 200)
  }
  return listing
}

export async function fetchNow(): Promise<HallNow> {
  const body = await requestJson('/api/now', {
    method: 'GET',
  }, '大厅动态暂时没有加载')
  const now = parseHallNow(body)
  if (!now) {
    throw new ApiError('大厅动态返回了无法识别的内容', 200)
  }
  return now
}

export async function postPresence(visitorId: string): Promise<number> {
  const body = await requestJson('/api/presence', {
    method: 'POST',
    body: JSON.stringify({ visitor_id: visitorId }),
  }, '在线人数暂时没有更新')
  if (!isRecord(body) || typeof body.online !== 'number' || body.online < 0) {
    throw new ApiError('在线人数返回了无法识别的内容', 200)
  }
  return body.online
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

export async function fetchSimIdentities(): Promise<SimIdentityListing> {
  const body = await requestJson('/api/auth/sim', {
    method: 'GET',
  }, '验收身份暂时没有加载')
  const listing = parseSimIdentities(body)
  if (!listing) {
    throw new ApiError('验收身份返回了无法识别的内容', 200)
  }
  return listing
}

export async function simLogin(identity: string, memorials: DeviceMemorialKey[]): Promise<SimLoginResult> {
  const body = await requestJson('/api/auth/sim', {
    method: 'POST',
    body: JSON.stringify({ identity, memorials }),
  }, '没有进入验收身份，请再试一次。')
  const result = parseSimLogin(body)
  if (!result) {
    throw new ApiError('登录结果无法识别。', 200)
  }
  return result
}

export async function fetchAccount(): Promise<AccountProfile> {
  const body = await requestJson('/api/auth/me', {
    method: 'GET',
  }, '登录状态暂时没有读到')
  if (!isRecord(body)) {
    throw new ApiError('登录状态无法识别。', 200)
  }
  const account = parseAccount(body.account)
  if (!account) {
    throw new ApiError('登录状态无法识别。', 200)
  }
  return account
}

export async function logoutAccount(): Promise<void> {
  await requestJson('/api/auth/logout', {
    method: 'POST',
  }, '没有退出，请再试一次。')
}

export async function fetchAccountMemorials(): Promise<AccountMemorial[]> {
  const body = await requestJson('/api/me/memorials', {
    method: 'GET',
  }, '这个账号的纪念暂时没有加载')
  if (!isRecord(body)) {
    throw new ApiError('纪念列表返回了无法识别的内容', 200)
  }
  const items = parseAccountMemorialList(body.items)
  if (!items) {
    throw new ApiError('纪念列表返回了无法识别的内容', 200)
  }
  return items
}

export async function claimMemorial(editKey: string): Promise<ClaimResult> {
  const body = await requestJson('/api/me/memorials/claim', {
    method: 'POST',
    body: JSON.stringify({ edit_key: editKey }),
  }, '没有合并成功，请再试一次。')
  if (!isRecord(body) || typeof body.message !== 'string' || !hasHan(body.message)) {
    throw new ApiError('合并结果无法识别。', 200)
  }
  const memorial = parseAccountMemorial(body.memorial)
  if (!memorial) {
    throw new ApiError('合并结果无法识别。', 200)
  }
  return {
    message: body.message,
    memorial,
  }
}

async function requestJson(path: string, init: RequestInit, fallback: string): Promise<unknown> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (authToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${authToken}`)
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

function parseFloorListing(value: unknown): FloorListing | null {
  if (!isRecord(value) || !Array.isArray(value.floors) || typeof value.capacity !== 'number' || value.capacity < 1) {
    return null
  }
  const floors: FloorInfo[] = []
  for (const entry of value.floors) {
    if (!isRecord(entry) || typeof entry.number !== 'number' || typeof entry.theme !== 'string' || !hasHan(entry.theme)) {
      return null
    }
    floors.push({
      number: entry.number,
      theme: entry.theme,
    })
  }
  if (floors.length === 0) {
    return null
  }
  return {
    floors,
    capacity: value.capacity,
  }
}

function parseHallNow(value: unknown): HallNow | null {
  if (!isRecord(value) || typeof value.online !== 'number' || value.online < 0 || !Array.isArray(value.recent)) {
    return null
  }
  const recent: CandleActivity[] = []
  for (const entry of value.recent) {
    const item = parseCandleActivity(entry)
    if (!item) {
      return null
    }
    recent.push(item)
  }
  return {
    online: value.online,
    recent,
  }
}

function parseCandleActivity(value: unknown): CandleActivity | null {
  if (!isRecord(value) || typeof value.author !== 'string' || typeof value.pet_name !== 'string') {
    return null
  }
  if (value.kind !== 'candle') {
    return null
  }
  return {
    author: value.author,
    pet_name: value.pet_name,
    kind: 'candle',
    at: optionalString(value.at),
  }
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

function parseSimIdentities(value: unknown): SimIdentityListing | null {
  if (!isRecord(value) || !Array.isArray(value.identities)) {
    return null
  }
  const identities: SimIdentity[] = []
  for (const entry of value.identities) {
    if (!isRecord(entry) || typeof entry.identity !== 'string' || typeof entry.display_name !== 'string') {
      return null
    }
    if (!/^[a-z][a-z0-9_-]{1,32}$/.test(entry.identity) || !hasHan(entry.display_name)) {
      return null
    }
    identities.push({
      identity: entry.identity,
      display_name: entry.display_name,
    })
  }
  if (identities.length === 0) {
    return null
  }
  const notice = typeof value.notice === 'string' && hasHan(value.notice)
    ? value.notice
    : '验收用模拟身份，没有接通微信。'
  return { notice, identities }
}

function parseSimLogin(value: unknown): SimLoginResult | null {
  if (!isRecord(value) || typeof value.token !== 'string' || value.token.trim() === '') {
    return null
  }
  const account = parseAccount(value.account)
  if (!account || !isRecord(value.merge)) {
    return null
  }
  const attached = parseIdList(value.merge.attached)
  const already = parseIdList(value.merge.already)
  const rejected = parseRejections(value.merge.rejected)
  const memorials = parseAccountMemorialList(value.memorials)
  if (!attached || !already || !rejected || !memorials) {
    return null
  }
  return {
    token: value.token.trim(),
    account,
    merge: { attached, already, rejected },
    memorials,
  }
}

function parseAccount(value: unknown): AccountProfile | null {
  if (!isRecord(value) || typeof value.id !== 'number' || typeof value.identity !== 'string') {
    return null
  }
  if (typeof value.display_name !== 'string' || !hasHan(value.display_name)) {
    return null
  }
  return {
    id: value.id,
    identity: value.identity,
    display_name: value.display_name,
  }
}

function parseAccountMemorialList(value: unknown): AccountMemorial[] | null {
  if (!Array.isArray(value)) {
    return null
  }
  const items: AccountMemorial[] = []
  for (const entry of value) {
    const item = parseAccountMemorial(entry)
    if (!item) {
      return null
    }
    items.push(item)
  }
  return items
}

function parseAccountMemorial(value: unknown): AccountMemorial | null {
  if (!isRecord(value) || typeof value.id !== 'number' || typeof value.pet_name !== 'string') {
    return null
  }
  if (typeof value.handle !== 'string' || typeof value.species !== 'string') {
    return null
  }
  return {
    id: value.id,
    handle: value.handle,
    pet_name: value.pet_name,
    species: value.species,
    floor: typeof value.floor === 'number' ? value.floor : 1,
    niche: typeof value.niche === 'number' ? value.niche : 0,
  }
}

function parseIdList(value: unknown): number[] | null {
  if (!Array.isArray(value)) {
    return null
  }
  const ids: number[] = []
  for (const entry of value) {
    if (typeof entry !== 'number') {
      return null
    }
    ids.push(entry)
  }
  return ids
}

function parseRejections(value: unknown): MergeRejection[] | null {
  if (!Array.isArray(value)) {
    return null
  }
  const items: MergeRejection[] = []
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.id !== 'number' || typeof entry.message !== 'string' || !hasHan(entry.message)) {
      return null
    }
    items.push({ id: entry.id, message: entry.message })
  }
  return items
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
