import { fetchMemorial, type MemorialDetail } from '../api/client.ts'
import { setSelectedMemorial } from '../state/index.ts'
import { silhouetteDataUrl } from '../scene/silhouette.ts'

/**
 * 点相框后的 2D 纪念页。详情走 src/api，不在场景里发请求。
 */
export class DetailDrawer {
  private readonly root: HTMLElement
  private readonly body: HTMLElement
  private readonly title: HTMLElement
  private token = 0

  constructor(parent: HTMLElement) {
    this.root = document.createElement('aside')
    this.root.className = 'detail-drawer'
    this.root.dataset.open = 'false'
    this.root.hidden = true

    const backdrop = document.createElement('button')
    backdrop.type = 'button'
    backdrop.className = 'detail-drawer__backdrop'
    backdrop.setAttribute('aria-label', '关闭纪念')

    const panel = document.createElement('section')
    panel.className = 'detail-drawer__panel'
    panel.setAttribute('role', 'dialog')
    panel.setAttribute('aria-modal', 'true')
    panel.setAttribute('aria-labelledby', 'detail-name')

    const header = document.createElement('header')
    header.className = 'detail-drawer__header'

    const kicker = document.createElement('p')
    kicker.className = 'detail-drawer__kicker'
    kicker.textContent = '爪迹 · 一份纪念'

    const close = document.createElement('button')
    close.type = 'button'
    close.className = 'detail-drawer__close'
    close.textContent = '关闭'

    this.title = document.createElement('h2')
    this.title.id = 'detail-name'
    this.title.className = 'detail-drawer__title'
    this.title.textContent = '纪念'

    this.body = document.createElement('div')
    this.body.className = 'detail-drawer__body'

    header.append(kicker, close)
    panel.append(header, this.title, this.body)
    this.root.append(backdrop, panel)
    parent.appendChild(this.root)

    backdrop.addEventListener('click', () => this.close())
    close.addEventListener('click', () => this.close())
    window.addEventListener('keydown', this.onKeydown)
  }

  open(id: number): void {
    this.token += 1
    const token = this.token
    setSelectedMemorial(id)
    this.root.hidden = false
    this.root.dataset.open = 'true'
    this.title.textContent = '正在翻开…'
    this.body.replaceChildren(this.note('正在翻开这份纪念…'))
    void this.load(id, token)
  }

  close(): void {
    this.token += 1
    setSelectedMemorial(null)
    this.root.dataset.open = 'false'
    this.root.hidden = true
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeydown)
    this.root.remove()
  }

  private readonly onKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.root.dataset.open === 'true') {
      this.close()
    }
  }

  private async load(id: number, token: number): Promise<void> {
    try {
      const detail = await fetchMemorial(id)
      if (token !== this.token) {
        return
      }
      this.render(detail)
    } catch (error) {
      if (token !== this.token) {
        return
      }
      const message = error instanceof Error ? error.message : '暂时打不开这份纪念'
      this.title.textContent = '没有打开'
      this.body.replaceChildren(this.note(message))
    }
  }

  private render(detail: MemorialDetail): void {
    this.title.textContent = detail.pet_name
    const figure = document.createElement('figure')
    figure.className = 'detail-drawer__figure'

    const image = document.createElement('img')
    image.className = 'detail-drawer__photo'
    const fallback = silhouetteDataUrl(detail.species)
    if (detail.has_photo && detail.photo_url) {
      image.src = detail.photo_url
      image.alt = `${detail.pet_name}的照片`
      image.addEventListener('error', () => {
        image.src = fallback
        image.alt = `${detail.pet_name}还没有照片，这是剪影`
      })
    } else {
      image.src = fallback
      image.alt = `${detail.pet_name}还没有照片，这是剪影`
    }
    figure.appendChild(image)

    const meta = document.createElement('dl')
    meta.className = 'detail-drawer__meta'
    const floor = detail.floor ?? 1
    appendRow(meta, '位置', `${floor} 楼 · 第 ${detail.niche + 1} 号壁龛`)
    if (detail.species) {
      appendRow(meta, '物种', detail.species)
    }
    if (detail.born) {
      appendRow(meta, '出生', detail.born)
    }
    if (detail.passed) {
      appendRow(meta, '离开', detail.passed)
    }
    if (detail.owner_name) {
      appendRow(meta, '主人', detail.owner_name)
    }

    const pieces: HTMLElement[] = [figure, meta]
    if (detail.message) {
      const quote = document.createElement('blockquote')
      quote.className = 'detail-drawer__message'
      quote.textContent = detail.message
      pieces.push(quote)
    }

    this.body.replaceChildren(...pieces)
  }

  private note(text: string): HTMLParagraphElement {
    const paragraph = document.createElement('p')
    paragraph.className = 'detail-drawer__note'
    paragraph.textContent = text
    return paragraph
  }
}

function appendRow(list: HTMLDListElement, label: string, value: string): void {
  const term = document.createElement('dt')
  term.textContent = label
  const description = document.createElement('dd')
  description.textContent = value
  list.append(term, description)
}
