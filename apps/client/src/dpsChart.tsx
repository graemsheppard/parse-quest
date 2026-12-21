import { useMemo, useState } from 'react'

/** One reading per second of the fight: every player's running damage and ability totals. */
export interface DpsSample {
  /** Seconds into the fight. */
  t: number
  players: { id: string; name: string; damage: number; sources: { id: string; damage: number }[] }[]
}

type Mode = 'average' | 'recent'

interface Props {
  samples: DpsSample[]
  /** The player to draw in the accent colour. */
  youId: string
  describe: (sourceId: string) => { name: string; icon: string }
  iconUrl: (icon: string) => string
}

const W = 640
const H = 190
const PAD = { left: 46, right: 14, top: 12, bottom: 24 }
const RECENT_SECONDS = 5
const COLORS = ['#c79c6e', '#6ec1ff', '#e58bd6', '#8fd694', '#f0c35a']

const niceCeil = (v: number) => {
  const step = 10 ** Math.floor(Math.log10(Math.max(v, 1))) / 2
  return Math.ceil(v / step) * step
}
const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

/** DPS over the fight for every player. Hover anywhere on it for each player's numbers and top abilities at that moment. */
export function DpsChart({ samples, youId, describe, iconUrl }: Props) {
  const [mode, setMode] = useState<Mode>('average')
  const [hover, setHover] = useState<number | null>(null)

  const players = samples[samples.length - 1]?.players ?? []
  // series[player][sample] = DPS
  const series = useMemo(
    () =>
      players.map((p) =>
        samples.map((s, i) => {
          const damage = s.players.find((x) => x.id === p.id)?.damage ?? 0
          if (mode === 'average') return s.t > 0 ? damage / s.t : 0
          const back = samples[Math.max(0, i - RECENT_SECONDS)]
          const before = back.players.find((x) => x.id === p.id)?.damage ?? 0
          const span = s.t - back.t
          return span > 0 ? (damage - before) / span : 0
        }),
      ),
    [samples, players, mode],
  )
  if (samples.length < 2) return null

  const maxT = samples[samples.length - 1].t
  const maxY = niceCeil(Math.max(...series.flat(), 1))
  const x = (t: number) => PAD.left + (t / Math.max(maxT, 1)) * (W - PAD.left - PAD.right)
  const y = (v: number) => PAD.top + (1 - v / maxY) * (H - PAD.top - PAD.bottom)
  let others = 0
  const colors = players.map((p) => (p.id === youId ? COLORS[0] : COLORS[1 + (others++ % (COLORS.length - 1))]))
  const colorOf = (i: number) => colors[i]
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maxY)

  const hovered = hover !== null ? samples[hover] : null
  const hoverX = hovered ? x(hovered.t) : 0

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * W
    const t = ((px - PAD.left) / (W - PAD.left - PAD.right)) * maxT
    let best = 0
    for (let i = 1; i < samples.length; i++) if (Math.abs(samples[i].t - t) < Math.abs(samples[best].t - t)) best = i
    setHover(best)
  }

  return (
    <div className="dpsChart">
      <div className="dpsChartHead">
        <span>Damage per second</span>
        <span className="dpsChartModes">
          <button className={mode === 'average' ? 'on' : ''} onClick={() => setMode('average')} title="Running average, like the meter">
            Average
          </button>
          <button className={mode === 'recent' ? 'on' : ''} onClick={() => setMode('recent')} title={`Over the last ${RECENT_SECONDS} seconds`}>
            Recent
          </button>
        </span>
      </div>
      <div className="dpsChartBody">
        <svg viewBox={`0 0 ${W} ${H}`} onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img" aria-label="DPS over time">
          {ticks.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className="dcGrid" />
              <text x={PAD.left - 6} y={y(v) + 4} className="dcAxis" textAnchor="end">
                {v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}k` : Math.round(v)}
              </text>
            </g>
          ))}
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <text key={f} x={x(f * maxT)} y={H - 6} className="dcAxis" textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}>
              {Math.floor((f * maxT) / 60)}:{String(Math.round((f * maxT) % 60)).padStart(2, '0')}
            </text>
          ))}
          {series.map((line, i) => (
            <polyline
              key={players[i].id}
              fill="none"
              stroke={colorOf(i)}
              strokeWidth={players[i].id === youId ? 2.6 : 1.8}
              strokeLinejoin="round"
              opacity={players[i].id === youId ? 1 : 0.85}
              points={line.map((v, j) => `${x(samples[j].t).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}
            />
          ))}
          {hovered && (
            <g pointerEvents="none">
              <line x1={hoverX} x2={hoverX} y1={PAD.top} y2={H - PAD.bottom} className="dcCursor" />
              {series.map((line, i) => (
                <circle key={players[i].id} cx={hoverX} cy={y(line[hover!])} r={4} fill={colorOf(i)} stroke="#0b0b10" strokeWidth={1.5} />
              ))}
            </g>
          )}
        </svg>

        {hovered && (
          <div className="dcTip" style={{ left: `${(hoverX / W) * 100}%` }} data-flip={hoverX > W * 0.55 ? 'left' : 'right'}>
            <div className="dcTipTime">
              {Math.floor(hovered.t / 60)}:{String(Math.floor(hovered.t % 60)).padStart(2, '0')}
            </div>
            {players
              .map((p, i) => ({ p, i, dps: series[i][hover!] }))
              .sort((a, b) => b.dps - a.dps)
              .map(({ p, i, dps }) => {
                const now = hovered.players.find((q) => q.id === p.id)
                const top = (now?.sources ?? []).slice().sort((a, b) => b.damage - a.damage).slice(0, 3)
                return (
                  <div key={p.id} className="dcTipPlayer">
                    <div className="dcTipName">
                      <i style={{ background: colorOf(i) }} />
                      <span>{p.name}</span>
                      <b>{fmt(dps)}</b>
                    </div>
                    <div className="dcTipTotal">{fmt(now?.damage ?? 0)} damage so far</div>
                    {top.map((s) => {
                      const d = describe(s.id)
                      return (
                        <div key={s.id} className="dcTipRow">
                          <img src={iconUrl(d.icon)} alt="" />
                          <span>{d.name}</span>
                          <em>{(((s.damage) / Math.max(1, now?.damage ?? 1)) * 100).toFixed(0)}%</em>
                        </div>
                      )
                    })}
                  </div>
                )
              })}
          </div>
        )}
      </div>
    </div>
  )
}
