import { el } from './dom.ts'

export function mountHallActions(
  parent: HTMLElement,
  actions: { onAdd: () => void; onMine: () => void },
): void {
  const bar = el('div', 'hall-actions')
  const mine = el('button', 'button button-ghost', '我的纪念')
  mine.type = 'button'
  mine.id = 'my-memorials-button'
  mine.addEventListener('click', actions.onMine)

  const add = el('button', 'button button-ghost', '＋ 添加我的宠物')
  add.type = 'button'
  add.id = 'add-pet-button'
  add.addEventListener('click', actions.onAdd)

  bar.append(mine, add)
  parent.appendChild(bar)
}
