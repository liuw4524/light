import { ApiError, deleteMemorial, updateMemorial } from '../api/client.ts'
import type { MemorialDetail } from '../api/types.ts'
import { clearFieldMessages, el, setFieldMessage } from './dom.ts'
import { confirmAction } from './confirmDialog.ts'
import { pushLayer } from './layers.ts'
import {
  toMemorialInput,
  validateMemorialForm,
  validatePhoto,
  type MemorialFieldErrors,
} from './memorialForm.ts'

export interface EditTarget {
  id: number
  pet_name: string
  species: string | null
  born: string | null
  passed: string | null
  message: string | null
  editKey?: string
}

export interface EditMemorialOptions {
  notify: (message: string) => void
  onSaved: (detail: MemorialDetail) => void
  onDeleted: (id: number) => void
}

export function openEditMemorial(parent: HTMLElement, target: EditTarget, options: EditMemorialOptions): void {
  const root = el('div', 'modal')
  const backdrop = el('button', 'modal__backdrop')
  backdrop.type = 'button'
  backdrop.setAttribute('aria-label', '关闭编辑')

  const panel = el('section', 'modal__panel')
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-modal', 'true')
  panel.setAttribute('aria-labelledby', 'edit-memorial-title')

  const header = el('header', 'modal__header')
  header.append(el('h2', 'modal__title', '修改纪念'), closeButton())
  const title = header.querySelector('h2')
  if (title) {
    title.id = 'edit-memorial-title'
  }

  const form = el('form', 'pet-form')
  form.id = 'edit-memorial-form'
  form.noValidate = true
  form.append(
    labeledInput('pet_name', '宠物名字', target.pet_name, 'text'),
    labeledInput('species', '物种', target.species ?? '', 'text'),
    labeledInput('born', '出生年份', yearText(target.born), 'text'),
    labeledInput('passed', '离世年份', yearText(target.passed), 'text'),
    labeledArea('message', '想对它说的一句话', target.message ?? ''),
  )

  const photoLabel = el('label', 'field')
  photoLabel.append(el('span', 'field__label', '更换照片（选填）'))
  const fileRow = el('div', 'file-row')
  const pick = el('button', 'button button-quiet', '选择照片')
  pick.type = 'button'
  const photoName = el('span', 'file-name', '不更换')
  const photoInput = el('input', 'visually-hidden')
  photoInput.type = 'file'
  photoInput.id = 'edit-pet-photo'
  photoInput.accept = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'
  pick.addEventListener('click', () => photoInput.click())
  fileRow.append(pick, photoName, photoInput)
  const photoError = el('p', 'field-error')
  photoError.dataset.errorFor = 'photo'
  photoError.hidden = true
  photoLabel.append(fileRow, photoError)
  form.append(photoLabel)

  const keyLabel = el('label', 'field')
  keyLabel.append(el('span', 'field__label', '编辑密钥'))
  const keyInput = el('input', 'field__control')
  keyInput.name = 'edit_key'
  keyInput.id = 'edit-key-input'
  keyInput.autocomplete = 'off'
  keyInput.placeholder = '创建时保存的编辑密钥'
  keyInput.value = target.editKey ?? ''
  const keyError = el('p', 'field-error')
  keyError.dataset.errorFor = 'edit_key'
  keyError.hidden = true
  keyLabel.append(keyInput, keyError)
  form.append(keyLabel)

  const formError = el('p', 'form-error')
  formError.dataset.errorFor = 'form'
  formError.hidden = true
  form.append(formError)

  const actions = el('div', 'form-actions')
  const save = el('button', 'button button-primary', '保存修改')
  save.type = 'submit'
  save.id = 'edit-save'
  const remove = el('button', 'button button-danger', '删除这份纪念')
  remove.type = 'button'
  remove.id = 'edit-delete'
  actions.append(save, remove)
  form.append(actions)
  panel.append(header, form)
  root.append(backdrop, panel)
  parent.appendChild(root)

  let photo: File | null = null
  let busy = false
  const release = pushLayer(() => dismiss())

  const dismiss = (): void => {
    release()
    root.remove()
  }

  backdrop.addEventListener('click', dismiss)
  header.querySelector('button')?.addEventListener('click', dismiss)

  photoInput.addEventListener('change', () => {
    const file = photoInput.files?.[0]
    if (!file) {
      return
    }
    const error = validatePhoto(file)
    if (error) {
      setFieldMessage(form, 'photo', error)
      photoInput.value = ''
      return
    }
    photo = file
    photoName.textContent = file.name
    setFieldMessage(form, 'photo', null)
  })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    void saveChanges()
  })
  remove.addEventListener('click', () => {
    void removeMemorial()
  })

  async function saveChanges(): Promise<void> {
    if (busy) {
      return
    }
    clearFieldMessages(form)
    const editKey = keyInput.value.trim()
    const values = readValues(form, photo)
    const errors = validateMemorialForm(values)
    if (editKey === '') {
      errors.edit_key = '请填写编辑密钥。'
    }
    if (Object.keys(errors).length > 0) {
      apply(form, errors)
      return
    }

    busy = true
    save.disabled = true
    save.textContent = photo ? '正在处理照片…' : '保存中…'
    try {
      const detail = await updateMemorial(target.id, await toMemorialInput(values), editKey)
      options.notify('已经保存。')
      options.onSaved(detail)
      dismiss()
    } catch (error) {
      busy = false
      save.disabled = false
      save.textContent = '保存修改'
      showFailure(form, error, '修改没有保存，请再试一次。')
    }
  }

  async function removeMemorial(): Promise<void> {
    if (busy) {
      return
    }
    const editKey = keyInput.value.trim()
    if (editKey === '') {
      setFieldMessage(form, 'edit_key', '请填写编辑密钥。')
      return
    }
    const accepted = await confirmAction(parent, {
      title: '删除这份纪念？',
      body: '删除后，墙上的位置和已经留下的蜡烛、鲜花、留言都会一起移除，且无法恢复。',
      confirmLabel: '确认删除',
      cancelLabel: '再想想',
    })
    if (!accepted) {
      return
    }
    busy = true
    remove.disabled = true
    try {
      await deleteMemorial(target.id, editKey)
      options.notify('已删除这份纪念。')
      options.onDeleted(target.id)
      dismiss()
    } catch (error) {
      busy = false
      remove.disabled = false
      showFailure(form, error, '没有删除成功，请再试一次。')
    }
  }
}

