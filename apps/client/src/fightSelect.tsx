import { useEffect, useState } from 'react'
import { api, type BossDto } from './api'
import { bossImage, bossMeta } from './bossInfo'
import { BossEmblem } from './bossEmblem'
import { raidById } from './raids'

interface Props {
  raidId: string
  /** The character's average equipped item level, to compare with what each boss recommends. */
  equippedIlvl: number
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
export function FightSelect({ raidId, equippedIlvl, onSelect }: Props) {
  const [bosses, setBosses] = useState<BossDto[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const raid = raidById(raidId)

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
            <li key={b.id}>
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
            </li>
          )
        })}
      </ol>
    </>
  )
}
