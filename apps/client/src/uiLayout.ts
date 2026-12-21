import type { Macro } from './macro'
/**
 * Player UI layout: action bars and the DPS meter. Positions are the top-left corner as a percentage of the
 * game canvas (16:9); sizes are derived from the number of columns and rows, in canvas-width units (cqw).
 */

export interface ActionBarLayout {
  id: string
  name: string
  x: number
  y: number
  /** Number of buttons (1-12), laid out row by row over `rows` rows. */
  buttons: number
  /** Number of rows (1-4). */
  rows: number
  /** Button size multiplier (0.5-2), 1 = default. */
  scale: number
  /** Row-major keybinds, one per button; '' = unbound. */
  keybinds: string[]
}

/** The class bar (stances for a warrior): fixed buttons, one row, movable, resizable and keybindable. */
export interface StanceBarLayout {
  x: number
  y: number
  scale: number
  /** One keybind per stance, in STANCE_IDS order; '' = unbound. */
  keybinds: string[]
}

/** Stance spell ids (spellbook ids) in bar order. Warrior is the only class so far. */
export const STANCE_IDS = ['battle_stance', 'defensive_stance', 'berserker_stance']
export const stanceShape = (s: Pick<StanceBarLayout, 'scale'>) => ({ buttons: STANCE_IDS.length, rows: 1, scale: s.scale })

/** A unit frame (player or target): position and size only. */
export interface UnitFrameLayout {
  x: number
  y: number
  scale: number
}

/** Unit frame footprint at scale 1, in canvas-width units: the plate plus a row of auras beneath it. */
export const FRAME_CQW = { width: 19, height: 10.4 }

/** A named layout template. Which spell sits on which button is a per-character choice (see CharacterBars). */
export interface UiLayout {
  id: string
  name: string
  bars: ActionBarLayout[]
  stanceBar: StanceBarLayout
  playerFrame: UnitFrameLayout
  targetFrame: UnitFrameLayout
  dpsMeter: { x: number; y: number; width: number; height: number }
}

export const CANVAS_ASPECT = 16 / 9
/** Canvas height expressed in cqw (canvas width = 100). */
export const CANVAS_HEIGHT_CQW = 100 / CANVAS_ASPECT

export const MAX_BUTTONS = 12
export const MAX_ROWS = 4
export const MIN_SCALE = 0.5
export const MAX_SCALE = 2
/** Button size at scale 1, in canvas-width units (about 40px on a 1600px-wide screen). */
export const BASE_SLOT_CQW = 2.5
/** Room above a bar for its grab handle in the layout editor. */
export const BAR_HANDLE_CQW = 1.7
export const METER_CQW = { width: 21, height: 9.6 }
export const METER_LIMITS = { minWidth: 8, maxWidth: 40, minHeight: 5, maxHeight: 40 }

type BarShape = Pick<ActionBarLayout, 'buttons' | 'rows' | 'scale'>

export const slotCqw = (bar: Pick<ActionBarLayout, 'scale'>) => BASE_SLOT_CQW * bar.scale
export const gapCqw = (bar: Pick<ActionBarLayout, 'scale'>) => slotCqw(bar) * 0.1
export const barCols = (bar: Pick<ActionBarLayout, 'buttons' | 'rows'>) => Math.ceil(bar.buttons / bar.rows)
const barUsedRows = (bar: Pick<ActionBarLayout, 'buttons' | 'rows'>) => Math.ceil(bar.buttons / barCols(bar))

export const barWidthCqw = (bar: BarShape) => barCols(bar) * slotCqw(bar) + (barCols(bar) - 1) * gapCqw(bar)
export const barHeightCqw = (bar: BarShape) => barUsedRows(bar) * slotCqw(bar) + (barUsedRows(bar) - 1) * gapCqw(bar)

const LEGACY_KEY = 'parseQuest.uiLayout.v2'
const TEMPLATES_KEY = 'parseQuest.layoutTemplates.v3'
const BARS_KEY = 'parseQuest.characterBars.v1'

/** Default button sizes, as a fraction of the base slot: action bars, then the stance bar a little smaller still. */
export const DEFAULT_BAR_SCALE = 0.8
const DEFAULT_STANCE_SCALE = 0.7
/** Player and target frames (the nameplates) default to 72% of their full size. */
const DEFAULT_FRAME_SCALE = 0.72

