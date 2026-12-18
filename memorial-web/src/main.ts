import './style.css'
import { HallScene } from './scene/HallScene.ts'
import { DetailDrawer } from './ui/DetailDrawer.ts'
import { mountHealthBadge } from './ui/healthBadge.ts'
import { mountWalkHint, mountWallStatus } from './ui/walkHint.ts'

const app = document.querySelector<HTMLDivElement>('#app')

if (!app) {
  throw new Error('页面缺少 #app')
}

const sceneRoot = document.createElement('div')
sceneRoot.id = 'scene-root'
app.appendChild(sceneRoot)

const drawer = new DetailDrawer(app)
const setWallStatus = mountWallStatus(app)
const hall = new HallScene(sceneRoot, {
  onOpenMemorial: (memorialId) => {
    drawer.open(memorialId)
  },
  onWallStatus: setWallStatus,
})
mountHealthBadge(app)
mountWalkHint(app)

window.addEventListener('pagehide', () => {
  hall.dispose()
  drawer.dispose()
})
