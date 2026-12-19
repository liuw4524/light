import type { CandleActivity, FloorInfo } from '../api/types.ts'
import { el } from './dom.ts'

export interface HallHud {
  setFloor: (floor: number, theme: string) => void
  setFloors: (floors: FloorInfo[]) => void
  setOnline: (online: number) => void
  setActivity: (items: CandleActivity[]) => void
  setBusy: (busy: boolean) => void
}

export function mountHallHud(
  parent: HTMLElement,
  actions: { onSwitch: (floor: number) => void },
): HallHud {
  const root = el('div', 'hall-hud')
  root.id = 'hall-hud'

  const floorLabel = el('p', 'hall-hud__floor', '1 楼 · 夜间庭院')
  floorLabel.id = 'current-floor'

  const online = el('p', 'hall-hud__online', '大约 1 人在逛')
  online.id = 'online-count'

  const switcher = el('div', 'hall-hud__floors')
  switcher.id = 'floor-switcher'

  const activity = el('div', 'hall-hud__activity')
  activity.id = 'candle-activity'
  const activityTitle = el('p', 'hall-hud__activity-title', '最近点烛')
  const activityList = el('ul', 'hall-hud__activity-list')
  activityList.id = 'candle-activity-list'
  activity.append(activityTitle, activityList)

  const status = el('div', 'hall-hud__status')
  status.append(floorLabel, online, switcher)
  root.append(status, activity)
  parent.appendChild(root)

  let currentFloor = 1
  let knownFloors: FloorInfo[] = [{ number: 1, theme: '夜间庭院' }]
  let busy = false

  const renderSwitcher = (): void => {
    switcher.replaceChildren()
    const others = knownFloors.filter((floor) => floor.number !== currentFloor && (floor.number === 1 || floor.number === 2))
    if (others.length === 0) {
      switcher.hidden = true
      return
    }
    switcher.hidden = false
    for (const floor of others) {
      const button = el('button', 'button button-ghost', floor.number === 1 ? '回 1 楼' : '去 2 楼')
      button.type = 'button'
      button.id = floor.number === 1 ? 'go-floor-1' : 'go-floor-2'
      button.disabled = busy
      button.addEventListener('click', () => {
        if (!busy) {
          actions.onSwitch(floor.number)
        }
      })
      switcher.append(button)
    }
  }

  const renderActivity = (items: CandleActivity[]): void => {
    activityList.replaceChildren()
    if (items.length === 0) {
      const empty = el('li', 'hall-hud__empty', '还没有点烛动态')
      activityList.append(empty)
      return
    }
    for (const item of items.slice(0, 3)) {
      const line = el('li', 'hall-hud__activity-item', formatActivity(item))
      activityList.append(line)
    }
  }

  renderSwitcher()
  renderActivity([])

  return {
    setFloor: (floor, theme) => {
      currentFloor = floor
      floorLabel.textContent = `${floor} 楼 · ${theme}`
      renderSwitcher()
    },
    setFloors: (floors) => {
      knownFloors = floors.filter((floor) => floor.number === 1 || floor.number === 2)
      if (!knownFloors.some((floor) => floor.number === 1)) {
        knownFloors = [{ number: 1, theme: '夜间庭院' }, ...knownFloors]
      }
      renderSwitcher()
    },
    setOnline: (count) => {
      const safe = Number.isFinite(count) && count > 0 ? Math.round(count) : 1
      online.textContent = `大约 ${safe} 人在逛`
    },
    setActivity: renderActivity,
    setBusy: (next) => {
      busy = next
      renderSwitcher()
    },
  }
}

function formatActivity(item: CandleActivity): string {
  const who = item.author.trim() !== '' ? item.author.trim() : '一位朋友'
  const pet = item.pet_name.trim() !== '' ? item.pet_name.trim() : '一只宠物'
  const when = formatWhen(item.at)
  return when ? `${who} 给 ${pet} 点了烛 · ${when}` : `${who} 给 ${pet} 点了烛`
}

function formatWhen(value: string | null): string {
  if (!value) {
    return ''
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  const delta = Date.now() - date.getTime()
  if (delta < 60_000) {
    return '刚刚'
  }
  if (delta < 3_600_000) {
    return `${Math.max(1, Math.round(delta / 60_000))} 分钟前`
  }
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${date.getMonth() + 1}月${date.getDate()}日 ${hour}:${minute}`
}
