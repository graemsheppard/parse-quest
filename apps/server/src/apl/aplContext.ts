import { ABILITY_IDS, type AbilityId } from '@parse-quest/shared'
import type { Fight } from '../engine/fight'
import type { PlayerSim } from '../engine/playerSim'

const KNOWN_IDENTIFIERS = [
  /^(rage|time|execute|fight_remains|active_enemies|ticking|remains)$/,
  /^buff\.[a-z0-9_]+\.(up|down|react|remains|stack)$/,
  /^debuff\.colossus_smash\.(up|down|remains)$/,
  /^dot\.(rend|deep_wounds)\.(ticking|remains)$/,
  new RegExp(`^cooldown\\.(${ABILITY_IDS.join('|')})\\.(remains|up|ready)$`),
  new RegExp(`^can_cast\\.(${ABILITY_IDS.join('|')})$`),
  /^stance\.(battle|berserker)$/,
  /^set_bonus\.t1[123]_[24]pc$/,
  /^target\.health\.pct$/,
]

export function isKnownIdentifier(name: string): boolean {
  return KNOWN_IDENTIFIERS.some((pattern) => pattern.test(name))
}

function dotRemainingMs(f: Fight, p: PlayerSim, dot: string): number {
  const instance = dot === 'rend' ? p.rend : dot === 'deep_wounds' ? p.deepWounds : null
  return instance ? Math.max(0, instance.endsAt - f.now) : 0
}

function auraValue(f: Fight, p: PlayerSim, id: string, property: string): number {
  const aura = p.auras.get(id)
  switch (property) {
    case 'up':
    case 'react':
      return aura ? 1 : 0
    case 'down':
      return aura ? 0 : 1
    case 'remains':
      return aura ? Math.max(0, aura.expiresAt - f.now) / 1000 : 0
    default:
      return aura?.stacks ?? 0
  }
}

const SET_NAMES: Record<string, string> = {
  t11: 'Earthen Warplate',
  t12: 'Molten Giant Warplate',
  t13: 'Colossal Dragonplate Battlegear',
}

export function resolveIdentifier(f: Fight, p: PlayerSim, action: AbilityId, name: string): number {
  const [head, subject, property] = name.split('.')
  switch (head) {
    case 'rage':
      return p.rage
    case 'time':
      return f.now / 1000
    case 'fight_remains':
      return f.fightRemainingMs() / 1000
    case 'execute':
      return f.isExecutePhase() ? 1 : 0
    case 'active_enemies':
      return 1
    case 'ticking':
      return dotRemainingMs(f, p, action) > 0 ? 1 : 0
    case 'remains':
      return dotRemainingMs(f, p, action) / 1000
    case 'buff':
      return auraValue(f, p, subject, property)
    case 'debuff':
      return auraValue(f, p, 'colossus_smash', property)
    case 'dot':
      return property === 'ticking' ? (dotRemainingMs(f, p, subject) > 0 ? 1 : 0) : dotRemainingMs(f, p, subject) / 1000
    case 'cooldown': {
      const remaining = f.cooldownRemaining(p, subject as AbilityId) / 1000
      return property === 'remains' ? remaining : remaining === 0 ? 1 : 0
    }
    case 'can_cast':
      return f.evaluate(p, subject as AbilityId).ok ? 1 : 0
    case 'stance':
      return p.stance === subject ? 1 : 0
    case 'set_bonus': {
      const [tier, pieces] = subject.split('_')
      return (p.setup.sets.get(SET_NAMES[tier]) ?? 0) >= Number(pieces[0]) ? 1 : 0
    }
    case 'target':
      return (f.boss.hp / f.boss.maxHp) * 100
    default:
      return 0
  }
}
