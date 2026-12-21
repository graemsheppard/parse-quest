import { useMemo, useState } from 'react'
import { GLYPH_KINDS, GLYPH_SLOTS_PER_KIND, glyphInfo, glyphSlotIndex, glyphsOfClass, type GlyphId, type GlyphInfo, type GlyphKind } from '@parse-quest/shared'
import { iconUrl } from './abilityUi'

interface Props {
  wowClass?: string
  slots: (GlyphId | null)[]
  busy: boolean
  onChange: (slots: (GlyphId | null)[]) => void
}

/** Socket positions on the board, as % of its width and height: prime on the upward triangle, major on the downward one, minor on the small triangle in the middle. */
export const SOCKETS: Record<GlyphKind, { x: number; y: number }[]> = {
  prime: [
    { x: 50, y: 12 },
    { x: 83, y: 69 },
    { x: 17, y: 69 },
  ],
  major: [
    { x: 50, y: 90 },
    { x: 17, y: 33 },
    { x: 83, y: 33 },
  ],
  minor: [
    { x: 50, y: 38 },
    { x: 38.5, y: 58 },
    { x: 61.5, y: 58 },
  ],
}
const KIND_LABEL: Record<GlyphKind, string> = { prime: 'Prime', major: 'Major', minor: 'Minor' }

type Filter = 'all' | GlyphKind
type Selected = { kind: GlyphKind; index: number } | null

