import { ApiError, fetchMemorial, fetchTributes, fetchWall, postTribute } from '../api/client.ts'
import type { MemorialDetail, Tribute, WallItem } from '../api/types.ts'
import { DetailVitrine } from '../scene/DetailVitrine.ts'
import { getVisitorId } from '../state/visitor.ts'
import { setSelectedMemorial } from '../state/index.ts'
import { el } from './dom.ts'
import { pushLayer } from './layers.ts'
import { validateAuthor, validateTributeText } from './memorialForm.ts'

export interface DetailDrawerOptions {
  notify: (message: string) => void
  onEdit: (detail: MemorialDetail) => void
  onOpenChange?: (open: boolean) => void
}

/**
 * 点开已有纪念后的 3D 玻璃展示柜。点烛、献花、留言仍走 src/api，规则与原来一致。
 */
export class DetailDrawer {
  private readonly root: HTMLElement
  private readonly stage: HTMLElement
  private readonly body: HTMLElement
  private readonly title: HTMLElement
  private readonly prevButton: HTMLButtonElement
  private readonly nextButton: HTMLButtonElement
  private readonly zoomInButton: HTMLButtonElement
  private readonly zoomOutButton: HTMLButtonElement
  private readonly vitrine: DetailVitrine
  private token = 0
  private currentId: number | null = null
  private detail: MemorialDetail | null = null
  private tributes: Tribute[] = []
  private neighbors: WallItem[] = []
  private releaseLayer: (() => void) | null = null
  private candles = 0
  private flowers = 0
  private busyAction = false
  private readonly options: DetailDrawerOptions

  constructor(parent: HTMLElement, options: DetailDrawerOptions) {
    this.options = options
    this.root = el('section', 'vitrine')
    this.root.dataset.open = 'false'
    this.root.hidden = true
    this.root.setAttribute('role', 'dialog')
    this.root.setAttribute('aria-modal', 'true')
    this.root.setAttribute('aria-labelledby', 'detail-name')

    this.stage = el('div', 'vitrine__stage')
    const toolbar = el('div', 'vitrine__toolbar')
    const back = el('button', 'button button-ghost', '返回')
    back.type = 'button'
    back.id = 'vitrine-back'
    this.prevButton = el('button', 'button button-ghost', '上一只')
    this.prevButton.type = 'button'
    this.prevButton.id = 'vitrine-prev'
    this.zoomInButton = el('button', 'button button-ghost', '放大')
    this.zoomInButton.type = 'button'
    this.zoomInButton.id = 'vitrine-zoom-in'
    this.zoomOutButton = el('button', 'button button-ghost', '缩小')
    this.zoomOutButton.type = 'button'
    this.zoomOutButton.id = 'vitrine-zoom-out'
    this.nextButton = el('button', 'button button-ghost', '下一只')
    this.nextButton.type = 'button'
    this.nextButton.id = 'vitrine-next'
    toolbar.append(back, this.prevButton, this.zoomInButton, this.zoomOutButton, this.nextButton)
    this.stage.append(toolbar)

    const panel = el('aside', 'vitrine__panel')
    const kicker = el('p', 'vitrine__kicker', '爪迹 · 玻璃展示柜')
    this.title = el('h2', 'vitrine__title', '纪念')
    this.title.id = 'detail-name'
    this.body = el('div', 'vitrine__body')
    panel.append(kicker, this.title, this.body)

    this.root.append(this.stage, panel)
    parent.appendChild(this.root)

    this.vitrine = new DetailVitrine(this.stage, {
      onZoom: () => this.syncZoom(),
      onPhoto: (kind) => {
        this.root.dataset.photo = kind
      },
    })

    back.addEventListener('click', () => this.close())
    this.prevButton.addEventListener('click', () => this.step(-1))
    this.nextButton.addEventListener('click', () => this.step(1))
    this.zoomInButton.addEventListener('click', () => this.vitrine.zoomIn())
    this.zoomOutButton.addEventListener('click', () => this.vitrine.zoomOut())
    this.syncZoom()
    this.syncNav()
  }

  open(id: number): void {
    const first = this.root.hidden
    this.token += 1
    const token = this.token
    this.currentId = id
    setSelectedMemorial(id)
    this.root.hidden = false
    this.root.dataset.open = 'true'
    if (!this.releaseLayer) {
      this.releaseLayer = pushLayer(() => this.close())
    }
    if (first) {
      this.vitrine.resetView()
      this.title.textContent = '正在翻开…'
      this.body.replaceChildren(note('正在翻开这份纪念…'))
      this.options.onOpenChange?.(true)
    } else {
      this.setStatus('正在翻开旁边的纪念…')
    }
    this.vitrine.start()
    window.requestAnimationFrame(() => this.vitrine.start())
    void this.load(id, token)
  }