function defaultBar(id: string, name: string, x: number, keys: string): ActionBarLayout {
  const top = keys.split('')
  const shape = { buttons: 12, rows: 2, scale: DEFAULT_BAR_SCALE }
  return {
    id,
    name,
    x,
    y: ((CANVAS_HEIGHT_CQW - barHeightCqw(shape) - 1.5) / CANVAS_HEIGHT_CQW) * 100,
    ...shape,
    keybinds: [...top, ...top.map((k) => `Shift+${k}`)],
  }
}

function defaultStanceBar(x: number, barY: number): StanceBarLayout {
  const shape = stanceShape({ scale: DEFAULT_STANCE_SCALE })
  return { x, y: barY - ((barHeightCqw(shape) + BAR_HANDLE_CQW + 1) / CANVAS_HEIGHT_CQW) * 100, scale: DEFAULT_STANCE_SCALE, keybinds: STANCE_IDS.map(() => '') }
}

/** The built-in template: always first, rebuilt from code so it never changes, and never saved or deleted. */
export const DEFAULT_TEMPLATE_ID = 'default'

export const newTemplateId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

const defaultFrames = (): Pick<UiLayout, 'playerFrame' | 'targetFrame'> => ({
  playerFrame: { x: 25.6, y: 57, scale: DEFAULT_FRAME_SCALE },
  targetFrame: { x: 60.6, y: 57, scale: DEFAULT_FRAME_SCALE },
})

export function defaultLayout(name = 'Default', id = newTemplateId()): UiLayout {
  const width = barWidthCqw({ buttons: 12, rows: 2, scale: DEFAULT_BAR_SCALE })
  const spacing = 3 // extra space between bars, on top of the slot gap
  const start = (100 - (3 * width + 2 * spacing)) / 2
  const barY = defaultBar('x', 'x', 0, '').y
  return {
    id,
    name,
    stanceBar: defaultStanceBar(start, barY),
    ...defaultFrames(),
    bars: [
      defaultBar('bar1', 'Action Bar 1', start, '123456'),
      defaultBar('bar2', 'Action Bar 2', start + width + spacing, 'QERFTG'),
      defaultBar('bar3', 'Action Bar 3', start + 2 * (width + spacing), 'ZXCVBN'),
    ],
    dpsMeter: {
      x: 100 - METER_CQW.width - 1,
      y: ((CANVAS_HEIGHT_CQW - METER_CQW.height - 1.5) / CANVAS_HEIGHT_CQW) * 100,
      ...METER_CQW,
    },
  }
}

function isLayout(value: unknown): value is UiLayout {
  const v = value as UiLayout
  return (
    !!v &&
    Array.isArray(v.bars) &&
    typeof v.dpsMeter?.x === 'number' &&
    typeof v.dpsMeter?.y === 'number' &&
    v.bars.every((b) => typeof b.id === 'string' && typeof b.x === 'number' && typeof b.y === 'number' && b.buttons > 0 && b.rows > 0 && Array.isArray(b.keybinds))
  )
}

function normalise(layout: UiLayout, fallbackName: string): UiLayout {
  return {
    id: layout.id || newTemplateId(),
    name: layout.name || fallbackName,
    dpsMeter: { ...METER_CQW, ...layout.dpsMeter },
    stanceBar: layout.stanceBar ?? defaultLayout().stanceBar,
    playerFrame: layout.playerFrame ?? defaultFrames().playerFrame,
    targetFrame: layout.targetFrame ?? defaultFrames().targetFrame,
    bars: layout.bars.map(({ id, name, x, y, buttons, rows, scale, keybinds }) => ({ id, name, x, y, buttons, rows, scale: scale ?? 1, keybinds })),
  }
}

/** The built-in default template followed by the player's own. Migrates the single layout saved by older versions. */
export function loadTemplates(): UiLayout[] {
  return [defaultLayout('Default', DEFAULT_TEMPLATE_ID), ...loadOwnTemplates().filter((t) => t.id !== DEFAULT_TEMPLATE_ID).map((t) => (t.name === 'Default' ? { ...t, name: 'Previous default' } : t))]
}

