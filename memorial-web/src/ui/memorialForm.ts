import type { MemorialInput } from '../api/types.ts'

export const PHOTO_MAX_BYTES = 5 * 1024 * 1024
export const NAME_MAX = 20
export const SPECIES_MAX = 20
export const TEXT_MAX = 200

const PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export interface MemorialFormValues {
  pet_name: string
  species: string
  born: string
  passed: string
  message: string
  photo: File | null
}

export interface MemorialFieldErrors {
  pet_name?: string
  species?: string
  born?: string
  passed?: string
  message?: string
  photo?: string
  edit_key?: string
  form?: string
}

export function countChars(value: string): number {
  return Array.from(value).length
}

export function validatePhoto(file: File): string | null {
  const typeOk = PHOTO_TYPES.has(file.type)
  const nameOk = /\.(jpe?g|png|webp)$/i.test(file.name)
  if (file.type !== '' && !typeOk) {
    return '照片只支持 JPG、PNG 或 WebP。'
  }
  if (file.type === '' && !nameOk) {
    return '照片只支持 JPG、PNG 或 WebP。'
  }
  if (!typeOk && !nameOk) {
    return '照片只支持 JPG、PNG 或 WebP。'
  }
  if (file.size > PHOTO_MAX_BYTES) {
    return '照片不能超过 5MB。'
  }
  return null
}

export function validateMemorialForm(values: MemorialFormValues): MemorialFieldErrors {
  const errors: MemorialFieldErrors = {}
  const name = values.pet_name.trim()
  const species = values.species.trim()
  const message = values.message.trim()

  if (name === '') {
    errors.pet_name = '请填写宠物名字。'
  } else if (countChars(name) > NAME_MAX) {
    errors.pet_name = '宠物名字不能超过 20 个字。'
  }

  if (species === '') {
    errors.species = '请填写物种。'
  } else if (countChars(species) > SPECIES_MAX) {
    errors.species = '物种不能超过 20 个字。'
  }

  const bornError = yearError('出生年份', values.born)
  const passedError = yearError('离世年份', values.passed)
  if (bornError) {
    errors.born = bornError
  }
  if (passedError) {
    errors.passed = passedError
  }
  if (!bornError && !passedError && values.born.trim() !== '' && values.passed.trim() !== '') {
    if (Number(values.passed.trim()) < Number(values.born.trim())) {
      errors.passed = '离世年份不能早于出生年份。'
    }
  }

  if (countChars(message) > TEXT_MAX) {
    errors.message = '想说的话不能超过 200 个字。'
  }

  if (values.photo) {
    const photoError = validatePhoto(values.photo)
    if (photoError) {
      errors.photo = photoError
    }
  }

  return errors
}

export function validateTributeText(text: string): string | null {
  const trimmed = text.trim()
  if (trimmed === '') {
    return '请写下想说的话。'
  }
  if (countChars(trimmed) > TEXT_MAX) {
    return '留言不能超过 200 个字。'
  }
  return null
}

export function validateAuthor(author: string): string | null {
  if (countChars(author.trim()) > NAME_MAX) {
    return '称呼不能超过 20 个字。'
  }
  return null
}

export async function toMemorialInput(values: MemorialFormValues): Promise<MemorialInput> {
  const input: MemorialInput = {
    pet_name: values.pet_name.trim(),
    species: values.species.trim(),
    born: emptyToNull(values.born),
    passed: emptyToNull(values.passed),
    message: emptyToNull(values.message),
  }
  if (values.photo) {
    input.photo_base64 = await readAsDataUrl(values.photo)
  }
  return input
}

function yearError(label: string, value: string): string | null {
  const trimmed = value.trim()
  if (trimmed === '') {
    return null
  }
  if (!/^\d{4}$/.test(trimmed)) {
    return `${label}请填写四位年份，例如 2018。`
  }
  const year = Number(trimmed)
  if (year < 1900 || year > 2100) {
    return `${label}的年份需要在 1900 到 2100 之间。`
  }
  return null
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result !== '') {
        resolve(reader.result)
        return
      }
      reject(new Error('照片没有读出来，请换一张再试。'))
    }
    reader.onerror = () => {
      reject(new Error('照片没有读出来，请换一张再试。'))
    }
    reader.readAsDataURL(file)
  })
}
