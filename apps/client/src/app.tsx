import { useCallback, useEffect, useState } from 'react'
import { ARMS_ICON } from './format'
import type { CharacterDto, ClassInfo } from '@parse-quest/shared'
import { api, type TalentData } from './api'
import { CharacterList } from './characterList'
import { DifficultySkulls } from './difficultySkulls'
import { CharacterDialog, RailCharacter } from './characterPicker'
import { CreateFlow } from './createFlow'
import { CustomizePanel } from './customizePanel'
import { EditFlow, type EditTab } from './editFlow'
import { iconUrl } from './abilityUi'
import { averageItemLevel, classLabel, raceLabel } from './format'
import { FightScreen } from './fightScreen'
import { FightSelect } from './fightSelect'
import { RaidSelect } from './raidSelect'
import { raidById } from './raids'
import { MultiplayerPanel } from './multiplayerPanel'
import { MultiplayerScreen } from './multiplayerScreen'
import { STANDALONE } from './standalone'
import { SingleplayerPanel } from './singleplayerPanel'
import { StashPanel } from './stashPanel'
import { StashScreen } from './stashScreen'
import { PrepareScreen } from './prepareScreen'
import { LayoutEditor } from './layoutEditor'
import { PageHeader } from './pageHeader'
import { SettingsDialog } from './settingsPanel'
import { setWornGear } from './itemUi'
import './styles.css'

type View = { name: 'list' } | { name: 'multiplayer' } | { name: 'create' } | { name: 'layout' } | { name: 'stash' } | { name: 'bars'; id: string } | { name: 'prepare'; id: string } | { name: 'fights'; id: string; raid?: string } | { name: 'fight'; id: string; boss: string; room?: string } | { name: 'edit'; id: string; tab: EditTab }

const TABS: { id: EditTab; label: string }[] = [
  { id: 'talents', label: 'Talents' },
  { id: 'gear', label: 'Gear' },
  { id: 'glyphs', label: 'Glyphs' },
  { id: 'consumables', label: 'Consumables' },
  { id: 'professions', label: 'Professions' },
]

const HEADERS: Record<EditTab, { title: [string, string]; lede: string }> = {
  talents: { title: ['Choose your', 'talents'], lede: 'Spend 41 points. Hover a talent for its description; right-click removes a point.' },
  gear: { title: ['Gear', 'up'], lede: 'Pick items for every slot, then gem, enchant and reforge them. Stats update live.' },
  glyphs: { title: ['Choose your', 'glyphs'], lede: 'Up to three glyphs to shape your abilities.' },
  consumables: { title: ['Stock your', 'consumables'], lede: 'Flasks, elixirs, food and potions for the fight.' },
  professions: { title: ['Choose your', 'professions'], lede: 'Two professions unlock gear, gems and enchants.' },
}

/** The view lives in the URL hash so a refresh keeps you where you were: #/create, #/layout, #/edit/<id>/<tab>. */
function parseHash(): View {
  const [, name, id, tab, extra] = window.location.hash.split('/')
  if (name === 'prepare' && id) return { name: 'prepare', id }
  if (name === 'fights' && id) return { name: 'fights', id, raid: tab || undefined }
  if (name === 'create') return { name: 'create' }
  if (name === 'layout') return { name: 'layout' }
  if (name === 'stash') return { name: 'stash' }
  if (name === 'multiplayer' && !STANDALONE) return { name: 'multiplayer' }
  if (name === 'bars' && id) return { name: 'bars', id }
  if (name === 'fight' && id) return { name: 'fight', id, boss: tab === '_' ? '' : tab || 'ragnaros', room: STANDALONE ? undefined : extra || undefined }
  if (name === 'edit' && id) return { name: 'edit', id, tab: TABS.some((t) => t.id === tab) ? (tab as EditTab) : 'gear' }
  return { name: 'list' }
}

const hashFor = (v: View) => (v.name === 'list' ? '' : v.name === 'edit' ? `#/edit/${v.id}/${v.tab}` : v.name === 'bars' ? `#/bars/${v.id}` : v.name === 'fight' ? `#/fight/${v.id}/${v.boss || '_'}${v.room ? `/${v.room}` : ''}` : v.name === 'fights' ? `#/fights/${v.id}${v.raid ? `/${v.raid}` : ''}` : v.name === 'prepare' ? `#/prepare/${v.id}` : `#/${v.name}`)

