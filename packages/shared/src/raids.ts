export interface RaidBoss {
  id: string
  name: string
}

export interface RaidInfo {
  id: string
  name: string
  tier: string
  tagline: string
  /** Bosses in order of increasing difficulty. */
  bosses: RaidBoss[]
  /** Bosses that must have been beaten as top DPS before this raid opens. */
  requires: string[]
}

export const RAIDS: RaidInfo[] = [
  {
    id: 'blackwing-descent',
    name: 'Blackwing Descent',
    tier: 'Tier 11',
    tagline: 'Beneath Blackrock Mountain, the Dragonmaw and the black dragonflight have made their lair.',
    bosses: [
      { id: 'magmaw', name: 'Magmaw' },
      { id: 'omnotron', name: 'Omnotron Defense System' },
      { id: 'maloriak', name: 'Maloriak' },
      { id: 'atramedes', name: 'Atramedes' },
      { id: 'chimaeron', name: 'Chimaeron' },
      { id: 'nefarian', name: 'Nefarian' },
    ],
    requires: [],
  },
  {
    id: 'throne-of-the-four-winds',
    name: 'Throne of the Four Winds',
    tier: 'Tier 11',
    tagline: 'A floating citadel above Uldum, where the Lord of the Winds holds court.',
    bosses: [
      { id: 'conclave', name: 'Conclave of Wind' },
      { id: 'alakir', name: "Al'Akir" },
    ],
    requires: [],
  },
  {
    id: 'bastion-of-twilight',
    name: 'Bastion of Twilight',
    tier: 'Tier 11',
    tagline: "The Twilight's Hammer stronghold, carved into the Twilight Highlands.",
    bosses: [
      { id: 'halfus', name: 'Halfus Wyrmbreaker' },
      { id: 'valiona', name: 'Valiona & Theralion' },
      { id: 'ascendant-council', name: 'Ascendant Council' },
      { id: 'chogall', name: "Cho'gall" },
      { id: 'sinestra', name: 'Sinestra' },
    ],
    requires: [],
  },
  {
    id: 'firelands',
    name: 'Firelands',
    tier: 'Tier 12',
    tagline: 'The realm of fire, ruled by its Firelord.',
    bosses: [
      { id: 'shannox', name: 'Shannox' },
      { id: 'rhyolith', name: 'Lord Rhyolith' },
      { id: 'alysrazor', name: 'Alysrazor' },
      { id: 'bethtilac', name: "Beth'tilac" },
      { id: 'baleroc', name: 'Baleroc, the Gatekeeper' },
      { id: 'staghelm', name: 'Majordomo Staghelm' },
      { id: 'ragnaros', name: 'Ragnaros' },
    ],
    requires: ['nefarian', 'alakir', 'chogall'],
  },
  {
    id: 'dragon-soul',
    name: 'Dragon Soul',
    tier: 'Tier 13',
    tagline: 'The end of days, at the Wyrmrest Temple.',
    bosses: [
      { id: 'morchok', name: 'Morchok' },
      { id: 'yorsahj', name: "Yor'sahj the Unsleeping" },
      { id: 'zonozz', name: "Warlord Zon'ozz" },
      { id: 'hagara', name: 'Hagara the Stormbinder' },
      { id: 'ultraxion', name: 'Ultraxion' },
      { id: 'blackhorn', name: 'Warmaster Blackhorn' },
      { id: 'deathwing', name: 'Deathwing' },
    ],
    requires: ['ragnaros'],
  },
]

export const raidById = (id: string) => RAIDS.find((r) => r.id === id)
export const raidOfBoss = (bossId: string) => RAIDS.find((r) => r.bosses.some((b) => b.id === bossId))
export const bossName = (bossId: string) => RAIDS.flatMap((r) => r.bosses).find((b) => b.id === bossId)?.name ?? bossId
export const raidUnlocked = (raid: RaidInfo, cleared: readonly string[]) => raid.requires.every((id) => cleared.includes(id))

/** Average item level of the pre-raid best-in-slot set: what the first boss expects. */
export const RECOMMENDED_ILVL_FIRST = 356
/** Average item level the last Tier 11 bosses (Al'Akir, Nefarian, Cho'gall) expect. 372 is heroic, so Tier 11 tops out at 369 and does not demand perfect gear. */
export const RECOMMENDED_ILVL_LAST = 369

/** Every raid boss in order of increasing difficulty. */
export const BOSS_PROGRESSION: string[] = RAIDS.flatMap((r) => r.bosses.map((b) => b.id))

/** How hard a first-tier boss is. Bosses in the first three raids come in these three groups, not in a fixed order. */
export type BossTier = 'intro' | 'middle' | 'end'

export const BOSS_TIERS: Record<string, BossTier> = {
  omnotron: 'intro', magmaw: 'intro', conclave: 'intro', halfus: 'intro',
  chimaeron: 'middle', maloriak: 'middle', atramedes: 'middle', valiona: 'middle', 'ascendant-council': 'middle',
  alakir: 'end', nefarian: 'end', chogall: 'end',
}

/** Recommended average item level of each first-tier group: pre-raid best-in-slot, a little over halfway, and the 369 top of tier 11. */
export const TIER_ILVL: Record<BossTier, number> = { intro: RECOMMENDED_ILVL_FIRST, middle: 363, end: RECOMMENDED_ILVL_LAST }

/** Firelands bosses come in four groups of rising difficulty: Shannox and Rhyolith, Alysrazor and Beth'tilac, Baleroc and Staghelm, then Ragnaros. */
export const FIRELANDS_ILVL: Record<string, number> = {
  shannox: 371, rhyolith: 371,
  alysrazor: 377, bethtilac: 377,
  baleroc: 383, staghelm: 383,
  ragnaros: 389,
}

/** Dragon Soul bosses come in four groups of rising difficulty: Morchok and Yor'sahj, Zon'ozz and Hagara, Ultraxion and Blackhorn, then Deathwing. */
export const DRAGON_SOUL_ILVL: Record<string, number> = {
  morchok: 394, yorsahj: 394,
  zonozz: 400, hagara: 400,
  ultraxion: 406, blackhorn: 406,
  deathwing: 410,
}

/** Sinestra sits above Cho'gall: a little more gear than the top of Tier 11 expects. */
export const SINESTRA_ILVL = 375

/**
 * Recommended average item level for a boss. The first three raids use their group's level (intro, middle or end),
 * Sinestra a little over the top of Tier 11, Firelands its four groups (371 to 389) and Dragon Soul its four groups
 * (394 to 410). The AI gear sets are tuned to these.
 */
export function recommendedItemLevel(bossId: string): number | undefined {
  if (bossId === 'sinestra') return SINESTRA_ILVL
  const tier = BOSS_TIERS[bossId]
  if (tier) return TIER_ILVL[tier]
  return FIRELANDS_ILVL[bossId] ?? DRAGON_SOUL_ILVL[bossId]
}
