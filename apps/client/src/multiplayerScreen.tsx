import { useState } from 'react'
import { RAIDS, raidUnlocked, type CharacterDto } from '@parse-quest/shared'
import { api } from './api'
import { loadDifficulty } from './difficultySkulls'
import { classLabel, raceLabel } from './format'

interface Props {
  character?: CharacterDto
  /** Heads into the shared room. */
  onEnter: (code: string) => void
}

/** Create a shared room (choosing the rules; the host picks the boss once players have joined) or join a friend's with its code. */
export function MultiplayerScreen({ character, onEnter }: Props) {
  const [sameGear, setSameGear] = useState(false)
  const [sameTalents, setSameTalents] = useState(false)
  const [withBots, setWithBots] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!character) return <p className="muted">Pick a character from the menu to play with friends.</p>

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const create = () =>
    run(async () => {
      const room = await api.createRoom(undefined, { sameGear, sameTalents }, loadDifficulty())
      if (withBots) {
        await api.addBot(room.code, 'John Bot', 'perfect', character.class.toLowerCase())
        await api.addBot(room.code, 'Hank Bot', 'sloppy', character.class.toLowerCase())
      }
      onEnter(room.code)
    })

  const join = () =>
    run(async () => {
      const room = await api.room(code.trim().toUpperCase())
      if (room.status === 'running') throw new Error('That fight has already started')
      const raid = room.bossId ? RAIDS.find((r) => r.bosses.some((b) => b.id === room.bossId)) : undefined
      if (raid && !raidUnlocked(raid, character.cleared)) throw new Error(`${raid.name} is still locked for ${character.name}`)
      onEnter(room.code)
    })

  return (
    <div className="mpGrid">
      <p className="spWho mpWho">
        Playing as {character.name} · {raceLabel(character.race)} {classLabel(character.class)}
      </p>
      <section className="panel prepPanel mpCard">
        <div className="prepHead">
          <h2>Create a room</h2>
        </div>
        <p className="muted">You host. Once your players have joined, you pick the raid and boss.</p>
        <div className="mpRules">
          <label className="mpCheck">
            <input type="checkbox" checked={sameGear} onChange={(e) => setSameGear(e.target.checked)} />
            <b>Force same gear</b>
            <small>everyone uses your gear</small>
          </label>
          <label className="mpCheck">
            <input type="checkbox" checked={sameTalents} onChange={(e) => setSameTalents(e.target.checked)} />
            <b>Force same talents</b>
            <small>everyone uses your talents and glyphs</small>
          </label>
          <label className="mpCheck">
            <input type="checkbox" checked={withBots} onChange={(e) => setWithBots(e.target.checked)} />
            <b>Add friendly AI</b>
            <small>John Bot and Hank Bot join the meter</small>
          </label>
        </div>
        <button className="primary mpAction" disabled={busy} onClick={() => void create()}>
          Create room
        </button>
      </section>

      <section className="panel prepPanel mpCard">
        <div className="prepHead">
          <h2>Join a room</h2>
        </div>
        <p className="muted">Enter the five-letter code the host shares with you.</p>
        <input
          className="mpCode"
          aria-label="Room code"
          value={code}
          maxLength={5}
          placeholder="ABCDE"
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
          onKeyDown={(e) => e.key === 'Enter' && code.length === 5 && void join()}
        />
        <button className="primary mpAction" disabled={busy || code.length !== 5} onClick={() => void join()}>
          Join room
        </button>
      </section>
      <p className="muted mpNote">Loot and raid clears need at least one other player or bot in the room.</p>
      {error && <p className="error mpError">{error}</p>}
    </div>
  )
}
