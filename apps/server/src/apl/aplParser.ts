import { ABILITY_IDS, type AbilityId } from '@parse-quest/shared'
import { isKnownIdentifier } from './aplContext'
import { collectIdentifiers, parseExpression, type Expr } from './expression'

export interface AplAction {
  ability: AbilityId
  condition?: Expr
  source: string
}

export interface AplParseResult {
  actions: AplAction[]
  warnings: string[]
}

const ACTION_LINE = /^actions(\.[a-z0-9_]+)?\+?=\/?(.+)$/i

function isAbilityId(name: string): name is AbilityId {
  return (ABILITY_IDS as readonly string[]).includes(name)
}

export function parseApl(text: string): AplParseResult {
  const actions: AplAction[] = []
  const warnings: string[] = []

  text.split(/\r?\n/).forEach((rawLine, index) => {
    const line = rawLine.replace(/#.*$/, '').trim()
    const match = ACTION_LINE.exec(line)
    if (!match) return

    const where = `line ${index + 1}`
    if (match[1] && match[1].toLowerCase() !== '.default') {
      warnings.push(`${where}: action list '${match[1].slice(1)}' is not supported`)
      return
    }

    const [name, ...options] = match[2].split(',').map((part) => part.trim())
    if (name === 'auto_attack') return
    if (!isAbilityId(name)) {
      warnings.push(`${where}: unsupported action '${name}'`)
      return
    }

    const conditionSource = options.find((option) => option.startsWith('if='))?.slice(3)
    if (conditionSource === undefined) {
      actions.push({ ability: name, source: line })
      return
    }

    try {
      const condition = parseExpression(conditionSource)
      const unknown = collectIdentifiers(condition).find((identifier) => !isKnownIdentifier(identifier))
      if (unknown) {
        warnings.push(`${where}: '${name}' skipped, unsupported condition '${unknown}'`)
        return
      }
      actions.push({ ability: name, condition, source: line })
    } catch (error) {
      warnings.push(`${where}: '${name}' skipped, ${error instanceof Error ? error.message : 'invalid condition'}`)
    }
  })

  return { actions, warnings }
}
