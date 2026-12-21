import { RACES, type ClassInfo, type WowClass } from '@parse-quest/shared'

export const CLASSES: Record<WowClass, ClassInfo> = {
  warrior: {
    id: 'warrior',
    name: 'Warrior',
    specs: [{ id: 'arms', name: 'Arms' }],
    armorProficiency: ['cloth', 'leather', 'mail', 'plate'],
    weaponProficiency: [
      'sword',
      'axe',
      'mace',
      'polearm',
      'staff',
      'dagger',
      'fist',
      'bow',
      'gun',
      'crossbow',
      'thrown',
    ],
    races: RACES,
    playable: true,
  },
  mage: {
    id: 'mage',
    name: 'Mage',
    specs: [{ id: 'fire', name: 'Fire' }],
    armorProficiency: ['cloth'],
    weaponProficiency: ['dagger', 'sword', 'staff'],
    races: RACES.filter((r) => r !== 'orc' && r !== 'tauren'),
    playable: true,
  },
}

export function isWowClass(value: string): value is WowClass {
  return value in CLASSES
}
