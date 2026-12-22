import { useEffect, useState } from 'react'
import { api, type BossDto, type BossLootEntry } from './api'
import { ItemIcon, ItemTooltip } from './itemUi'
import { qualityColor } from './format'
import { difficultyAt } from '@parse-quest/shared'
import { loadDifficulty } from './difficultySkulls'
import { bossImage, bossMeta } from './bossInfo'
import { BossEmblem } from './bossEmblem'
import { raidById } from './raids'

interface Props {
  raidId: string
  /** The character's average equipped item level, to compare with what each boss recommends. */
  equippedIlvl: number
  /** The character's class: the loot table shows what that class can use. */
  wowClass: string
  onSelect: (bossId: string) => void
}

/** How your gear compares with the recommendation: a bit over is green, close is yellow, then orange and red. */
function fitClass(gap: number): string {
  if (gap >= 2) return 'fitGood'
  if (gap >= -5) return 'fitClose'
  if (gap >= -15) return 'fitFar'
  return 'fitVeryFar'
}

/** A boss portrait: the picture from public/bosses when there is one, otherwise an original emblem. */
function BossPortrait({ id }: { id: string }) {
  const [broken, setBroken] = useState(false)
  const src = bossMeta(id).art ?? bossImage(id)
  return (
    <span className="bossArt">
      <BossEmblem id={id} />
      {!broken && <img src={src} alt="" draggable={false} onError={() => setBroken(true)} />}
    </span>
  )
}

/** Pick an encounter inside the chosen raid, listed in order of difficulty. */
export function FightSelect({ raidId, equippedIlvl, wowClass, onSelect }: Props) {
  const [bosses, setBosses] = useState<BossDto[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const raid = raidById(raidId)
  const [loot, setLoot] = useState<Record<string, BossLootEntry[]>>({})
  const [tip, setTip] = useState<{ entry: BossLootEntry; x: number; y: number } | null>(null)
  const heroic = difficultyAt(loadDifficulty()).heroicLoot

  /** Read a boss's loot table the first time the pointer is over it. */
  const showLoot = (bossId: string) => {
    if (loot[bossId]) return
    api.bossLoot(bossId, wowClass, heroic).then((rows) => setLoot((l) => ({ ...l, [bossId]: rows }))).catch(() => undefined)
  }

  useEffect(() => {
    api.bosses().then(setBosses).catch((e: Error) => setError(e.message))
  }, [])

  const ordered = raid?.bosses.flatMap((rb) => bosses?.filter((b) => b.id === rb.id) ?? []) ?? []

  return (
    <>
      {error && <p className="error">{error}</p>}
      {!bosses && !error && <p className="muted">Loading…</p>}
      <ol className="bossList">
        {ordered.map((b) => {
          const meta = bossMeta(b.id)
          return (
            <li key={b.id} className={`bossItem${loot[b.id]?.length ? ' hasLoot' : ''}`} onMouseEnter={() => showLoot(b.id)} onFocus={() => showLoot(b.id)}>
              <button className="bossCard" onClick={() => onSelect(b.id)}>
                <BossPortrait id={b.id} />
                <span className="bossText">
                  <span className="bossZone">
                    {raid?.name}
                  </span>
                  <strong>{b.name}</strong>
                  <span className="bossBlurb">{meta.blurb}</span>
                  <span className="bossFacts">
                    {(b.hp / 1_000_000).toFixed(1)}M health
                    {b.recommendedItemLevel ? (
                      <span className="bossIlvl">
                        Recommended ilvl{' '}
                        <span className={`ilvlFit ${fitClass(equippedIlvl - b.recommendedItemLevel)}`} title={`Your gear: ${equippedIlvl} (${equippedIlvl - b.recommendedItemLevel >= 0 ? '+' : ''}${equippedIlvl - b.recommendedItemLevel})`}>
                          {b.recommendedItemLevel}
                        </span>
                      </span>
                    ) : null}
                  </span>
                </span>
              </button>
              {loot[b.id]?.length ? (
                <div className="bossLoot" onClick={() => onSelect(b.id)} onMouseLeave={() => setTip(null)}>
                  <div className="bossLootHead">
                    <b>{b.name}</b>
                    <span>{loot[b.id].filter((e) => e.owned).length} of {loot[b.id].length} owned · {heroic ? 'Heroic' : 'Normal'} loot</span>
                  </div>
                  <ul>
                    {loot[b.id].map((e, n) => (
                      <li key={e.itemId} className={e.owned ? 'owned' : 'missing'} style={{ ['--n' as string]: Math.min(n, 12) }}>
                        <span className="lootIcon" onMouseEnter={(ev) => { const r = ev.currentTarget.getBoundingClientRect(); setTip({ entry: e, x: r.left, y: r.bottom + 6 }) }} onMouseLeave={() => setTip(null)}>
                          <ItemIcon icon={e.icon} quality={e.quality} size={28} />
                        </span>
                        <span className="lootName" style={e.owned ? { color: qualityColor(e.quality) } : undefined}>{e.name}</span>
                        {e.tier && <span className="lootTag">Tier</span>}
                        {e.itemLevel ? <span className="lootIlvl">{e.itemLevel}</span> : null}
                      </li>
                    ))}
                  </ul>
                  <span className="bossLootFight">Fight <span aria-hidden="true">→</span></span>
                </div>
              ) : null}
            </li>
          )
        })}
      </ol>
      {tip && (tip.entry.item ? (
        <ItemTooltip item={tip.entry.item} x={tip.x} y={tip.y} />
      ) : (
        <div className="tooltip itemTooltip" style={{ left: Math.min(tip.x, window.innerWidth - 320), top: tip.y }}>
          <div className="ttName" style={{ color: qualityColor(tip.entry.quality) }}>{tip.entry.name}</div>
          {tip.entry.itemLevel ? <div className="ttLine">Item Level {tip.entry.itemLevel}</div> : null}
          <div className="ttLine">{tip.entry.tokenText}</div>
          <div className="ttLine">{tip.entry.owned ? 'You own a piece from this token.' : 'Not owned yet.'}</div>
        </div>
      ))}
    </>
  )
}
