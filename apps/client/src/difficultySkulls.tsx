import { useState } from 'react'
import { DEFAULT_DIFFICULTY, DIFFICULTIES, difficultyAt } from '@parse-quest/shared'

const KEY = 'parseQuest.difficulty'

/** The chosen skull level (0-4), remembered in this browser. It is sent when a room is made. */
export function loadDifficulty(): number {
  const raw = localStorage.getItem(KEY)
  const level = raw === null ? NaN : Number(raw)
  return Number.isInteger(level) && level >= 0 && level < DIFFICULTIES.length ? level : DEFAULT_DIFFICULTY
}

function Skull() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M12 2C7 2 3.5 5.6 3.5 10.2c0 2.6 1.1 4.4 2.8 5.6V19a1 1 0 0 0 1 1H9v1.5a.5.5 0 0 0 .5.5h1.2a.5.5 0 0 0 .5-.5V20h1.6v1.5a.5.5 0 0 0 .5.5h1.2a.5.5 0 0 0 .5-.5V20h1.7a1 1 0 0 0 1-1v-3.2c1.7-1.2 2.8-3 2.8-5.6C20.5 5.6 17 2 12 2ZM8.2 8.6a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4Zm7.6 0a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4ZM12 13.6l1.3 2.4h-2.6Z"
      />
    </svg>
  )
}

/** Five skulls: how sharp the AI plays, and whether a kill drops heroic loot. */
export function DifficultySkulls() {
  const [level, setLevel] = useState(loadDifficulty)
  const current = difficultyAt(level)
  return (
    <div className="skulls" style={{ ['--skull' as string]: current.color }}>
      <div className="skullsHead">
        <span>Difficulty</span>
        <b>{current.name}</b>
      </div>
      <div className="skullRow" role="radiogroup" aria-label="Difficulty">
        {DIFFICULTIES.map((d, i) => (
          <button
            key={d.id}
            role="radio"
            aria-checked={i === level}
            aria-label={d.name}
            title={`${d.name} · ${d.heroicLoot ? 'heroic' : 'normal'} loot · ${1 + d.bonusItems} item${d.bonusItems ? "s" : ""} per kill`}
            className={i <= level ? 'lit' : ''}
            onClick={() => {
              setLevel(i)
              localStorage.setItem(KEY, String(i))
            }}
          >
            <Skull />
          </button>
        ))}
      </div>
      <small>{current.heroicLoot ? 'Heroic loot' : 'Normal loot'}</small>
    </div>
  )
}
