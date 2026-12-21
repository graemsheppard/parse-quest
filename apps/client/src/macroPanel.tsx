import { useMemo, useState } from 'react'
import { iconUrl } from './abilityUi'
import { MAX_MACRO_LENGTH, MAX_MACROS, UNKNOWN_ICON, macroSlotId, newMacroId, resolveMacro, type Macro, type MacroEnv, type MacroTarget } from './macro'

export const DRAG_MACRO = 'application/x-rotation-spell'

interface Props {
  macros: Record<string, Macro>
  onChange: (macros: Record<string, Macro>) => void
  onDelete: (id: string) => void
  targets: Map<string, MacroTarget>
  /** Spells that can be picked as a macro's icon. */
  iconChoices: MacroTarget[]
}

const HELP = `#showtooltip
/use 13
/cast [stance:1/3] Mortal Strike; [nostance:3] Berserker Stance`

/** Icon a macro shows when idle (no stance, out of combat). */
export function macroIcon(macro: Macro, env: MacroEnv, iconChoices: Map<string, MacroTarget>): string {
  const resolved = resolveMacro(macro.body, env)
  return resolved.shown?.icon ?? (macro.icon ? iconChoices.get(macro.icon)?.icon : undefined) ?? UNKNOWN_ICON
}

/** The Macros tab of the spellbook: a list to drag onto buttons, and an editor for the selected one. */
export function MacroBook({ macros, onChange, onDelete, targets, iconChoices }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(() => Object.keys(macros)[0] ?? null)
  const list = Object.values(macros)
  const selected = selectedId ? macros[selectedId] : undefined
  const env: MacroEnv = useMemo(() => ({ targets, stance: null, inCombat: false }), [targets])
  const iconMap = useMemo(() => new Map(iconChoices.map((c) => [c.id, c])), [iconChoices])
  const problems = selected ? resolveMacro(selected.body, env).problems : []

  const update = (id: string, change: Partial<Macro>) => onChange({ ...macros, [id]: { ...macros[id], ...change } })

  const add = () => {
    if (list.length >= MAX_MACROS) return
    const id = newMacroId()
    onChange({ ...macros, [id]: { id, name: `Macro ${list.length + 1}`, body: '#showtooltip\n' } })
    setSelectedId(id)
  }

  const remove = (id: string) => {
    if (!window.confirm(`Delete the macro "${macros[id].name}"?`)) return
    onDelete(id)
    setSelectedId(list.find((m) => m.id !== id)?.id ?? null)
  }

  return (
    <div className="macroBook">
      <ul className="sbList macroList">
        {list.map((m) => (
          <li
            key={m.id}
            className={`sbEntry ${m.id === selectedId ? 'selected' : ''}`}
            draggable
            onClick={() => setSelectedId(m.id)}
            onDragStart={(e) => {
              e.dataTransfer.setData(DRAG_MACRO, macroSlotId(m.id))
              e.dataTransfer.effectAllowed = 'copy'
            }}
          >
            <img src={iconUrl(macroIcon(m, env, iconMap), 'medium')} alt="" draggable={false} />
            <div>
              <div className="sbName">{m.name || 'Unnamed'}</div>
              <div className="sbSub">{m.body.split('\n').filter((l) => l.trim() && !l.startsWith('#')).length} lines</div>
            </div>
          </li>
        ))}
      </ul>
      <button className="macroNew" onClick={add} disabled={list.length >= MAX_MACROS}>
        New macro
      </button>

      {selected && (
        <div className="macroEdit">
          <label>
            Name
            <input value={selected.name} maxLength={16} onChange={(e) => update(selected.id, { name: e.target.value })} />
          </label>
          <label>
            Icon
            <select value={selected.icon ?? ''} onChange={(e) => update(selected.id, { icon: e.target.value || undefined })}>
              <option value="">Automatic (#showtooltip)</option>
              {iconChoices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Commands
            <textarea
              value={selected.body}
              maxLength={MAX_MACRO_LENGTH}
              rows={7}
              spellCheck={false}
              placeholder={HELP}
              onChange={(e) => update(selected.id, { body: e.target.value })}
            />
          </label>
          <div className="macroCount">
            {selected.body.length}/{MAX_MACRO_LENGTH}
          </div>
          {problems.map((p, i) => (
            <p key={i} className="macroProblem">
              Line {p.line}: {p.message}
            </p>
          ))}
          <p className="macroHelp">
            <b>/cast</b> and <b>/use</b> take a spell name, a trinket name or slot <b>13</b>/<b>14</b>. Conditions go in brackets, e.g. <b>[stance:1]</b>,{' '}
            <b>[nostance:3]</b>, <b>[stance:1/3]</b>, <b>[combat]</b>; separate options with <b>;</b>. <b>#showtooltip</b> sets the button's icon and cooldown. Drag the macro onto a button.
          </p>
          <button className="danger" onClick={() => remove(selected.id)}>
            Delete macro
          </button>
        </div>
      )}
    </div>
  )
}
