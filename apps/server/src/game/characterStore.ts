import type { Sloppiness } from '../apl/sloppyBrain'
import { randomUUID } from 'node:crypto'
import {
  GEAR_SLOTS,
  DEFAULT_CONSUMABLES,
  GLYPH_KINDS,
  GLYPH_SLOTS_PER_KIND,
  GLYPH_SLOT_COUNT,
  glyphKindOfSlot,
  type GlyphKind,
  MAX_PROFESSIONS,
  glyphInfo,
  glyphsOfClass,
  HIT_CAP_PERCENT,
  RATING_PER,
  type DerivedStats,
  STAT_KEYS,
  type Stats,
  type CharacterDto,
  type ConsumableKind,
  type ConsumableSelection,
  type EquippedItemDto,
  type EquippedItemSpec,
  type GearSet,
  type GearSlot,
  type GlyphId,
  type ProfessionId,
  type Race,
  type Spec,
  type TalentAllocation,
  type WowClass,
} from '@parse-quest/shared'
import { isTinkerEnchant } from '@parse-quest/shared'
import { ENCHANTS_BY_ID, GEMS_BY_ID, ITEMS_BY_ID, REFORGES_BY_ID, RANDOM_SUFFIX_STATS, decodeTalentString } from '../data/catalog'
import { gearPreset, GEAR_PRESET_IDS, MAGE_PRESET_IDS, type GearPresetId, type MagePresetId } from '../data/gearPresets'
import { computeMageSetup, type MageSetup } from '../engine/mage/mageSetup'
import { mageStarterGear } from './mageStarter'
import { describeEquipped, equippedItemStats, metaStatus } from '../data/gearStats'
import { CONSUMABLES_BY_ID } from '../data/consumables'
import { finishGear } from './aiGear'
import { JEWELCRAFTING_GEM_LIMIT, gearProblem, inferProfessions, isProfession, jewelcraftingGemCount, sanitizeGear } from './professionRules'
import { computeSetup, type CombatSetup } from '../engine/setup'
import type { Combatant } from '../engine/fight'
import { HttpError } from '../http/httpError'
import { itemFitsSlot } from './itemRules'
import type { StashStore } from './stashStore'
import { totalPoints, validateTalents } from './talentRules'

export const DEFAULT_TALENT_STRING = '30220303120212312211-0322-3'
export const DEFAULT_GLYPHS: GlyphId[] = ['mortal_strike', 'overpower', 'slam']
export const DEFAULT_MAGE_GLYPHS: GlyphId[] = ['fireball', 'pyroblast', 'molten_armor', 'evocation', 'dragon_s_breath', 'invisibility']
/** Fire: the wowsims P4 build (Netherwind Presence 3 and Arcane Concentration 2 from Arcane). */
export const DEFAULT_MAGE_TALENTS: TalentAllocation = {
  arcaneConcentration: 2, netherwindPresence: 3,
  masterOfElements: 2, burningSoul: 3, improvedFireBlast: 1,
  ignite: 3, firePower: 3, blazingSpeed: 2, impact: 2,
  cauterize: 2, blastWave: 1, hotStreak: 1, improvedScorch: 2,
  combustion: 1, improvedHotStreak: 2, firestarter: 1,
  improvedFlamestrike: 2, dragonsBreath: 1, moltenFury: 3,
  criticalMass: 3, livingBomb: 1,
}

/** Socket layout of a character's glyphs; older saves are laid out in the order they were chosen. */
export function glyphSlotsOf(c: { glyphs: GlyphId[]; glyphSlots?: (GlyphId | null)[] }): (GlyphId | null)[] {
  // saves from before minor glyphs only have the six prime and major sockets
  if (c.glyphSlots) return [...c.glyphSlots, ...Array.from({ length: Math.max(0, GLYPH_SLOT_COUNT - c.glyphSlots.length) }, () => null)]
  const fill = (kind: GlyphKind) => {
    const list = c.glyphs.filter((g) => glyphInfo(g)?.kind === kind).slice(0, GLYPH_SLOTS_PER_KIND)
    return Array.from({ length: GLYPH_SLOTS_PER_KIND }, (_, i) => list[i] ?? null)
  }
  return GLYPH_KINDS.flatMap((kind) => fill(kind))
}

