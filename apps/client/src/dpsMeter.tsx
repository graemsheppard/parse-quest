export type MeterMode = 'dps' | 'damage'
export const METER_MODES: { id: MeterMode; label: string }[] = [
  { id: 'dps', label: 'DPS' },
  { id: 'damage', label: 'Damage done' },
]

const SAMPLE = [
  { name: 'You', dps: 42318 },
  { name: 'Grimtusk', dps: 39872 },
  { name: 'Hexbolt', dps: 37540 },
  { name: 'Ashmaw', dps: 34105 },
  { name: 'Torvek', dps: 31260 },
]

export interface MeterRow {
  id: string
  name: string
  dps: number
  damage: number
  you?: boolean
  wowClass?: 'warrior' | 'mage'
}

interface Props {
  rows?: MeterRow[]
  mode?: MeterMode
  /** When given, the title is a dropdown that switches between DPS and damage done. */
  onModeChange?: (mode: MeterMode) => void
  onRowHover?: (row: MeterRow | null, el: HTMLElement) => void
}

const value = (row: MeterRow, mode: MeterMode) => Math.round(mode === 'dps' ? row.dps : row.damage)

/** Contents of the DPS meter: one bar per player, filled relative to the top. Sample data until a fight is running. */
export function DpsMeterRows({ rows, mode = 'dps', onModeChange, onRowHover }: Props = {}) {
  const list: MeterRow[] = rows ?? SAMPLE.map((r, i) => ({ id: r.name, name: r.name, dps: r.dps, damage: r.dps * 180, you: i === 0 }))
  const sorted = list.slice().sort((a, b) => value(b, mode) - value(a, mode))
  const top = Math.max(1, ...sorted.map((r) => value(r, mode)))
  return (
    <>
      {onModeChange ? (
        <select className="meterMode" value={mode} onChange={(e) => { onModeChange(e.target.value as MeterMode); e.target.blur() }} onPointerDown={(e) => e.stopPropagation()}>
          {METER_MODES.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      ) : (
        <div className="meterTitle">{METER_MODES.find((m) => m.id === mode)?.label}</div>
      )}
      {sorted.map((row, i) => (
        <div
          key={row.id}
          className={`meterRow ${row.you ? 'you' : ''} ${row.wowClass === 'mage' ? 'mage' : ''}`}
          onMouseEnter={onRowHover ? (e) => onRowHover(row, e.currentTarget) : undefined}
          onMouseLeave={onRowHover ? (e) => onRowHover(null, e.currentTarget) : undefined}
        >
          <span className="meterFill" style={{ width: `${(value(row, mode) / top) * 100}%` }} />
          <span className="meterName">
            {i + 1}. {row.name}
          </span>
          <span className="meterValue">{value(row, mode).toLocaleString('en-US')}</span>
        </div>
      ))}
    </>
  )
}
