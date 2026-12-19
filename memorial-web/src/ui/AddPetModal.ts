import { ApiError, createMemorial } from '../api/client.ts'
import type { MemorialCreated } from '../api/types.ts'
import { clearFieldMessages, el, setFieldMessage } from './dom.ts'
import { pushLayer } from './layers.ts'
import { toMemorialInput, validateMemorialForm, validatePhoto, type MemorialFieldErrors } from './memorialForm.ts'

export interface AddPetModalOptions {
  notify: (message: string) => void
  onCreated: (created: MemorialCreated) => Promise<void>
  onView: (id: number) => void
  accountLabel?: () => string | null
  onUnauthorized?: () => void
}

/**
 * 免登录建档。成功后必须展示编辑密钥，并保留已填内容直到提交成功。
 */
export class AddPetModal {
  private readonly root: HTMLElement
  private readonly form: HTMLFormElement
  private readonly submitButton: HTMLButtonElement
  private readonly photoInput: HTMLInputElement
  private readonly photoName: HTMLElement
  private readonly preview: HTMLImageElement
  private photo: File | null = null
  private previewUrl: string | null = null
  private releaseLayer: (() => void) | null = null
  private created: MemorialCreated | null = null
  private busy = false
  private readonly options: AddPetModalOptions

  constructor(parent: HTMLElement, options: AddPetModalOptions) {
    this.options = options
    this.root = el('div', 'modal')
    this.root.hidden = true
    this.root.dataset.open = 'false'

    const backdrop = el('button', 'modal__backdrop')
    backdrop.type = 'button'
    backdrop.setAttribute('aria-label', '关闭')

    const panel = el('section', 'modal__panel')
    panel.setAttribute('role', 'dialog')
    panel.setAttribute('aria-modal', 'true')
    panel.setAttribute('aria-labelledby', 'add-pet-title')

    const header = el('header', 'modal__header')
    const title = el('h2', 'modal__title', '添加我的宠物')
    title.id = 'add-pet-title'
    const close = el('button', 'modal__close', '关闭')
    close.type = 'button'
    header.append(title, close)

    this.form = el('form', 'pet-form')
    this.form.id = 'add-pet-form'
    this.form.noValidate = true
    this.form.append(
      textField('pet_name', '宠物名字', '例如：豆豆', true),
      textField('species', '物种', '例如：狗、猫、其他', true),
      textField('born', '出生年份', '选填，例如 2016', false),
      textField('passed', '离世年份', '选填，例如 2024', false),
      areaField('message', '想对它说的一句话', '选填，不超过 200 字'),
    )

    const photoLabel = el('label', 'field')
    photoLabel.append(el('span', 'field__label', '宠物照片'), el('span', 'field__hint', '选填，JPG / PNG / WebP，不超过 5MB。不上传时用剪影。'))
    const fileRow = el('div', 'file-row')
    const pick = el('button', 'button button-quiet', '选择照片')
    pick.type = 'button'
    pick.id = 'pick-photo'
    this.photoName = el('span', 'file-name', '还没有选择')
    this.photoInput = el('input', 'visually-hidden')
    this.photoInput.type = 'file'
    this.photoInput.id = 'pet-photo'
    this.photoInput.accept = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'
    pick.addEventListener('click', () => this.photoInput.click())
    fileRow.append(pick, this.photoName, this.photoInput)
    photoLabel.append(fileRow)
    const photoError = el('p', 'field-error')
    photoError.dataset.errorFor = 'photo'
    photoError.hidden = true
    photoLabel.append(photoError)
    this.preview = el('img', 'pet-form__preview')
    this.preview.alt = '照片预览'
    this.preview.hidden = true
    photoLabel.append(this.preview)
    this.form.append(photoLabel)

    const formError = el('p', 'form-error')
    formError.dataset.errorFor = 'form'
    formError.hidden = true
    this.form.append(formError)

    this.submitButton = el('button', 'button button-primary', '放上纪念墙')
    this.submitButton.type = 'submit'
    this.submitButton.id = 'add-pet-submit'
    this.form.append(this.submitButton)

    panel.append(header, this.form)
    this.root.append(backdrop, panel)
    parent.appendChild(this.root)

    backdrop.addEventListener('click', () => {
      if (this.created) {
        return
      }
      this.close()
    })
    close.addEventListener('click', () => this.close())
    this.photoInput.addEventListener('change', () => this.onPhoto())
    this.form.addEventListener('submit', (event) => {
      event.preventDefault()
      void this.submit()
    })
  }

