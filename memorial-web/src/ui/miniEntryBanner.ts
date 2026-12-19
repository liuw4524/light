import { currentAccount } from '../state/session.ts'
import { miniEntryText, readMiniEntry } from '../state/miniEntry.ts'
import { el } from './dom.ts'

export function mountMiniEntryBanner(parent: HTMLElement): { sync: () => void } {
  const banner = el('p', 'mini-entry')
  banner.id = 'mini-entry-banner'
  banner.hidden = true
  banner.setAttribute('role', 'status')
  parent.appendChild(banner)

  const sync = (): void => {
    const entry = readMiniEntry(location.search)
    const text = miniEntryText(entry.fromMiniProgram, currentAccount()?.display_name ?? null)
    banner.hidden = text === null
    banner.textContent = text ?? ''
  }

  sync()
  return { sync }
}
