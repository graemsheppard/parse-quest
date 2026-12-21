import { useEffect, useState } from 'react'
import { classLabel, specIcon } from './format'
import { MAX_PROFESSIONS, professionInfo, type CharacterDto, type ConsumableInfo, type ConsumableKind, type GearSlot, type SpellInfo } from '@parse-quest/shared'
import { api, extrasApi, type TalentData } from './api'
import { loadCharacterBars } from './uiLayout'
import { isMacroSlot, knownSpells } from './macro'
import { GlyphWheel } from './glyphBoard'
import { ItemIcon } from './itemUi'
import { raceLabel, slotLabel } from './format'
import { iconUrl } from './abilityUi'

/** Character-sheet layout: two columns of armour, weapons and trinkets along the bottom. */
const LEFT: GearSlot[] = ['head', 'neck', 'shoulder', 'back', 'chest', 'wrist']
const RIGHT: GearSlot[] = ['hands', 'waist', 'legs', 'feet', 'ring1', 'ring2']
const BOTTOM: GearSlot[] = ['trinket1', 'trinket2', 'mainHand', 'ranged']
const MAGE_BOTTOM: GearSlot[] = ['trinket1', 'trinket2', 'mainHand', 'offHand', 'ranged']

interface Props {
  character: CharacterDto
  talents: TalentData
  onEditGear: () => void
  onEditTalents: () => void
  onEditGlyphs: () => void
  onEditConsumables: () => void
  onEditBars: () => void
  onEditProfessions: () => void
}

const PREVIEW_SPELLS = 12

/** A row of the spells on the character's action bars (or, for a fresh bar, the class's main spells). */
function BarsPreview({ character }: { character: CharacterDto }) {
  const [spells, setSpells] = useState<SpellInfo[]>([])
  useEffect(() => {
    api.spellbook(character.class.toLowerCase(), character.race).then((list) => setSpells(knownSpells(list, character)), () => undefined)
  }, [character.class, character.race])
  const bars = loadCharacterBars(character.id, character.class)
  const byId = new Map(spells.map((s) => [s.id, s]))
  const placed = bars.layout.bars
    .flatMap((bar) => (bars.slots[bar.id] ?? []).map((slot, i) => ({ slot, key: bar.keybinds[i] ?? '' })))
    .filter((p): p is { slot: string; key: string } => !!p.slot && !isMacroSlot(p.slot))
    .flatMap((p) => (byId.has(p.slot) ? [{ spell: byId.get(p.slot)!, key: p.key }] : []))
  const fallback = spells.filter((s) => s.section === 'arms' || s.section === 'general').map((spell, i) => ({ spell, key: String(i + 1) }))
  const shown = (placed.length ? placed : fallback).slice(0, PREVIEW_SPELLS)
  return (
    <div className="barsPreview">
      {shown.map(({ spell, key }, i) => (
        <span key={`${spell.id}${i}`} className="barsPreviewSlot" title={spell.name}>
          <img src={iconUrl(spell.icon, 'medium')} alt="" draggable={false} />
          {key && <span className="slotKey">{key.replace('Shift+', '⇧')}</span>}
        </span>
      ))}
    </div>
  )
}


