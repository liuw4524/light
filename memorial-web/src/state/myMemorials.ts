const STORAGE_KEY = 'zhaoj.my_memorials'

export interface MyMemorial {
  id: number
  handle: string
  pet_name: string
  species: string
  floor: number
  niche: number
  edit_key: string
}

export function listMyMemorials(): MyMemorial[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return []
    }
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return []
    }
    return parsed.flatMap((entry) => {
      const item = parseMyMemorial(entry)
      return item ? [item] : []
    })
  } catch {
    return []
  }
}

export function rememberMemorial(item: MyMemorial): void {
  const next = [item, ...listMyMemorials().filter((entry) => entry.id !== item.id)]
  write(next)
}

export function patchMyMemorial(
  id: number,
  patch: Partial<Pick<MyMemorial, 'pet_name' | 'species' | 'floor' | 'niche'>>,
): void {
  const next = listMyMemorials().map((entry) => (entry.id === id ? { ...entry, ...patch } : entry))
  write(next)
}

export function forgetMemorial(id: number): void {
  write(listMyMemorials().filter((entry) => entry.id !== id))
}

export function clearMyMemorials(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // 隐私模式写不进去时，列表本来就是空的。
  }
}

function write(items: MyMemorial[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  } catch {
    // 记不住时仍允许当次建档，密钥弹窗会先展示。
  }
}

function parseMyMemorial(value: unknown): MyMemorial | null {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const record = value as Record<string, unknown>
  if (typeof record.id !== 'number' || typeof record.pet_name !== 'string' || typeof record.edit_key !== 'string') {
    return null
  }
  if (typeof record.handle !== 'string' || typeof record.species !== 'string') {
    return null
  }
  return {
    id: record.id,
    handle: record.handle,
    pet_name: record.pet_name,
    species: record.species,
    floor: typeof record.floor === 'number' ? record.floor : 1,
    niche: typeof record.niche === 'number' ? record.niche : 0,
    edit_key: record.edit_key,
  }
}
