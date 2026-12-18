export function mountToaster(parent: HTMLElement): (message: string) => void {
  const toast = document.createElement('p')
  toast.className = 'toast'
  toast.id = 'app-toast'
  toast.hidden = true
  toast.setAttribute('role', 'status')
  toast.setAttribute('aria-live', 'polite')
  parent.appendChild(toast)

  let timer = 0
  return (message: string) => {
    window.clearTimeout(timer)
    toast.hidden = false
    toast.textContent = message
    timer = window.setTimeout(() => {
      toast.hidden = true
    }, 3200)
  }
}
