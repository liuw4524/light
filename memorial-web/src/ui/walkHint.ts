export function mountWalkHint(parent: HTMLElement): void {
  const hint = document.createElement('p')
  hint.className = 'walk-hint'
  hint.textContent = '点击地面行走 · 拖动环顾'
  parent.appendChild(hint)
}

export function mountWallStatus(parent: HTMLElement): (message: string | null) => void {
  const status = document.createElement('p')
  status.className = 'wall-status'
  status.hidden = true
  status.setAttribute('role', 'status')
  parent.appendChild(status)

  return (message: string | null) => {
    if (!message) {
      status.hidden = true
      status.textContent = ''
      return
    }
    status.hidden = false
    status.textContent = message
  }
}
