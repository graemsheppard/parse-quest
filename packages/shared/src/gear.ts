import type { Stats } from './stats'
import type { WeaponType, WowClass } from './classes'
import type { ProfessionId } from './professions'

export const GEAR_SLOTS = [
  'head',
  'neck',
  'shoulder',
  'back',
  'chest',
  'wrist',
  'hands',
  'waist',
  'legs',
  'feet',
  'ring1',
  'ring2',
  'trinket1',
  'trinket2',
  'mainHand',
  'offHand',
  'ranged',
] as const

export type GearSlot = (typeof GEAR_SLOTS)[number]

export const ITEM_SLOTS = [
  'head',
  'neck',
  'shoulder',
  'back',
  'chest',
  'wrist',
  'hands',
  'waist',
  'legs',
  'feet',
  'ring',
  'trinket',
  'twoHand',
  'oneHand',
  'offHand',
  'ranged',
] as const

export type ItemSlot = (typeof ITEM_SLOTS)[number]

export function equipSlotsFor(slot: ItemSlot): GearSlot[] {
  switch (slot) {
    case 'ring':
      return ['ring1', 'ring2']
    case 'trinket':
      return ['trinket1', 'trinket2']
    case 'twoHand':
    case 'oneHand':
      return ['mainHand']
    default:
      return [slot]
  }
}

/** Gem socket colours as used by the item database. */
export type SocketColor = 'meta' | 'red' | 'blue' | 'yellow' | 'prismatic' | 'cogwheel' | 'other'

export interface WeaponStats {
  type: WeaponType
  minDamage: number
  maxDamage: number
  /** Base swing time in seconds. */
  speed: number
}

export interface ItemEffectInfo {
  name: string
  durationMs?: number
  stats: Partial<Stats>
  /** On-equip proc: chance per landed melee hit, internal cooldown. */
  proc?: { chance?: number; icdMs?: number; ppm?: number }
  /** On-use effect cooldown. */
  onUse?: { cooldownMs: number }
  /** Tooltip text after Equip or Use. */
  description?: string
  /** What has to happen for the proc to go off (a healing trinket never procs for a warrior). Missing means anything. */
  trigger?: 'melee' | 'ranged' | 'spell' | 'periodic' | 'heal' | 'defensive' | 'any'
  /** The proc only goes off on a critical strike. */
  onCrit?: boolean
  /** The buff stacks this many times, each proc adding its stats once more. */
  maxStacks?: number
}

/** The aura id a trinket effect shows as: its name, except Rotting Skull, whose use shares the name Titanic Strength with the Eye of Unmaking proc. */
export function effectAuraKey(name: string, onUse?: unknown): string {
  const key = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
  return onUse && key === 'titanic_strength' ? 'rotting_skull' : key
}

/** A catalog item (stats at its base item level, before suffix/gems/enchant/reforge). */
export interface GearItem {
  id: number
  name: string
  /** Wowhead icon name. */
  icon?: string
  /** 2 = uncommon (green), 3 = rare (blue), 4 = epic (purple), 5 = legendary. */
  quality?: number
  slot: ItemSlot
  /** Every class that can equip it (armor type, weapon proficiency and class restrictions already applied). */
  classes: WowClass[]
  itemLevel: number
  stats: Partial<Stats>
  sockets: SocketColor[]
  socketBonus: Partial<Stats>
  setName?: string
  weapon?: WeaponStats
  /** Random suffix ids this item can roll (negative ids in the source data). */
  randomSuffixIds: number[]
  /** What each random suffix gives on this item, so a tooltip can list the versions to pick from. */
  suffixOptions?: { id: number; name: string; stats: Partial<Stats> }[]
  effect?: ItemEffectInfo
  /** A heroic-difficulty drop: its tooltip says so. */
  heroic?: boolean
  /** Only a character with this profession can wear it. */
  requiredProfession?: ProfessionId
}

/** A meta gem is only active while enough gems of a colour are socketed elsewhere in the gear. */
export interface MetaRequirement {
  color: 'red' | 'blue' | 'yellow'
  count: number
}

export interface GemInfo {
  id: number
  name: string
  icon?: string
  quality?: number
  color: SocketColor | 'orange' | 'purple' | 'green'
  stats: Partial<Stats>
  requiredProfession?: ProfessionId
  /** Meta gems: the bonus besides the stats ("3% Increased Critical Effect"). */
  effect?: string
  /** Meta gems: the gems the rest of the gear must hold for it to work. */
  metaRequires?: MetaRequirement[]
  /** Meta gems: raises critical strike damage by 3%. */
  critEffect?: boolean
}

