import { JEWELCRAFTING_GEM_LIMIT, MAX_PROFESSIONS, PROFESSION_IDS, type GearSet, type GearSlot, type ProfessionId } from '@parse-quest/shared'
import { ENCHANTS_BY_ID, GEMS_BY_ID, ITEMS_BY_ID } from '../data/catalog'

/** Extra gem sockets beyond an item's own: the belt buckle (anyone) and blacksmithing (bracers and gloves). */
export function extraSocketsAllowed(slot: GearSlot, professions: readonly ProfessionId[]): number {
  if (slot === 'waist') return 1
  if ((slot === 'wrist' || slot === 'hands') && professions.includes('blacksmithing')) return 1
  return 0
}

const has = (professions: readonly ProfessionId[], need?: ProfessionId) => !need || professions.includes(need)

/** Why a piece of gear cannot be used with these professions, or null when it is fine. */
export function gearProblem(slot: GearSlot, spec: GearSet[GearSlot], professions: readonly ProfessionId[]): string | null {
  const item = spec && ITEMS_BY_ID.get(spec.itemId)
  if (!spec || !item) return null
  if (!has(professions, item.requiredProfession)) return `${item.name} requires ${item.requiredProfession}`
  for (const gemId of spec.gemIds ?? []) {
    const gem = gemId ? GEMS_BY_ID.get(gemId) : undefined
    if (gem && !has(professions, gem.requiredProfession)) return `${gem.name} requires ${gem.requiredProfession}`
  }
  const enchant = spec.enchantId !== undefined ? ENCHANTS_BY_ID.get(spec.enchantId) : undefined
  if (enchant && !has(professions, enchant.requiredProfession)) return `${enchant.name} requires ${enchant.requiredProfession}`
  const tinker = spec.tinkerId !== undefined ? ENCHANTS_BY_ID.get(spec.tinkerId) : undefined
  if (tinker && !has(professions, tinker.requiredProfession)) return `${tinker.name} requires ${tinker.requiredProfession}`
  const extras = (spec.gemIds ?? []).slice(item.sockets.length).filter(Boolean).length
  if (extras > extraSocketsAllowed(slot, professions)) return 'That item has no extra socket for your professions'
  return null
}

/** Take away whatever the professions no longer allow: gear that needs one is unequipped, gems and enchants are removed. */
export function sanitizeGear(gear: GearSet, professions: readonly ProfessionId[]): void {
  for (const slot of Object.keys(gear) as GearSlot[]) {
    const spec = gear[slot]
    const item = spec && ITEMS_BY_ID.get(spec.itemId)
    if (!spec || !item) continue
    if (!has(professions, item.requiredProfession)) {
      delete gear[slot]
      continue
    }
    const gemIds = (spec.gemIds ?? []).map((id) => (id && has(professions, GEMS_BY_ID.get(id)?.requiredProfession) ? id : null))
    const keep = item.sockets.length + extraSocketsAllowed(slot, professions)
    const next = { ...spec, gemIds: gemIds.slice(0, keep) }
    const enchant = next.enchantId !== undefined ? ENCHANTS_BY_ID.get(next.enchantId) : undefined
    if (enchant && !has(professions, enchant.requiredProfession)) delete next.enchantId
    const tinker = next.tinkerId !== undefined ? ENCHANTS_BY_ID.get(next.tinkerId) : undefined
    if (tinker && !has(professions, tinker.requiredProfession)) delete next.tinkerId
    gear[slot] = next
  }
}

/** Saves from before professions existed: grant whatever the equipped gear needs, so nothing breaks. */
export function inferProfessions(gear: GearSet): ProfessionId[] {
  const found = new Set<ProfessionId>()
  for (const slot of Object.keys(gear) as GearSlot[]) {
    const spec = gear[slot]
    const item = spec && ITEMS_BY_ID.get(spec.itemId)
    if (!spec || !item) continue
    if (item.requiredProfession) found.add(item.requiredProfession)
    for (const gemId of spec.gemIds ?? []) {
      const need = gemId ? GEMS_BY_ID.get(gemId)?.requiredProfession : undefined
      if (need) found.add(need)
    }
    const enchantNeed = spec.enchantId !== undefined ? ENCHANTS_BY_ID.get(spec.enchantId)?.requiredProfession : undefined
    if (enchantNeed) found.add(enchantNeed)
    const tinkerNeed = spec.tinkerId !== undefined ? ENCHANTS_BY_ID.get(spec.tinkerId)?.requiredProfession : undefined
    if (tinkerNeed) found.add(tinkerNeed)
    if ((slot === 'wrist' || slot === 'hands') && (spec.gemIds ?? []).slice(item.sockets.length).some(Boolean)) found.add('blacksmithing')
  }
  return [...found].slice(0, MAX_PROFESSIONS)
}

/** How many jewelcrafting-exclusive gems the gear carries. */
export function jewelcraftingGemCount(gear: GearSet): number {
  let count = 0
  for (const spec of Object.values(gear)) {
    for (const id of spec?.gemIds ?? []) if (id && GEMS_BY_ID.get(id)?.requiredProfession === 'jewelcrafting') count++
  }
  return count
}

export { JEWELCRAFTING_GEM_LIMIT }

export const isProfession = (value: unknown): value is ProfessionId => PROFESSION_IDS.includes(value as ProfessionId)
