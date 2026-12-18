import { ApiError, fetchSimIdentities, logoutAccount, simLogin } from '../api/client.ts'
import type { DeviceMemorialKey } from '../api/types.ts'
import { listMyMemorials } from '../state/myMemorials.ts'
import {
  clearSession,
  currentAccount,
  loadSession,
  saveSession,
  writeAccountMemorialCache,
} from '../state/session.ts'
import { el } from './dom.ts'
import { pushLayer } from './layers.ts'

export interface EnterResult {
  ok: boolean
  message: string
}

export interface SimLoginOptions {
  notify: (message: string) => void
  onChanged: () => void
}

/**
 * 验收用模拟登录。文案写明没有接通微信，避免被看成正式登录。
 */
export class SimLoginControl {
  private readonly status: HTMLElement
  private readonly logoutButton: HTMLButtonElement
  private readonly options: SimLoginOptions
  private panel: HTMLElement | null = null
  private release: (() => void) | null = null
  private busy = false

  constructor(parent: HTMLElement, options: SimLoginOptions) {
    this.options = options
    loadSession()

    const bar = el('div', 'sim-login')
    bar.id = 'sim-login'
    const kicker = el('p', 'sim-login__kicker', '验收用模拟登录 · 未接通微信')
    kicker.id = 'sim-login-kicker'
    this.status = el('p', 'sim-login__status', '未登录')
    this.status.id = 'sim-login-status'
    this.status.setAttribute('role', 'status')

    const open = el('button', 'button button-ghost', '模拟登录')
    open.type = 'button'
    open.id = 'sim-login-open'
    open.addEventListener('click', () => {
      void this.openPanel()
    })

    this.logoutButton = el('button', 'button button-ghost', '退出')
    this.logoutButton.type = 'button'
    this.logoutButton.id = 'sim-login-logout'
    this.logoutButton.hidden = true
    this.logoutButton.addEventListener('click', () => {
      void this.logout()
    })

    bar.append(kicker, this.status, open, this.logoutButton)
    parent.appendChild(bar)
    this.sync()
  }

  sync(): void {
    const account = currentAccount()
    if (account) {
      this.status.textContent = `已登录 · ${account.display_name}`
      this.status.dataset.state = 'in'
      this.logoutButton.hidden = false
      return
    }
    this.status.textContent = '未登录'
    this.status.dataset.state = 'out'
    this.logoutButton.hidden = true
  }

  async enter(identity: string): Promise<EnterResult> {
    const memorials: DeviceMemorialKey[] = listMyMemorials().map((item) => ({
      id: item.id,
      edit_key: item.edit_key,
    }))
    try {
      const result = await simLogin(identity, memorials)
      saveSession({ token: result.token, account: result.account })
      writeAccountMemorialCache(result.account.id, result.memorials)
      this.sync()
      this.options.onChanged()
      const rejected = result.merge.rejected.map((item) => item.message)
      if (rejected.length > 0) {
        return { ok: true, message: rejected.join(' ') }
      }
      return { ok: true, message: `已用验收身份进入：${result.account.display_name}` }
    } catch (error) {
      return { ok: false, message: failureText(error, '没有进入验收身份，请再试一次。') }
    }
  }

  private async openPanel(): Promise<void> {
    if (this.panel) {
      return
    }
    const root = el('div', 'modal')
    root.id = 'sim-login-panel'
    const backdrop = el('button', 'modal__backdrop')
    backdrop.type = 'button'
    backdrop.setAttribute('aria-label', '关闭验收登录')
    const panel = el('section', 'modal__panel')
    panel.setAttribute('role', 'dialog')
    panel.setAttribute('aria-modal', 'true')
    panel.setAttribute('aria-labelledby', 'sim-login-title')
    const header = el('header', 'modal__header')
    const title = el('h2', 'modal__title', '验收用模拟登录')
    title.id = 'sim-login-title'
    const close = el('button', 'modal__close', '关闭')
    close.type = 'button'
    header.append(title, close)
    const note = el('p', 'sim-login__note', '正在读取验收身份…')
    note.id = 'sim-login-note'
    const list = el('div', 'sim-login__choices')
    list.id = 'sim-login-choices'
    panel.append(header, note, list)
    root.append(backdrop, panel)
    this.panel = root
    document.getElementById('app')?.appendChild(root) ?? document.body.appendChild(root)
    this.release = pushLayer(() => this.closePanel())
    backdrop.addEventListener('click', () => this.closePanel())
    close.addEventListener('click', () => this.closePanel())
    await this.fillChoices(note, list)
  }

  private async fillChoices(note: HTMLElement, list: HTMLElement): Promise<void> {
    list.replaceChildren()
    try {
      const listing = await fetchSimIdentities()
      note.textContent = listing.notice
      for (const identity of listing.identities) {
        const button = el('button', 'button button-primary', `以「${identity.display_name}」进入`)
        button.type = 'button'
        button.id = `sim-login-${identity.identity}`
        button.dataset.identity = identity.identity
        button.addEventListener('click', () => {
          void this.choose(identity.identity, note, list)
        })
        list.append(button)
      }
    } catch (error) {
      note.textContent = failureText(error, '验收身份暂时没有加载')
      const retry = el('button', 'button button-quiet', '重试')
      retry.type = 'button'
      retry.addEventListener('click', () => {
        void this.fillChoices(note, list)
      })
      list.append(retry)
    }
  }

  private async choose(identity: string, note: HTMLElement, list: HTMLElement): Promise<void> {
    if (this.busy) {
      return
    }
    this.busy = true
    for (const button of list.querySelectorAll('button')) {
      button.disabled = true
    }
    note.textContent = '正在进入…'
    const result = await this.enter(identity)
    this.busy = false
    if (!result.ok) {
      note.textContent = result.message
      for (const button of list.querySelectorAll('button')) {
        button.disabled = false
      }
      return
    }
    this.closePanel()
    this.options.notify(result.message)
  }

  private closePanel(): void {
    this.release?.()
    this.release = null
    this.panel?.remove()
    this.panel = null
    this.busy = false
  }

  private async logout(): Promise<void> {
    if (this.busy) {
      return
    }
    this.busy = true
    this.logoutButton.disabled = true
    try {
      await logoutAccount()
      this.finishLogout()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        this.finishLogout()
        return
      }
      this.options.notify(failureText(error, '网络不太稳定，请再试一次。'))
    } finally {
      this.busy = false
      this.logoutButton.disabled = false
    }
  }

  private finishLogout(): void {
    clearSession()
    this.sync()
    this.options.onChanged()
    this.options.notify('已退出，回到未登录。')
  }
}

function failureText(error: unknown, fallback: string): string {
  if (error instanceof ApiError && /\p{Script=Han}/u.test(error.message)) {
    return error.message
  }
  if (error instanceof Error && /\p{Script=Han}/u.test(error.message)) {
    return error.message
  }
  return fallback
}