  close(): void {
    const wasOpen = !this.root.hidden
    this.token += 1
    this.currentId = null
    this.detail = null
    this.tributes = []
    this.neighbors = []
    setSelectedMemorial(null)
    this.root.dataset.open = 'false'
    this.root.hidden = true
    this.vitrine.stop()
    this.syncNav()
    this.releaseLayer?.()
    this.releaseLayer = null
    if (wasOpen) {
      this.options.onOpenChange?.(false)
    }
  }

  closeIf(id: number): void {
    if (this.currentId === id) {
      this.close()
    }
  }

  showDetail(detail: MemorialDetail): void {
    if (this.currentId !== detail.id || this.root.hidden) {
      return
    }
    this.detail = detail
    this.candles = detail.candles
    this.flowers = detail.flowers
    this.render()
    this.vitrine.setContent(toPortrait(detail, this.candles, this.flowers))
  }

  applyCounts(id: number, candles: number, flowers: number): void {
    if (this.currentId !== id || this.root.hidden) {
      return
    }
    if (candles >= this.candles) {
      this.candles = candles
    }
    if (flowers >= this.flowers) {
      this.flowers = flowers
    }
    const candleNode = this.body.querySelector('[data-candles]')
    const flowerNode = this.body.querySelector('[data-flowers]')
    if (candleNode) {
      candleNode.textContent = String(this.candles)
    }
    if (flowerNode) {
      flowerNode.textContent = String(this.flowers)
    }
    if (this.detail) {
      this.detail = { ...this.detail, candles: this.candles, flowers: this.flowers }
    }
    this.vitrine.setCounts(this.candles, this.flowers)
  }

  dispose(): void {
    this.releaseLayer?.()
    this.releaseLayer = null
    this.vitrine.dispose()
    this.root.remove()
  }

  private async load(id: number, token: number): Promise<void> {
    try {
      const [detail, tributes] = await Promise.all([fetchMemorial(id), fetchTributes(id)])
      if (token !== this.token) {
        return
      }
      this.detail = detail
      this.tributes = tributes
      this.candles = detail.candles
      this.flowers = detail.flowers
      this.render()
      this.vitrine.setContent(toPortrait(detail, this.candles, this.flowers))
      void this.refreshNeighbors(detail.floor ?? 1, token)
    } catch (error) {
      if (token !== this.token) {
        return
      }
      const message = errorText(error, '暂时打不开这份纪念')
      if (this.detail && this.detail.id !== id) {
        this.currentId = this.detail.id
        setSelectedMemorial(this.detail.id)
        this.setStatus(message)
        this.options.notify(message)
        return
      }
      this.detail = null
      this.tributes = []
      this.neighbors = []
      this.title.textContent = '没有打开'
      this.body.replaceChildren(note(message))
      this.vitrine.clearPortrait()
      this.syncNav()
      this.options.notify(message)
    }
  }

  private async refreshNeighbors(floor: number, token: number): Promise<void> {
    try {
      const wall = await fetchWall(floor)
      if (token !== this.token) {
        return
      }
      this.neighbors = [...wall.items].sort((a, b) => a.niche - b.niche || a.id - b.id)
      this.syncNav()
    } catch (error) {
      if (token !== this.token) {
        return
      }
      const message = errorText(error, '壁龛暂时没有加载，左右切换先停在这一只。')
      this.options.notify(message)
      this.syncNav()
    }
  }

  private step(direction: -1 | 1): void {
    const detail = this.detail
    if (!detail) {
      return
    }
    const index = this.neighbors.findIndex((item) => item.id === detail.id)
    const next = index < 0 ? undefined : this.neighbors[index + direction]
    if (!next) {
      this.syncNav()
      return
    }
    this.open(next.id)
  }

  private syncNav(): void {
    const detail = this.detail
    const index = detail ? this.neighbors.findIndex((item) => item.id === detail.id) : -1
    const atStart = index <= 0
    const atEnd = index < 0 || index >= this.neighbors.length - 1
    this.prevButton.disabled = atStart
    this.nextButton.disabled = atEnd
    this.root.dataset.atStart = atStart ? 'true' : 'false'
    this.root.dataset.atEnd = atEnd ? 'true' : 'false'
  }

  private syncZoom(): void {
    const zoom = this.vitrine.zoomState()
    this.zoomInButton.disabled = zoom.atNear
    this.zoomOutButton.disabled = zoom.atFar
    this.root.dataset.zoom = zoom.atNear ? 'near' : zoom.atFar ? 'far' : 'mid'
    this.root.dataset.distance = zoom.distance.toFixed(2)
  }

