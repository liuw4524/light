import './style.css'
import { HallScene } from './scene/HallScene.ts'
import { mountHealthBadge } from './ui/healthBadge.ts'

const app = document.querySelector<HTMLDivElement>('#app')

if (!app) {
  throw new Error('页面缺少 #app')
}

const sceneRoot = document.createElement('div')
sceneRoot.id = 'scene-root'
app.appendChild(sceneRoot)

const hall = new HallScene(sceneRoot)
mountHealthBadge(app)

window.addEventListener('pagehide', () => {
  hall.dispose()
})
