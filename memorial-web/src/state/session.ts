import { setAuthToken } from '../api/client.ts'
import type { AccountMemorial, AccountProfile } from '../api/types.ts'

const SESSION_KEY = 'zhaoj.sim_session'
const CACHE_KEY = 'zhaoj.account_memorials'

export interface SimSession {
  token: string
  account: AccountProfile
}

export function loadSession(): SimSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) {
      setAuthToken(null)
      return null
    }
    const session = parseSession(JSON.parse(raw) as unknown)
    if (!session) {
      localStorage.removeItem(SESSION_KEY)
      setAuthToken(null)
      return null
    }
    setAuthToken(session.token)
    return session
  } catch {
    setAuthToken(null)
    return null
  }
}

export function saveSession(session: SimSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    // 写不进时这次仍保持内存里的令牌，刷新后需要重新进入。
  }
  setAuthToken(session.token)
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY)
    localStorage.removeItem(CACHE_KEY)
  } catch {
    // 清不掉时下面的令牌也会摘掉，下一次请求不再带登录态。
  }
  setAuthToken(null)
}

export function currentAccount(): AccountProfile | null {
  return loadSession()?.account ?? null
}

export function readAccountMemorialCache(accountId: number): AccountMemorial[] | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) {
      return null
    }
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) {
      return null
    }
    const record = parsed as Record<string, unknown>
    if (record.account_id !== accountId || !Array.isArray(record.items)) {
      return null
    }
    const items: AccountMemorial[] = []
    for (const entry of record.items) {
      const item = parseCachedMemorial(entry)
      if (!item) {
        return null
      }
      items.push(item)
    }
    return items
  } catch {
    return null
  }
}

export function writeAccountMemorialCache(accountId: number, items: AccountMemorial[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ account_id: accountId, items }))
  } catch {
    // 缓存失败时仍以接口结果为准。
  }
}

function parseSession(value: unknown): SimSession | null {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const record = value as Record<string, unknown>
  if (typeof record.token !== 'string' || record.token.trim() === '') {
    return null
  }
  const account = parseAccount(record.account)
  if (!account) {
    return null
  }
  return { token: record.token.trim(), account }
}

function parseAccount(value: unknown): AccountProfile | null {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const record = value as Record<string, unknown>
  if (typeof record.id !== 'number' || typeof record.identity !== 'string' || typeof record.display_name !== 'string') {
    return null
  }
  if (!/\p{Script=Han}/u.test(record.display_name)) {
    return null
  }
  return {
    id: record.id,
    identity: record.identity,
    display_name: record.display_name,
  }
}

function parseCachedMemorial(value: unknown): AccountMemorial | null {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const record = value as Record<string, unknown>
  if (typeof record.id !== 'number' || typeof record.pet_name !== 'string' || typeof record.handle !== 'string') {
    return null
  }
  if (typeof record.species !== 'string') {
    return null
  }
  return {
    id: record.id,
    handle: record.handle,
    pet_name: record.pet_name,
    species: record.species,
    floor: typeof record.floor === 'number' ? record.floor : 1,
    niche: typeof record.niche === 'number' ? record.niche : 0,
  }
}