export interface Character {
  /** Primary professions; saves from before professions existed get theirs worked out from their gear. */
  professions?: ProfessionId[]
  id: string
  name: string
  race: Race
  class: WowClass
  spec: Spec
  gear: GearSet
  talents: TalentAllocation
  glyphs: GlyphId[]
  /** Socket positions (3 prime, 3 major, 3 minor); older saves only have `glyphs`, or only the first six sockets. */
  glyphSlots?: (GlyphId | null)[]
  consumables: ConsumableSelection
  /** Bosses beaten as top DPS. */
  cleared?: string[]
  roomCode?: string
  locked: boolean
  /** Bots and other throwaway characters: never listed or saved. */
  temporary?: boolean
}

export class CharacterStore {
  private readonly characters = new Map<string, Character>()

  /** Nothing is stored here: the player's characters come in with each request and go back out after it. */
  constructor(
    readonly stash: StashStore,
    saved: unknown[] = [],
  ) {
    for (const c of saved as Character[]) this.import(c)
  }

  /** Take in a saved character (from the browser's profile, or one joining a fight). */
  import(saved: Character): Character {
    const character = { ...saved, locked: false, roomCode: undefined }
    character.professions ??= inferProfessions(character.gear)
    this.characters.set(character.id, character)
    return character
  }

  /** Characters to hand back to the browser for saving. */
  snapshot(): unknown[] {
    return [...this.characters.values()].filter((c) => !c.temporary).map(({ roomCode: _r, locked: _l, ...rest }) => rest)
  }

  list(): Character[] {
    return [...this.characters.values()].filter((c) => !c.temporary)
  }

  /** Change name and/or race (class and spec are fixed once created). */
  update(id: string, changes: { name?: string; race?: Race }): Character {
    const character = this.getEditable(id)
    if (changes.name !== undefined) character.name = changes.name
    if (changes.race !== undefined) character.race = changes.race
    return character
  }

  remove(id: string): void {
    this.getEditable(id)
    this.characters.delete(id)
  }

  create(input: { name: string; race: Race; wowClass?: WowClass; gearPreset?: GearPresetId; gear?: GearSet; professions?: ProfessionId[]; temporary?: boolean }): Character {
    if (input.wowClass === 'mage') return this.createMage(input)
    const professions = input.professions ?? []
    const character: Character = {
      professions,
      id: randomUUID(),
      name: input.name,
      race: input.race,
      class: 'warrior',
      spec: 'arms',
      gear: input.gear ?? (input.gearPreset ? gearPreset(input.gearPreset) : finishGear(this.stash.starterGear(professions), input.race, professions)),
      talents: decodeTalentString(DEFAULT_TALENT_STRING),
      glyphs: [...DEFAULT_GLYPHS],
      consumables: structuredClone(DEFAULT_CONSUMABLES),
      locked: false,
      temporary: input.temporary,
    }
    this.characters.set(character.id, character)
    return character
  }

  private createMage(input: { name: string; race: Race; gear?: GearSet; temporary?: boolean }): Character {
    const gear = input.gear ?? mageStarterGear()
    if (!input.gear) for (const spec of Object.values(gear)) if (!this.stash.owns(spec.itemId, spec.randomSuffixId)) this.stash.add(spec.itemId, spec.randomSuffixId)
    const character: Character = {
      professions: [],
      id: randomUUID(),
      name: input.name,
      race: input.race,
      class: 'mage',
      spec: 'fire',
      gear,
      talents: { ...DEFAULT_MAGE_TALENTS },
      glyphs: [...DEFAULT_MAGE_GLYPHS],
      consumables: { flask: 58086, food: 62290, potion: 58091, prepot: 58091 },
      locked: false,
      temporary: input.temporary,
    }
    this.characters.set(character.id, character)
    return character
  }

  find(id: string): Character | undefined {
    return this.characters.get(id)
  }

  get(id: string): Character {
    const character = this.find(id)
    if (!character) throw new HttpError(404, 'Character not found')
    return character
  }

