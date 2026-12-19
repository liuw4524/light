import { el } from './dom.ts'

export interface ElevatorOverlay {
  show: (floor: number, theme: string) => void
  hide: () => void
  play: (floor: number, theme: string) => Promise<void>
}

export function mountElevator(parent: HTMLElement): ElevatorOverlay {
  const root = el('div', 'elevator')
  root.id = 'elevator-overlay'
  root.hidden = true
  root.setAttribute('role', 'status')
  root.setAttribute('aria-live', 'polite')

  const cabin = el('div', 'elevator__cabin')
  const kicker = el('p', 'elevator__kicker', '爪迹电梯')
  const floor = el('p', 'elevator__floor', '1 楼')
  floor.id = 'elevator-floor'
  const theme = el('p', 'elevator__theme', '夜间庭院')
  theme.id = 'elevator-theme'
  const hint = el('p', 'elevator__hint', '电梯正在前往')
  cabin.append(kicker, hint, floor, theme)
  root.append(cabin)
  parent.appendChild(root)

  const show = (target: number, themeName: string): void => {
    floor.textContent = `${target} 楼`
    theme.textContent = themeName
    hint.textContent = `电梯正在前往 ${target} 楼`
    root.hidden = false
    root.dataset.open = 'true'
  }

  const hide = (): void => {
    root.dataset.open = 'false'
    root.hidden = true
  }

  return {
    show,
    hide,
    play: (target, themeName) =>
      new Promise((resolve) => {
        show(target, themeName)
        window.setTimeout(() => {
          hide()
          resolve()
        }, 2000)
      }),
  }
}
