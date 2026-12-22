import { raidOfBoss, type GearItem, type WowClass, type ItemSlot, type LootDto } from '@parse-quest/shared'
import lootJson from '../data/generated/bossLoot.json'
import { ITEMS, ITEMS_BY_ID } from '../data/catalog'
import type { StashStore } from './stashStore'

interface LootTable {
  bosses: Record<string, number[]>
  raids: Record<string, number[]>
  shared: Record<string, number[]>
}
interface LootData extends LootTable {
  /** The same tables for the normal versions; the ones above are heroic. */
  normal: LootTable
  /** What each raid's trash drops (one list for both difficulties). */
  trash: Record<string, number[]>
  /** Firelands and Dragon Soul trash had heroic versions: the normal item id to the heroic one. */
  trashHeroic: Record<string, number>
  items: Record<string, { name: string; icon?: string; quality?: number; ilvl: number }>
}
const LOOT = lootJson as unknown as LootData

/**
 * The warrior tier set each raid drops pieces of, and which boss drops which slot. Which boss drops which tier slot comes from the
 * Warcraft Wiki (the item database lists tier tokens nowhere), and only the current class's tier ever drops.
 */
const TIER_SET_BY_CLASS: Record<WowClass, Record<string, string>> = {
  warrior: {
  'blackwing-descent': 'Earthen Warplate',
  'throne-of-the-four-winds': 'Earthen Warplate',
  'bastion-of-twilight': 'Earthen Warplate',
  firelands: 'Molten Giant Warplate',
  'dragon-soul': 'Colossal Dragonplate Battlegear',
  },
  mage: {
    'blackwing-descent': "Firelord's Vestments",
    'throne-of-the-four-winds': "Firelord's Vestments",
    'bastion-of-twilight': "Firelord's Vestments",
    firelands: 'Firehawk Robes of Conflagration',
    'dragon-soul': "Time Lord's Regalia",
  },
}
const TIER_SLOT: Record<string, ItemSlot> = {
  // tier 11 (the same slot is used for both difficulties; the wiki only confirms every normal token for head and shoulders)
  magmaw: 'hands', maloriak: 'legs', nefarian: 'head', halfus: 'chest', chogall: 'shoulder',
  // tier 12
  alysrazor: 'chest', shannox: 'legs', baleroc: 'hands', staghelm: 'shoulder', ragnaros: 'head',
  // tier 13
  zonozz: 'hands', yorsahj: 'legs', hagara: 'shoulder', ultraxion: 'chest', blackhorn: 'head',
}

/** The chance that the main drop of a boss that has a tier piece is that piece. */
export const TIER_CHANCE = 0.4

/** The Essence of the Forlorn's own item id; it is never put in a stash, only what it is traded for. */
export const ESSENCE_ID = 66998

const strip = ({ randPropPoints: _unused, ...item }: (typeof ITEMS)[number]): GearItem => item

function describe(itemId: number, source: LootDto['source']): LootDto {
  const known = ITEMS_BY_ID.get(itemId)
  if (known) return { itemId, name: known.name, icon: known.icon, quality: known.quality, itemLevel: known.itemLevel, source, item: strip(known) }
  const info = LOOT.items[itemId]
  return { itemId, name: info?.name ?? `Item ${itemId}`, icon: info?.icon, quality: info?.quality, itemLevel: info?.ilvl, source }
}

const pick = <T>(list: T[], rand: () => number): T | undefined => list[Math.floor(rand() * list.length)]

/** Al'Akir always drops this: a token for any one piece of the Tier 11 set, in the normal or heroic version to match the loot. */
function essenceOfTheForlorn(stash: StashStore, heroic: boolean, wowClass: WowClass): LootDto | undefined {
  const pieces = ITEMS.filter((i) => i.setName === TIER_SET_BY_CLASS[wowClass]['throne-of-the-four-winds'])
  const levels = [...new Set(pieces.map((i) => i.itemLevel))].sort((a, b) => a - b)
  const wanted = heroic ? levels[levels.length - 1] : levels[0]
  const choices = pieces.filter((i) => i.itemLevel === wanted && !stash.owns(i.id)).map((i) => describe(i.id, 'boss'))
  if (choices.length === 0) return undefined
  return { itemId: ESSENCE_ID, name: 'Essence of the Forlorn', icon: 'inv_spiritshard_01', quality: 4, source: 'essence', choices }
}

/**
 * The rolls for a win: one item the boss drops that the current class can equip, and bonus items (none on the lowest difficulty, more on the higher ones) from what this boss drops (any class, so possibly not equippable), the raid's shared boss loot, or the raid's trash (the heroic version of it where there is one, on heroic loot). Nothing already owned, and never the same item twice.
 */
export function rollLoot(bossId: string, stash: StashStore, rand: () => number = Math.random, heroic = true, bonusItems = 1, wowClass: WowClass = 'warrior'): LootDto[] {
  const raid = raidOfBoss(bossId)
  if (!raid) return []
  const owned = (id: number) => stash.owns(id)

  // equippable by the current class = known to the catalog (it holds the warrior's items), plus the warrior's tier piece
  const table = heroic ? LOOT : LOOT.normal
  const own = (table.bosses[bossId] ?? []).filter((id) => ITEMS_BY_ID.get(id)?.classes.includes(wowClass))
  const slot = TIER_SLOT[bossId]
  const versions = slot ? ITEMS.filter((i) => i.setName === TIER_SET_BY_CLASS[wowClass][raid.id] && i.slot === slot) : []
  // the tier piece comes in several item levels (raid finder, normal, heroic): heroic is the highest, normal the one below it
  const levels = [...new Set(versions.map((i) => i.itemLevel))].sort((x, y) => x - y)
  const wanted = heroic ? levels[levels.length - 1] : levels[levels.length >= 3 ? 1 : 0]
  const tier = versions.filter((i) => i.itemLevel === wanted).map((i) => i.id)
  // tier pieces are favoured: on a boss that drops one, the main drop is the tier piece this often (when not already owned),
  // instead of it being just one more entry in the boss's list
  const freshTier = tier.filter((id) => !owned(id))
  const first = freshTier.length > 0 && rand() < TIER_CHANCE ? pick(freshTier, rand) : pick([...own, ...tier].filter((id) => !owned(id)), rand)

  const trash = (LOOT.trash[raid.id] ?? []).map((id) => (heroic ? LOOT.trashHeroic[id] ?? id : id))
  const wide = [...(table.bosses[bossId] ?? []), ...(table.shared[raid.id] ?? []), ...trash]
  const chosen = new Set<number>(first === undefined ? [] : [first])
  const bonus: number[] = []
  for (let i = 0; i < bonusItems; i++) {
    const next = pick([...new Set(wide)].filter((id) => !owned(id) && !chosen.has(id)), rand)
    if (next === undefined) break
    chosen.add(next)
    bonus.push(next)
  }

  const loot: LootDto[] = []
  const essence = bossId === 'alakir' ? essenceOfTheForlorn(stash, heroic, wowClass) : undefined
  if (essence) loot.push(essence)
  if (first !== undefined) loot.push(describe(first, 'boss'))
  for (const id of bonus) loot.push(describe(id, 'bonus'))
  return loot
}