function App() {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [classes, setClasses] = useState<ClassInfo[] | null>(null)
  const [talents, setTalents] = useState<Record<string, TalentData> | null>(null)
  const [characters, setCharacters] = useState<CharacterDto[]>([])
  const [view, setViewState] = useState<View>(parseHash)
  const setView = useCallback((v: View) => {
    window.history.pushState(null, '', hashFor(v) || window.location.pathname)
    setViewState(v)
  }, [])

  useEffect(() => {
    const onPop = () => setViewState(parseHash())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const [activeId, setActiveId] = useState<string | null>(() => window.localStorage.getItem('parseQuest.activeCharacter'))
  const [pickFor, setPickFor] = useState<'singleplayer' | 'multiplayer' | null>(null)
  const chooseCharacter = useCallback((id: string | null) => {
    setActiveId(id)
    if (id) window.localStorage.setItem('parseQuest.activeCharacter', id)
    else window.localStorage.removeItem('parseQuest.activeCharacter')
  }, [])
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(() => {
    api
      .characters()
      .then((c) => {
        setCharacters(c)
        setError(null)
      })
      .catch((e: Error) => setError(e.message))
  }, [])

  useEffect(() => {
    api
      .classes()
      .then(async (c) => {
        const trees = await Promise.all(c.map((x) => api.talents(x.id)))
        setClasses(c)
        setTalents(Object.fromEntries(c.map((x, i) => [x.id, trees[i]])))
      })
      .catch((e: Error) => setError(e.message))
    refresh()
  }, [refresh])

  const close = () => {
    setView({ name: 'list' })
    refresh()
  }

  const remove = async (character: CharacterDto) => {
    if (!window.confirm(`Delete ${character.name}? This cannot be undone.`)) return
    try {
      await api.deleteCharacter(character.id)
    } catch (e) {
      setError((e as Error).message)
      return
    }
    refresh()
  }

  const ready = classes && talents
  const activeChar = characters.find((c) => c.id === activeId)
  // opening a character's pages makes it the active one
  const viewCharacterId = 'id' in view ? view.id : null
  // the class colour only applies to the pages about the class itself (talents, gear, bars, the fight); raids, lists and menus keep the app colour
  const classScoped = view.name === 'edit' || view.name === 'bars' || view.name === 'prepare' || view.name === 'fight'
  const scopeChar = classScoped && viewCharacterId ? characters.find((c) => c.id === viewCharacterId) : undefined
  useEffect(() => {
    if (scopeChar) document.documentElement.dataset.class = scopeChar.class.toLowerCase()
    else delete document.documentElement.dataset.class
  }, [scopeChar?.class])
  useEffect(() => {
    if (viewCharacterId && characters.some((c) => c.id === viewCharacterId)) chooseCharacter(viewCharacterId)
  }, [viewCharacterId, characters, chooseCharacter])
  // tooltips compare against what the active character wears
  useEffect(() => setWornGear(activeChar?.gear), [activeChar])
  const go = (mode: 'singleplayer' | 'multiplayer', id: string) => setView(mode === 'singleplayer' ? { name: 'fights', id } : { name: 'multiplayer' })
  const openMode = (mode: 'singleplayer' | 'multiplayer') => (activeChar ? go(mode, activeChar.id) : setPickFor(mode))
  /** Switching character in the menu keeps you on the same page, for the new character. */
  const selectCharacter = (id: string | null) => {
    chooseCharacter(id)
    if (!id) {
      if (view.name === 'prepare' || view.name === 'fights' || view.name === 'edit') setView({ name: 'list' })
      return
    }
    if (view.name === 'prepare' || view.name === 'fights' || view.name === 'edit') setView({ ...view, id, ...(view.name === 'fights' ? { raid: undefined } : {}) })
  }
  const editing = view.name === 'edit' ? characters.find((c) => c.id === view.id) : undefined
  const updateCharacter = useCallback((c: CharacterDto) => setCharacters((list) => (list.some((x) => x.id === c.id) ? list.map((x) => (x.id === c.id ? c : x)) : [...list, c])), [])

  if (view.name === 'layout') return <LayoutEditor onClose={() => setView({ name: 'list' })} />
  if (view.name === 'fight') {
    const character = characters.find((c) => c.id === view.id)
    if (!character) return <p className="muted">Loading…</p>
    return <FightScreen key={`${character.id}:${view.boss}:${view.room ?? ''}`} character={character} bossId={view.boss} roomCode={view.room} onLeave={() => setView(view.room ? { name: 'multiplayer' } : { name: 'fights', id: character.id })} />
  }
  if (view.name === 'bars') {
    const character = characters.find((c) => c.id === view.id)
    if (!character) return <p className="muted">Loading…</p>
    return (
      <LayoutEditor
        character={character}
        onClose={() => setView({ name: 'prepare', id: view.id })}
      />
    )
  }

  const flowChar = view.name === 'prepare' || view.name === 'fights' ? characters.find((c) => c.id === view.id) : undefined
  const header =
    view.name === 'list'
      ? { kicker: 'Home', title: ['The', 'Armory'] as [string, string], lede: 'The Firelands burn. Sharpen your rotation and top the meter.' }
      : view.name === 'multiplayer'
        ? { kicker: 'Multiplayer', title: ['Play with', 'friends'] as [string, string], lede: 'Create a room or join a friend’s with its code.' }
      : view.name === 'stash'
        ? { kicker: 'Collection', title: ['Your', 'stash'] as [string, string], lede: 'Every item you own, across all your characters and classes.' }
      : view.name === 'create'
        ? { kicker: 'New character', title: ['Create a', 'character'] as [string, string], lede: 'Choose a class, spend your talents, then gear up.' }
        : view.name === 'prepare' || view.name === 'fights'
          ? {
              kicker: `${flowChar ? `${flowChar.name} · ${raceLabel(flowChar.race)} ${classLabel(flowChar.class)}` : 'Character'}`,
              title: (view.name === 'prepare' ? ['Prepare for', 'battle'] : view.raid ? ['Choose your', 'boss'] : ['Choose your', 'raid']) as [string, string],
              lede: view.name === 'prepare' ? 'Check your gear and talents.' : view.raid ? `${raidById(view.raid)?.name ?? 'Raid'}: pick an encounter to pull.` : 'Pick a raid to step into.',
            }
          : { kicker: editing ? `${editing.name} · ${raceLabel(editing.race)} ${classLabel(editing.class)}` : 'Edit character', ...HEADERS[view.tab] }

  const backTarget =
    view.name === 'fights' && view.raid
      ? () => setView({ name: 'fights', id: view.id })
      : view.name === 'edit'
      ? () => setView({ name: 'prepare', id: view.id })
      : view.name === 'fights' || view.name === 'prepare' || view.name === 'create' || view.name === 'stash' || view.name === 'multiplayer'
        ? () => setView({ name: 'list' })
        : undefined

  const characterList = (
    <CharacterList
      characters={characters}
      error={error}
      onCreate={() => ready && setView({ name: 'create' })}
      races={classes?.find((c) => c.id === (characters.find((x) => x.id === activeId)?.class ?? 'warrior'))?.races ?? []}
      onUpdate={updateCharacter}
      onFight={(id) => setView({ name: 'prepare', id })}
      onDelete={remove}
    />
  )

  return (
    <div className="shell">
      <aside className="rail">
        <button className="brand" onClick={() => setView({ name: 'list' })}>
          <img src="/logo.svg" alt="" />
          <span>
            <b>PARSE QUEST</b>
            <small>CATACLYSM</small>
          </span>
        </button>

        <nav>
          <RailCharacter characters={characters} activeId={activeId} onSelect={selectCharacter} />
          <button className={`railLabel railHome ${view.name === 'list' ? 'active' : ''}`} onClick={() => setView({ name: 'list' })}>
            Home
          </button>
          <button className={`railItem ${view.name === 'prepare' || view.name === 'fights' || view.name === 'edit' ? 'active' : ''}`} onClick={() => openMode('singleplayer')}>
            Singleplayer
          </button>
          <button className={`railItem ${view.name === 'multiplayer' ? 'active' : ''}`} onClick={() => openMode('multiplayer')} disabled={STANDALONE} title={STANDALONE ? 'Multiplayer is not available in the desktop version yet' : undefined}>
            Multiplayer
          </button>
          <button className={`railItem ${view.name === 'stash' ? 'active' : ''}`} onClick={() => setView({ name: 'stash' })}>
            Stash
          </button>

          <div className="railLabel">Interface</div>
          <button className="railItem" onClick={() => setView({ name: 'layout' })}>
            Layout templates
          </button>
        </nav>
        <DifficultySkulls />
        <div className="railFoot">
          <span>v{__APP_VERSION__}</span>
          <button className="railCog" title="Settings" aria-label="Settings" onClick={() => setSettingsOpen(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
          </button>
        </div>
        {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
      </aside>

      <main className={`content ${view.name === 'edit' ? 'compact' : ''}`}>
        <PageHeader kicker={header.kicker} title={header.title} lede={header.lede} onBack={backTarget} />
        {view.name === 'edit' && (
          <nav className="editTabs">
            {TABS.map((t) => (
              <button key={t.id} className={view.tab === t.id ? 'active' : ''} onClick={() => setView({ ...view, tab: t.id })}>
                {t.label}
              </button>
            ))}
            <button onClick={() => setView({ name: 'bars', id: view.id })}>Action bars</button>
          </nav>
        )}
        {view.name === 'multiplayer' && <MultiplayerScreen character={activeChar} onEnter={(room) => activeChar && setView({ name: 'fight', id: activeChar.id, boss: '', room })} />}
        {view.name === 'list' && (
          <>
            {characterList}
            <div className="homeTiles">
              <SingleplayerPanel character={activeChar} onOpen={() => openMode('singleplayer')} />
              <MultiplayerPanel character={activeChar} onOpen={() => openMode('multiplayer')} />
              <StashPanel onOpen={() => setView({ name: 'stash' })} />
            </div>
            <CustomizePanel onCustomize={() => setView({ name: 'layout' })} />
          </>
        )}
        {view.name === 'prepare' && ready && flowChar && (
          <PrepareScreen
            key={flowChar.id}
            character={flowChar}
            talents={talents[flowChar.class] ?? talents.warrior}
            onEditGear={() => setView({ name: 'edit', id: flowChar.id, tab: 'gear' })}
            onEditTalents={() => setView({ name: 'edit', id: flowChar.id, tab: 'talents' })}
            onEditGlyphs={() => setView({ name: 'edit', id: flowChar.id, tab: 'glyphs' })}
            onEditConsumables={() => setView({ name: 'edit', id: flowChar.id, tab: 'consumables' })}
            onEditProfessions={() => setView({ name: 'edit', id: flowChar.id, tab: 'professions' })}
            onEditBars={() => setView({ name: 'bars', id: flowChar.id })}
          />
        )}
        {view.name === 'stash' && <StashScreen />}
        {view.name === 'fights' && flowChar && !view.raid && <RaidSelect cleared={flowChar.cleared} onSelect={(raid) => setView({ name: 'fights', id: flowChar.id, raid })} />}
        {view.name === 'fights' && flowChar && view.raid && <FightSelect raidId={view.raid} equippedIlvl={averageItemLevel(flowChar)} wowClass={flowChar.class} onSelect={(boss) => setView({ name: 'fight', id: flowChar.id, boss })} />}
        {view.name === 'create' && ready && <CreateFlow classes={classes} talents={talents} onFinish={close} />}
        {view.name === 'edit' && ready && <EditFlow key={view.id} characterId={view.id} tab={view.tab} classes={classes} talents={talents} onUpdate={updateCharacter} />}
      </main>
      {pickFor && (
        <CharacterDialog
          characters={characters}
          onCancel={() => setPickFor(null)}
          onCreate={() => {
            setPickFor(null)
            setView({ name: 'create' })
          }}
          onPick={(id) => {
            chooseCharacter(id)
            go(pickFor, id)
            setPickFor(null)
          }}
        />
      )}
    </div>
  )
}

export default App
