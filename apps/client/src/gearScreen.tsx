import { useEffect, useMemo, useState } from 'react'
import { classColorClass, classLabel, specIcon } from './format'
import {
  type CharacterDto,
  type EnchantInfo,
  type EquippedItemDto,
  type GearItem,
  type GearSlot,
  type StashItemDto,
  type ProfessionId,
  JEWELCRAFTING_GEM_LIMIT,
  professionName,
  type GemInfo,
  type SocketColor,
  type Stats,
} from '@parse-quest/shared'
import { isTinkerEnchant } from '@parse-quest/shared'
import { gearApi, type RandomSuffix } from './api'
import { iconUrl } from './abilityUi'
import { qualityColor, raceLabel, slotLabel, statName, statText } from './format'
import { ItemIcon, ItemTooltip, itemTitle } from './itemUi'
import { GemTooltip, Socket, bestGems, gemFitsAnywhere, gemMatches, professionGems } from './socketUi'

interface Catalog {
  gems: GemInfo[]
  gemsById: Map<number, GemInfo>
  suffixes: Map<number, string>
  reforges: { id: number; from: keyof Stats; to: keyof Stats }[]
  presets: string[]
}

/** Paper-doll layout: two columns of slots with the weapons and trinkets along the bottom. */
const LEFT: GearSlot[] = ['head', 'neck', 'shoulder', 'back', 'chest', 'wrist']
const RIGHT: GearSlot[] = ['hands', 'waist', 'legs', 'feet', 'ring1', 'ring2']
const BOTTOM: GearSlot[] = ['trinket1', 'trinket2', 'mainHand', 'ranged']
const MAGE_BOTTOM: GearSlot[] = ['trinket1', 'trinket2', 'mainHand', 'offHand', 'ranged']

/** Item catalog slot for a gear slot (the item list API uses item slots, the equip API gear slots). */
const itemSlotFor = (slot: GearSlot) =>
  slot === 'ring1' || slot === 'ring2' ? 'ring' : slot === 'trinket1' || slot === 'trinket2' ? 'trinket' : slot

interface Props {
  character: CharacterDto
  onChange: (c: CharacterDto) => void
  /** Buttons shown under the stats (e.g. Create / Cancel while making a character). */
  actions?: { label: string; onClick: () => void; primary?: boolean }[]
}

type Hover = { item: GearItem; equipped?: EquippedItemDto; x: number; y: number }

