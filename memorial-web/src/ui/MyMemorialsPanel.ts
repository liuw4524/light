import { ApiError, deleteMemorial, fetchMemorial } from '../api/client.ts'
import type { MemorialDetail } from '../api/types.ts'
import { listMyMemorials, type MyMemorial } from '../state/myMemorials.ts'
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
}

export class MyMemorialsPanel {
  private readonly root: HTMLElement
  private readonly list: HTMLElement
  private readonly parent: HTMLElement
  private readonly options: MyMemorialsOptions
  private releaseLayer: (() => void) | null = null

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
    this.render()
    this.root.hidden = false
    this.releaseLayer?.()
    this.releaseLayer = pushLayer(() => this.close())
  }

  close(): void {
    this.root.hidden = true
    this.releaseLayer?.()
    this.releaseLayer = null
  }

  refresh(): void {
    if (!this.root.hidden) {
      this.render()
    }
  }

  private render(): void {
    const items = listMyMemorials()
    this.list.replaceChildren()
    if (items.length === 0) {
      const empty = el('div', 'my-list__empty')
      empty.append(el('p', 'my-list__empty-text', '还没有创建过纪念'))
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

  private row(item: MyMemorial): HTMLElement {
    const row = el('article', 'my-list__row')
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

  private async edit(item: MyMemorial, focusDelete = false): Promise<void> {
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

    if (focusDelete) {
      document.getElementById('edit-delete')?.focus()
    }
  }

  private async remove(item: MyMemorial): Promise<void> {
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
