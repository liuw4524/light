import './style.css'
import { HallScene } from './scene/HallScene.ts'
import type { MemorialCreated, MemorialDetail } from './api/types.ts'
import { consumeSimParam, readMiniEntry } from './state/miniEntry.ts'
import { forgetMemorial, patchMyMemorial, rememberMemorial } from './state/myMemorials.ts'
import { clearSession, currentAccount } from './state/session.ts'
import { getVisitorId } from './state/visitor.ts'
import { postTribute } from './api/client.ts'
import { AddPetModal } from './ui/AddPetModal.ts'
import { DetailDrawer } from './ui/DetailDrawer.ts'
import { openEditMemorial } from './ui/EditMemorialDialog.ts'
import { mountHallActions } from './ui/hallActions.ts'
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

let openMemorial = (_memorialId: number): void => {}
let syncCandleCounts = (_memorialId: number, _candles: number, _flowers: number): void => {}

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
    await hall.reload()
    mine.refresh()
  },
  onView: (id) => {
    drawer.open(id)
  },
})

const mine = new MyMemorialsPanel(app, {
  notify,
  onOpenDetail: (id) => {
    drawer.open(id)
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

async function lightFromHall(memorialId: number): Promise<void> {
  try {
    const result = await postTribute(memorialId, {
      kind: 'candle',
      visitor_id: getVisitorId(),
    })
    syncCandleCounts(memorialId, result.candles, result.flowers)
    notify('已为它点亮一支蜡烛')
  } catch (error) {
    const message = error instanceof Error ? error.message : '这次没有点亮，请再试一次。'
    notify(message)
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

window.addEventListener('pagehide', () => {
  hall.dispose()
  drawer.dispose()
})
