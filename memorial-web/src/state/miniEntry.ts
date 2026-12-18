const SIM_PATTERN = /^[a-z][a-z0-9_-]{1,32}$/

export interface MiniEntry {
  fromMiniProgram: boolean
  sim: string | null
}

/**
 * 小程序以后打开纪念馆网页：
 * `/?from=miniprogram` 匿名落在一楼。
 * `/?from=miniprogram&sim=lincheng` 或 `sim=zhouwan` 带验收登录态。
 * 没有 `from=miniprogram` 时忽略 `sim`，避免把它当成公开登录地址。
 */
export function readMiniEntry(search: string): MiniEntry {
  const raw = search.startsWith('?') ? search.slice(1) : search
  const params = new URLSearchParams(raw)
  const fromMiniProgram = params.get('from') === 'miniprogram'
  const simValue = params.get('sim')
  const sim = fromMiniProgram && simValue && SIM_PATTERN.test(simValue) ? simValue : null
  return { fromMiniProgram, sim }
}

export function consumeSimParam(): void {
  const params = new URLSearchParams(location.search)
  if (!params.has('sim')) {
    return
  }
  params.delete('sim')
  const query = params.toString()
  const next = query ? `${location.pathname}?${query}` : location.pathname
  history.replaceState(null, '', next)
}

export function miniEntryText(fromMiniProgram: boolean, displayName: string | null): string | null {
  if (!fromMiniProgram) {
    return null
  }
  if (displayName) {
    return `从小程序进入 · 一楼大厅 · 已登录 · ${displayName}`
  }
  return '从小程序进入 · 一楼大厅 · 匿名访客'
}
