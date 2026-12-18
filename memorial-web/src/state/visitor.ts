const VISITOR_KEY = 'zhaoj.visitor'
const VISITOR_PATTERN = /^[A-Za-z0-9_-]{8,64}$/

let memoryVisitorId: string | null = null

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
