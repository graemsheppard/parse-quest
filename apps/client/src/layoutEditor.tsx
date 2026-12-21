import { useEffect, useMemo, useRef, useState } from 'react'
import { specIcon } from './format'
import type { CharacterDto, SpellInfo } from '@parse-quest/shared'
import { api } from './api'
import { MacroTooltip, SpellTooltip, iconUrl } from './abilityUi'
import { MACRO_PREFIX, isMacroSlot, knownSpells, macroTargets, resolveMacro, withTrinkets, type Macro, type MacroEnv, type MacroTarget } from './macro'
import { macroIcon } from './macroPanel'
import { DRAG_SPELL, Spellbook } from './spellbook'
import { DpsMeterRows } from './dpsMeter'
import { InfoNote } from './infoNote'
import { StanceBar } from './stanceBar'
import { UnitFrame, type Aura } from './unitFrame'
import { AURA_ICONS } from './auraIcons'
import {
  BAR_HANDLE_CQW,
  DEFAULT_BAR_SCALE,
  DEFAULT_TEMPLATE_ID,
  FRAME_CQW,
  CANVAS_HEIGHT_CQW,
  METER_CQW,
  METER_LIMITS,
  MAX_BUTTONS,
  MAX_ROWS,
  MAX_SCALE,
  MIN_SCALE,
  barCols,
  gapCqw,
  slotCqw,
  barHeightCqw,
  barWidthCqw,
  clampPosition,
  defaultLayout,
  keyCombo,
  copyLayout,
  loadCharacterBars,
  loadTemplates,
  type CharacterBars,
  saveCharacterBars,
  stanceShape,
  newTemplateId,
  resizeBar,
  saveTemplates,
  type ActionBarLayout,
  type UiLayout,
} from './uiLayout'

type Selection = { kind: 'bar'; id: string } | { kind: 'meter' } | { kind: 'stance' } | { kind: 'player' } | { kind: 'target' } | null

/** Capture target id for the stance bar's keybinds. */
const STANCE_BAR = '__stance'

const DRAG_SLOT = 'application/x-rotation-slot'

interface Props {
  onClose: () => void
  /** Set to edit one character's own layout and spells instead of the shared templates. */
  character?: CharacterDto
}

/** Grey background with minor grid lines every `size` px and a stronger line every 5th cell. */
export function gridStyle(size: number): React.CSSProperties {
  const vignette = 'radial-gradient(ellipse at 50% 40%, #44484f 0%, #2b2d32 100%)'
  if (!size) return { backgroundImage: vignette }
  const minor = 'rgba(255,255,255,0.045)'
  const major = 'rgba(255,255,255,0.1)'
  return {
    backgroundImage: [
      `linear-gradient(to right, ${major} 1px, transparent 1px)`,
      `linear-gradient(to bottom, ${major} 1px, transparent 1px)`,
      `linear-gradient(to right, ${minor} 1px, transparent 1px)`,
      `linear-gradient(to bottom, ${minor} 1px, transparent 1px)`,
      vignette,
    ].join(', '),
    backgroundSize: `${size * 5}px ${size * 5}px, ${size * 5}px ${size * 5}px, ${size}px ${size}px, ${size}px ${size}px, 100% 100%`,
  }
}

/** Edits the layout templates, or (with `character`) that character's own copy of a layout plus the spells on its buttons. */
/** Small line icons for the toolbar buttons. */
const ICONS = {
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
  eyeOff: 'M3 3l18 18M10.6 6.1A10 10 0 0112 6c6.4 0 10 6 10 6a17 17 0 01-3.2 3.9M6.5 7.6A17 17 0 002 12s3.6 7 10 7a10 10 0 004.2-.9M9.9 9.9a3 3 0 004.2 4.2',
  plus: 'M12 5v14M5 12h14',
  reset: 'M4 12a8 8 0 0114-5.3M20 12a8 8 0 01-14 5.3M18 3v4h-4M6 21v-4h4',
  x: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  down: 'M12 4v12M6.5 11L12 16.5 17.5 11M5 20h14',
  copy: 'M9 9h11v11H9zM5 15V5h10',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
} as const
const Ico = ({ name }: { name: keyof typeof ICONS }) => (
  <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
)

