import type { CharacterDto } from '@parse-quest/shared'
import { classLabel, raceLabel } from './format'
import { EditablePanel } from './prepareScreen'

const controller = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7.5 6.5h9a4.5 4.5 0 014.4 3.6l1 5.4a2.6 2.6 0 01-4.5 2.1l-1.9-2.3h-7l-1.9 2.3a2.6 2.6 0 01-4.5-2.1l1-5.4A4.5 4.5 0 017.5 6.5z" />
    <path d="M8 9.5v3M6.5 11h3" />
    <circle cx="15.6" cy="10" r=".9" />
    <circle cx="17.8" cy="12" r=".9" />
  </svg>
)

/** Home-page tile that heads straight for the raid list with the selected character. */
export function SingleplayerPanel({ character, onOpen }: { character?: CharacterDto; onOpen: () => void }) {
  return (
    <EditablePanel label="Choose a raid" onEdit={onOpen} icon={controller} className="singleplayerPanel">
      <div className="prepHead">
        <h2>Singleplayer</h2>
      </div>
      <p className="muted">Take on the raid bosses, one pull at a time.</p>
      <p className="spWho">{character ? `${character.name} · ${raceLabel(character.race)} ${classLabel(character.class)}` : 'You will pick a character first.'}</p>
      <svg className="mpArt" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7.5 6.5h9a4.5 4.5 0 014.4 3.6l1 5.4a2.6 2.6 0 01-4.5 2.1l-1.9-2.3h-7l-1.9 2.3a2.6 2.6 0 01-4.5-2.1l1-5.4A4.5 4.5 0 017.5 6.5z" />
    <path d="M8 9.5v3M6.5 11h3" />
    <circle cx="15.6" cy="10" r=".9" />
    <circle cx="17.8" cy="12" r=".9" />
      </svg>
    </EditablePanel>
  )
}