export function GearScreen({ character, onChange, actions = [] }: Props) {
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [slot, setSlot] = useState<GearSlot>('mainHand')
  const [items, setItems] = useState<StashItemDto[]>([])
  const [enchants, setEnchants] = useState<EnchantInfo[]>([])
  const [filter, setFilter] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hover, setHover] = useState<Hover | null>(null)
  const [socketIndex, setSocketIndex] = useState<number | null>(null)
  const [matchColor, setMatchColor] = useState(true)
  const [gemHover, setGemHover] = useState<{ color: SocketColor; gem?: GemInfo; metaActive?: boolean; x: number; y: number } | null>(null)

  useEffect(() => {
    Promise.all([gearApi.gems(), gearApi.suffixes(), gearApi.reforges(), gearApi.presets()])
      .then(([gems, suffixes, reforges, presets]) =>
        setCatalog({
          gems,
          gemsById: new Map(gems.map((g) => [g.id, g])),
          suffixes: new Map(suffixes.map((s: RandomSuffix) => [s.id, s.name])),
          reforges: reforges.reforges.filter((r): r is { id: number; from: keyof Stats; to: keyof Stats } => !!r.from && !!r.to),
          presets,
        }),
      )
      .catch((e: Error) => setError(e.message))
  }, [])

  useEffect(() => {
    setSocketIndex(null)
    setItems([])
    setEnchants([])
    setFilter('')
    const itemSlot = itemSlotFor(slot)
    gearApi.items(itemSlot).then(setItems).catch((e: Error) => setError(e.message))
    gearApi.enchants(itemSlot).then(setEnchants).catch((e: Error) => setError(e.message))
  }, [slot])

  const run = async (action: () => Promise<CharacterDto>) => {
    setBusy(true)
    setError(null)
    try {
      onChange(await action())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const equipped = character.gear[slot]
  const professions = character.professions
  // the belt buckle gives every belt a socket; blacksmiths get one more on bracers and gloves
  const extraSockets = slot === 'waist' ? 1 : (slot === 'wrist' || slot === 'hands') && professions.includes('blacksmithing') ? 1 : 0
  const socketColors: SocketColor[] = equipped ? [...equipped.item.sockets, ...Array<SocketColor>(extraSockets).fill('prismatic')] : []
  // jewelcrafting gems are unique-equipped: once the limit is worn elsewhere they cannot be offered
  const jcWorn = Object.entries(character.gear).reduce((n, [s, e]) => (s === slot ? n : n + (e.spec.gemIds ?? []).filter((g) => g && catalog?.gemsById.get(g)?.requiredProfession === 'jewelcrafting').length), 0)
  const jcHere = (equipped?.spec.gemIds ?? []).filter((g, i) => g && i !== socketIndex && catalog?.gemsById.get(g)?.requiredProfession === 'jewelcrafting').length
  const jcRoom = jcWorn + jcHere < JEWELCRAFTING_GEM_LIMIT
  const lacks = (need?: ProfessionId) => !!need && !professions.includes(need)
  const equippedItemId = equipped?.item.id
  const shown = useMemo(() => {
    const needle = filter.trim().toLowerCase()
    const wowClass = character.class.toLowerCase()
    return items
      .filter((s) => s.item.classes.includes(wowClass as never))
      .filter((s) => !needle || s.item.name.toLowerCase().includes(needle))
      .sort((a, b) => b.item.itemLevel - a.item.itemLevel || a.item.name.localeCompare(b.item.name))
      .slice(0, 150)
  }, [items, filter, character.class])

  const equipItem = ({ item, randomSuffixId }: StashItemDto) =>
    run(() => gearApi.equip(character.id, slot, { itemId: item.id, randomSuffixId: randomSuffixId ?? item.randomSuffixIds[0], gemIds: item.sockets.map(() => null) }))

  const updateSpec = (patch: Partial<NonNullable<typeof equipped>['spec']>) => {
    if (!equipped) return
    run(() => gearApi.equip(character.id, slot, { ...equipped.spec, ...patch }))
  }

  // Engineering tinkers and Tailoring embroideries stack with the normal enchant, so they have their own choice
  const regularEnchants = enchants.filter((en) => !isTinkerEnchant(en))
  const tinkerOptions = enchants.filter((en) => isTinkerEnchant(en))
  // older saves kept a tinker in the enchant field
  const savedTinker = equipped?.spec.enchantId !== undefined && tinkerOptions.some((t) => t.id === equipped.spec.enchantId) ? equipped.spec.enchantId : undefined
  const enchantValue = savedTinker ? undefined : equipped?.spec.enchantId
  const tinkerValue = equipped?.spec.tinkerId ?? savedTinker

  const reforgeOptions = useMemo(() => {
    if (!equipped || !catalog) return []
    // reforge takes from a stat the piece has and gives to one it does not
    const own = equipped.baseStats
    return catalog.reforges.filter((r) => (own[r.from] ?? 0) > 0 && !(own[r.to] ?? 0))
  }, [equipped, catalog])

  const hoverProps = (item: GearItem | undefined, eq?: EquippedItemDto) =>
    item
      ? {
          onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
            const r = e.currentTarget.getBoundingClientRect()
            setHover({ item, equipped: eq, x: r.right + 8, y: r.top })
          },
          onMouseLeave: () => setHover(null),
        }
      : {}

  const dollSlot = (s: GearSlot) => {
    const e = character.gear[s]
    return (
      <button key={s} className={`dollSlot ${s === slot ? 'selected' : ''} ${e ? '' : 'empty'}`} onClick={() => setSlot(s)} {...hoverProps(e?.item, e)}>
        <ItemIcon icon={e?.item.icon} quality={e?.item.quality} size={46} />
        {e && e.item.sockets.length > 0 && (
          <span className="dollSockets">
            {e.item.sockets.map((color, i) => (
              <Socket key={i} color={color} size={13} gem={catalog?.gemsById.get(e.spec.gemIds?.[i] ?? -1)} />
            ))}
          </span>
        )}
        <span className="dollLabel">{e ? e.item.itemLevel : slotLabel(s)}</span>
      </button>
    )
  }

  const d = character.derived
  const equippedItems = Object.values(character.gear)
  const avgIlvl = equippedItems.length ? Math.round(equippedItems.reduce((sum, e) => sum + e.item.itemLevel, 0) / equippedItems.length) : 0

  return (
    <section className="gear">
      <aside className="frame doll">
        <h3>{character.name}</h3>
        <div className="dollGrid">
          <div className="dollCol">{LEFT.map(dollSlot)}</div>
          <div className="dollCenter">
            <img className="classIcon" src={iconUrl(specIcon(character.class), 'large')} alt="" />
            <div className="muted">{raceLabel(character.race)}</div>
            <div className={classColorClass(character.class)}>{classLabel(character.class)}</div>
            <div className="avgIlvl">{avgIlvl}</div>
            <div className="muted">avg item level</div>
          </div>
          <div className="dollCol">{RIGHT.map(dollSlot)}</div>
        </div>
        <div className="dollBottom">{(character.class === 'mage' ? MAGE_BOTTOM : BOTTOM).map(dollSlot)}</div>

        <div className="presets" hidden={!catalog?.presets.length}>
          <span className="muted">Load preset</span>
          {catalog?.presets.filter((p) => (character.class === 'mage') === p.endsWith('_fire')).map((p) => (
            <button key={p} disabled={busy} onClick={() => run(() => gearApi.applyPreset(character.id, p))}>
              {p === 'starter_fire' ? 'pre-raid' : p.replace(/_arms|_fire|_bis/g, '').replace('_', ' ')}
            </button>
          ))}
        </div>

        <dl className="stats">
          {character.class === 'mage' ? (
            <>
              <dt>Intellect</dt><dd>{Math.round(character.stats.intellect)}</dd>
              <dt>Spell power</dt><dd>{Math.round(d.spellPower ?? 0)}</dd>
              <dt>Hit</dt><dd className={d.caps.hit.ratingNeeded > 0 ? 'bad' : 'good'}>{d.hitPercent.toFixed(2)}% / {d.caps.hit.cap}%</dd>
              <dt>Mana</dt><dd>{Math.round(d.maxMana ?? 0).toLocaleString('en-US')}</dd>
            </>
          ) : (
            <>
              <dt>Strength</dt><dd>{Math.round(character.stats.strength)}</dd>
              <dt>Attack power</dt><dd>{Math.round(d.attackPower)}</dd>
              <dt>Hit</dt><dd className={d.caps.hit.ratingNeeded > 0 ? 'bad' : 'good'}>{d.hitPercent.toFixed(2)}% / {d.caps.hit.cap}%</dd>
              <dt>Expertise</dt><dd className={d.caps.expertise.ratingNeeded > 0 ? 'bad' : 'good'}>{d.expertise.toFixed(1)} / {d.caps.expertise.cap}</dd>
            </>
          )}
          <dt>Crit</dt><dd>{d.critPercent.toFixed(2)}%</dd>
          <dt>Haste</dt><dd>{d.hastePercent.toFixed(2)}%</dd>
          <dt>Mastery</dt><dd>{d.masteryPoints.toFixed(1)}{character.class === 'mage' ? '' : ` (${d.strikesOfOpportunityChance.toFixed(1)}% SoO)`}</dd>
          <dt>Armor</dt><dd>{Math.round(d.armor)}</dd>
        </dl>
        <div className="dollFoot">
        {error && <p className="error">{error}</p>}
        {actions.length > 0 && (
          <div className="actions">
            {actions.map((a) => (
              <button key={a.label} className={a.primary ? 'primary' : ''} disabled={busy} onClick={a.onClick}>
                {a.label}
              </button>
            ))}
          </div>
        )}
        </div>
      </aside>

      <div className="frame picker">
        <h3>{slotLabel(slot)}</h3>
        {equipped && catalog && (
          <div className="editor">
            <div className="editorHead">
              <ItemIcon icon={equipped.item.icon} quality={equipped.item.quality} size={44} />
              <div>
                <strong style={{ color: qualityColor(equipped.item.quality) }}>{itemTitle(equipped.item, equipped.spec.randomSuffixId)}</strong>
                <div className="muted">{statText(equipped.stats)}</div>
              </div>
              <button disabled={busy} onClick={() => run(() => gearApi.unequip(character.id, slot))}>
                Unequip
              </button>
            </div>
            <div className="socketRow">
              {socketColors.length === 0 && <span className="muted">No sockets</span>}
              {socketColors.length > 0 && (
                <>
                {socketColors.map((color, i) => {
                  const gem = catalog.gemsById.get(equipped.spec.gemIds?.[i] ?? -1)
                  return (
                    <Socket
                      key={i}
                      color={color}
                      gem={gem}
                      size={36}
                      selected={socketIndex === i}
                      onClick={() => setSocketIndex(socketIndex === i ? null : i)}
                      onHover={(e) => setGemHover(e ? { color, gem, metaActive: gem?.color === 'meta' ? equipped.metaActive : undefined, x: e.currentTarget.getBoundingClientRect().right + 8, y: e.currentTarget.getBoundingClientRect().top } : null)}
                    />
                  )
                })}
                {equipped.item.sockets.length > 0 && <span className={equipped.socketBonusActive ? 'good' : 'muted'}>Socket bonus: {statText(equipped.item.socketBonus)}{equipped.socketBonusActive ? '' : ' (inactive)'}</span>}
                </>
              )}
            </div>
            {socketIndex !== null && socketColors[socketIndex] && (
              <div className="gemPopover">
              <GemPicker
                color={socketColors[socketIndex]}
                gems={[...bestGems(catalog.gems), ...professionGems(catalog.gems, professions).filter((g) => g.requiredProfession !== 'jewelcrafting' || jcRoom || g.id === equipped.spec.gemIds?.[socketIndex])]}
                current={equipped.spec.gemIds?.[socketIndex] ?? null}
                match={matchColor}
                onMatch={setMatchColor}
                busy={busy}
                onPick={(gemId) => {
                  const gemIds = socketColors.map((_, j) => equipped.spec.gemIds?.[j] ?? null)
                  gemIds[socketIndex] = gemId
                  updateSpec({ gemIds })
                }}
                onHover={setGemHover}
              />
              </div>
            )}
            <div className="editorFields">
              {equipped.item.randomSuffixIds.length === 0 && <span />}
              {equipped.item.randomSuffixIds.length > 0 && (
                <label>
                  Suffix
                  <select value={equipped.spec.randomSuffixId ?? ''} disabled={busy} onChange={(e) => updateSpec({ randomSuffixId: Number(e.target.value) })}>
                    {equipped.item.randomSuffixIds.map((id) => (
                      <option key={id} value={id}>
                        {catalog.suffixes.get(id) ?? id}
                        {(() => { const o = equipped.item.suffixOptions?.find((x) => x.id === id); const t = o ? statText({ ...o.stats, stamina: 0 }) : ''; return t ? ` · ${t}` : '' })()}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Enchant
                <select value={enchantValue ?? ''} disabled={busy} onChange={(e) => updateSpec({ enchantId: e.target.value ? Number(e.target.value) : undefined, ...(savedTinker && equipped.spec.tinkerId === undefined ? { tinkerId: savedTinker } : {}) })}>
                  <option value="">None</option>
                  {regularEnchants.map((en) => (
                    <option key={en.id} value={en.id} disabled={lacks(en.requiredProfession)}>
                      {en.name}{lacks(en.requiredProfession) ? ` (needs ${professionName(en.requiredProfession!)})` : ''}
                    </option>
                  ))}
                </select>
              </label>
              {tinkerOptions.length > 0 && (
                <label>
                  Tinker
                  <select value={tinkerValue ?? ''} disabled={busy} onChange={(e) => updateSpec({ tinkerId: e.target.value ? Number(e.target.value) : undefined, ...(savedTinker ? { enchantId: undefined } : {}) })}>
                    <option value="">None</option>
                    {tinkerOptions.map((en) => (
                      <option key={en.id} value={en.id} disabled={lacks(en.requiredProfession)}>
                        {en.name}{lacks(en.requiredProfession) ? ` (needs ${professionName(en.requiredProfession!)})` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Reforge
                <select value={equipped.spec.reforgeId ?? ''} disabled={busy} onChange={(e) => updateSpec({ reforgeId: e.target.value ? Number(e.target.value) : undefined })}>
                  <option value="">None</option>
                  {reforgeOptions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {statName(r.from)} → {statName(r.to)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        )}

        {!equipped && catalog && <div className="editor editorEmpty"><span className="muted">Nothing equipped in this slot. Pick an item below.</span></div>}
        <input className="search" placeholder="Search items…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <ul className="itemList">
          {shown.map((entry) => {
            const item = entry.item
            return (
            <li key={entry.id}>
              <button className={`${item.id === equippedItemId ? 'selected' : ''} ${lacks(item.requiredProfession) ? 'locked' : ''}`} disabled={busy || lacks(item.requiredProfession)} onClick={() => equipItem(entry)} {...hoverProps(item)}>
                <ItemIcon icon={item.icon} quality={item.quality} size={36} />
                <span className="itemText">
                  <span className="itemName" style={{ color: qualityColor(item.quality) }}>
                    {itemTitle(item, entry.randomSuffixId)}
                  </span>
                  <span className="muted">
                    {item.weapon?.speed ? `${item.weapon.minDamage}-${item.weapon.maxDamage} @ ${item.weapon.speed}s · ` : ''}
                    {statText(item.stats)}
                    {item.randomSuffixIds.length ? <b className="randomEnchant"> Random enchantment, you pick the stats</b> : ''}
                    {lacks(item.requiredProfession) && <b className="needs"> Requires {professionName(item.requiredProfession!)}</b>}
                  </span>
                </span>
                <span className="ilvl">{item.itemLevel}</span>
              </button>
            </li>
            )
          })}
        </ul>
      </div>
      {gemHover && <GemTooltip color={gemHover.color} gem={gemHover.gem} metaActive={gemHover.metaActive} x={gemHover.x} y={gemHover.y} />}
      {hover && <ItemTooltip item={hover.item} equipped={hover.equipped} gems={catalog?.gemsById} professions={professions} setCount={Object.values(character.gear).filter((e) => e.item.setName && e.item.setName === hover.item.setName).length} x={hover.x} y={hover.y} />}
    </section>
  )
}

interface PickerProps {
  color: SocketColor
  gems: GemInfo[]
  current: number | null
  match: boolean
  onMatch: (match: boolean) => void
  busy: boolean
  onPick: (gemId: number | null) => void
  onHover: (h: { color: SocketColor; gem?: GemInfo; x: number; y: number } | null) => void
}

/** The best Cataclysm gems for the selected socket; optionally only the ones that match its colour (for the socket bonus). */
function GemPicker({ color, gems, current, match, onMatch, busy, onPick, onHover }: PickerProps) {
  const shown = gems.filter((g) => (match ? gemMatches(color, g) : gemFitsAnywhere(color, g)))
  return (
    <div className="gemPicker">
      <label className="gemMatch">
        <input type="checkbox" checked={match} disabled={color === 'meta'} onChange={(e) => onMatch(e.target.checked)} />
        Match socket colour
      </label>
      <div className="gemGrid">
        <button className={`gemOption empty ${current === null ? 'selected' : ''}`} disabled={busy} aria-label="Empty socket" onClick={() => onPick(null)}>
          <Socket color={color} size={34} />
        </button>
        {shown.map((g) => (
          <button
            key={g.id}
            className={`gemOption ${current === g.id ? 'selected' : ''}`}
            disabled={busy}
            onClick={() => onPick(g.id)}
            onMouseEnter={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              onHover({ color, gem: g, x: r.right + 8, y: r.top })
            }}
            onMouseLeave={() => onHover(null)}
          >
            <ItemIcon icon={g.icon} quality={g.quality} size={34} />
          </button>
        ))}
      </div>
    </div>
  )
}
