export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) {
    node.className = className
  }
  if (text !== undefined) {
    node.textContent = text
  }
  return node
}

export function setFieldMessage(root: ParentNode, field: string, message: string | null): void {
  const node = root.querySelector(`[data-error-for="${field}"]`)
  if (!(node instanceof HTMLElement)) {
    return
  }
  node.textContent = message ?? ''
  node.hidden = message === null || message === ''
}

export function clearFieldMessages(root: ParentNode): void {
  for (const node of root.querySelectorAll('[data-error-for]')) {
    if (node instanceof HTMLElement) {
      node.textContent = ''
      node.hidden = true
    }
  }
}