  /** Equip an item (with optional gems, enchant, reforge and random suffix). */
  equip(id: string, slot: GearSlot, spec: EquippedItemSpec): Character {
    const character = this.getEditable(id)
    // a tinker or embroidery saved in the enchant field (older saves, presets) moves to its own field so both can be worn
    const saved = spec.enchantId !== undefined ? ENCHANTS_BY_ID.get(spec.enchantId) : undefined
    if (saved && isTinkerEnchant(saved)) {
      const { enchantId, ...rest } = spec
      spec = { ...rest, tinkerId: spec.tinkerId ?? enchantId }
    }
    const item = ITEMS_BY_ID.get(spec.itemId)
    if (!item) throw new HttpError(404, `Item '${spec.itemId}' not found`)
    if (!itemFitsSlot(item, slot)) throw new HttpError(400, `${item.name} cannot be equipped in slot '${slot}'`)
    if (slot === 'offHand' && character.gear.mainHand && ITEMS_BY_ID.get(character.gear.mainHand.itemId)?.slot === 'twoHand') throw new HttpError(400, 'Unequip your two-handed weapon first')
    if (!item.classes.includes(character.class)) throw new HttpError(400, `${item.name} cannot be used by a ${character.class}`)
    if (!this.stash.owns(item.id, spec.randomSuffixId)) throw new HttpError(403, `${item.name} is not in your stash`)

    if (spec.randomSuffixId !== undefined) {
      if (!item.randomSuffixIds.includes(spec.randomSuffixId) || !RANDOM_SUFFIX_STATS.has(spec.randomSuffixId)) {
        throw new HttpError(400, `${item.name} cannot roll random suffix ${spec.randomSuffixId}`)
      }
    } else if (item.randomSuffixIds.length > 0) {
      throw new HttpError(400, `${item.name} needs a random suffix (one of ${item.randomSuffixIds.join(', ')})`)
    }
    const problem = gearProblem(slot, spec, character.professions ?? [])
    if (problem) throw new HttpError(400, problem)
    const others = { ...character.gear }
    delete others[slot]
    const jcGems = (spec.gemIds ?? []).filter((g) => g && GEMS_BY_ID.get(g)?.requiredProfession === 'jewelcrafting').length
    if (jewelcraftingGemCount(others) + jcGems > JEWELCRAFTING_GEM_LIMIT) throw new HttpError(400, `You can only wear ${JEWELCRAFTING_GEM_LIMIT} jewelcrafting gems at a time`)
    if ((spec.gemIds?.length ?? 0) > item.sockets.length + 2) throw new HttpError(400, 'Too many gems for this item')
    for (const gemId of spec.gemIds ?? []) {
      if (gemId && !GEMS_BY_ID.has(gemId)) throw new HttpError(404, `Gem '${gemId}' not found`)
    }
    if (spec.enchantId !== undefined) {
      const enchant = ENCHANTS_BY_ID.get(spec.enchantId)
      if (!enchant) throw new HttpError(404, `Enchant '${spec.enchantId}' not found`)
      if (!enchant.slots.includes(item.slot)) throw new HttpError(400, `${enchant.name} cannot be applied to ${item.name}`)
    }
    if (spec.tinkerId !== undefined) {
      const tinker = ENCHANTS_BY_ID.get(spec.tinkerId)
      if (!tinker || !isTinkerEnchant(tinker)) throw new HttpError(404, `Tinker '${spec.tinkerId}' not found`)
      if (!tinker.slots.includes(item.slot)) throw new HttpError(400, `${tinker.name} cannot be applied to ${item.name}`)
    }
    if (spec.reforgeId !== undefined) {
      const reforge = REFORGES_BY_ID.get(spec.reforgeId)
      if (!reforge) throw new HttpError(404, `Reforge '${spec.reforgeId}' not found`)
      const base = equippedItemStats({ ...spec, reforgeId: undefined, gemIds: [], enchantId: undefined })
      if (!base || !base.stats[reforge.from]) throw new HttpError(400, `${item.name} has no ${reforge.from} to reforge`)
      // a reforge cannot add a stat the piece already has
      if (base.stats[reforge.to] > 0) throw new HttpError(400, `${item.name} already has ${reforge.to}, so it cannot be reforged into it`)
    }
    character.gear[slot] = spec
    return character
  }

