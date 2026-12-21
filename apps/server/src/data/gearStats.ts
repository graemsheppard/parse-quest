import {
  STAT_KEYS,
  emptyStats,
  metaRequirementMet,
  type EquippedItemDto,
  type EquippedItemSpec,
  type GearSet,
  type GearSlot,
  type GemInfo,
  type SocketColor,
  type Stats,
} from '@parse-quest/shared'
import {
  ENCHANTS_BY_ID,
  GEMS_BY_ID,
  ITEMS_BY_ID,
  RANDOM_SUFFIX_STATS,
  REFORGES_BY_ID,
  REFORGE_MULTIPLIER,
  type CatalogItem,
} from './catalog'

const SOCKET_ACCEPTS: Record<SocketColor, GemInfo['color'][]> = {
  meta: ['meta'],
  red: ['red', 'orange', 'purple'],
  blue: ['blue', 'green', 'purple'],
  yellow: ['yellow', 'orange', 'green'],
  prismatic: ['red', 'blue', 'yellow', 'orange', 'purple', 'green', 'prismatic'],
  cogwheel: ['cogwheel'],
  other: [],
}

export function gemMatchesSocket(gem: GemInfo, socket: SocketColor): boolean {
  return SOCKET_ACCEPTS[socket].includes(gem.color)
}

function addInto(target: Stats, source: Partial<Stats>, scale = 1): void {
  for (const key of STAT_KEYS) target[key] += (source[key] ?? 0) * scale
}

/** Base stats of an item after its random suffix (if any) is applied. */
export function itemBaseStats(item: CatalogItem, randomSuffixId?: number): Stats {
  const stats = emptyStats()
  addInto(stats, item.stats)
  if (randomSuffixId !== undefined) {
    const suffix = RANDOM_SUFFIX_STATS.get(randomSuffixId)
    if (suffix) {
      for (const key of STAT_KEYS) {
        const coefficient = suffix.stats[key]
        if (coefficient) stats[key] += Math.floor((coefficient * item.randPropPoints) / 10000)
      }
    }
  }
  return stats
}

export function equippedItemStats(spec: EquippedItemSpec): { item: CatalogItem; stats: Stats; socketBonusActive: boolean } | null {
  const item = ITEMS_BY_ID.get(spec.itemId)
  if (!item) return null
  const stats = itemBaseStats(item, spec.randomSuffixId)

  const reforge = spec.reforgeId !== undefined ? REFORGES_BY_ID.get(spec.reforgeId) : undefined
  if (reforge && stats[reforge.from] > 0) {
    const amount = stats[reforge.from] * REFORGE_MULTIPLIER
    stats[reforge.from] -= Math.ceil(amount)
    stats[reforge.to] += Math.floor(amount)
  }

  let socketBonusActive = item.sockets.length > 0
  item.sockets.forEach((socket, index) => {
    const gemId = spec.gemIds?.[index]
    const gem = gemId ? GEMS_BY_ID.get(gemId) : undefined
    if (gem) addInto(stats, gem.stats)
    if (!gem || !gemMatchesSocket(gem, socket)) socketBonusActive = false
  })
  // Gems beyond the item's own sockets come from extra sockets (belt buckle, blacksmithing on wrists/gloves).
  for (const gemId of spec.gemIds?.slice(item.sockets.length) ?? []) {
    const gem = gemId ? GEMS_BY_ID.get(gemId) : undefined
    if (gem) addInto(stats, gem.stats)
  }
  if (socketBonusActive) addInto(stats, item.socketBonus)

  const enchant = spec.enchantId !== undefined ? ENCHANTS_BY_ID.get(spec.enchantId) : undefined
  if (enchant) addInto(stats, enchant.stats)

  return { item, stats, socketBonusActive }
}

export function describeEquipped(spec: EquippedItemSpec): EquippedItemDto | null {
  const resolved = equippedItemStats(spec)
  if (!resolved) return null
  const stats: Partial<Stats> = {}
  for (const key of STAT_KEYS) if (resolved.stats[key]) stats[key] = resolved.stats[key]
  const baseStats: Partial<Stats> = {}
  const own = itemBaseStats(resolved.item, spec.randomSuffixId)
  for (const key of STAT_KEYS) if (own[key]) baseStats[key] = own[key]
  const enchant = spec.enchantId !== undefined ? ENCHANTS_BY_ID.get(spec.enchantId) : undefined
  const reforge = spec.reforgeId !== undefined ? REFORGES_BY_ID.get(spec.reforgeId) : undefined
  return { spec, item: resolved.item, stats, baseStats, socketBonusActive: resolved.socketBonusActive, enchant, reforge }
}

export function sumGearStats(gear: GearSet): Stats {
  const total = emptyStats()
  for (const spec of Object.values(gear)) {
    const resolved = equippedItemStats(spec)
    if (resolved) addInto(total, resolved.stats)
  }
  // a meta gem whose requirement is not met gives nothing, stats included
  const meta = metaStatus(gear)
  if (meta.gem && !meta.active) addInto(total, meta.gem.stats, -1)
  // Set bonuses that only add a stat
  const counts = setPieceCounts(gear)
  const main = (name: string) => (name === "Gladiator's Battlegear" ? 'strength' : name === "Gladiator's Regalia" ? 'intellect' : null)
  for (const [name, n] of counts) {
    const key = main(name)
    if (key) total[key] += (n >= 2 ? 70 : 0) + (n >= 4 ? 90 : 0)
    if (name === 'Deathspeaker' && n >= 2) total.intellect += 40
    if (name === 'Spiritmender' && n >= 2) total.spirit += 40
  }
  return total
}

export function equippedItems(gear: GearSet): { slot: GearSlot; item: CatalogItem; spec: EquippedItemSpec }[] {
  const result: { slot: GearSlot; item: CatalogItem; spec: EquippedItemSpec }[] = []
  for (const [slot, spec] of Object.entries(gear) as [GearSlot, EquippedItemSpec][]) {
    const item = ITEMS_BY_ID.get(spec.itemId)
    if (item) result.push({ slot, item, spec })
  }
  return result
}

/** Count of equipped pieces per set name. */
export function setPieceCounts(gear: GearSet): Map<string, number> {
  const counts = new Map<string, number>()
  for (const { item } of equippedItems(gear)) {
    if (item.setName) counts.set(item.setName, (counts.get(item.setName) ?? 0) + 1)
  }
  return counts
}

/** The socketed meta gem, and whether the other gems in the gear meet its requirement. */
export function metaStatus(gear: GearSet): { gem?: GemInfo; active: boolean } {
  let meta: GemInfo | undefined
  const others: GemInfo[] = []
  for (const spec of Object.values(gear)) {
    for (const id of spec.gemIds ?? []) {
      const gem = id ? GEMS_BY_ID.get(id) : undefined
      if (!gem) continue
      if (gem.color === 'meta') meta ??= gem
      else others.push(gem)
    }
  }
  return { gem: meta, active: !!meta && metaRequirementMet(meta, others) }
}

/** Whether the gear has an active meta gem that raises critical strike damage by 3%. */
export function hasCritMeta(gear: GearSet): boolean {
  const meta = metaStatus(gear)
  return meta.active && !!meta.gem?.critEffect
}
