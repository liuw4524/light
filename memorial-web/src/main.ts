import './style.css'
import { HallScene } from './scene/HallScene.ts'
import type { MemorialCreated, MemorialDetail } from './api/types.ts'
import { consumeSimParam, readMiniEntry } from './state/miniEntry.ts'
import { forgetMemorial, patchMyMemorial, rememberMemorial } from './state/myMemorials.ts'
import { clearSession, currentAccount } from './state/session.ts'
import { getPresenceId, getVisitorId } from './state/visitor.ts'
import { fetchFloors, fetchMemorial, fetchNow, postPresence, postTribute } from './api/client.ts'
import { AddPetModal } from './ui/AddPetModal.ts'
import { DetailDrawer } from './ui/DetailDrawer.ts'
import { openEditMemorial } from './ui/EditMemorialDialog.ts'
import { mountElevator } from './ui/elevatorOverlay.ts'
import { mountHallActions } from './ui/hallActions.ts'
import { mountHallHud } from './ui/hallHud.ts'
import { mountHealthBadge } from './ui/healthBadge.ts'
import { mountMiniEntryBanner } from './ui/miniEntryBanner.ts'
import { MyMemorialsPanel } from './ui/MyMemorialsPanel.ts'
import { SimLoginControl } from './ui/simLogin.ts'
import { mountToaster } from './ui/toast.ts'
import { mountWalkHint, mountWallStatus } from './ui/walkHint.ts'

const app = document.querySelector<HTMLDivElement>('#app')

if (!app) {
  throw new Error('页面缺少 #app')
}

const sceneRoot = document.createElement('div')
sceneRoot.id = 'scene-root'
app.appendChild(sceneRoot)

const notify = mountToaster(app)
const setWallStatus = mountWallStatus(app)
const elevator = mountElevator(app)

let openMemorial = (_memorialId: number): void => {}
let syncCandleCounts = (_memorialId: number, _candles: number, _flowers: number): void => {}
let switchingFloor = false

const hall = new HallScene(sceneRoot, {
  onOpenMemorial: (memorialId) => {
    openMemorial(memorialId)
  },
  onWallStatus: setWallStatus,
  onCandle: (memorialId) => {
    void lightFromHall(memorialId)
  },
  onEmptyCandle: () => {
    notify('这个位置还没有纪念')
  },
})

const hud = mountHallHud(app, {
  onSwitch: (floor) => {
    void goToFloor(floor)
  },
})

const drawer = new DetailDrawer(app, {
  notify,
  onOpenChange: (open) => {
    hall.setPaused(open)
    if (!open) {
      hall.restoreEntrance()
    }
  },
  onEdit: (detail) => {
    openEditMemorial(app, {
      id: detail.id,
      pet_name: detail.pet_name,
      species: detail.species,
      born: detail.born,
      passed: detail.passed,
      message: detail.message,
    }, {
      notify,
      onSaved: (updated) => {
        syncLocal(updated)
        drawer.showDetail(updated)
        mine.refresh()
        void hall.reload()
      },
      onDeleted: (id) => {
        forgetMemorial(id)
        drawer.closeIf(id)
        mine.refresh()
        void hall.reload()
      },
    })
  },
})

openMemorial = (memorialId) => {
  drawer.open(memorialId)
}
syncCandleCounts = (memorialId, candles, flowers) => {
  drawer.applyCounts(memorialId, candles, flowers)
}

const miniEntry = readMiniEntry(location.search)
const miniBanner = mountMiniEntryBanner(app)

const addPet = new AddPetModal(app, {
  notify,
  accountLabel: () => currentAccount()?.display_name ?? null,
  onUnauthorized: () => {
    clearSession()
    simLogin.sync()
    miniBanner.sync()
    notify('登录已失效，请重新用验收身份进入。')
  },
  onCreated: async (created) => {
    rememberCreated(created)
    await refreshFloors()
    const floor = created.floor ?? 1
    if (floor !== hall.currentFloor() && (floor === 1 || floor === 2)) {
      await goToFloor(floor)
    } else {
      await hall.reload()
    }
    mine.refresh()
  },
  onView: (id) => {
    void openMemorialSeeingFloor(id)
  },
})

const mine = new MyMemorialsPanel(app, {
  notify,
  onOpenDetail: (id) => {
    void openMemorialSeeingFloor(id)
  },
  onAdd: () => {
    addPet.open()
  },
  onSaved: (detail) => {
    syncLocal(detail)
    drawer.showDetail(detail)
    void hall.reload()
  },
  onDeleted: (id) => {
    forgetMemorial(id)
    drawer.closeIf(id)
    void hall.reload()
  },
  onSessionLost: () => {
    simLogin.sync()
    miniBanner.sync()
    notify('登录已失效，请重新用验收身份进入。')
  },
})

