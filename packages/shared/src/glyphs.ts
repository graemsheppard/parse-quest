import { MAGE_GLYPHS, type MageGlyphId } from './mageGlyphs'
import { MAGE_MINOR_GLYPHS, WARRIOR_MINOR_GLYPHS } from './minorGlyphs'
/** Warrior glyphs (Cataclysm Classic). Only those marked `simulated` change anything in the fight engine; the rest are chosen but have no effect on an Arms rotation. */
export type GlyphKind = 'prime' | 'major' | 'minor'

export interface GlyphInfo {
  id: string
  itemId: number
  name: string
  kind: GlyphKind
  icon: string
  description: string
  simulated: boolean
}

export const GLYPH_SLOTS_PER_KIND = 3
export const GLYPH_KINDS = ['prime', 'major', 'minor'] as const satisfies readonly GlyphKind[]
/** Sockets in the order they are stored: three prime, three major, three minor. */
export const GLYPH_SLOT_COUNT = GLYPH_KINDS.length * GLYPH_SLOTS_PER_KIND
export const glyphSlotIndex = (kind: GlyphKind, index: number) => GLYPH_KINDS.indexOf(kind) * GLYPH_SLOTS_PER_KIND + index
export const glyphKindOfSlot = (slot: number): GlyphKind => GLYPH_KINDS[Math.floor(slot / GLYPH_SLOTS_PER_KIND)]!

export const GLYPHS = [
  { id: 'devastate', itemId: 43415, name: 'Glyph of Devastate', kind: 'prime', icon: 'inv_glyph_primewarrior', description: "", simulated: false },
  { id: 'bloodthirst', itemId: 43416, name: 'Glyph of Bloodthirst', kind: 'prime', icon: 'inv_glyph_primewarrior', description: "Increases the damage of Bloodthirst by 10%.", simulated: false },
  { id: 'mortal_strike', itemId: 43421, name: 'Glyph of Mortal Strike', kind: 'prime', icon: 'inv_glyph_primewarrior', description: "Increases the damage of your Mortal Strike ability by 10%.", simulated: true },
  { id: 'overpower', itemId: 43422, name: 'Glyph of Overpower', kind: 'prime', icon: 'inv_glyph_primewarrior', description: "Increases the damage of Overpower by 10%.", simulated: true },
  { id: 'slam', itemId: 43423, name: 'Glyph of Slam', kind: 'prime', icon: 'inv_glyph_primewarrior', description: "Increases the critical strike chance of Slam by 5%.", simulated: true },
  { id: 'revenge', itemId: 43424, name: 'Glyph of Revenge', kind: 'prime', icon: 'inv_glyph_primewarrior', description: "Increases the damage of your Revenge by 10%.", simulated: false },
  { id: 'shield_slam', itemId: 43425, name: 'Glyph of Shield Slam', kind: 'prime', icon: 'inv_glyph_primewarrior', description: "Increases the damage of your Shield Slam by 10%.", simulated: false },
  { id: 'raging_blow', itemId: 43432, name: 'Glyph of Raging Blow', kind: 'prime', icon: 'inv_glyph_primewarrior', description: "", simulated: false },
  { id: 'bladestorm', itemId: 45790, name: 'Glyph of Bladestorm', kind: 'prime', icon: 'inv_glyph_primewarrior', description: "Reduces the cooldown on Bladestorm by 15 sec.", simulated: false },
  { id: 'long_charge', itemId: 43397, name: 'Glyph of Long Charge', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "Increases the range of your Charge ability by 5 yards.", simulated: false },
  { id: 'thunder_clap', itemId: 43399, name: 'Glyph of Thunder Clap', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "Increases the radius of your Thunder Clap ability by 2 yards.", simulated: false },
  { id: 'rapid_charge', itemId: 43413, name: 'Glyph of Rapid Charge', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "Reduces the cooldown of your Charge ability by 1 sec.", simulated: false },
  { id: 'cleaving', itemId: 43414, name: 'Glyph of Cleaving', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "Increases the number of targets your Cleave hits by 1.", simulated: false },
  { id: 'piercing_howl', itemId: 43417, name: 'Glyph of Piercing Howl', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "", simulated: false },
  { id: 'heroic_throw', itemId: 43418, name: 'Glyph of Heroic Throw', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "Your Heroic Throw applies a stack of Sunder Armor.", simulated: false },
  { id: 'intervene', itemId: 43419, name: 'Glyph of Intervene', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "Increases the number of attacks you intercept for your Intervene target by 1.", simulated: false },
  { id: 'sunder_armor', itemId: 43427, name: 'Glyph of Sunder Armor', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "Your Sunder Armor ability affects a second nearby target.", simulated: false },
  { id: 'sweeping_strikes', itemId: 43428, name: 'Glyph of Sweeping Strikes', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "Reduces the rage cost of your Sweeping Strikes ability by 100%.", simulated: false },
  { id: 'resonating_power', itemId: 43430, name: 'Glyph of Resonating Power', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "Reduces the rage cost of your Thunder Clap ability by 5.", simulated: false },
  { id: 'victory_rush', itemId: 43431, name: 'Glyph of Victory Rush', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "Increases the total healing provided by your Victory Rush by 50%.", simulated: false },
  { id: 'shockwave', itemId: 45792, name: 'Glyph of Shockwave', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "Reduces the cooldown on Shockwave by 3 sec.", simulated: false },
  { id: 'spell_reflection', itemId: 45795, name: 'Glyph of Spell Reflection', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "Reduces the cooldown on Spell Reflection by 5 sec.", simulated: false },
  { id: 'shield_wall', itemId: 45797, name: 'Glyph of Shield Wall', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "Shield Wall now reduces damage taken by 60%, but its cooldown is increased by 2 min.", simulated: false },
  { id: 'colossus_smash', itemId: 63481, name: 'Glyph of Colossus Smash', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "", simulated: false },
  { id: 'intercept', itemId: 67482, name: 'Glyph of Intercept', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "Increases the duration of your Intercept stun by 1 sec.", simulated: false },
  { id: 'death_wish', itemId: 67483, name: 'Glyph of Death Wish', kind: 'major', icon: 'inv_glyph_majorwarrior', description: "Death Wish no longer increases damage taken.", simulated: false },
] as const satisfies readonly GlyphInfo[]

export type WarriorGlyphId = (typeof GLYPHS)[number]['id']
export type GlyphId = WarriorGlyphId | MageGlyphId | (typeof WARRIOR_MINOR_GLYPHS)[number]['id'] | (typeof MAGE_MINOR_GLYPHS)[number]['id']
const EVERY_GLYPH: readonly GlyphInfo[] = [...GLYPHS, ...WARRIOR_MINOR_GLYPHS, ...MAGE_GLYPHS, ...MAGE_MINOR_GLYPHS]
export const GLYPH_IDS = EVERY_GLYPH.map((g) => g.id) as [GlyphId, ...GlyphId[]]
export const glyphInfo = (id: string): GlyphInfo | undefined => EVERY_GLYPH.find((g) => g.id === id)
/** The glyphs a class can socket. */
export const glyphsOfClass = (wowClass: string): readonly GlyphInfo[] => (wowClass === 'mage' ? [...MAGE_GLYPHS, ...MAGE_MINOR_GLYPHS] : [...GLYPHS, ...WARRIOR_MINOR_GLYPHS])
