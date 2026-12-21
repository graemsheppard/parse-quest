import { useMemo, useState } from 'react'
import { POINTS_PER_ROW, TOTAL_TALENT_POINTS, type TalentAllocation, type TalentDef } from '@parse-quest/shared'
import type { TalentData } from './api'
import { PRIMARY_TREE_POINTS } from '@parse-quest/shared'
import { adjustRank, allocationError, canAdd, pointsInTree, pointsSpent } from './talentRules'

const iconUrl = (icon: string) => `https://wow.zamimg.com/images/wow/icons/medium/${icon}.jpg`
const label = (text: string) => text.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())

interface Props {
  data: TalentData
  initial: TalentAllocation
  busy: boolean
  error: string | null
  onBack?: () => void
  backLabel?: string
  confirmLabel?: string
  onConfirm: (allocation: TalentAllocation) => void
}

export function TalentPicker({ data, initial, busy, error, onBack, backLabel = 'Back', confirmLabel = 'Confirm talents', onConfirm }: Props) {
  const [allocation, setAllocation] = useState<TalentAllocation>(initial)
  const [hover, setHover] = useState<{ talent: TalentDef; x: number; y: number } | null>(null)
  const all = useMemo(() => data.trees.flatMap((t) => t.talents), [data])
  const spent = pointsSpent(allocation)
  const problem = allocationError(allocation, all)
  // the first tree you put a point in is your specialization; the others stay shut until it has its 31 points
  const treePoints = data.trees.map((t) => ({ tree: t.tree, points: pointsInTree(allocation, t.talents) }))
  const spec = treePoints.reduce<{ tree: string; points: number } | null>((best, t) => (t.points > 0 && (!best || t.points > best.points) ? t : best), null)
  const specLocked = !!spec && spec.points < PRIMARY_TREE_POINTS

  const change = (talent: TalentDef, delta: 1 | -1) => {
    const next = adjustRank(allocation, talent, delta, all)
    if (next) setAllocation(next)
  }

  return (
    <section className="panel wide">
      <div className="talentHeader">
        <p className="muted">
          Left-click adds a point, right-click removes one.{' '}
          {spec ? <>Specialization: <b>{label(spec.tree)}</b>{specLocked ? ` (locked in; spend ${PRIMARY_TREE_POINTS} points in it to open the other trees)` : ''}.</> : 'The first tree you spend a point in becomes your specialization.'}
        </p>
        <div className="pointsLeft">
          <span>{TOTAL_TALENT_POINTS - spent}</span> points remaining
        </div>
      </div>

      <div className="trees">
        {data.trees.map((tree) => {
          const rows = Math.max(...tree.talents.map((t) => t.row)) + 1
          return (
            <div key={tree.tree} className={`tree ${specLocked && spec && spec.tree !== tree.tree ? 'offSpec' : ''} ${spec?.tree === tree.tree ? 'isSpec' : ''}`}>
              <h3>
                {label(tree.tree)} <span>{pointsInTree(allocation, tree.talents)}</span>
              </h3>
              <div className="talentGrid">
                {tree.talents.map((t) => {
                  const rank = allocation[t.id] ?? 0
                  const state = rank === t.maxRank ? 'maxed' : rank > 0 ? 'partial' : canAdd(allocation, t, all) ? 'available' : 'locked'
                  return (
                    <button
                      key={t.id}
                      className={`talent ${state}`}
                      style={{ gridRow: t.row + 1, gridColumn: t.column + 1 }}
                      onMouseEnter={(e) => {
                        const r = e.currentTarget.getBoundingClientRect()
                        setHover({ talent: t, x: r.right + 8, y: r.top })
                      }}
                      onMouseLeave={() => setHover(null)}
                      onClick={() => change(t, 1)}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        change(t, -1)
                      }}
                    >
                      {arrowSpan(t, tree.talents) > 0 && (
                        <span
                          className={`talentArrow ${(allocation[prerequisiteOf(t, tree.talents)!.id] ?? 0) >= prerequisiteOf(t, tree.talents)!.maxRank ? 'lit' : ''}`}
                          style={{ height: arrowSpan(t, tree.talents) * 70 - 48, top: -(arrowSpan(t, tree.talents) * 70 - 48) }}
                        />
                      )}
                      {t.icon && <img className="talentIcon" src={iconUrl(t.icon)} alt="" draggable={false} />}
                      <span className="rank">
                        {rank}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      {hover && <TalentTooltip talent={hover.talent} rank={allocation[hover.talent.id] ?? 0} pointsAbove={pointsAbove(allocation, hover.talent, all)} all={all} x={hover.x} y={hover.y} />}

      {(problem ?? error) && <p className="error">{problem ?? error}</p>}

      <div className="actions">
        {onBack && (
          <button onClick={onBack} disabled={busy}>
            {backLabel}
          </button>
        )}
        <button onClick={() => setAllocation({})} disabled={busy || spent === 0}>
          Reset
        </button>
        <button className="primary" disabled={busy || problem !== null} onClick={() => onConfirm(allocation)}>
          {busy ? 'Saving…' : confirmLabel}
        </button>
      </div>
    </section>
  )
}

/** The talent this one depends on, if any. */
const prerequisiteOf = (t: TalentDef, siblings: TalentDef[]) =>
  t.prerequisite ? siblings.find((o) => o.row === t.prerequisite!.row && o.column === t.prerequisite!.column) : undefined

/** Number of rows between a talent and its prerequisite when they share a column (a vertical arrow is drawn), else 0. */
const arrowSpan = (t: TalentDef, siblings: TalentDef[]) => {
  const pre = prerequisiteOf(t, siblings)
  return pre && pre.column === t.column ? t.row - pre.row : 0
}

function pointsAbove(allocation: TalentAllocation, talent: TalentDef, all: TalentDef[]): number {
  return all.filter((o) => o.tree === talent.tree && o.row < talent.row).reduce((sum, o) => sum + (allocation[o.id] ?? 0), 0)
}

interface TooltipProps {
  talent: TalentDef
  rank: number
  pointsAbove: number
  all: TalentDef[]
  x: number
  y: number
}

function TalentTooltip({ talent, rank, pointsAbove, all, x, y }: TooltipProps) {
  const needed = talent.row * POINTS_PER_ROW
  const prerequisite = talent.prerequisite && all.find((o) => o.tree === talent.tree && o.row === talent.prerequisite!.row && o.column === talent.prerequisite!.column)
  const left = Math.min(x, window.innerWidth - 330)
  const top = Math.min(y, window.innerHeight - 260)
  return (
    <div className="tooltip" style={{ left, top }}>
      <div className="ttName">{talent.name}</div>
      <div className="ttRank">
        Rank {rank}/{talent.maxRank}
      </div>
      {pointsAbove < needed && <div className="ttReq">Requires {needed} points in {label(talent.tree)} talents</div>}
      {prerequisite && rank === 0 && <div className="ttReq">Requires {prerequisite.maxRank} points in {prerequisite.name}</div>}
      {talent.ranks && rank > 0 && <p>{talent.ranks[rank - 1]}</p>}
      {talent.ranks && rank < talent.maxRank && (
        <>
          <div className="ttNext">{rank === 0 ? 'Rank 1' : 'Next rank'}</div>
          <p>{talent.ranks[rank]}</p>
        </>
      )}
    </div>
  )
}
