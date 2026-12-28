import type { CharacterDto } from '@parse-quest/shared'
import { classLabel, raceLabel } from './format'
import { EditablePanel } from './prepareScreen'
import { STANDALONE } from './standalone'

const art = (
  <svg className="mpArt" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="9" cy="8" r="3.2" />
    <path d="M2.8 20c0-3.6 2.8-6 6.2-6s6.2 2.4 6.2 6" />
    <circle cx="17.2" cy="9" r="2.5" />
    <path d="M17.5 14.2c2.5.2 4.1 2.1 4.1 4.8" />
  </svg>
)

/** Home-page tile for playing with friends in a shared room. Greyed out in the desktop app. */
export function MultiplayerPanel({ character, onOpen }: { character?: CharacterDto; onOpen: () => void }) {
  if (STANDALONE) {
    return (
      <section className="panel prepPanel multiplayerPanel unavailable" aria-disabled="true" title="Multiplayer is not available in the desktop version yet">
        <div className="prepHead">
          <h2>Multiplayer</h2>
        </div>
        <p className="muted">Pull a boss together with friends in a shared room and see who tops the meter.</p>
        <p className="spWho">Not available in the desktop version yet.</p>
        {art}
      </section>
    )
  }
  return (
    <EditablePanel label="Create or join a room" onEdit={onOpen} className="multiplayerPanel">
      <div className="prepHead">
        <h2>Multiplayer</h2>
      </div>
      <p className="muted">Pull a boss together with friends in a shared room and see who tops the meter.</p>
      <p className="spWho">{character ? `${character.name} · ${raceLabel(character.race)} ${classLabel(character.class)}` : 'You will pick a character first.'}</p>
      {art}
    </EditablePanel>
  )
}