  /** Change the character's professions; gear that needs one it no longer has is stripped. */
  setProfessions(id: string, professions: ProfessionId[]): Character {
    const character = this.getEditable(id)
    if (new Set(professions).size !== professions.length) throw new HttpError(400, 'Pick each profession once')
    if (professions.length > MAX_PROFESSIONS) throw new HttpError(400, `At most ${MAX_PROFESSIONS} professions`)
    if (!professions.every(isProfession)) throw new HttpError(400, 'Unknown profession')
    character.professions = professions
    sanitizeGear(character.gear, professions)
    return character
  }

  unequip(id: string, slot: GearSlot): Character {
    const character = this.getEditable(id)
    delete character.gear[slot]
    return character
  }

  setTalents(id: string, allocation: TalentAllocation): Character {
    const character = this.getEditable(id)
    character.talents = validateTalents(allocation, character.class)
    return character
  }

  setGlyphs(id: string, slots: (GlyphId | null)[]): Character {
    const character = this.getEditable(id)
    // the older six-socket layout is still accepted: it has no minor glyphs
    if (slots.length === 2 * GLYPH_SLOTS_PER_KIND) slots = [...slots, ...Array.from({ length: GLYPH_SLOTS_PER_KIND }, () => null)]
    if (slots.length !== GLYPH_SLOT_COUNT) throw new HttpError(400, 'Expected nine glyph sockets')
    const placed = slots.filter((g): g is GlyphId => g !== null)
    if (new Set(placed).size !== placed.length) throw new HttpError(400, 'A glyph can only be placed once')
    slots.forEach((glyph, i) => {
      if (glyph === null) return
      const kind = glyphKindOfSlot(i)
      if (!glyphInfo(glyph) || !glyphsOfClass(character.class).some((g) => g.id === glyph)) throw new HttpError(400, `Unknown glyph '${glyph}'`)
      if (glyphInfo(glyph)?.kind !== kind) throw new HttpError(400, `'${glyph}' does not fit a ${kind} socket`)
    })
    character.glyphSlots = [...slots]
    character.glyphs = placed
    return character
  }

  /** Record a boss kill where this character topped the damage meter. */
  markCleared(id: string, bossId: string): void {
    const character = this.find(id)
    if (!character || character.temporary) return
    if ((character.cleared ??= []).includes(bossId)) return
    character.cleared.push(bossId)
  }

  setConsumables(id: string, selection: ConsumableSelection): Character {
    const character = this.getEditable(id)
    const check = (cid: number | undefined, kind: ConsumableKind, label: string) => {
      if (cid === undefined) return
      const c = CONSUMABLES_BY_ID.get(cid)
      if (!c || c.kind !== kind) throw new HttpError(400, `${label} ${cid} is not a valid ${kind}`)
    }
    check(selection.flask, 'flask', 'Flask')
    check(selection.food, 'food', 'Food')
    check(selection.potion, 'potion', 'Potion')
    check(selection.prepot, 'potion', 'Pre-pull potion')
    if ((selection.elixirs?.length ?? 0) > 2) throw new HttpError(400, 'At most two elixirs')
    for (const e of selection.elixirs ?? []) check(e, 'elixir', 'Elixir')
    character.consumables = { ...selection, elixirs: selection.elixirs ? [...new Set(selection.elixirs)] : undefined }
    return character
  }

  applyPreset(id: string, preset: GearPresetId | MagePresetId): Character {
    const character = this.getEditable(id)
    const allowed: readonly string[] = character.class === 'mage' ? MAGE_PRESET_IDS : GEAR_PRESET_IDS
    if (!allowed.includes(preset)) throw new HttpError(404, `Gear preset '${preset}' not found`)
    const gear = gearPreset(preset)
    // the pre-raid set is always there for the taking: its items join the stash
    if (preset === 'starter_fire') {
      for (const spec of Object.values(gear)) if (!this.stash.owns(spec.itemId, spec.randomSuffixId)) this.stash.add(spec.itemId, spec.randomSuffixId)
    } else if (!this.presetAvailable(preset)) throw new HttpError(403, 'Your stash does not hold every item in that preset')
    character.gear = gear
    sanitizeGear(character.gear, character.professions ?? [])
    return character
  }

