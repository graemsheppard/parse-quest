import { PROFESSION_BY_NUMBER } from '@parse-quest/shared'
import type {
  EnchantInfo,
  GearItem,
  GemInfo,
  ItemSlot,
  RandomSuffixInfo,
  ReforgeInfo,
  SocketColor,
  Stats,
  TalentDef,
  TalentTree,
  WeaponType,
  WowClass,
} from '@parse-quest/shared'
import bossLootJson from './generated/bossLoot.json'
import enchantsJson from './generated/enchants.json'
import gearPresetsJson from './generated/gearPresets.json'
import gemsJson from './generated/gems.json'
import itemsJson from './generated/items.json'
import randomSuffixesJson from './generated/randomSuffixes.json'
import reforgesJson from './generated/reforges.json'
import talentTooltipsJson from './generated/talentTooltips.json'
import talentTreesJson from './generated/talentTrees.json'

// The generated JSON comes from scripts/importWowsimsData.mjs (see that file for the source data).

type PartialStats = Partial<Stats>

const SOCKET_COLORS: Record<number, SocketColor> = { 1: 'meta', 2: 'red', 3: 'blue', 4: 'yellow', 8: 'prismatic', 9: 'cogwheel' }
const GEM_COLORS: Record<number, GemInfo['color']> = {
  1: 'meta',
  2: 'red',
  3: 'blue',
  4: 'yellow',
  5: 'green',
  6: 'orange',
  7: 'purple',
  8: 'prismatic',
  9: 'cogwheel',
}

interface RawItem {
  id: number
  name: string
  icon?: string
  quality?: number
  slot: string
  classes: WowClass[]
  ilvl: number
  stats: PartialStats
  randPropPoints?: number
  sockets?: number[]
  socketBonus?: PartialStats
  setName?: string
  randomSuffixes?: number[]
  weapon?: { type: WeaponType; min: number; max: number; speed: number }
  effect?: {
    name: string
    durationMs?: number
    stats: PartialStats
    proc?: { chance?: number; icdMs?: number; ppm?: number }
    onUse?: { cooldownMs: number }
  }
}

export interface CatalogItem extends GearItem {
  randPropPoints: number
}

/** The heroic items are exactly the ones in the heroic loot tables (the top level of the file). */
const heroicLoot = bossLootJson as unknown as { bosses: Record<string, number[]>; raids: Record<string, number[]>; shared: Record<string, number[]> }
const HEROIC_IDS = new Set<number>([heroicLoot.bosses, heroicLoot.raids, heroicLoot.shared].flatMap((group) => Object.values(group)).flat())

/** Tooltip text for the Darkmoon Cards (the item data only carries the buff names). */
const DARKMOON_TEXT: Record<number, string> = {
  62047: 'When dealing damage with spells, you have a chance to deal 900 to 1500 additional Fire damage to the target and gain 1600 Intellect for 12 sec. (Proc chance: 30%, 45s cooldown)',
  62048: 'Increases your dodge rating by 321. Use: Increases maximum health by 15500 for 15 sec. (3 Min Cooldown)',
  62049: 'Chance to strike your enemies for 5250 to 8750 Nature damage when dealing damage with melee or ranged attacks.',
  62050: 'Your healing spells have a chance to increase your Spirit by 80 for 20 sec. This effect can stack up to 5 times. (2s cooldown)',
  62051: 'Chance to strike your enemies for 5250 to 8750 Nature damage when dealing damage with melee or ranged attacks.',
}

export const ITEMS: CatalogItem[] = (itemsJson as RawItem[]).map((raw) => ({
  id: raw.id,
  name: raw.name,
  icon: raw.icon,
  quality: raw.quality,
  slot: raw.slot as ItemSlot,
  classes: raw.classes,
  itemLevel: raw.ilvl,
  stats: raw.stats,
  randPropPoints: raw.randPropPoints ?? 0,
  sockets: (raw.sockets ?? []).map((c) => SOCKET_COLORS[c] ?? 'prismatic'),
  socketBonus: raw.socketBonus ?? {},
  setName: raw.setName,
  weapon: raw.weapon && {
    type: raw.weapon.type,
    minDamage: raw.weapon.min,
    maxDamage: raw.weapon.max,
    speed: raw.weapon.speed,
  },
  randomSuffixIds: raw.randomSuffixes ?? [],
  heroic: HEROIC_IDS.has(raw.id) || undefined,
  requiredProfession: raw.slot === 'head' && /Killshades|Goggles/.test(raw.name) ? ('engineering' as const) : undefined,
  effect: (raw.effect ?? (raw.id === 62049 || raw.id === 62051 ? { name: 'Hurricane', stats: {} } : undefined)) && {
    name: raw.effect?.name ?? 'Hurricane',
    durationMs: raw.effect?.durationMs,
    stats: raw.effect?.stats ?? {},
    proc: raw.effect?.proc,
    onUse: raw.effect?.onUse,
    description: DARKMOON_TEXT[raw.id],
  },
}))