export function LayoutEditor({ onClose, character }: Props) {
  const [templates, setTemplates] = useState<UiLayout[]>(loadTemplates)
  const [activeId, setActiveId] = useState<string>(() => templates[0].id)
  const [saved] = useState(() => (character ? loadCharacterBars(character.id, character.class) : null))
  const [own, setOwn] = useState<UiLayout | null>(saved?.layout ?? null)
  const [slots, setSlots] = useState<CharacterBars['slots']>(saved?.slots ?? {})
  const [importId, setImportId] = useState<string>(() => templates[0].id)
  const [macros, setMacros] = useState<CharacterBars['macros']>(saved?.macros ?? {})
  const [hover, setHover] = useState<{ spell?: SpellInfo; macro?: Macro; key: string; x: number; y: number } | null>(null)
  const layout = own ?? templates.find((t) => t.id === activeId) ?? templates[0]
  /** The built-in default template can be looked at and copied, but not changed. */
  const locked = !own && layout.id === DEFAULT_TEMPLATE_ID
  const setLayout = (next: UiLayout | ((l: UiLayout) => UiLayout)) => {
    if (locked) return
    if (own) setOwn((o) => (typeof next === 'function' ? next(o ?? own) : next))
    else setTemplates((all) => all.map((t) => (t.id === layout.id ? (typeof next === 'function' ? next(t) : next) : t)))
  }
  const [selection, setSelection] = useState<Selection>(null)
  const [capturing, setCapturing] = useState<{ barId: string; index: number } | null>(null)
  const [gridSize, setGridSize] = useState<number>(() => Number(localStorage.getItem('parseQuest.gridSize') ?? 40))
  const [panelOpen, setPanelOpen] = useState(true)
  const [heightCqw, setHeightCqw] = useState(CANVAS_HEIGHT_CQW)
  const canvasRef = useRef<HTMLDivElement>(null)

  // the canvas fills the window, so its height in cqw (width = 100) depends on the window's aspect ratio
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const observer = new ResizeObserver(() => setHeightCqw((canvas.clientHeight / canvas.clientWidth) * 100))
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    localStorage.setItem('parseQuest.gridSize', String(gridSize))
  }, [gridSize])

  const [spells, setSpells] = useState<SpellInfo[]>([])
  const spellById = useMemo(() => new Map(spells.map((s) => [s.id, s])), [spells])
  useEffect(() => {
    api.spellbook(character?.class ?? 'warrior', character?.race ?? 'orc').then((list) => setSpells(character ? withTrinkets(knownSpells(list, character), character) : list)).catch(() => undefined)
  }, [character?.class, character?.race, character?.gear.trinket1?.item?.id, character?.gear.trinket2?.item?.id])

  const macroEnv: MacroEnv | null = useMemo(() => (character ? { targets: macroTargets(spells, character), stance: null, inCombat: false } : null), [spells, character])
  const iconChoices: MacroTarget[] = useMemo(() => spells.map((s) => ({ id: s.id, name: s.name, icon: s.icon })), [spells])
  const iconMap = useMemo(() => new Map(iconChoices.map((c) => [c.id, c])), [iconChoices])
  /** What a button holds: a spell, or a macro shown with the icon it has right now. */
  const slotView = (value: string | null | undefined): { name: string; icon: string; spell?: SpellInfo; macro?: Macro } | null => {
    if (!value || !character) return null
    if (isMacroSlot(value)) {
      const macro = macros[value.slice(MACRO_PREFIX.length)]
      if (!macro || !macroEnv) return null
      // a macro with #showtooltip shows the tooltip of the spell it points at
      const shown = resolveMacro(macro.body, macroEnv)
      return { name: macro.name, icon: macroIcon(macro, macroEnv, iconMap), macro, spell: shown.hasShowTooltip && shown.shown ? spellById.get(shown.shown.id) : undefined }
    }
    const spell = spellById.get(value)
    return spell ? { name: spell.name, icon: spell.icon, spell } : null
  }

  const selectedBar = selection?.kind === 'bar' ? layout.bars.find((b) => b.id === selection.id) : undefined

  const updateBar = (id: string, change: (bar: ActionBarLayout) => ActionBarLayout) =>
    setLayout((l) => ({ ...l, bars: l.bars.map((b) => (b.id === id ? change(b) : b)) }))

  /** Keybinds used more than once across all bars. */
  const duplicates = useMemo(() => {
    const counts = new Map<string, number>()
    for (const k of [...layout.bars.flatMap((b) => b.keybinds), ...layout.stanceBar.keybinds]) if (k) counts.set(k, (counts.get(k) ?? 0) + 1)
    return new Set([...counts].filter(([, n]) => n > 1).map(([k]) => k))
  }, [layout])

  // key capture: next key press becomes the bind; Escape cancels, Backspace/Delete clears
  useEffect(() => {
    if (!capturing) return
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') return setCapturing(null)
      const combo = e.key === 'Backspace' || e.key === 'Delete' ? '' : keyCombo(e)
      if (combo === null) return
      if (capturing.barId === STANCE_BAR) {
        setLayout((l) => ({ ...l, stanceBar: { ...l.stanceBar, keybinds: l.stanceBar.keybinds.map((k, i) => (i === capturing.index ? combo : k)) } }))
      } else {
        updateBar(capturing.barId, (bar) => ({ ...bar, keybinds: bar.keybinds.map((k, i) => (i === capturing.index ? combo : k)) }))
      }
      setCapturing(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [capturing])

  /** Drag an element around the canvas; positions are percentages of the canvas size. */
  const startDrag = (e: React.PointerEvent, start: { x: number; y: number }, size: { w: number; h: number; top?: number }, apply: (x: number, y: number) => void) => {
    const canvas = canvasRef.current
    if (!canvas) return
    e.preventDefault()
    const rect = canvas.getBoundingClientRect()
    const originX = e.clientX
    const originY = e.clientY
    const move = (ev: PointerEvent) => {
      const { x, y } = clampPosition(
        start.x + ((ev.clientX - originX) / rect.width) * 100,
        start.y + ((ev.clientY - originY) / rect.height) * 100,
        size.w,
        size.h,
        size.top,
        heightCqw,
      )
      apply(x, y)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const addBar = () => {
    const id = `bar${Date.now().toString(36)}`
    const bar: ActionBarLayout = {
      id,
      name: `Action Bar ${layout.bars.length + 1}`,
      ...clampPosition(40, 30, barWidthCqw({ buttons: 12, rows: 2, scale: DEFAULT_BAR_SCALE }), barHeightCqw({ buttons: 12, rows: 2, scale: DEFAULT_BAR_SCALE }), BAR_HANDLE_CQW, heightCqw),
      buttons: 12,
      rows: 2,
      scale: DEFAULT_BAR_SCALE,
      keybinds: Array(12).fill(''),
    }
    setLayout({ ...layout, bars: [...layout.bars, bar] })
    setSelection({ kind: 'bar', id })
  }

  const removeBar = (id: string) => {
    setLayout({ ...layout, bars: layout.bars.filter((b) => b.id !== id) })
    setSelection(null)
  }

  const switchTemplate = (id: string) => {
    setActiveId(id)
    setSelection(null)
    setCapturing(null)
  }

  const addTemplate = (copy: boolean) => {
    const id = newTemplateId()
    const fresh: UiLayout = copy
      ? { ...structuredClone(layout), id, name: `${layout.name} copy`.slice(0, 24) }
      : { ...defaultLayout(`Template ${templates.length + 1}`, id), bars: [] }
    setTemplates((all) => [...all, fresh])
    switchTemplate(id)
  }

  const removeTemplate = () => {
    if (locked || templates.length < 2 || !window.confirm(`Delete the template "${layout.name}"?`)) return
    const rest = templates.filter((t) => t.id !== layout.id)
    setTemplates(rest)
    switchTemplate(rest[0].id)
  }

  const slotsIn = (all: CharacterBars['slots'], barId: string, buttons: number) => Array.from({ length: buttons }, (_, i) => all[barId]?.[i] ?? null)
  // reads from `all` so a move (clear source, fill target) builds on both changes
  const setSlot = (all: CharacterBars['slots'], barId: string, buttons: number, index: number, value: string | null): CharacterBars['slots'] => ({
    ...all,
    [barId]: slotsIn(all, barId, buttons).map((s, i) => (i === index ? value : s)),
  })

  const importTemplate = () => {
    const template = templates.find((t) => t.id === importId)
    if (!template || !window.confirm(`Replace this layout with the "${template.name}" template? Your spells stay on their buttons.`)) return
    setOwn(copyLayout(template))
    setSelection(null)
    setCapturing(null)
  }

  const save = () => {
    if (character && own) {
      const kept = Object.fromEntries(own.bars.map((b) => [b.id, slotsIn(slots, b.id, b.buttons)]))
      saveCharacterBars(character.id, { layout: own, slots: kept, macros })
    } else {
      saveTemplates(templates)
    }
    onClose()
  }

  return (
    <div className={`layoutEditor ${locked ? 'locked' : ''}`}>
      <div className="layoutToolbar">
        <h2>{character ? 'Action bars' : 'Layout templates'}</h2>
        {character && <span className="toolbarName">{character.name}</span>}
        <label className="gridPicker">
          Grid
          <select value={gridSize} onChange={(e) => setGridSize(Number(e.target.value))}>
            <option value={0}>Off</option>
            {[10, 20, 30, 40, 60, 80, 100].map((n) => (
              <option key={n} value={n}>
                {n} px
              </option>
            ))}
          </select>
        </label>
        {character && (
          <div className="importPicker">
            <label>
              Import template
              <select value={importId} onChange={(e) => setImportId(e.target.value)}>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={importTemplate}><Ico name="down" />Import</button>
          </div>
        )}
        <div className="actions">
          <button onClick={() => setPanelOpen((o) => !o)}><Ico name={panelOpen ? 'eyeOff' : 'eye'} />{panelOpen ? 'Hide panel' : 'Show panel'}</button>
          <button onClick={addBar} disabled={locked}><Ico name="plus" />Add action bar</button>
          {!character && (
          <button
            disabled={locked}
            onClick={() => {
              if (window.confirm(`Reset "${layout.name}" to the default layout?`)) {
                setLayout((l) => ({ ...defaultLayout(l.name, l.id) }))
                setSelection(null)
              }
            }}
          >
            <Ico name="reset" />Reset to default
          </button>
          )}
          <button onClick={onClose}><Ico name="x" />Cancel</button>
          <button className="primary" onClick={save}>
            <Ico name="check" />{character ? 'Save' : 'Save templates'}
          </button>
        </div>
      </div>

      <div className="layoutBody">
        {capturing && (
          <div className="captureBanner">
            Press a key to bind it to this button <span>Backspace clears</span> <span>Esc cancels</span>
          </div>
        )}
        <div className="layoutTip">{character
            ? 'Move, resize and rebind anything, just like in a template, and drag spells from the spellbook onto buttons. Right-click a button, or drag a spell off the bar, to clear it.'
            : 'Drag a bar by its title (or the DPS meter) to move it. Templates hold the layout and keybinds; each character imports one and then puts their own spells on it.'}</div>
        <div className="canvas" ref={canvasRef} style={gridStyle(gridSize)} onPointerDown={() => { setSelection(null); setCapturing(null) }}>
          {layout.bars.map((bar) => {
            const isSelected = selection?.kind === 'bar' && selection.id === bar.id
            return (
              <div
                key={bar.id}
                className={`bar ${isSelected ? 'selected' : ''}`}
                style={{
                  left: `${bar.x}%`,
                  top: `${bar.y}%`,
                  width: `${barWidthCqw(bar)}cqw`,
                  height: `${barHeightCqw(bar)}cqw`,
                  gridTemplateColumns: `repeat(${barCols(bar)}, 1fr)`,
                  gap: `${gapCqw(bar)}cqw`,
                  ...({ '--slot': `${slotCqw(bar)}cqw` } as React.CSSProperties),
                }}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  setSelection({ kind: 'bar', id: bar.id })
                }}
              >
                <div
                  className="barHandle"
                  style={{ top: `-${BAR_HANDLE_CQW}cqw`, height: `${BAR_HANDLE_CQW - 0.2}cqw` }}
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    setSelection({ kind: 'bar', id: bar.id })
                    startDrag(e, bar, { w: barWidthCqw(bar), h: barHeightCqw(bar), top: BAR_HANDLE_CQW }, (x, y) => updateBar(bar.id, (b) => ({ ...b, x, y })))
                  }}
                >
                  {bar.name}
                </div>
                {bar.keybinds.map((key, i) => {
                  const current = slotsIn(slots, bar.id, bar.buttons)
                  const view = slotView(current[i])
                  return (
                    <div
                      key={i}
                      className={`barSlot clickable ${key && duplicates.has(key) ? 'conflict' : ''} ${capturing?.barId === bar.id && capturing.index === i ? 'capturing' : ''}`}
                      style={{ height: `${slotCqw(bar)}cqw` }}
                      draggable={!!view}
                      onClick={() => {
                        setSelection({ kind: 'bar', id: bar.id })
                        !locked && setCapturing({ barId: bar.id, index: i })
                      }}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(DRAG_SPELL, current[i]!)
                        e.dataTransfer.setData(DRAG_SLOT, `${bar.id}:${i}`)
                        e.dataTransfer.effectAllowed = 'move'
                        setHover(null)
                      }}
                      onDragEnd={(e) => {
                        // dropped on nothing: take the spell off the bar, like in game
                        if (e.dataTransfer.dropEffect === 'none') setSlots((all) => setSlot(all, bar.id, bar.buttons, i, null))
                      }}
                      onDragOver={(e) => {
                        if (character && e.dataTransfer.types.includes(DRAG_SPELL)) e.preventDefault()
                      }}
                      onDrop={(e) => {
                        e.preventDefault()
                        const id = e.dataTransfer.getData(DRAG_SPELL)
                        if (!character || !id) return
                        let next = slots
                        const from = e.dataTransfer.getData(DRAG_SLOT)
                        if (from) {
                          const [fromBar, fromIndex] = from.split(':')
                          const source = layout.bars.find((b) => b.id === fromBar)
                          // moving a spell swaps it with whatever was in the target button
                          if (source) next = setSlot(next, source.id, source.buttons, Number(fromIndex), current[i])
                        }
                        setSlots(setSlot(next, bar.id, bar.buttons, i, id))
                      }}
                      onContextMenu={(e) => {
                        if (!character) return
                        e.preventDefault()
                        setSlots((all) => setSlot(all, bar.id, bar.buttons, i, null))
                      }}
                      onMouseEnter={(e) => {
                        if (!view) return
                        const r = e.currentTarget.getBoundingClientRect()
                        setHover({ spell: view.spell, macro: view.macro, key, x: r.right + 8, y: r.top })
                      }}
                      onMouseLeave={() => setHover(null)}
                    >
                      {view && <img className="slotIcon" src={iconUrl(view.icon, 'medium')} alt={view.name} draggable={false} />}
                      {view?.macro && <span className="slotMacroName">{view.macro.name}</span>}
                      <span className="slotKey">{capturing?.barId === bar.id && capturing.index === i ? '…' : key.replace('Shift+', '⇧')}</span>
                    </div>
                  )
                })}
              </div>
            )
          })}

          {character?.class !== 'mage' && <StanceBar
            stance={layout.stanceBar}
            spells={spellById}
            selected={selection?.kind === 'stance'}
            duplicates={duplicates}
            capturingIndex={capturing?.barId === STANCE_BAR ? capturing.index : null}
            onSlotClick={(i) => {
              setSelection({ kind: 'stance' })
              !locked && setCapturing({ barId: STANCE_BAR, index: i })
            }}
            onHover={(spell, key, el) => {
              if (!spell) return setHover(null)
              const r = el.getBoundingClientRect()
              setHover({ spell, key, x: r.right + 8, y: r.top })
            }}
            onPointerDown={(e) => {
              e.stopPropagation()
              setSelection({ kind: 'stance' })
            }}
            onHandlePointerDown={(e) => {
              e.stopPropagation()
              setSelection({ kind: 'stance' })
              const shape = stanceShape(layout.stanceBar)
              startDrag(e, layout.stanceBar, { w: barWidthCqw(shape), h: barHeightCqw(shape), top: BAR_HANDLE_CQW }, (x, y) => setLayout((l) => ({ ...l, stanceBar: { ...l.stanceBar, x, y } })))
            }}
          />}

          {(['player', 'target'] as const).map((kind) => {
            const frame = kind === 'player' ? layout.playerFrame : layout.targetFrame
            const key = kind === 'player' ? 'playerFrame' : 'targetFrame'
            const sample: Aura[] =
              kind === 'player'
                ? [
                    { id: 'taste_for_blood', icon: AURA_ICONS.taste_for_blood, text: '7.0' },
                    { id: 'slaughter', icon: AURA_ICONS.slaughter, stacks: 2, text: '12' },
                    { id: 'wrecking_crew', icon: AURA_ICONS.wrecking_crew, text: '9.5' },
                  ]
                : [
                    { id: 'colossus_smash', icon: AURA_ICONS.colossus_smash, text: '4.2', debuff: true },
                    { id: 'rend', icon: AURA_ICONS.rend, text: '11', debuff: true },
                    { id: 'deep_wounds', icon: AURA_ICONS.deep_wounds, text: '9.0', debuff: true },
                  ]
            return (
              <UnitFrame
                key={kind}
                kind={kind}
                frame={frame}
                name={kind === 'player' ? character?.name ?? 'Your character' : 'Ragnaros'}
                level={kind === 'player' ? String(character?.level ?? 85) : '??'}
                portrait={kind === 'player' ? specIcon(character?.class ?? 'warrior') : 'boss'}
                health={kind === 'player' ? { fraction: 1 } : { fraction: 0.86, text: ['8.60M', '86%'] }}
                power={kind === 'player' ? { fraction: 0.4, text: '40' } : undefined}
                cast={kind === 'player' ? { icon: spellById.get('slam')?.icon ?? 'inv_misc_questionmark', name: 'Slam', progress: 0.6, timeLeft: '0.6' } : undefined}
                auras={sample}
                selected={selection?.kind === kind}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  setSelection({ kind })
                  startDrag(e, frame, { w: FRAME_CQW.width * frame.scale, h: FRAME_CQW.height * frame.scale }, (x, y) => setLayout((l) => ({ ...l, [key]: { ...l[key], x, y } })))
                }}
              />
            )
          })}

          <div
            className={`meter ${selection?.kind === 'meter' ? 'selected' : ''}`}
            style={{ left: `${layout.dpsMeter.x}%`, top: `${layout.dpsMeter.y}%`, width: `${layout.dpsMeter.width}cqw`, height: `${layout.dpsMeter.height}cqw` }}
            onPointerDown={(e) => {
              e.stopPropagation()
              setSelection({ kind: 'meter' })
              startDrag(e, layout.dpsMeter, { w: layout.dpsMeter.width, h: layout.dpsMeter.height }, (x, y) => setLayout((l) => ({ ...l, dpsMeter: { ...l.dpsMeter, x, y } })))
            }}
          >
            <DpsMeterRows />
          </div>
        </div>

        <div className="sideColumn left" hidden={!panelOpen}>
        {!character && (
        <aside className="barPanel templatePanel">
          <h3>Template</h3>
          <label>
            Active template
            <select value={layout.id} onChange={(e) => switchTemplate(e.target.value)}>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Name
            <input value={layout.name} maxLength={24} readOnly={locked} onChange={(e) => setLayout((l) => ({ ...l, name: e.target.value }))} />
          </label>
          <div className="actions">
            <button onClick={() => addTemplate(false)}><Ico name="plus" />New</button>
            <button onClick={() => addTemplate(true)}><Ico name="copy" />Duplicate</button>
            <button className="danger" disabled={locked || templates.length < 2} onClick={removeTemplate}>
              <Ico name="trash" />Delete
            </button>
          </div>
        </aside>
        )}
        {locked && <p className="muted lockedNote">The default template can't be changed. Duplicate it to make your own.</p>}
        <aside className="barPanel">
          {selectedBar ? (
            <>
              <h3>{selectedBar.name}</h3>
              <label>
                Name
                <input value={selectedBar.name} maxLength={24} onChange={(e) => updateBar(selectedBar.id, (b) => ({ ...b, name: e.target.value }))} />
              </label>
              <div className="fields">
                <label>
                  Buttons (1-{MAX_BUTTONS})
                  <input
                    type="number"
                    min={1}
                    max={MAX_BUTTONS}
                    value={selectedBar.buttons}
                    onChange={(e) => {
                      const next = resizeBar(selectedBar, Number(e.target.value) || 1, selectedBar.rows)
                      updateBar(selectedBar.id, (b) => ({ ...next, ...clampPosition(b.x, b.y, barWidthCqw(next), barHeightCqw(next), BAR_HANDLE_CQW, heightCqw) }))
                    }}
                  />
                </label>
                <label>
                  Rows (1-{MAX_ROWS})
                  <input
                    type="number"
                    min={1}
                    max={MAX_ROWS}
                    value={selectedBar.rows}
                    onChange={(e) => {
                      const next = resizeBar(selectedBar, selectedBar.buttons, Number(e.target.value) || 1)
                      updateBar(selectedBar.id, (b) => ({ ...next, ...clampPosition(b.x, b.y, barWidthCqw(next), barHeightCqw(next), BAR_HANDLE_CQW, heightCqw) }))
                    }}
                  />
                </label>
              </div>
              <label>
                Button size: {Math.round(selectedBar.scale * 100)}%
                <input
                  type="range"
                  min={MIN_SCALE * 100}
                  max={MAX_SCALE * 100}
                  step={5}
                  value={selectedBar.scale * 100}
                  onChange={(e) => {
                    const scale = Number(e.target.value) / 100
                    updateBar(selectedBar.id, (b) => ({ ...b, scale, ...clampPosition(b.x, b.y, barWidthCqw({ ...b, scale }), barHeightCqw({ ...b, scale }), BAR_HANDLE_CQW, heightCqw) }))
                  }}
                />
              </label>
              {duplicates.size > 0 && <p className="error">Highlighted keys are bound more than once: {[...duplicates].join(', ')}</p>}
              <button className="danger" onClick={() => removeBar(selectedBar.id)}>
                <Ico name="trash" />Remove bar
              </button>
            </>
          ) : selection?.kind === 'stance' ? (
            <>
              <h3>Stance bar</h3>
              <p className="muted">The class bar. Its buttons are your stances; you can move it, resize it and bind keys to them by clicking a button.</p>
              <label>
                Button size: {Math.round(layout.stanceBar.scale * 100)}%
                <input
                  type="range"
                  min={MIN_SCALE * 100}
                  max={MAX_SCALE * 100}
                  step={5}
                  value={layout.stanceBar.scale * 100}
                  onChange={(e) => {
                    const scale = Number(e.target.value) / 100
                    const shape = stanceShape({ scale })
                    setLayout((l) => ({ ...l, stanceBar: { ...l.stanceBar, scale, ...clampPosition(l.stanceBar.x, l.stanceBar.y, barWidthCqw(shape), barHeightCqw(shape), BAR_HANDLE_CQW, heightCqw) } }))
                  }}
                />
              </label>
              {duplicates.size > 0 && <p className="error">Highlighted keys are bound more than once: {[...duplicates].join(', ')}</p>}
            </>
          ) : selection?.kind === 'player' || selection?.kind === 'target' ? (
            <>
              <h3>{selection.kind === 'player' ? 'Player frame' : 'Target frame'}</h3>
              <p className="muted">
                {selection.kind === 'player' ? 'Your name, rage and the buffs on you.' : 'The boss, its health and your debuffs on it.'} Drag it anywhere on the screen.
              </p>
              <label>
                Size: {Math.round((selection.kind === 'player' ? layout.playerFrame : layout.targetFrame).scale * 100)}%
                <input
                  type="range"
                  min={MIN_SCALE * 100}
                  max={MAX_SCALE * 100}
                  step={5}
                  value={(selection.kind === 'player' ? layout.playerFrame : layout.targetFrame).scale * 100}
                  onChange={(e) => {
                    const scale = Number(e.target.value) / 100
                    const key = selection.kind === 'player' ? 'playerFrame' : 'targetFrame'
                    setLayout((l) => ({ ...l, [key]: { ...l[key], scale, ...clampPosition(l[key].x, l[key].y, FRAME_CQW.width * scale, FRAME_CQW.height * scale, 0, heightCqw) } }))
                  }}
                />
              </label>
            </>
          ) : selection?.kind === 'meter' ? (
            <>
              <h3>DPS meter</h3>
              <p className="muted">Drag it anywhere on the screen. In a fight it shows DPS, or damage done from its dropdown; hover a player for their ability breakdown.</p>
              {(['width', 'height'] as const).map((dim) => (
                <label key={dim}>
                  {dim === 'width' ? 'Width' : 'Height'}: {Math.round((layout.dpsMeter[dim] / (dim === 'width' ? 100 : heightCqw)) * 100)}% of the screen
                  <input
                    type="range"
                    min={dim === 'width' ? METER_LIMITS.minWidth : METER_LIMITS.minHeight}
                    max={dim === 'width' ? METER_LIMITS.maxWidth : METER_LIMITS.maxHeight}
                    step={0.5}
                    value={layout.dpsMeter[dim]}
                    onChange={(e) => {
                      const next = { ...layout.dpsMeter, [dim]: Number(e.target.value) }
                      setLayout((l) => ({ ...l, dpsMeter: { ...next, ...clampPosition(next.x, next.y, next.width, next.height, 0, heightCqw) } }))
                    }}
                  />
                </label>
              ))}
              <button onClick={() => setLayout((l) => ({ ...l, dpsMeter: { ...l.dpsMeter, ...METER_CQW } }))}>Reset size</button>
            </>
          ) : (
            <InfoNote label="No bar selected" text="Select an action bar, the stance bar or a unit frame to edit its size and name. Click any button to set its keybind." />
          )}
        </aside>
        </div>
        {character && (
          <div className="sideColumn" hidden={!panelOpen}>
            <Spellbook
              spells={spells}
              macros={{
                macros,
                onChange: setMacros,
                onDelete: (id) => {
                  setMacros(({ [id]: _gone, ...rest }) => rest)
                  setSlots((all) => Object.fromEntries(Object.entries(all).map(([bar, list]) => [bar, list.map((s) => (s === `${MACRO_PREFIX}${id}` ? null : s))])))
                },
                targets: macroEnv?.targets ?? new Map(),
                iconChoices,
              }}
            />
          </div>
        )}
      </div>
      {hover?.spell && <SpellTooltip spell={hover.spell} x={hover.x} y={hover.y} keybind={hover.key} />}
      {hover?.macro && !hover.spell && <MacroTooltip name={hover.macro.name} body={hover.macro.body} x={hover.x} y={hover.y} keybind={hover.key} />}
    </div>
  )
}
