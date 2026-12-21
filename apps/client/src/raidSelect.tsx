import { bossName } from './raids'
import { RaidArt } from './raidArt'
import { RAIDS, raidUnlocked } from './raids'

const lock = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 018 0v3" />
  </svg>
)

interface Props {
  /** Bosses the character has beaten as top DPS. */
  cleared: string[]
  onSelect: (raidId: string) => void
}

/** Pick the raid. Later tiers stay locked until the previous raids' last bosses fall to you as top DPS. */
export function RaidSelect({ cleared, onSelect }: Props) {
  return (
    <>
      <ul className="raidGrid">
        {RAIDS.map((raid) => {
          const locked = !raidUnlocked(raid, cleared)
          return (
            <li key={raid.id}>
              <button className={`raidCard ${locked ? 'locked' : ''}`} aria-disabled={locked} onClick={() => !locked && onSelect(raid.id)}>
                <RaidArt id={raid.id} />
                <span className="raidShade" />
                <span className="raidText">
                  <span className="raidTier">{raid.tier}</span>
                  <strong>{raid.name}</strong>
                  <span className="raidTagline">{raid.tagline}</span>
                </span>
                {locked && (
                  <>
                    <span className="raidLock">
                      {lock}
                      <em>Locked</em>
                    </span>
                    <span className="raidRequires">
                      <b>To unlock, defeat as top DPS:</b>
                      {raid.requires.map((id) => (
                        <span key={id} className={cleared.includes(id) ? 'done' : ''}>
                          {cleared.includes(id) ? '✓' : '○'} {bossName(id)}
                        </span>
                      ))}
                    </span>
                  </>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}
