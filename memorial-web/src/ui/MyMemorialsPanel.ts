import { ApiError, claimMemorial, deleteMemorial, fetchAccountMemorials, fetchMemorial } from '../api/client.ts'
import type { AccountMemorial, MemorialDetail } from '../api/types.ts'
import { listMyMemorials } from '../state/myMemorials.ts'
import {
  clearSession,
  loadSession,
  readAccountMemorialCache,
  writeAccountMemorialCache,
} from '../state/session.ts'
import { confirmAction } from './confirmDialog.ts'
import { el } from './dom.ts'
import { openEditMemorial, type EditTarget } from './EditMemorialDialog.ts'
import { pushLayer } from './layers.ts'

export interface MyMemorialsOptions {
  notify: (message: string) => void
  onOpenDetail: (id: number) => void
  onAdd: () => void
  onSaved: (detail: MemorialDetail) => void
  onDeleted: (id: number) => void
  onSessionLost?: () => void
}

interface ListedMemorial {
  id: number
  handle: string
  pet_name: string
  species: string
  floor: number
  niche: number
  edit_key?: string
}

export class MyMemorialsPanel {
  private readonly root: HTMLElement
  private readonly list: HTMLElement
  private readonly parent: HTMLElement
  private readonly options: MyMemorialsOptions
  private releaseLayer: (() => void) | null = null
  private mode: 'device' | 'account' = 'device'
  private accountName: string | null = null
  private accountItems: ListedMemorial[] = []
  private loadError: string | null = null
  private claimDraft = ''
  private claimMessage: string | null = null
  private claimBusy = false
  private generation = 0

  constructor(parent: HTMLElement, options: MyMemorialsOptions) {
    this.parent = parent
    this.options = options
    this.root = el('div', 'sheet')
    this.root.hidden = true
    this.root.id = 'my-memorials'

    const backdrop = el('button', 'sheet__backdrop')
    backdrop.type = 'button'
    backdrop.setAttribute('aria-label', '关闭我的纪念')

    const panel = el('section', 'sheet__panel')
    panel.setAttribute('role', 'dialog')
    panel.setAttribute('aria-modal', 'true')
    panel.setAttribute('aria-labelledby', 'my-memorials-title')

    const header = el('header', 'modal__header')
    const title = el('h2', 'modal__title', '我的纪念')
    title.id = 'my-memorials-title'
    const close = el('button', 'modal__close', '关闭')
    close.type = 'button'
    close.id = 'my-memorials-close'
    header.append(title, close)

    this.list = el('div', 'my-list')
    this.list.id = 'my-memorials-list'
    panel.append(header, this.list)
    this.root.append(backdrop, panel)
    parent.appendChild(this.root)

    backdrop.addEventListener('click', () => this.close())
    close.addEventListener('click', () => this.close())
  }

  open(): void {
    this.root.hidden = false
    this.releaseLayer?.()
    this.releaseLayer = pushLayer(() => this.close())
    this.seedFromSession()
    this.render()
    void this.reload()
  }

  close(): void {
    this.root.hidden = true
    this.releaseLayer?.()
    this.releaseLayer = null
  }

  refresh(): void {
    if (this.root.hidden) {
      return
    }
    void this.reload()
  }

  private seedFromSession(): void {
    const session = loadSession()
    if (!session) {
      this.mode = 'device'
      this.accountName = null
      this.accountItems = []
      this.loadError = null
      return
    }
    this.mode = 'account'
    this.accountName = session.account.display_name
    const cached = readAccountMemorialCache(session.account.id)
    if (cached) {
      this.accountItems = withLocalKeys(cached)
    }
  }

  private async reload(): Promise<void> {
    const generation = ++this.generation
    await this.load()
    if (generation !== this.generation || this.root.hidden) {
      return
    }
    this.render()
  }