export const ITEMS_BY_ID = new Map<number, CatalogItem>(ITEMS.map((item) => [item.id, item]))

/** What each meta gem does besides its stat, and what the rest of the gear must hold for it to work (from Wowhead). */
const META_GEMS: Record<number, { effect: string; requires: { color: 'red' | 'blue' | 'yellow'; count: number }[]; critEffect?: boolean }> = {
  68779: { effect: '3% Increased Critical Effect', requires: [{ color: 'red', count: 3 }], critEffect: true }, // Reverberating
  68780: { effect: '3% Increased Critical Effect', requires: [{ color: 'red', count: 3 }], critEffect: true }, // Burning
  68778: { effect: '3% Increased Critical Effect', requires: [{ color: 'red', count: 3 }], critEffect: true }, // Agile
  52291: { effect: '3% Increased Critical Effect', requires: [{ color: 'red', count: 3 }], critEffect: true }, // Chaotic
  52297: { effect: '3% Increased Critical Effect', requires: [{ color: 'blue', count: 1 }, { color: 'yellow', count: 1 }], critEffect: true }, // Revitalizing
  52289: { effect: 'Minor Run Speed Increase', requires: [{ color: 'yellow', count: 2 }] }, // Fleet
  52292: { effect: '2% Reduced Threat', requires: [{ color: 'blue', count: 1 }, { color: 'yellow', count: 1 }] }, // Bracing
  52293: { effect: '+1% Shield Block Value', requires: [{ color: 'blue', count: 3 }] }, // Eternal
  52294: { effect: '2% Increased Armor Value from Items', requires: [{ color: 'yellow', count: 2 }] }, // Austere
  52295: { effect: 'Reduce Spell Damage Taken by 2%', requires: [{ color: 'red', count: 1 }, { color: 'yellow', count: 1 }] }, // Effulgent
  52296: { effect: '+2% Maximum Mana', requires: [{ color: 'yellow', count: 2 }] }, // Ember
  52298: { effect: '1% Spell Reflect', requires: [{ color: 'red', count: 2 }] }, // Destructive
  52299: { effect: 'Stun Duration Reduced by 10%', requires: [{ color: 'blue', count: 2 }] }, // Powerful
  52300: { effect: 'Reduces Snare/Root Duration by 10%', requires: [{ color: 'blue', count: 1 }, { color: 'yellow', count: 1 }] }, // Enigmatic
  52301: { effect: 'Fear Duration Reduced by 10%', requires: [{ color: 'blue', count: 1 }, { color: 'yellow', count: 1 }] }, // Impassive
  52302: { effect: 'Silence Duration Reduced by 10%', requires: [{ color: 'blue', count: 1 }, { color: 'red', count: 1 }] }, // Forlorn
}

export const GEMS: GemInfo[] = (gemsJson as { id: number; name: string; icon?: string; quality?: number; color: number; stats: PartialStats; requiredProfession?: number }[]).map(
  (g) => ({
    id: g.id,
    name: g.name,
    icon: g.icon,
    quality: g.quality,
    color: GEM_COLORS[g.color] ?? 'prismatic',
    stats: g.stats,
    requiredProfession: g.name.includes('Cogwheel') ? ('engineering' as const) : g.requiredProfession ? PROFESSION_BY_NUMBER[g.requiredProfession] : undefined,
    ...(META_GEMS[g.id] ? { effect: META_GEMS[g.id]!.effect, metaRequires: META_GEMS[g.id]!.requires, critEffect: META_GEMS[g.id]!.critEffect } : {}),
  }),
)
export const GEMS_BY_ID = new Map(GEMS.map((g) => [g.id, g]))