  private render(): void {
    const detail = this.detail
    if (!detail) {
      return
    }
    this.title.textContent = detail.pet_name
    this.root.dataset.pet = detail.pet_name
    this.root.dataset.eternal = detail.eternal ? 'true' : 'false'
    this.root.dataset.niche = String(detail.niche)
    const nodes: HTMLElement[] = []
    if (detail.eternal) {
      const lamp = el('p', 'vitrine__eternal', '长明灯亮着')
      lamp.id = 'eternal-state'
      nodes.push(lamp)
    }
    nodes.push(this.meta(detail))
    if (detail.message) {
      nodes.push(quote(detail.message))
    }
    nodes.push(this.tributeSection())
    this.body.replaceChildren(...nodes)
    this.syncNav()
  }

  private meta(detail: MemorialDetail): HTMLElement {
    const meta = el('dl', 'vitrine__meta')
    appendRow(meta, '位置', `${detail.floor ?? 1} 楼 · 第 ${detail.niche + 1} 号壁龛`)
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
    return meta
  }

  private tributeSection(): HTMLElement {
    const section = el('section', 'tribute')
    const counts = el('div', 'tribute__counts')
    const candleCount = el('span', 'tribute__count')
    candleCount.append('蜡烛 ', strongCount('data-candles', this.candles, 'detail-candles'))
    const flowerCount = el('span', 'tribute__count')
    flowerCount.append('鲜花 ', strongCount('data-flowers', this.flowers, 'detail-flowers'))
    counts.append(candleCount, flowerCount)

    const actions = el('div', 'tribute__actions')
    const candle = el('button', 'button button-primary', '点一支蜡烛')
    candle.type = 'button'
    candle.id = 'light-candle'
    const flower = el('button', 'button button-primary', '献一朵花')
    flower.type = 'button'
    flower.id = 'offer-flower'
    actions.append(candle, flower)

    const status = el('p', 'tribute__status')
    status.id = 'tribute-status'
    status.hidden = true

    const form = el('form', 'tribute__form')
    form.id = 'tribute-form'
    form.noValidate = true
    const authorLabel = el('label', 'field')
    authorLabel.append(el('span', 'field__label', '称呼（选填）'))
    const author = el('input', 'field__control')
    author.id = 'tribute-author'
    author.name = 'author'
    author.maxLength = 20
    author.placeholder = '可不填，我们会起一个温柔的称呼'
    author.autocomplete = 'off'
    const authorError = el('p', 'field-error')
    authorError.dataset.errorFor = 'author'
    authorError.hidden = true
    authorLabel.append(author, authorError)

    const textLabel = el('label', 'field')
    textLabel.append(el('span', 'field__label', '留言'))
    const text = el('textarea', 'field__control')
    text.id = 'tribute-text'
    text.name = 'text'
    text.rows = 3
    text.maxLength = 200
    text.placeholder = '写下一句想对它说的话'
    const textError = el('p', 'field-error')
    textError.dataset.errorFor = 'text'
    textError.hidden = true
    textLabel.append(text, textError)

    const submit = el('button', 'button button-primary', '留下这句话')
    submit.type = 'submit'
    submit.id = 'tribute-submit'
    form.append(authorLabel, textLabel, submit)

    const list = el('div', 'tribute__list')
    list.id = 'tribute-list'
    this.fillMessages(list)

    const edit = el('button', 'button button-quiet tribute__edit', '凭密钥编辑')
    edit.type = 'button'
    edit.id = 'edit-with-key'

    section.append(counts, actions, status, form, list, edit)

    candle.addEventListener('click', () => {
      void this.sendAction('candle', candle, '点亮中…', '点一支蜡烛', '已为它点亮一支蜡烛')
    })
    flower.addEventListener('click', () => {
      void this.sendAction('flower', flower, '献花中…', '献一朵花', '已献上一朵花')
    })
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      void this.sendMessage(author, text, authorError, textError, submit)
    })
    edit.addEventListener('click', () => {
      if (this.detail) {
        this.options.onEdit(this.detail)
      }
    })
    return section
  }

  private fillMessages(list: HTMLElement): void {
    const messages = this.tributes.filter((item) => item.kind === 'message')
    list.replaceChildren()
    if (messages.length === 0) {
      list.append(el('p', 'tribute__empty', '还没有留言。若你想念它，可以在这里留一句。'))
      return
    }
    for (const item of messages) {
      list.append(messageCard(item))
    }
  }

  private async sendAction(
    kind: 'candle' | 'flower',
    button: HTMLButtonElement,
    pending: string,
    restore: string,
    success: string,
  ): Promise<void> {
    const detail = this.detail
    if (!detail || this.busyAction) {
      return
    }
    const memorialId = detail.id
    this.busyAction = true
    button.disabled = true
    button.textContent = pending
    this.setStatus(null)
    try {
      const result = await postTribute(memorialId, { kind, visitor_id: getVisitorId() })
      if (this.currentId !== memorialId) {
        return
      }
      this.applyCounts(memorialId, result.candles, result.flowers)
      this.setStatus(success)
      this.options.notify(success)
    } catch (error) {
      if (this.currentId !== memorialId) {
        return
      }
      const message = errorText(error, '这次没有送出，请再试一次。')
      this.setStatus(message)
      this.options.notify(message)
    } finally {
      this.busyAction = false
      if (this.currentId === memorialId) {
        button.disabled = false
        button.textContent = restore
      }
    }
  }

  private async sendMessage(
    author: HTMLInputElement,
    text: HTMLTextAreaElement,
    authorError: HTMLElement,
    textError: HTMLElement,
    submit: HTMLButtonElement,
  ): Promise<void> {
    const detail = this.detail
    if (!detail || this.busyAction) {
      return
    }
    authorError.hidden = true
    textError.hidden = true
    const authorProblem = validateAuthor(author.value)
    const textProblem = validateTributeText(text.value)
    if (authorProblem) {
      authorError.hidden = false
      authorError.textContent = authorProblem
    }
    if (textProblem) {
      textError.hidden = false
      textError.textContent = textProblem
    }
    if (authorProblem || textProblem) {
      return
    }

    const memorialId = detail.id
    this.busyAction = true
    submit.disabled = true
    submit.textContent = '送出中…'
    try {
      const payload: { kind: 'message'; text: string; visitor_id: string; author?: string } = {
        kind: 'message',
        text: text.value.trim(),
        visitor_id: getVisitorId(),
      }
      const nickname = author.value.trim()
      if (nickname !== '') {
        payload.author = nickname
      }
      const result = await postTribute(memorialId, payload)
      if (this.currentId !== memorialId) {
        return
      }
      this.tributes = [result.tribute, ...this.tributes.filter((item) => item.id !== result.tribute.id)]
      text.value = ''
      const list = this.body.querySelector('#tribute-list')
      if (list instanceof HTMLElement) {
        this.fillMessages(list)
      }
      this.setStatus('留言已留下')
      this.options.notify('留言已留下')
    } catch (error) {
      if (this.currentId !== memorialId) {
        return
      }
      const message = errorText(error, '留言没有送出，请再试一次。')
      if (error instanceof ApiError && error.fields.text) {
        textError.hidden = false
        textError.textContent = error.fields.text
      }
      this.setStatus(message)
      this.options.notify(message)
    } finally {
      this.busyAction = false
      if (this.currentId === memorialId) {
        submit.disabled = false
        submit.textContent = '留下这句话'
      }
    }
  }

  private setStatus(message: string | null): void {
    const status = this.body.querySelector('#tribute-status')
    if (!(status instanceof HTMLElement)) {
      return
    }
    if (!message) {
      status.hidden = true
      status.textContent = ''
      return
    }
    status.hidden = false
    status.textContent = message
  }
}

