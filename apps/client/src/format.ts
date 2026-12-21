import type { CharacterDto } from '@parse-quest/shared'
import type { Stats } from '@parse-quest/shared'

const SHORT: Record<keyof Stats, string> = {
  strength: 'Str',
  agility: 'Agi',
  stamina: 'Sta',
  intellect: 'Int',
  spirit: 'Spi',
  hitRating: 'Hit',
  critRating: 'Crit',
  expertiseRating: 'Exp',
  masteryRating: 'Mastery',
  hasteRating: 'Haste',
  dodgeRating: 'Dodge',
  parryRating: 'Parry',
  resilienceRating: 'Resilience',
  spellPenetration: 'Spell Pen',
  attackPower: 'AP',
  armor: 'Armor',
  spellPower: 'SP',
}

export const statName = (key: keyof Stats) => SHORT[key] ?? key

export function statText(stats: Partial<Stats>): string {
  return (Object.entries(stats) as [keyof Stats, number][])
    .filter(([, v]) => v)
    .map(([k, v]) => `${Math.round(v)} ${statName(k)}`)
    .join(' · ')
}

export const slotLabel = (slot: string) => slot.replace(/([A-Z0-9])/g, ' $1').replace(/^./, (c) => c.toUpperCase())

export const raceLabel = (race: string) => race.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

const FULL_NAMES: Record<keyof Stats, string> = {
  strength: 'Strength',
  agility: 'Agility',
  stamina: 'Stamina',
  intellect: 'Intellect',
  spirit: 'Spirit',
  hitRating: 'Hit Rating',
  critRating: 'Critical Strike Rating',
  expertiseRating: 'Expertise Rating',
  masteryRating: 'Mastery Rating',
  hasteRating: 'Haste Rating',
  dodgeRating: 'Dodge Rating',
  parryRating: 'Parry Rating',
  resilienceRating: 'Resilience Rating',
  spellPenetration: 'Spell Penetration',
  attackPower: 'Attack Power',
  armor: 'Armor',
  spellPower: 'Spell Power',
}

export const statFullName = (key: keyof Stats) => FULL_NAMES[key] ?? key

/** Item quality colours as in the game (2 green, 3 rare blue, 4 epic purple, 5 legendary orange). */
export const QUALITY_COLORS: Record<number, string> = { 1: '#ffffff', 2: '#1eff00', 3: '#0070dd', 4: '#a335ee', 5: '#ff8000' }
export const qualityColor = (quality?: number) => QUALITY_COLORS[quality ?? 1] ?? '#ffffff'

/** Average item level of everything the character has equipped. */
export function averageItemLevel(c: CharacterDto): number {
  const items = Object.values(c.gear)
  return items.length ? Math.round(items.reduce((sum, e) => sum + e.item.itemLevel, 0) / items.length) : 0
}

/** The Arms warrior's spec icon: Mortal Strike, as in the game. */
export const ARMS_ICON = 'ability_warrior_savageblow'

/** Class and spec as the game names them. */
export function classLabel(wowClass: string): string {
  return wowClass === 'mage' ? 'Fire Mage' : 'Arms Warrior'
}
export const classColorClass = (wowClass: string) => (wowClass === 'mage' ? 'classMage' : 'classWarrior')
/** A spec icon per class: Mortal Strike for Arms, Fireball for Fire. */
export const specIcon = (wowClass: string) => (wowClass === 'mage' ? 'spell_fire_flamebolt' : ARMS_ICON)