  /** A preset can only be loaded when the player owns all of its items. */
  presetAvailable(preset: GearPresetId | MagePresetId): boolean {
    if (preset === 'starter_fire') return true
    return Object.values(gearPreset(preset)).every((spec) => this.stash.owns(spec.itemId, spec.randomSuffixId))
  }

  mageSetup(character: Character): MageSetup {
    return computeMageSetup(character.race, character.gear, character.talents, character.glyphs, character.consumables)
  }

  /** What the fight needs to know about a character, whichever class it is. */
  combatant(character: Character, isBot: boolean, sloppiness?: Sloppiness): Combatant {
    const base = { id: character.id, name: character.name, isBot }
    return character.class === 'mage' ? { ...base, wowClass: 'mage', setup: this.mageSetup(character), sloppiness } : { ...base, setup: this.combatSetup(character) }
  }

  combatSetup(character: Character): CombatSetup {
    return computeSetup(character.race, character.gear, character.talents, character.glyphs, character.consumables)
  }

  toDto(character: Character): CharacterDto {
    const { stats, derived } = this.statsOf(character)
    const gear: Partial<Record<GearSlot, EquippedItemDto>> = {}
    for (const slot of GEAR_SLOTS) {
      const spec = character.gear[slot]
      const dto = spec ? describeEquipped(spec) : null
      if (dto) {
        const { randPropPoints: _ignored, ...item } = dto.item as typeof dto.item & { randPropPoints?: number }
        gear[slot] = { ...dto, item }
      }
    }
    // the piece holding the meta gem says whether it works; when it does not, its stats do not count
    const meta = metaStatus(character.gear)
    if (meta.gem) {
      for (const dto of Object.values(gear)) {
        if (!dto.spec.gemIds?.includes(meta.gem.id)) continue
        dto.metaActive = meta.active
        if (!meta.active) {
          const stats = { ...dto.stats }
          for (const [k, v] of Object.entries(meta.gem.stats) as [keyof Stats, number][]) stats[k] = (stats[k] ?? 0) - v
          dto.stats = stats
        }
      }
    }
    void STAT_KEYS
    return {
      id: character.id,
      name: character.name,
      race: character.race,
      class: character.class,
      spec: character.spec,
      level: 85,
      gear,
      talents: character.talents,
      talentPointsSpent: totalPoints(character.talents),
      glyphs: character.glyphs,
      glyphSlots: glyphSlotsOf(character),
      consumables: character.consumables,
      professions: character.professions ?? [],
      stats,
      derived,
      locked: character.locked,
      cleared: character.cleared ?? [],
    }
  }

  private statsOf(character: Character): { stats: CharacterDto['stats']; derived: DerivedStats } {
    if (character.class !== 'mage') {
      const setup = this.combatSetup(character)
      return { stats: setup.stats, derived: setup.derived }
    }
    const m = this.mageSetup(character)
    const hit = m.spellHitPercent
    const hasteMultiplier = (1 + m.hasteRating / RATING_PER.hastePercent / 100) * m.env.spellHasteMultiplier * (1 + 0.01 * (character.talents.netherwindPresence ?? 0))
    const mastery = 8 + m.masteryRating / RATING_PER.masteryPoint
    return {
      stats: m.stats,
      derived: {
        attackPower: 0,
        hitPercent: hit,
        expertise: 0,
        critPercent: m.spellCritPercent + (character.glyphs.includes('molten_armor' as GlyphId) ? 5 : 3),
        hastePercent: (hasteMultiplier - 1) * 100,
        masteryPoints: mastery,
        strikesOfOpportunityChance: 0,
        armor: m.stats.armor,
        spellPower: m.stats.spellPower,
        maxMana: m.maxMana,
        caps: {
          hit: { current: hit, cap: 17, ratingNeeded: Math.max(0, Math.ceil((17 - hit) * RATING_PER.spellHitPercent)) },
          expertise: { current: 0, cap: 0, ratingNeeded: 0 },
        },
      },
    }
  }

  private getEditable(id: string): Character {
    const character = this.get(id)
    if (character.locked) throw new HttpError(409, 'Character is in a running fight')
    return character
  }
}