export interface EnchantInfo {
  id: number
  name: string
  icon?: string
  slots: ItemSlot[]
  stats: Partial<Stats>
  requiredProfession?: ProfessionId
}

export interface ReforgeInfo {
  id: number
  from: keyof Stats
  to: keyof Stats
}

export interface RandomSuffixInfo {
  id: number
  name: string
}

/** What a character has equipped in one slot. */
export interface EquippedItemSpec {
  itemId: number
  randomSuffixId?: number
  /** One gem id (or null for empty socket) per socket. */
  gemIds?: (number | null)[]
  enchantId?: number
  /** An Engineering tinker or Tailoring embroidery: it goes on top of the normal enchant of the same piece. */
  tinkerId?: number
  reforgeId?: number
}

/** Glove, belt and cloak add-ons from Engineering and Tailoring stack with the slot's normal enchant. */
export const isTinkerEnchant = (e: Pick<EnchantInfo, 'slots' | 'requiredProfession'>): boolean =>
  (e.requiredProfession === 'engineering' || e.requiredProfession === 'tailoring') && e.slots.some((s) => s === 'hands' || s === 'waist' || s === 'back')

/** Whether a piece carries this enchant or tinker (older saves keep a tinker in the enchant field). */
export const hasEnchantId = (spec: Pick<EquippedItemSpec, 'enchantId' | 'tinkerId'> | undefined, id: number): boolean => spec?.enchantId === id || spec?.tinkerId === id

export type GearSet = Partial<Record<GearSlot, EquippedItemSpec>>

export interface EquippedItemDto {
  spec: EquippedItemSpec
  item: GearItem
  /** Total stats this slot contributes (suffix, gems, socket bonus, enchant, reforge applied). */
  stats: Partial<Stats>
  /** The item's own stats (with its random suffix) before reforge, gems and enchant: what a reforge works on. */
  baseStats: Partial<Stats>
  socketBonusActive: boolean
  enchant?: EnchantInfo
  reforge?: ReforgeInfo
  /** On the piece holding the meta gem: whether its requirement is met (an inactive meta gem gives nothing). */
  metaActive?: boolean
}

/** The slots that wear armor of a type (cloaks are always cloth). */
export const ARMOR_TYPE_SLOTS = ['head', 'shoulder', 'chest', 'wrist', 'hands', 'waist', 'legs', 'feet'] as const

/** Cloth or plate, as the game shows it on an armor piece (none for jewellery, trinkets and weapons). Warrior gear is plate, mage gear is cloth. */
export function armorTypeOf(item: { slot: string; classes: readonly string[] }): 'cloth' | 'plate' | null {
  if (item.slot === 'back') return 'cloth'
  if (!(ARMOR_TYPE_SLOTS as readonly string[]).includes(item.slot)) return null
  if (item.classes.length === 1 && item.classes[0] === 'warrior') return 'plate'
  if (item.classes.length === 1 && item.classes[0] === 'mage') return 'cloth'
  return null
}

/** The base colours a gem counts as when a meta gem checks its requirement (an orange gem is red and yellow). */
const GEM_COUNTS_AS: Record<string, MetaRequirement['color'][]> = {
  red: ['red'],
  blue: ['blue'],
  yellow: ['yellow'],
  orange: ['red', 'yellow'],
  purple: ['red', 'blue'],
  green: ['blue', 'yellow'],
  prismatic: ['red', 'blue', 'yellow'],
}

/** Whether the other gems in the gear satisfy the meta gem's requirement. */
export function metaRequirementMet(meta: Pick<GemInfo, 'metaRequires'>, others: readonly Pick<GemInfo, 'color'>[]): boolean {
  return (meta.metaRequires ?? []).every((r) => others.filter((g) => GEM_COUNTS_AS[g.color]?.includes(r.color)).length >= r.count)
}

/** "Requires at least 3 Red Gems", as the game words it. */
export const metaRequirementText = (r: MetaRequirement) => `Requires at least ${r.count} ${r.color[0]!.toUpperCase()}${r.color.slice(1)} Gem${r.count > 1 ? 's' : ''}`