function loadOwnTemplates(): UiLayout[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(TEMPLATES_KEY) ?? 'null')
    if (Array.isArray(parsed)) {
      const valid = parsed.filter(isLayout).map((l, i) => normalise(l, `Template ${i + 1}`))
      if (valid.length) return valid
    }
    const legacy: unknown = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? 'null')
    if (isLayout(legacy)) return [normalise(legacy, 'Default')]
  } catch {
    /* fall through to the default */
  }
  return []
}

export function saveTemplates(templates: UiLayout[]): void {
  localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates.filter((t) => t.id !== DEFAULT_TEMPLATE_ID)))
}

/** A character's own layout (a copy of a template they can adjust freely) and the spell on each button, per bar. */
export interface CharacterBars {
  layout: UiLayout
  /** Spell id (or `macro:<id>`) per button, same order as the bar's keybinds. */
  slots: Record<string, (string | null)[]>
  /** This character's macros, by id. */
  macros: Record<string, Macro>
}

function loadAllBars(): Record<string, { layout?: unknown; templateId?: string | null; slots?: CharacterBars['slots']; macros?: CharacterBars['macros'] }> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(BARS_KEY) ?? '{}')
    if (parsed && typeof parsed === 'object') return parsed as ReturnType<typeof loadAllBars>
  } catch {
    /* ignore */
  }
  return {}
}

/** A copy of a template to use as a character's own layout. */
export function copyLayout(template: UiLayout): UiLayout {
  return { ...structuredClone(template), id: newTemplateId() }
}

/** A character's layout and spells. Characters that never customised start from the first template. */
const MAGE_START = ['fireball', 'pyroblast', 'scorch', 'fire_blast', 'living_bomb', 'combustion', 'flame_orb', 'mana_gem', 'potion', 'berserking', 'molten_armor', 'mage_armor']

export function loadCharacterBars(characterId: string, wowClass = 'warrior'): CharacterBars {
  const saved = loadAllBars()[characterId]
  const templates = loadTemplates()
  const layout = isLayout(saved?.layout)
    ? normalise(saved.layout, 'Layout')
    : copyLayout(templates.find((t) => t.id === saved?.templateId) ?? templates[0])
  const slots = saved?.slots ?? (wowClass === 'mage' && layout.bars[0] ? { [layout.bars[0].id]: MAGE_START } : {})
  return { layout, slots, macros: saved?.macros ?? {} }
}

export function saveCharacterBars(characterId: string, bars: CharacterBars): void {
  localStorage.setItem(BARS_KEY, JSON.stringify({ ...loadAllBars(), [characterId]: bars }))
}

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta'])

/** Keybind string for a key event, e.g. 'Q', 'Shift+1', 'Ctrl+F'. Returns null for a bare modifier press. */
export function keyCombo(e: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null
  let key = e.key
  if (/^Digit\d$/.test(e.code)) key = e.code.slice(5)
  else if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3)
  else if (/^Numpad\d$/.test(e.code)) key = `Num${e.code.slice(6)}`
  else if (key === ' ') key = 'Space'
  else if (key.length === 1) key = key.toUpperCase()
  return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', key].filter(Boolean).join('+')
}

/** Change the number of buttons/rows; existing keybinds are kept by position. */
export function resizeBar(bar: ActionBarLayout, buttons: number, rows: number): ActionBarLayout {
  const n = Math.min(MAX_BUTTONS, Math.max(1, buttons))
  return {
    ...bar,
    buttons: n,
    rows: Math.min(n, Math.min(MAX_ROWS, Math.max(1, rows))),
    keybinds: Array.from({ length: n }, (_, i) => bar.keybinds[i] ?? ''),
  }
}

export function clampPosition(x: number, y: number, widthCqw: number, heightCqw: number, topCqw = 0, canvasHeightCqw = CANVAS_HEIGHT_CQW): { x: number; y: number } {
  const maxX = 100 - widthCqw
  const maxY = ((canvasHeightCqw - heightCqw) / canvasHeightCqw) * 100
  const minY = (topCqw / canvasHeightCqw) * 100
  return { x: Math.min(Math.max(x, 0), Math.max(maxX, 0)), y: Math.min(Math.max(y, minY), Math.max(maxY, minY)) }
}
