import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { MAX_PROFESSIONS, professionInfo, type CharacterDto, type GearSlot } from '@parse-quest/shared'
import { api, gearApi, type TalentData } from './api'
import { iconUrl } from './abilityUi'
import { GlyphWheel } from './glyphBoard'
import { ItemTooltip } from './itemUi'
import { GearDoll, TalentTrees } from './prepareScreen'

interface Props {
  roomCode: string
  characterId: string
  /** Shown while the sheet loads. */
  name: string
  onClose: () => void
}

/** Another player's gear, talents, glyphs and professions, exactly as they will fight with them in this room. Read only. */
export function PlayerSheet({ roomCode, characterId, name, onClose }: Props) {
  const [character, setCharacter] = useState<CharacterDto | null>(null)
  const [talents, setTalents] = useState<TalentData | null>(null)
  const [gems, setGems] = useState<Awaited<ReturnType<typeof gearApi.gems>>>([])
  const [error, setError] = useState<string | null>(null)
  const [hover, setHover] = useState<{ slot: GearSlot; x: number; y: number } | null>(null)

  useEffect(() => {
    let live = true
    Promise.all([api.roomMember(roomCode, characterId), gearApi.gems()])
      .then(async ([c, g]) => {
        const t = await api.talents(c.class)
        if (!live) return
        setCharacter(c)
        setTalents(t)
        setGems(g)
      })
      .catch((e: Error) => live && setError(e.message))
    return () => {
      live = false
    }
  }, [roomCode, characterId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const gemsById = useMemo(() => new Map(gems.map((g) => [g.id, g])), [gems])
  const hovered = hover && character?.gear[hover.slot]

  return createPortal(
    <div className="pickBackdrop" onClick={onClose}>
      <div className="pickDialog sheetDialog" role="dialog" aria-label={`${name}'s gear`} onClick={(e) => e.stopPropagation()}>
        <div className="sheetHead">
          <h2>{character?.name ?? name}</h2>
          <button onClick={onClose} aria-label="Close">
            Close
          </button>
        </div>
        {error && <p className="error">{error}</p>}
        {!character && !error && <p className="muted">Loading…</p>}
        {character && talents && (
          <div className="sheetBody">
            <section>
              <h3>Gear</h3>
              <GearDoll
                character={character}
                onHover={(slot, el) => {
                  if (!slot || !el) return setHover(null)
                  const r = el.getBoundingClientRect()
                  setHover({ slot, x: r.right + 8, y: r.top })
                }}
              />
            </section>
            <section>
              <h3>Talents</h3>
              <TalentTrees character={character} talents={talents} />
            </section>
            <section className="sheetMini">
              <div>
                <h3>Glyphs</h3>
                <GlyphWheel slots={character.glyphSlots} />
              </div>
              <div>
                <h3>Professions</h3>
                <div className="profPanel">
                  {Array.from({ length: MAX_PROFESSIONS }, (_, i) => {
                    const info = character.professions[i] && professionInfo(character.professions[i])
                    return (
                      <div key={i} className={`profMini ${info ? '' : 'empty'}`}>
                        {info ? <img src={iconUrl(info.icon, 'large')} alt="" /> : <span className="profPlus">+</span>}
                        <span>
                          <strong>{info ? info.name : 'None'}</strong>
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            </section>
          </div>
        )}
        {hovered && hover && <ItemTooltip item={hovered.item} equipped={hovered} gems={gemsById} professions={character?.professions} setCount={Object.values(character?.gear ?? {}).filter((e) => e.item.setName && e.item.setName === hovered.item.setName).length} x={hover.x} y={hover.y} />}
      </div>
    </div>,
    document.body,
  )
}