const simLogin = new SimLoginControl(app, {
  notify,
  onChanged: () => {
    miniBanner.sync()
    mine.refresh()
  },
})

if (miniEntry.fromMiniProgram && miniEntry.sim) {
  void simLogin.enter(miniEntry.sim).then((result) => {
    consumeSimParam()
    miniBanner.sync()
    notify(result.message)
  })
}

mountHallActions(app, {
  onAdd: () => addPet.open(),
  onMine: () => mine.open(),
})
mountHealthBadge(app)
mountWalkHint(app)

void refreshFloors()
void beatPresence()
window.setInterval(() => {
  void beatPresence()
}, 12000)
window.setInterval(() => {
  void refreshNow()
}, 8000)

async function lightFromHall(memorialId: number): Promise<void> {
  try {
    const result = await postTribute(memorialId, {
      kind: 'candle',
      visitor_id: getVisitorId(),
    })
    syncCandleCounts(memorialId, result.candles, result.flowers)
    notify('已为它点亮一支蜡烛')
    void refreshNow()
  } catch (error) {
    const message = error instanceof Error ? error.message : '这次没有点亮，请再试一次。'
    notify(message)
  }
}

async function goToFloor(floor: number): Promise<void> {
  if (switchingFloor || (floor !== 1 && floor !== 2) || floor === hall.currentFloor()) {
    return
  }
  const listing = await refreshFloors()
  if (!listing.some((entry) => entry.number === floor)) {
    notify(floor === 2 ? '二楼还没有开放。' : '这一层暂时不能进入。')
    return
  }
  switchingFloor = true
  hud.setBusy(true)
  hall.setPaused(true)
  const theme = listing.find((entry) => entry.number === floor)?.theme ?? (floor === 2 ? '温暖炉边' : '夜间庭院')
  const started = Date.now()
  elevator.show(floor, theme)
  try {
    await hall.switchFloor(floor)
    hud.setFloor(floor, theme)
    const remain = 2800 - (Date.now() - started)
    if (remain > 0) {
      await wait(remain)
    }
  } finally {
    elevator.hide()
    hall.setPaused(false)
    hud.setBusy(false)
    switchingFloor = false
  }
}

async function openMemorialSeeingFloor(id: number): Promise<void> {
  try {
    const detail = await fetchMemorial(id)
    const floor = detail.floor ?? 1
    if ((floor === 1 || floor === 2) && floor !== hall.currentFloor()) {
      await goToFloor(floor)
    }
    drawer.open(id)
  } catch (error) {
    const message = error instanceof Error ? error.message : '暂时打不开这份纪念'
    notify(message)
  }
}

async function refreshFloors(): Promise<Array<{ number: number; theme: string }>> {
  try {
    const listing = await fetchFloors()
    hud.setFloors(listing.floors)
    const current = listing.floors.find((floor) => floor.number === hall.currentFloor())
    hud.setFloor(hall.currentFloor(), current?.theme ?? (hall.currentFloor() === 2 ? '温暖炉边' : '夜间庭院'))
    return listing.floors
  } catch {
    hud.setFloors([{ number: 1, theme: '夜间庭院' }])
    hud.setFloor(1, '夜间庭院')
    return [{ number: 1, theme: '夜间庭院' }]
  }
}

async function beatPresence(): Promise<void> {
  try {
    const online = await postPresence(getPresenceId())
    hud.setOnline(online)
  } catch {
    // 人数是近似值，这一次没写上也不打断逛馆。
  }
  await refreshNow()
}

async function refreshNow(): Promise<void> {
  try {
    const now = await fetchNow()
    hud.setOnline(Math.max(now.online, 1))
    hud.setActivity(now.recent)
  } catch {
    // 动态暂时读不到时保持上一屏，不编造记录。
  }
}

function rememberCreated(created: MemorialCreated): void {
  rememberMemorial({
    id: created.id,
    handle: created.handle,
    pet_name: created.pet_name,
    species: created.species ?? '',
    floor: created.floor ?? 1,
    niche: created.niche,
    edit_key: created.edit_key,
  })
}

function syncLocal(detail: MemorialDetail): void {
  patchMyMemorial(detail.id, {
    pet_name: detail.pet_name,
    species: detail.species ?? '',
    floor: detail.floor ?? 1,
    niche: detail.niche,
  })
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

window.addEventListener('pagehide', () => {
  hall.dispose()
  drawer.dispose()
})
