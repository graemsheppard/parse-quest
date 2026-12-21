export const RACES = [
  'human',
  'dwarf',
  'gnome',
  'night_elf',
  'draenei',
  'worgen',
  'orc',
  'undead',
  'tauren',
  'troll',
  'blood_elf',
  'goblin',
] as const

export type Race = (typeof RACES)[number]

export const WOW_CLASSES = ['warrior', 'mage'] as const
export type WowClass = (typeof WOW_CLASSES)[number]
export type Spec = 'arms' | 'fire'

export type ArmorType = 'cloth' | 'leather' | 'mail' | 'plate'

export type WeaponType =
  | 'sword'
  | 'axe'
  | 'mace'
  | 'polearm'
  | 'staff'
  | 'dagger'
  | 'fist'
  | 'bow'
  | 'gun'
  | 'crossbow'
  | 'thrown'

export interface SpecInfo {
  id: Spec
  name: string
}

export interface ClassInfo {
  id: WowClass
  name: string
  specs: SpecInfo[]
  armorProficiency: ArmorType[]
  weaponProficiency: WeaponType[]
  races: readonly Race[]
  /** False while a class is still being built: it exists in the data but cannot be picked yet. */
  playable: boolean
}
