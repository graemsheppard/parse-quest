import type { Race, Spec, WowClass } from './classes'
import type { EquippedItemDto, GearSlot } from './gear'
import type { ConsumableSelection } from './consumables'
import type { DerivedStats, Stats } from './stats'
import type { GlyphId } from './glyphs'
import type { TalentAllocation } from './talents'
import type { ProfessionId } from './professions'

export interface CharacterDto {
  id: string
  name: string
  race: Race
  class: WowClass
  spec: Spec
  level: 85
  gear: Partial<Record<GearSlot, EquippedItemDto>>
  talents: TalentAllocation
  talentPointsSpent: number
  glyphs: GlyphId[]
  /** Where each glyph sits: three prime sockets, then three major ones. */
  glyphSlots: (GlyphId | null)[]
  consumables: ConsumableSelection
  /** Up to two primary professions. */
  professions: ProfessionId[]
  /** Final stats in a raid environment (gear + race + passives + raid buffs + consumables). */
  stats: Stats
  derived: DerivedStats
  locked: boolean
  /** Bosses this character has beaten as top DPS; they open the later raids. */
  cleared: string[]
}