  private async load(): Promise<void> {
    const session = loadSession()
    if (!session) {
      this.mode = 'device'
      this.accountName = null
      this.accountItems = []
      this.loadError = null
      return
    }
    this.mode = 'account'
    this.accountName = session.account.display_name
    try {
      const items = await fetchAccountMemorials()
      writeAccountMemorialCache(session.account.id, items)
      this.accountItems = withLocalKeys(items)
      this.loadError = null
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearSession()
        this.mode = 'device'
        this.accountName = null
        this.accountItems = []
        this.loadError = null
        this.options.onSessionLost?.()
        return
      }
      const cached = readAccountMemorialCache(session.account.id)
      if (cached) {
        this.accountItems = withLocalKeys(cached)
      }
      this.loadError = error instanceof ApiError ? error.message : '网络不太稳定，请再试一次。'
    }
  }

  private render(): void {
    const items = this.mode === 'account' ? this.accountItems : listMyMemorials()
    this.list.replaceChildren()

    const source = el(
      'p',
      'my-list__source',
      this.mode === 'account' && this.accountName
        ? `当前账号 · ${this.accountName}`
        : '本设备建过的纪念 · 未登录',
    )
    source.id = 'my-memorials-source'
    this.list.append(source)

    if (this.mode === 'account') {
      this.list.append(this.claimBox())
    }

    if (this.loadError) {
      const error = el('p', 'form-error', this.loadError)
      error.id = 'my-memorials-error'
      const retry = el('button', 'button button-quiet', '重试')
      retry.type = 'button'
      retry.id = 'my-memorials-retry'
      retry.addEventListener('click', () => {
        void this.reload()
      })
      this.list.append(error, retry)
    }

    if (items.length === 0 && !this.loadError) {
      const empty = el('div', 'my-list__empty')
      empty.append(el('p', 'my-list__empty-text', this.mode === 'account' ? '这个账号还没有纪念' : '还没有创建过纪念'))
      const add = el('button', 'button button-primary', '＋ 添加我的宠物')
      add.type = 'button'
      add.id = 'my-memorials-add'
      add.addEventListener('click', () => {
        this.close()
        this.options.onAdd()
      })
      empty.append(add)
      this.list.append(empty)
      return
    }

    for (const item of items) {
      this.list.append(this.row(item))
    }
  }

  private claimBox(): HTMLElement {
    const box = el('section', 'claim-box')
    box.id = 'claim-memorial'
    box.append(el('h3', 'claim-box__title', '用编辑密钥补合并'))
    box.append(el('p', 'claim-box__hint', '本设备列表里没有的纪念，可以凭编辑密钥合并进当前账号。'))
    const field = el('label', 'field')
    field.append(el('span', 'field__label', '编辑密钥'))
    const input = el('input', 'field__control')
    input.id = 'claim-edit-key'
    input.autocomplete = 'off'
    input.placeholder = '创建时保存的编辑密钥'
    input.value = this.claimDraft
    input.addEventListener('input', () => {
      this.claimDraft = input.value
    })
    field.append(input)
    const message = el('p', 'field-error', this.claimMessage ?? '')
    message.id = 'claim-message'
    message.hidden = !this.claimMessage
    const submit = el('button', 'button button-primary', this.claimBusy ? '合并中…' : '合并到当前账号')
    submit.type = 'button'
    submit.id = 'claim-submit'
    submit.disabled = this.claimBusy
    submit.addEventListener('click', () => {
      void this.claim(input)
    })
    box.append(field, submit, message)
    return box
  }

  private async claim(input: HTMLInputElement): Promise<void> {
    if (this.claimBusy) {
      return
    }
    const editKey = input.value.trim()
    this.claimDraft = input.value
    if (editKey === '') {
      this.claimMessage = '请填写编辑密钥。'
      this.render()
      return
    }
    this.claimBusy = true
    this.claimMessage = null
    this.render()
    try {
      const result = await claimMemorial(editKey)
      this.claimDraft = ''
      this.claimMessage = result.message
      this.claimBusy = false
      await this.reload()
      this.claimMessage = result.message
      if (!this.root.hidden) {
        this.render()
      }
    } catch (error) {
      this.claimBusy = false
      this.claimMessage = error instanceof ApiError ? error.message : '没有合并成功，请再试一次。'
      if (!this.root.hidden) {
        this.render()
      }
    }
  }

  private row(item: ListedMemorial): HTMLElement {
    const row = el('article', 'my-list__row')
    row.dataset.memorialId = String(item.id)
    const main = el('button', 'my-list__main')
    main.type = 'button'
    const name = el('strong', 'my-list__name', item.pet_name)
    const meta = el('span', 'my-list__meta', `${item.species} · ${item.floor} 楼 · 第 ${item.niche + 1} 号壁龛`)
    main.append(name, meta)
    main.addEventListener('click', () => {
      this.close()
      this.options.onOpenDetail(item.id)
    })

    const actions = el('div', 'my-list__actions')
    const edit = el('button', 'button button-quiet', '编辑')
    edit.type = 'button'
    edit.addEventListener('click', () => {
      void this.edit(item)
    })
    const remove = el('button', 'button button-quiet', '删除')
    remove.type = 'button'
    remove.addEventListener('click', () => {
      void this.remove(item)
    })
    actions.append(edit, remove)
    row.append(main, actions)
    return row
  }

  private async edit(item: ListedMemorial): Promise<void> {
    let target: EditTarget = {
      id: item.id,
      pet_name: item.pet_name,
      species: item.species,
      born: null,
      passed: null,
      message: null,
      editKey: item.edit_key,
    }
    try {
      const detail = await fetchMemorial(item.id)
      target = {
        id: detail.id,
        pet_name: detail.pet_name,
        species: detail.species,
        born: detail.born,
        passed: detail.passed,
        message: detail.message,
        editKey: item.edit_key,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '暂时打不开这份纪念'
      this.options.notify(message)
    }

    openEditMemorial(this.parent, target, {
      notify: this.options.notify,
      onSaved: (detail) => {
        this.options.onSaved(detail)
        this.refresh()
      },
      onDeleted: (id) => {
        this.options.onDeleted(id)
        this.refresh()
      },
    })
  }

  private async remove(item: ListedMemorial): Promise<void> {
    if (!item.edit_key) {
      await this.edit(item)
      return
    }
    const accepted = await confirmAction(this.parent, {
      title: '删除这份纪念？',
      body: '删除后，墙上的位置和已经留下的蜡烛、鲜花、留言都会一起移除，且无法恢复。',
      confirmLabel: '确认删除',
      cancelLabel: '再想想',
    })
    if (!accepted) {
      return
    }
    try {
      await deleteMemorial(item.id, item.edit_key)
      this.options.notify('已删除这份纪念。')
      this.options.onDeleted(item.id)
      this.refresh()
    } catch (error) {
      const message = error instanceof ApiError ? error.message : '没有删除成功，请再试一次。'
      this.options.notify(message)
    }
  }
}

function withLocalKeys(items: AccountMemorial[]): ListedMemorial[] {
  const local = new Map(listMyMemorials().map((item) => [item.id, item]))
  return items.map((item) => ({
    id: item.id,
    handle: item.handle,
    pet_name: item.pet_name,
    species: item.species,
    floor: item.floor,
    niche: item.niche,
    edit_key: local.get(item.id)?.edit_key,
  }))
}
