import { el } from './dom.ts'
import { pushLayer } from './layers.ts'

export interface ConfirmOptions {
  title: string
  body: string
  confirmLabel: string
  cancelLabel: string
}

export function confirmAction(parent: HTMLElement, options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const root = el('div', 'confirm-layer')
    root.dataset.open = 'true'

    const backdrop = el('button', 'confirm-layer__backdrop')
    backdrop.type = 'button'
    backdrop.setAttribute('aria-label', '取消')

    const dialog = el('section', 'confirm-layer__dialog')
    dialog.setAttribute('role', 'alertdialog')
    dialog.setAttribute('aria-modal', 'true')
    dialog.setAttribute('aria-labelledby', 'confirm-title')

    const title = el('h2', 'confirm-layer__title', options.title)
    title.id = 'confirm-title'
    const body = el('p', 'confirm-layer__body', options.body)
    const actions = el('div', 'confirm-layer__actions')
    const cancel = el('button', 'button button-quiet', options.cancelLabel)
    cancel.type = 'button'
    const confirm = el('button', 'button button-danger', options.confirmLabel)
    confirm.type = 'button'
    confirm.id = 'confirm-delete'
    actions.append(cancel, confirm)
    dialog.append(title, body, actions)
    root.append(backdrop, dialog)
    parent.appendChild(root)

    let settled = false
    const finish = (accepted: boolean): void => {
      if (settled) {
        return
      }
      settled = true
      release()
      root.remove()
      resolve(accepted)
    }
    const release = pushLayer(() => finish(false))
    backdrop.addEventListener('click', () => finish(false))
    cancel.addEventListener('click', () => finish(false))
    confirm.addEventListener('click', () => finish(true))
  })
}
