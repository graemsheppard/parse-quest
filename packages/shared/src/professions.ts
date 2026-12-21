export const PROFESSION_IDS = ['alchemy', 'blacksmithing', 'enchanting', 'engineering', 'herbalism', 'inscription', 'jewelcrafting', 'leatherworking', 'mining', 'skinning', 'tailoring'] as const
export type ProfessionId = (typeof PROFESSION_IDS)[number]

/** Jewelcrafting-exclusive gems are unique-equipped: at most this many across all gear. */
export const JEWELCRAFTING_GEM_LIMIT = 2

/** A character picks this many primary professions. */
export const MAX_PROFESSIONS = 2

export interface ProfessionInfo {
  id: ProfessionId
  name: string
  /** Wowhead icon name. */
  icon: string
  /** What the profession unlocks for an Arms warrior, one line each. */
  perks: string[]
}

export const PROFESSIONS: ProfessionInfo[] = [
  { id: 'alchemy', name: 'Alchemy', icon: 'trade_alchemy', perks: ['Brews potions, flasks and elixirs'] },
  { id: 'blacksmithing', name: 'Blacksmithing', icon: 'trade_blacksmithing', perks: ['An extra gem socket on your bracers and gloves'] },
  { id: 'enchanting', name: 'Enchanting', icon: 'trade_engraving', perks: ['Ring enchants: Strength, Agility, Assault and more'] },
  { id: 'engineering', name: 'Engineering', icon: 'trade_engineering', perks: ['Engineering goggles', 'Cogwheel gems', 'Glove tinkers such as Synapse Springs'] },
  { id: 'herbalism', name: 'Herbalism', icon: 'trade_herbalism', perks: ['Gathers herbs for alchemy and inscription'] },
  { id: 'inscription', name: 'Inscription', icon: 'inv_inscription_tradeskill01', perks: ['Shoulder inscriptions such as Lionsmane and Swiftsteel'] },
  { id: 'jewelcrafting', name: 'Jewelcrafting', icon: 'inv_misc_gem_01', perks: ['Exclusive rare and epic cut gems'] },
  { id: 'leatherworking', name: 'Leatherworking', icon: 'inv_misc_armorkit_17', perks: ['Bracer enchants: Draconic Embossment and Fur Lining'] },
  { id: 'mining', name: 'Mining', icon: 'trade_mining', perks: ['Gathers ore for blacksmithing and jewelcrafting'] },
  { id: 'skinning', name: 'Skinning', icon: 'inv_misc_pelt_wolf_01', perks: ['Gathers leather for leatherworking'] },
  { id: 'tailoring', name: 'Tailoring', icon: 'trade_tailoring', perks: ['Cloak embroideries such as Swordguard Embroidery'] },
]

export const professionInfo = (id: ProfessionId): ProfessionInfo => PROFESSIONS.find((p) => p.id === id)!
export const professionName = (id: ProfessionId): string => professionInfo(id).name

/** Maps the item database's profession numbers (1 = alchemy ... 11 = tailoring) to ids. */
export const PROFESSION_BY_NUMBER: Record<number, ProfessionId> = Object.fromEntries(PROFESSION_IDS.map((id, i) => [i + 1, id]))
