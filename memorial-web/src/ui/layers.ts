const closers: Array<() => void> = []
let listening = false

function ensureListener(): void {
  if (listening) {
    return
  }
  listening = true
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') {
      return
    }
    const close = closers[closers.length - 1]
    if (!close) {
      return
    }
    event.preventDefault()
    close()
  })
}

/** 后打开的层先响应 Esc。返回的函数用于在关闭时摘掉这一层。 */
export function pushLayer(close: () => void): () => void {
  ensureListener()
  closers.push(close)
  return () => {
    const index = closers.lastIndexOf(close)
    if (index >= 0) {
      closers.splice(index, 1)
    }
  }
}
