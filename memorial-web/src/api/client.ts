const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000'

export interface HealthStatus {
  ok: boolean
  service: string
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

function isHealthStatus(value: unknown): value is HealthStatus {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const record = value as Record<string, unknown>
  return typeof record.ok === 'boolean' && typeof record.service === 'string'
}