function toPortrait(detail: MemorialDetail, candles: number, flowers: number) {
  return {
    petName: detail.pet_name,
    species: detail.species,
    born: detail.born,
    passed: detail.passed,
    message: detail.message,
    photoUrl: detail.has_photo ? detail.photo_url : null,
    candles,
    flowers,
    eternal: detail.eternal,
  }
}

function note(text: string): HTMLParagraphElement {
  return el('p', 'vitrine__note', text)
}

function quote(text: string): HTMLQuoteElement {
  const block = el('blockquote', 'vitrine__message', text)
  return block
}

function strongCount(datasetKey: 'data-candles' | 'data-flowers', value: number, id: string): HTMLElement {
  const node = el('strong', undefined, String(value))
  node.id = id
  if (datasetKey === 'data-candles') {
    node.dataset.candles = 'true'
  } else {
    node.dataset.flowers = 'true'
  }
  return node
}

function appendRow(list: HTMLElement, label: string, value: string): void {
  const term = el('dt', undefined, label)
  const description = el('dd', undefined, value)
  list.append(term, description)
}

function messageCard(item: Tribute): HTMLElement {
  const card = el('article', 'tribute-card')
  const header = el('header', 'tribute-card__header')
  header.append(el('strong', undefined, item.author || '一位朋友'))
  const when = formatWhen(item.created_at)
  if (when) {
    header.append(el('time', 'tribute-card__time', when))
  }
  card.append(header, el('p', 'tribute-card__text', item.text ?? ''))
  return card
}

function formatWhen(value: string | null): string {
  if (!value) {
    return ''
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${date.getMonth() + 1}月${date.getDate()}日 ${hour}:${minute}`
}

function errorText(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.message
  }
  if (error instanceof Error && /\p{Script=Han}/u.test(error.message)) {
    return error.message
  }
  return fallback
}