function closeButton(): HTMLButtonElement {
  const button = el('button', 'modal__close', '关闭')
  button.type = 'button'
  return button
}

function labeledInput(name: string, label: string, value: string, type: string): HTMLLabelElement {
  const field = el('label', 'field')
  field.append(el('span', 'field__label', label))
  const input = el('input', 'field__control')
  input.name = name
  input.type = type
  input.value = value
  input.autocomplete = 'off'
  if (name === 'born' || name === 'passed') {
    input.inputMode = 'numeric'
    input.maxLength = 4
  }
  if (name === 'pet_name' || name === 'species') {
    input.maxLength = 20
  }
  const error = el('p', 'field-error')
  error.dataset.errorFor = name
  error.hidden = true
  field.append(input, error)
  return field
}

function labeledArea(name: string, label: string, value: string): HTMLLabelElement {
  const field = el('label', 'field')
  field.append(el('span', 'field__label', label))
  const area = el('textarea', 'field__control')
  area.name = name
  area.value = value
  area.rows = 3
  area.maxLength = 200
  const error = el('p', 'field-error')
  error.dataset.errorFor = name
  error.hidden = true
  field.append(area, error)
  return field
}

function yearText(value: string | null): string {
  if (!value) {
    return ''
  }
  return /^\d{4}/.test(value) ? value.slice(0, 4) : value
}

function readValues(form: HTMLFormElement, photo: File | null) {
  return {
    pet_name: controlValue(form, 'pet_name'),
    species: controlValue(form, 'species'),
    born: controlValue(form, 'born'),
    passed: controlValue(form, 'passed'),
    message: controlValue(form, 'message'),
    photo,
  }
}

function controlValue(form: HTMLFormElement, name: string): string {
  const control = form.elements.namedItem(name)
  if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) {
    return control.value
  }
  return ''
}

function apply(form: HTMLFormElement, errors: MemorialFieldErrors): void {
  for (const [field, message] of Object.entries(errors)) {
    if (message) {
      setFieldMessage(form, field, message)
    }
  }
}

function showFailure(form: HTMLFormElement, error: unknown, fallback: string): void {
  if (error instanceof ApiError) {
    if (error.fields.pet_name) {
      setFieldMessage(form, 'pet_name', error.fields.pet_name)
    }
    if (error.fields.species) {
      setFieldMessage(form, 'species', error.fields.species)
    }
    if (error.fields.born) {
      setFieldMessage(form, 'born', error.fields.born)
    }
    if (error.fields.passed) {
      setFieldMessage(form, 'passed', error.fields.passed)
    }
    if (error.fields.message) {
      setFieldMessage(form, 'message', error.fields.message)
    }
    if (error.fields.photo_base64) {
      setFieldMessage(form, 'photo', error.fields.photo_base64)
    }
    if (error.status === 403) {
      setFieldMessage(form, 'edit_key', error.message)
      setFieldMessage(form, 'form', null)
      return
    }
    setFieldMessage(form, 'form', error.message)
    return
  }
  const message = error instanceof Error && /\p{Script=Han}/u.test(error.message) ? error.message : fallback
  setFieldMessage(form, 'form', message)
}