/** The paper doll: item icons in the character-sheet layout, with the stats that matter in the middle. Hover handlers are optional. */
export function GearDoll({ character, onHover }: { character: CharacterDto; onHover?: (slot: GearSlot | null, el?: HTMLElement) => void }) {
  const equipped = Object.values(character.gear)
  const avgIlvl = equipped.length ? Math.round(equipped.reduce((sum, e) => sum + e.item.itemLevel, 0) / equipped.length) : 0
  const d = character.derived
  const slot = (s: GearSlot) => {
    const e = character.gear[s]
    return (
      <div key={s} className={`prepSlot ${e ? '' : 'empty'}`} onMouseEnter={onHover && e ? (ev) => onHover(s, ev.currentTarget) : undefined} onMouseLeave={onHover ? () => onHover(null) : undefined}>
        <ItemIcon icon={e?.item.icon} quality={e?.item.quality} size={52} />
        <span className="prepSlotLabel">{e ? e.item.itemLevel : slotLabel(s)}</span>
      </div>
    )
  }
  return (
    <>
      <div className="prepDoll">
        <div className="prepDollCol">{LEFT.map(slot)}</div>
        <div className="prepDollCenter">
          <img className="classIcon" src={iconUrl(specIcon(character.class), 'large')} alt="" />
          <div className="inlineIdentity">
            <strong className="inlineName">{character.name}</strong>
            <span className="inlineRace">{raceLabel(character.race)} {classLabel(character.class)}</span>
          </div>
          <div className="avgIlvl">{avgIlvl}</div>
          <div className="prepSub">item level</div>
          <dl className="prepDollStats">
            {character.class === 'mage' ? (
              <>
                <dt>Spell power</dt><dd>{Math.round(d.spellPower ?? 0).toLocaleString('en-US')}</dd>
                <dt>Hit</dt><dd>{d.hitPercent.toFixed(1)}%</dd>
                <dt>Mana</dt><dd>{Math.round(d.maxMana ?? 0).toLocaleString('en-US')}</dd>
              </>
            ) : (
              <>
                <dt>Attack power</dt><dd>{Math.round(d.attackPower).toLocaleString('en-US')}</dd>
                <dt>Hit</dt><dd>{d.hitPercent.toFixed(1)}%</dd>
                <dt>Expertise</dt><dd>{d.expertise.toFixed(0)}</dd>
              </>
            )}
            <dt>Crit</dt><dd>{d.critPercent.toFixed(1)}%</dd>
            <dt>Haste</dt><dd>{d.hastePercent.toFixed(1)}%</dd>
            <dt>Mastery</dt><dd>{Math.round(d.masteryPoints)}</dd>
          </dl>
        </div>
        <div className="prepDollCol">{RIGHT.map(slot)}</div>
      </div>
      <div className="prepDollBottom">{(character.class === 'mage' ? MAGE_BOTTOM : BOTTOM).map(slot)}</div>
    </>
  )
}

