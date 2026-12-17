import { checkHealth } from '../api/client.ts'

type HealthState = 'checking' | 'connected' | 'disconnected'

export function mountHealthBadge(parent: HTMLElement): void {
  const badge = document.createElement('div')
  badge.className = 'health-badge'
  badge.dataset.state = 'checking'

  const brand = document.createElement('span')
  brand.className = 'health-badge__brand'
  brand.textContent = '爪迹'

  const status = document.createElement('span')
  status.className = 'health-badge__status'
  status.setAttribute('role', 'status')
  status.setAttribute('aria-live', 'polite')

  const dot = document.createElement('span')
  dot.className = 'health-badge__dot'
  dot.setAttribute('aria-hidden', 'true')

  const text = document.createElement('span')
  text.className = 'health-badge__text'
  text.textContent = '正在检查…'

  status.append(dot, text)
  badge.append(brand, status)
  parent.appendChild(badge)

  const setState = (state: HealthState, label: string): void => {
    badge.dataset.state = state
    text.textContent = label
  }

  void probeHealth(setState)
}

async function probeHealth(setState: (state: HealthState, label: string) => void): Promise<void> {
  const delays = [0, 400, 900, 1600]

  for (const delay of delays) {
    if (delay > 0) {
      await wait(delay)
    }

    try {
      const health = await checkHealth()
      if (health.ok === true && health.service === 'memorial-api') {
        setState('connected', '已连接')
        return
      }
    } catch {
      // 后端可能还在启动，继续重试。
    }
  }

  setState('disconnected', '未连接')
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}
