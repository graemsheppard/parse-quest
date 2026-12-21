import type { CharacterDto, SpellInfo } from '@parse-quest/shared'

/** A saved macro. `icon` is a spell id used when the macro has no #showtooltip line. */
export interface Macro {
  id: string
  name: string
  body: string
  icon?: string
}

/** Action-bar slots hold a spell id, or this prefix followed by a macro id. */
export const MACRO_PREFIX = 'macro:'
export const MAX_MACRO_LENGTH = 255
export const MAX_MACROS = 36
export const UNKNOWN_ICON = 'inv_misc_questionmark'

export const isMacroSlot = (slot: string | null | undefined): slot is string => !!slot && slot.startsWith(MACRO_PREFIX)
export const macroSlotId = (macroId: string) => `${MACRO_PREFIX}${macroId}`
export const newMacroId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

export type StanceName = 'battle' | 'defensive' | 'berserker'
const STANCE_NUMBERS: Record<string, StanceName | null> = { '0': null, '1': 'battle', '2': 'defensive', '3': 'berserker', battle: 'battle', defensive: 'defensive', berserker: 'berserker' }

/** Something a macro line can name: a spell, or an equipped on-use trinket. `id` is what the server is sent. */
export interface MacroTarget {
  id: string
  name: string
  icon: string
}

export interface MacroEnv {
  /** Lowercase name, ability id or inventory slot number -> target. */
  targets: Map<string, MacroTarget>
  stance: StanceName | null
  inCombat: boolean
}

/** The spellbook plus one entry per trinket slot, named after the trinket worn there, so an on-use trinket can go straight on a bar. */
export function withTrinkets(spells: SpellInfo[], character: CharacterDto): SpellInfo[] {
  // trinket effects are only simulated for warriors so far
  if (character.class === 'mage') return spells.filter((s) => s.id !== 'trinket1' && s.id !== 'trinket2')
  const trinkets = ([['trinket1', 'Trinket 1', 13], ['trinket2', 'Trinket 2', 14]] as const).map(([slot, label, number]): SpellInfo => {
    const item = character.gear[slot]?.item
    const use = item?.effect?.onUse
    return {
      id: slot,
      name: item?.name ?? label,
      icon: item?.icon ?? UNKNOWN_ICON,
      section: 'items',
      cast: 'Instant',
      cooldown: use ? `${Math.round(use.cooldownMs / 1000)} sec` : undefined,
      description: use
        ? `Uses the on-use effect of the trinket in slot ${number}. It shares a 20 second cooldown with your other on-use trinket.`
        : `Uses the trinket in slot ${number}. The one worn there has no on-use effect.`,
    }
  })
  return [...spells.filter((s) => s.id !== 'trinket1' && s.id !== 'trinket2'), ...trinkets]
}

/** Names a macro may use: every spell in the book, plus the trinkets on the character (by name, or slot 13/14). */
export function macroTargets(spells: SpellInfo[], character: CharacterDto): Map<string, MacroTarget> {
  const map = new Map<string, MacroTarget>()
  for (const s of spells) {
    const target = { id: s.id, name: s.name, icon: s.icon }
    map.set(s.name.toLowerCase(), target)
    map.set(s.id.toLowerCase(), target)
  }
  ;([['trinket1', '13'], ['trinket2', '14']] as const).forEach(([slot, number]) => {
    const item = character.gear[slot]?.item
    const target = { id: slot, name: item?.name ?? (slot === 'trinket1' ? 'Trinket 1' : 'Trinket 2'), icon: item?.icon ?? UNKNOWN_ICON }
    map.set(number, target)
    if (item) map.set(item.name.toLowerCase(), target)
  })
  return map
}

type Condition = (env: MacroEnv) => boolean

interface Clause {
  /** Alternatives ([a][b] means a OR b); each is a list that must all hold. Empty = always. */
  groups: Condition[][]
  name: string
}

export interface MacroLine {
  /** 1-based line number in the body. */
  n: number
  text: string
  kind: 'cast' | 'use' | 'showtooltip' | 'comment' | 'ignored'
  clauses: Clause[]
  error?: string
}

const COMMANDS: Record<string, 'cast' | 'use'> = { '/cast': 'cast', '/use': 'use', '/spell': 'cast' }
/** Accepted and ignored (there is one target, and the fight is always against it). */
const ALWAYS_TRUE = new Set(['harm', 'exists', 'nodead', 'help', 'noharm', 'nohelp'])
/** Commands that do nothing here but are common in macros, so they aren't errors. */
const NO_OPS = new Set(['/startattack', '/stopattack', '/petattack', '/targetenemy', '/target', '/assist', '/cleartarget', '/script', '/run', '/in', '/console', '/p'])

function parseCondition(raw: string): Condition | string {
  const token = raw.trim().toLowerCase()
  if (!token) return () => true
  if (token.startsWith('@') || token.startsWith('target=')) return () => true
  const [key, value] = token.split(':', 2) as [string, string | undefined]
  if (ALWAYS_TRUE.has(key)) return () => true
  if (key === 'combat') return (env) => env.inCombat
  if (key === 'nocombat') return (env) => !env.inCombat
  if (key === 'stance' || key === 'form' || key === 'nostance' || key === 'noform') {
    const negate = key.startsWith('no')
    if (value === undefined || value === '') return (env) => (env.stance !== null) !== negate
    const wanted: (StanceName | null)[] = []
    for (const v of value.split('/')) {
      if (!(v in STANCE_NUMBERS)) return `Unknown stance "${v}" (use 1 Battle, 2 Defensive, 3 Berserker, or the name)`
      wanted.push(STANCE_NUMBERS[v])
    }
    return (env) => wanted.includes(env.stance) !== negate
  }
  return `Unknown condition "${raw.trim()}"`
}

