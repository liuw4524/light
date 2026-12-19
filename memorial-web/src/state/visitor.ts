const VISITOR_KEY = 'zhaoj.visitor'
const PRESENCE_KEY = 'zhaoj.presence'
const VISITOR_PATTERN = /^[A-Za-z0-9_-]{8,64}$/

let memoryVisitorId: string | null = null
let memoryPresenceId: string | null = null

export function getVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_KEY)
    if (existing && VISITOR_PATTERN.test(existing)) {
      return existing
    }
    const created = crypto.randomUUID()
    localStorage.setItem(VISITOR_KEY, created)
    return created
  } catch {
    memoryVisitorId ??= crypto.randomUUID()
    return memoryVisitorId
  }
}

/** 每个标签页单独记一次在逛，多个页面同时打开时人数能跟着变。 */
export function getPresenceId(): string {
  try {
    const existing = sessionStorage.getItem(PRESENCE_KEY)
    if (existing && VISITOR_PATTERN.test(existing)) {
      return existing
    }
    const created = crypto.randomUUID()
    sessionStorage.setItem(PRESENCE_KEY, created)
    return created
  } catch {
    memoryPresenceId ??= crypto.randomUUID()
    return memoryPresenceId
  }
}