  open(): void {
    this.created = null
    this.busy = false
    this.showForm()
    this.root.hidden = false
    this.root.dataset.open = 'true'
    this.releaseLayer?.()
    this.releaseLayer = pushLayer(() => this.close())
    const name = this.form.elements.namedItem('pet_name')
    if (name instanceof HTMLInputElement) {
      name.focus()
    }
  }

  close(): void {
    const finished = this.created !== null
    this.root.dataset.open = 'false'
    this.root.hidden = true
    this.releaseLayer?.()
    this.releaseLayer = null
    if (finished) {
      this.resetForm()
      this.root.querySelector('.key-card')?.remove()
      this.form.hidden = false
      const header = this.root.querySelector('.modal__header')
      if (header instanceof HTMLElement) {
        header.hidden = false
      }
    }
  }

  private showForm(): void {
    const panel = this.root.querySelector('.modal__panel')
    const header = this.root.querySelector('.modal__header')
    const existingKey = this.root.querySelector('.key-card')
    existingKey?.remove()
    if (header instanceof HTMLElement) {
      header.hidden = false
    }
    this.form.hidden = false
    this.submitButton.disabled = false
    this.submitButton.textContent = '放上纪念墙'
    if (panel instanceof HTMLElement) {
      panel.setAttribute('aria-labelledby', 'add-pet-title')
    }
  }

  private onPhoto(): void {
    const file = this.photoInput.files?.[0]
    if (!file) {
      return
    }
    const error = validatePhoto(file)
    if (error) {
      setFieldMessage(this.form, 'photo', error)
      this.photoInput.value = ''
      return
    }
    this.photo = file
    this.photoName.textContent = file.name
    setFieldMessage(this.form, 'photo', null)
    this.clearPreview()
    this.previewUrl = URL.createObjectURL(file)
    this.preview.src = this.previewUrl
    this.preview.hidden = false
  }

  private async submit(): Promise<void> {
    if (this.busy) {
      return
    }
    clearFieldMessages(this.form)
    const values = {
      pet_name: valueOf(this.form, 'pet_name'),
      species: valueOf(this.form, 'species'),
      born: valueOf(this.form, 'born'),
      passed: valueOf(this.form, 'passed'),
      message: valueOf(this.form, 'message'),
      photo: this.photo,
    }
    const errors = validateMemorialForm(values)
    if (Object.keys(errors).length > 0) {
      this.applyErrors(errors)
      return
    }

    this.busy = true
    this.submitButton.disabled = true
    this.submitButton.textContent = values.photo ? '正在处理照片…' : '提交中…'

    try {
      const input = await toMemorialInput(values)
      const created = await createMemorial(input)
      try {
        await this.options.onCreated(created)
      } catch {
        this.options.notify('纪念已经记下了。墙上如果还没出现，可以再等一下。')
      }
      this.showKey(created)
    } catch (error) {
      this.busy = false
      this.submitButton.disabled = false
      this.submitButton.textContent = '放上纪念墙'
      if (error instanceof ApiError && error.status === 401) {
        this.options.onUnauthorized?.()
      }
      if (error instanceof ApiError) {
        this.applyErrors({
          ...mapApiFields(error.fields),
          form: error.message,
        })
        return
      }
      const message = error instanceof Error && /\p{Script=Han}/u.test(error.message)
        ? error.message
        : '网络不太稳定，请再试一次。'
      setFieldMessage(this.form, 'form', message)
    }
  }