/** The three talent trees with the character's points. */
export function TalentTrees({ character, talents }: { character: CharacterDto; talents: TalentData }) {
  const trees = talents.trees.map((tree) => ({
    id: tree.tree,
    name: TREE_NAMES[tree.tree] ?? tree.tree,
    talents: tree.talents,
    rows: Math.max(...tree.talents.map((x) => x.row)) + 1,
    cols: Math.max(...tree.talents.map((x) => x.column)) + 1,
    points: tree.talents.reduce((n, x) => n + (character.talents[x.id] ?? 0), 0),
  }))
  return (
    <div className="prepTrees">
      {trees.map((tree) => (
        <div key={tree.id} className="prepTree">
          <div className="prepTreeName">
            {tree.name} <b>{tree.points}</b>
          </div>
          <div className="prepTreeGrid" style={{ gridTemplateColumns: `repeat(${tree.cols}, 1fr)`, gridTemplateRows: `repeat(${tree.rows}, 1fr)` }}>
            {tree.talents.map((x) => {
              const rank = character.talents[x.id] ?? 0
              return (
                <span key={x.id} className={`prepTalent ${rank === 0 ? 'off' : rank >= x.maxRank ? 'maxed' : ''}`} style={{ gridRow: x.row + 1, gridColumn: x.column + 1 }}>
                  <img src={iconUrl(x.icon, 'medium')} alt="" draggable={false} />
                  {rank > 0 && <i>{rank}</i>}
                </span>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

/** A summary panel that shows an edit overlay on hover and opens the editor for its section on click. */
export function EditablePanel({ label, onEdit, className = '', icon, children }: { label: string; onEdit: () => void; className?: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section
      className={`panel prepPanel editable ${className}`}
      role="button"
      tabIndex={0}
      aria-label={label}
      onClick={onEdit}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          onEdit()
        }
      }}
    >
      {children}
      <div className="editOverlay">
        <span>
          {icon ?? (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 20h4L19 9l-4-4L4 16v4z" />
              <path d="M13.5 6.5l4 4" />
            </svg>
          )}
          {label}
        </span>
      </div>
    </section>
  )
}

const TREE_NAMES: Record<string, string> = { arms: 'Arms', fury: 'Fury', protection: 'Protection', arcane: 'Arcane', fire: 'Fire', frost: 'Frost' }

/** Look over the gear and talents before picking a fight. */
export function PrepareScreen({ character, talents, onEditProfessions, onEditBars, onEditGear, onEditTalents, onEditGlyphs, onEditConsumables }: Props) {
  const [consumables, setConsumables] = useState<ConsumableInfo[]>([])
  useEffect(() => {
    const kinds: ConsumableKind[] = ['flask', 'elixir', 'food', 'potion']
    Promise.all(kinds.map((k) => extrasApi.consumables(k)))
      .then((lists) => setConsumables(lists.flat()))
      .catch(() => undefined)
  }, [])
  const sel = character.consumables
  const named = (id?: number) => consumables.find((c) => c.id === id)
  const consumableRows = [
    { label: 'Flask', item: named(sel.flask) },
    ...(sel.flask ? [] : [{ label: 'Battle elixir', item: named(sel.elixirs?.[0]) }, { label: 'Guardian elixir', item: named(sel.elixirs?.[1]) }]),
    { label: 'Food', item: named(sel.food) },
    { label: 'Pre-pull potion', item: named(sel.prepot) },
    { label: 'Combat potion', item: named(sel.potion) },
  ]

  const spent = talents.trees.reduce((n, tree) => n + tree.talents.reduce((m, x) => m + (character.talents[x.id] ?? 0), 0), 0)

  return (
    <>
      <div className="prepGrid">
        <EditablePanel label="Edit gear" onEdit={onEditGear} className="prepGear">
          <div className="prepHead">
            <h2>Gear</h2>
          </div>
          <GearDoll character={character} />
        </EditablePanel>

        <EditablePanel label="Edit talents" onEdit={onEditTalents}>
          <div className="prepHead">
            <h2>Talents</h2>
          </div>
          <TalentTrees character={character} talents={talents} />
          {spent < talents.totalPoints && <p className="error">{talents.totalPoints - spent} talent points unspent.</p>}
        </EditablePanel>

        <div className="prepSplit">
          <EditablePanel label="Edit glyphs" onEdit={onEditGlyphs}>
            <div className="prepHead">
              <h2>Glyphs</h2>
            </div>
            <GlyphWheel slots={character.glyphSlots} />
          </EditablePanel>

          <EditablePanel label="Edit consumables" onEdit={onEditConsumables}>
            <div className="prepHead">
              <h2>Consumables</h2>
            </div>
            <ul className="prepConsumables">
              {consumableRows.map((row) => (
                <li key={row.label} className={row.item ? '' : 'empty'}>
                  {row.item ? <ItemIcon icon={row.item.icon} quality={2} size={30} /> : <span className="glyphBlank" />}
                  <span>
                    <small>{row.label}</small>
                    {row.item?.name ?? 'None'}
                  </span>
                </li>
              ))}
            </ul>
          </EditablePanel>
        </div>

        <div className="prepSplit prepWide">
          <EditablePanel label="Edit action bars" onEdit={onEditBars}>
            <div className="prepHead">
              <h2>Action bars</h2>
            </div>
            <BarsPreview character={character} />
          </EditablePanel>

          <EditablePanel label="Edit professions" onEdit={onEditProfessions}>
            <div className="prepHead">
              <h2>Professions</h2>
            </div>
            <div className="profPanel">
              {Array.from({ length: MAX_PROFESSIONS }, (_, i) => {
                const info = character.professions[i] && professionInfo(character.professions[i])
                return (
                  <div key={i} className={`profMini ${info ? '' : 'empty'}`}>
                    {info ? <img src={iconUrl(info.icon, 'large')} alt="" /> : <span className="profPlus">+</span>}
                    <span>
                      <small>{i === 0 ? 'First' : 'Second'}</small>
                      <strong>{info ? info.name : 'None'}</strong>
                    </span>
                  </div>
                )
              })}
            </div>
          </EditablePanel>
        </div>
      </div>
    </>
  )
}