/** Hover card for a glyph, in the same style as the spell tooltips. */
function GlyphTooltip({ glyph, x, y }: { glyph: GlyphInfo; x: number; y: number }) {
  return (
    <div className="tooltip" style={{ left: Math.min(x, window.innerWidth - 330), top: Math.max(8, Math.min(y, window.innerHeight - 170)) }}>
      <div className="ttName">{glyph.name}</div>
      <div className="muted">{KIND_LABEL[glyph.kind]} glyph</div>
      <p>{glyph.description || 'No description available.'}</p>
      {!glyph.simulated && <div className="faint">No effect in this game's fights.</div>}
    </div>
  )
}

const shortName = (g: GlyphInfo) => g.name.replace('Glyph of ', '')

/** A small, read-only version of the board for summaries. */
export function GlyphWheel({ slots }: { slots: (GlyphId | null)[] }) {
  return (
    <div className="glyphBoard mini">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="51" r="47" className="boardRing" />
        <polygon points="50,12 83,69 17,69" className="boardTri" />
        <polygon points="50,90 17,33 83,33" className="boardTri" />
        <polygon points="50,38 38.5,58 61.5,58" className="boardTri" />
      </svg>
      {GLYPH_KINDS.flatMap((kind) =>
        SOCKETS[kind].map((pos, i) => {
          const id = slots[glyphSlotIndex(kind, i)]
          const glyph = id ? glyphInfo(id) : undefined
          return (
            <span key={`${kind}${i}`} className={`miniSocket ${kind} ${glyph ? 'filled' : ''}`} style={{ left: `${pos.x}%`, top: `${pos.y}%` }} title={glyph?.name}>
              {glyph && <img src={iconUrl(glyph.icon, 'medium')} alt="" draggable={false} />}
            </span>
          )
        }),
      )}
    </div>
  )
}

/** The glyph window: click a socket, then a glyph from the list to place it there. */
export function GlyphBoard({ wowClass = 'warrior', slots, busy, onChange }: Props) {
  const [selected, setSelected] = useState<Selected>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [hover, setHover] = useState<{ glyph: GlyphInfo; x: number; y: number } | null>(null)
  const hoverProps = (glyph: GlyphInfo | undefined) => ({
    onMouseEnter: (e: React.MouseEvent) => glyph && setHover({ glyph, x: e.clientX + 16, y: e.clientY + 12 }),
    onMouseMove: (e: React.MouseEvent) => glyph && setHover({ glyph, x: e.clientX + 16, y: e.clientY + 12 }),
    onMouseLeave: () => setHover(null),
  })

  const equipped = Object.fromEntries(
    GLYPH_KINDS.map((kind) => [kind, Array.from({ length: GLYPH_SLOTS_PER_KIND }, (_, i) => { const id = slots[glyphSlotIndex(kind, i)]; return id ? glyphInfo(id) : undefined })]),
  ) as Record<GlyphKind, (GlyphInfo | undefined)[]>
  const slotIndex = (s: NonNullable<Selected>) => glyphSlotIndex(s.kind, s.index)

  const commit = (next: Selected, glyph: GlyphInfo | null) => {
    if (!next) return
    // older saves have no minor sockets
    const out = Array.from({ length: GLYPH_KINDS.length * GLYPH_SLOTS_PER_KIND }, (_, i) => slots[i] ?? null)
    out[slotIndex(next)] = glyph ? (glyph.id as GlyphId) : null
    onChange(out)
  }

  /** The socket that was clicked is the one that gets selected. */
  const pick = (kind: GlyphKind, index: number) => {
    setSelected({ kind, index })
    setFilter(kind)
  }

  const place = (glyph: GlyphInfo) => {
    if (!selected || selected.kind !== glyph.kind) return
    commit(selected, glyph)
    setSelected(null)
  }

  const remove = () => {
    commit(selected, null)
    setSelected(null)
  }

  const options = useMemo(() => {
    const q = search.trim().toLowerCase()
    return glyphsOfClass(wowClass).filter((g) => (filter === 'all' || g.kind === filter) && (!q || g.name.toLowerCase().includes(q))).sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name))
  }, [filter, search, wowClass])

  const selectedGlyph = selected ? equipped[selected.kind][selected.index] : undefined

  return (
    <div className="glyphWindow">
      <div className="glyphBoard">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="51" r="47" className="boardRing" />
          <circle cx="50" cy="51" r="40" className="boardRing thin" />
          <polygon points="50,12 83,69 17,69" className="boardTri" />
          <polygon points="50,90 17,33 83,33" className="boardTri" />
          <polygon points="50,38 38.5,58 61.5,58" className="boardTri" />
        </svg>
        <span className="boardKind top">Prime</span>
        <span className="boardKind bottom">Major</span>
        {GLYPH_KINDS.flatMap((kind) =>
          SOCKETS[kind].map((pos, i) => {
            const glyph = equipped[kind][i]
            const isSelected = selected?.kind === kind && selected.index === i
            return (
              <button
                key={`${kind}${i}`}
                className={`socket ${kind} ${glyph ? 'filled' : ''} ${isSelected ? 'selected' : ''}`}
                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                disabled={busy}
                {...hoverProps(glyph)}
                aria-label={glyph ? glyph.name : `Empty ${kind} socket`}
                onClick={() => pick(kind, i)}
              >
                {glyph && <img src={iconUrl(glyph.icon, 'large')} alt="" draggable={false} />}
              </button>
            )
          }),
        )}
      </div>

      <div className="glyphSide">
        <input className="search" placeholder="Search glyphs…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={filter} onChange={(e) => setFilter(e.target.value as Filter)} aria-label="Glyph type">
          <option value="all">All glyphs</option>
          <option value="prime">Prime glyphs</option>
          <option value="major">Major glyphs</option>
          <option value="minor">Minor glyphs</option>
        </select>
        <p className="muted glyphHint">
          {selected
            ? selectedGlyph
              ? `Pick a glyph to replace ${shortName(selectedGlyph)}.`
              : `Pick a ${selected.kind} glyph for the empty socket.`
            : 'Click a socket, then choose a glyph.'}
          {selectedGlyph && (
            <button className="linkButton" onClick={remove} disabled={busy}>
              Remove
            </button>
          )}
        </p>
        <ul className="glyphOptions">
          {options.map((g) => {
            const owned = equipped[g.kind].some((e) => e?.id === g.id)
            const blocked = owned
            const wrongKind = !selected || selected.kind !== g.kind
            return (
              <li key={g.id}>
                <button className={`glyphOption ${owned ? 'owned' : ''} ${busy || blocked || wrongKind ? 'unavailable' : ''}`} aria-disabled={busy || blocked || wrongKind} onClick={() => !(busy || blocked || wrongKind) && place(g)} {...hoverProps(g)}>
                  <img src={iconUrl(g.icon, 'medium')} alt="" draggable={false} />
                  <span className="glyphText">
                    <b>{shortName(g)}</b>
                    <small>{owned ? 'Already placed' : KIND_LABEL[g.kind]}</small>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      {hover && <GlyphTooltip glyph={hover.glyph} x={hover.x} y={hover.y} />}
    </div>
  )
}