export const ENCHANTS: EnchantInfo[] = (
  enchantsJson as { effectId: number; name: string; icon?: string; slots: string[]; stats: PartialStats; requiredProfession?: number }[]
).map((e) => ({ id: e.effectId, name: e.name, icon: e.icon, slots: (e.effectId === 4091 ? ['offHand'] : e.slots) as ItemSlot[], stats: e.stats, requiredProfession: e.requiredProfession ? PROFESSION_BY_NUMBER[e.requiredProfession] : undefined }))
export const ENCHANTS_BY_ID = new Map(ENCHANTS.map((e) => [e.id, e]))

/** Random suffix stats are expressed per 10000 randPropPoints of the item. */
export const RANDOM_SUFFIX_STATS = new Map(
  (randomSuffixesJson as { id: number; name: string; stats: PartialStats }[]).map((s) => [s.id, s]),
)
// every version of a random-suffix item, with the stats it would have
for (const item of ITEMS) {
  if (!item.randomSuffixIds.length) continue
  item.suffixOptions = item.randomSuffixIds.flatMap((id) => {
    const suffix = RANDOM_SUFFIX_STATS.get(id)
    if (!suffix) return []
    const stats: PartialStats = {}
    for (const [key, coefficient] of Object.entries(suffix.stats) as [keyof PartialStats, number][]) {
      const value = Math.floor((coefficient * (item.randPropPoints ?? 0)) / 10000)
      if (value) stats[key] = value
    }
    return [{ id, name: suffix.name, stats }]
  })
}
export const RANDOM_SUFFIXES: RandomSuffixInfo[] = [...RANDOM_SUFFIX_STATS.values()].map((s) => ({
  id: s.id,
  name: s.name,
}))

export const REFORGES: ReforgeInfo[] = (reforgesJson as { id: number; from: keyof Stats; to: keyof Stats }[]).map(
  (r) => ({ id: r.id, from: r.from, to: r.to }),
)
export const REFORGES_BY_ID = new Map(REFORGES.map((r) => [r.id, r]))
export const REFORGE_MULTIPLIER = 0.4

export interface GearPresetEntry {
  id?: number
  enchant?: number
  gems?: number[]
  randomSuffix?: number
  reforging?: number
}
export const GEAR_PRESETS = gearPresetsJson as Record<string, GearPresetEntry[]>

export interface TalentTreeDef {
  tree: TalentTree
  talents: TalentDef[]
}

const TOOLTIPS = talentTooltipsJson as Record<string, { name: string; icon: string; ranks: string[] }>
interface RawTree {
  name: string
  talents: { id: string; row: number; column: number; maxRank: number; prerequisite?: { row: number; column: number } }[]
}
const buildTrees = (raw: RawTree[], ids: TalentTree[]): TalentTreeDef[] =>
  raw.map((tree, index) => ({
    tree: ids[index]!,
    talents: tree.talents.map((t) => ({
      id: t.id,
      name: TOOLTIPS[t.id]?.name ?? t.id.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
      icon: TOOLTIPS[t.id]?.icon,
      ranks: TOOLTIPS[t.id]?.ranks,
      tree: ids[index]!,
      row: t.row,
      column: t.column,
      maxRank: t.maxRank,
      prerequisite: t.prerequisite,
    })),
  }))
const RAW_TREES = talentTreesJson as unknown as Record<WowClass, RawTree[]>
export const TALENT_TREES_BY_CLASS: Record<WowClass, TalentTreeDef[]> = {
  warrior: buildTrees(RAW_TREES.warrior, ['arms', 'fury', 'protection']),
  mage: buildTrees(RAW_TREES.mage, ['arcane', 'fire', 'frost']),
}
/** The warrior's trees (the only playable class so far). */
export const TALENT_TREES = TALENT_TREES_BY_CLASS.warrior
export const TALENTS = Object.values(TALENT_TREES_BY_CLASS).flatMap((trees) => trees.flatMap((t) => t.talents))
export const TALENTS_BY_ID = new Map(TALENTS.map((t) => [t.id, t]))

/** Decodes a wowsims talent string like '30220303120212312211-0322-3' (one digit per talent, trees separated by '-'). */
export function decodeTalentString(text: string): Record<string, number> {
  const allocation: Record<string, number> = {}
  const parts = text.split('-')
  TALENT_TREES.forEach((tree, treeIndex) => {
    const digits = parts[treeIndex] ?? ''
    tree.talents.forEach((talent, i) => {
      const rank = Number(digits[i] ?? 0)
      if (rank > 0) allocation[talent.id] = rank
    })
  })
  return allocation
}
