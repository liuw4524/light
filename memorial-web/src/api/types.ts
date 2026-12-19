export interface WallItem {
  id: number
  niche: number
  pet_name: string
  species: string | null
  has_photo: boolean
  photo_url: string | null
  candles: number
  flowers: number
  handle: string
  eternal: boolean
}

export interface WallListing {
  floor: number
  capacity: number
  items: WallItem[]
}

export interface FloorInfo {
  number: number
  theme: string
}

export interface FloorListing {
  floors: FloorInfo[]
  capacity: number
}

export interface CandleActivity {
  author: string
  pet_name: string
  kind: 'candle'
  at: string | null
}

export interface HallNow {
  online: number
  recent: CandleActivity[]
}

export interface MemorialDetail {
  id: number
  floor: number | null
  niche: number
  pet_name: string
  species: string | null
  born: string | null
  passed: string | null
  message: string | null
  sex: string | null
  owner_name: string | null
  candles: number
  flowers: number
  has_photo: boolean
  photo_url: string | null
  photo_v: number | null
  eternal: boolean
  handle: string
  cc: string | null
}

export interface MemorialCreated extends MemorialDetail {
  edit_key: string
}

export interface MemorialInput {
  pet_name: string
  species: string
  born?: string | null
  passed?: string | null
  message?: string | null
  photo_base64?: string | null
}

export type TributeKind = 'candle' | 'flower' | 'message'

export interface Tribute {
  id: number
  kind: TributeKind
  author: string
  text: string | null
  created_at: string | null
}

export interface TributeResult {
  tribute: Tribute
  candles: number
  flowers: number
}

export interface AccountProfile {
  id: number
  identity: string
  display_name: string
}

export interface AccountMemorial {
  id: number
  handle: string
  pet_name: string
  species: string
  floor: number
  niche: number
}

export interface SimIdentity {
  identity: string
  display_name: string
}

export interface SimIdentityListing {
  notice: string
  identities: SimIdentity[]
}

export interface MergeRejection {
  id: number
  message: string
}

export interface DeviceMemorialKey {
  id: number
  edit_key: string
}

export interface SimLoginResult {
  token: string
  account: AccountProfile
  merge: {
    attached: number[]
    already: number[]
    rejected: MergeRejection[]
  }
  memorials: AccountMemorial[]
}

export interface ClaimResult {
  message: string
  memorial: AccountMemorial
}