  private showKey(created: MemorialCreated): void {
    this.created = created
    this.busy = false
    this.form.hidden = true
    const panel = this.root.querySelector('.modal__panel')
    const header = this.root.querySelector('.modal__header')
    if (header instanceof HTMLElement) {
      header.hidden = true
    }

    const card = el('div', 'key-card')
    card.id = 'edit-key-card'
    const kicker = el('p', 'key-card__kicker', '纪念已放上墙')
    const title = el('h2', 'key-card__title', '请保存编辑密钥')
    title.id = 'edit-key-title'
    const accountName = this.options.accountLabel?.() ?? null
    const owned = accountName
      ? el('p', 'key-card__owned', `已归入当前账号「${accountName}」。编辑密钥仍然有效。`)
      : null
    if (owned) {
      owned.id = 'edit-key-account'
    }
    const warn = el(
      'p',
      'key-card__warn',
      '请妥善保存此密钥，之后修改或删除纪念需要用到，关闭后无法再次找回',
    )
    const secret = el('div', 'key-card__secret')
    const code = el('code', 'key-card__value', created.edit_key)
    code.id = 'edit-key-value'
    const copy = el('button', 'button button-primary', '一键复制')
    copy.type = 'button'
    copy.id = 'copy-edit-key'
    secret.append(code, copy)
    const copied = el('p', 'key-card__copied', '已复制')
    copied.hidden = true
    const actions = el('div', 'key-card__actions')
    const view = el('button', 'button button-primary', '去看看它')
    view.type = 'button'
    view.id = 'view-created'
    const stay = el('button', 'button button-quiet', '留在大厅')
    stay.type = 'button'
    actions.append(view, stay)
    card.append(kicker, title)
    if (owned) {
      card.append(owned)
    }
    card.append(warn, secret, copied, actions)

    panel?.append(card)
    if (panel instanceof HTMLElement) {
      panel.setAttribute('aria-labelledby', 'edit-key-title')
      panel.scrollTop = 0
    }

    copy.addEventListener('click', () => {
      void copyText(created.edit_key).then((ok) => {
        copied.hidden = false
        copied.textContent = ok ? '已复制' : '没有复制成功，请长按密钥手动复制。'
      })
    })
    view.addEventListener('click', () => {
      const id = created.id
      this.close()
      this.options.onView(id)
    })
    stay.addEventListener('click', () => {
      this.close()
    })
  }

  private resetForm(): void {
    this.form.reset()
    this.photo = null
    this.photoInput.value = ''
    this.photoName.textContent = '还没有选择'
    this.clearPreview()
    clearFieldMessages(this.form)
    this.created = null
  }

  private applyErrors(errors: MemorialFieldErrors): void {
    for (const [field, message] of Object.entries(errors)) {
      if (message) {
        setFieldMessage(this.form, field, message)
      }
    }
  }

  private clearPreview(): void {
    if (this.previewUrl) {
      URL.revokeObjectURL(this.previewUrl)
      this.previewUrl = null
    }
    this.preview.hidden = true
    this.preview.removeAttribute('src')
  }
}

function textField(name: string, label: string, placeholder: string, required: boolean): HTMLLabelElement {
  const field = el('label', 'field')
  const caption = el('span', 'field__label', required ? label : `${label}（选填）`)
  const input = el('input', 'field__control')
  input.name = name
  input.placeholder = placeholder
  input.autocomplete = 'off'
  if (name === 'born' || name === 'passed') {
    input.inputMode = 'numeric'
    input.maxLength = 4
  } else if (name === 'pet_name' || name === 'species') {
    input.maxLength = 20
  }
  const error = el('p', 'field-error')
  error.dataset.errorFor = name
  error.hidden = true
  field.append(caption, input, error)
  return field
}

function areaField(name: string, label: string, placeholder: string): HTMLLabelElement {
  const field = el('label', 'field')
  field.append(el('span', 'field__label', `${label}（选填）`))
  const area = el('textarea', 'field__control')
  area.name = name
  area.placeholder = placeholder
  area.rows = 3
  area.maxLength = 200
  const error = el('p', 'field-error')
  error.dataset.errorFor = name
  error.hidden = true
  field.append(area, error)
  return field
}

function valueOf(form: HTMLFormElement, name: string): string {
  const control = form.elements.namedItem(name)
  if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) {
    return control.value
  }
  return ''
}

function mapApiFields(fields: Readonly<Record<string, string>>): MemorialFieldErrors {
  const mapped: MemorialFieldErrors = {}
  if (fields.pet_name) {
    mapped.pet_name = fields.pet_name
  }
  if (fields.species) {
    mapped.species = fields.species
  }
  if (fields.born) {
    mapped.born = fields.born
  }
  if (fields.passed) {
    mapped.passed = fields.passed
  }
  if (fields.message) {
    mapped.message = fields.message
  }
  if (fields.photo_base64) {
    mapped.photo = fields.photo_base64
  }
  return mapped
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', 'true')
    area.style.position = 'fixed'
    area.style.left = '-9999px'
    document.body.appendChild(area)
    area.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    area.remove()
    return ok
  }
}