function parseClauses(text: string): { clauses: Clause[]; error?: string } {
  const clauses: Clause[] = []
  let error: string | undefined
  for (const part of text.split(';')) {
    let rest = part.trim()
    if (!rest) continue
    const groups: Condition[][] = []
    for (let m = rest.match(/^\[([^\]]*)\]\s*/); m; m = rest.match(/^\[([^\]]*)\]\s*/)) {
      rest = rest.slice(m[0].length)
      const conds: Condition[] = []
      for (const c of m[1].split(',')) {
        const parsed = parseCondition(c)
        if (typeof parsed === 'string') error ??= parsed
        else conds.push(parsed)
      }
      groups.push(conds)
    }
    const name = rest.replace(/^!/, '').replace(/\(.*?\)\s*$/, '').trim()
    clauses.push({ groups, name })
  }
  return { clauses, error }
}

/** Parse every line; problems are reported on the line, never thrown. */
export function parseMacro(body: string): MacroLine[] {
  return body.split(/\r?\n/).map((text, i): MacroLine => {
    const n = i + 1
    const trimmed = text.trim()
    if (!trimmed) return { n, text, kind: 'ignored', clauses: [] }
    if (trimmed.startsWith('--') || (trimmed.startsWith('#') && !/^#show(tooltip)?\b/i.test(trimmed))) return { n, text, kind: 'comment', clauses: [] }
    const show = trimmed.match(/^#show(?:tooltip)?\b\s*(.*)$/i)
    if (show) return { n, text, kind: 'showtooltip', ...parseClauses(show[1]) }
    const [word, ...restWords] = trimmed.split(/\s+/)
    const command = word.toLowerCase()
    if (command in COMMANDS) return { n, text, kind: COMMANDS[command], ...parseClauses(restWords.join(' ')) }
    if (NO_OPS.has(command)) return { n, text, kind: 'ignored', clauses: [] }
    return { n, text, kind: 'ignored', clauses: [], error: `Unknown command "${word}"` }
  })
}

export interface MacroProblem {
  line: number
  message: string
}

export interface ResolvedMacro {
  problems: MacroProblem[]
  /** What the macro would do right now, in order. */
  actions: MacroTarget[]
  /** What #showtooltip displays, if the macro has one. */
  shown: MacroTarget | null
  hasShowTooltip: boolean
}

const firstTrue = (line: MacroLine, env: MacroEnv): Clause | undefined =>
  line.clauses.find((c) => c.groups.length === 0 || c.groups.some((g) => g.every((cond) => cond(env))))

/** Work out what a macro does under the given conditions (stance, combat). */
export function resolveMacro(body: string, env: MacroEnv): ResolvedMacro {
  const lines = parseMacro(body)
  const problems: MacroProblem[] = []
  const actions: MacroTarget[] = []
  let shown: MacroTarget | null = null
  let hasShowTooltip = false
  let firstAction: MacroTarget | null = null

  const lookup = (name: string) => env.targets.get(name.toLowerCase())

  for (const line of lines) {
    if (line.error) problems.push({ line: line.n, message: line.error })
    if (line.kind === 'cast' || line.kind === 'use' || line.kind === 'showtooltip') {
      if (line.kind !== 'showtooltip' && line.clauses.length === 0) problems.push({ line: line.n, message: `${line.text.trim().split(/\s+/)[0]} needs a spell or item name` })
      for (const c of line.clauses) {
        if (c.name && !lookup(c.name)) problems.push({ line: line.n, message: `Unknown ${line.kind === 'use' ? 'item or spell' : 'spell'} "${c.name}"` })
      }
    }
    if (line.kind === 'showtooltip') {
      hasShowTooltip = true
      if (line.clauses.length > 0) {
        const clause = firstTrue(line, env)
        const target = clause?.name ? lookup(clause.name) : undefined
        if (target) shown = target
      }
    }
    if (line.kind === 'cast' || line.kind === 'use') {
      const first = line.clauses.find((c) => c.name && lookup(c.name))
      if (first && !firstAction) firstAction = lookup(first.name) ?? null
      const clause = firstTrue(line, env)
      const target = clause?.name ? lookup(clause.name) : undefined
      if (target) actions.push(target)
    }
  }
  // a bare #showtooltip follows the macro's own action; if none applies right now, its first spell
  const bare = lines.some((l) => l.kind === 'showtooltip' && l.clauses.length === 0)
  if (bare && !shown) shown = actions.find((a) => !isOffGcdItem(a)) ?? actions[0] ?? firstAction
  if (!shown && hasShowTooltip) {
    // [conditions] that don't hold right now: show the first spell it could be
    const named = lines.find((l) => l.kind === 'showtooltip' && l.clauses.length > 0)
    const target = named?.clauses.map((c) => lookup(c.name)).find(Boolean)
    if (target) shown = target
  }
  return { problems, actions, shown, hasShowTooltip }
}

const isOffGcdItem = (t: MacroTarget) => t.id === 'trinket1' || t.id === 'trinket2'

/** The ability ids to send for a press: everything up to and including the first spell on the global cooldown. */
export function macroCasts(actions: MacroTarget[], onGcd: (id: string) => boolean): string[] {
  const out: string[] = []
  for (const a of actions) {
    out.push(a.id)
    if (onGcd(a.id)) break
  }
  return out
}

/** The spells a character has learned: the ones a talent teaches stay hidden until it has a point. */
export function knownSpells(list: SpellInfo[], character: { talents: Record<string, number> }): SpellInfo[] {
  return list.filter((s) => !s.talent || (character.talents[s.talent] ?? 0) > 0)
}
