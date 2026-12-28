import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { specIcon } from './format'
import { bossName as bossNameOf, effectAuraKey, damageSchool, difficultyAt, raidOfBoss, type AbilityId, type AbilityInfo, type CharacterDto, type CombatEvent, type FightResult, type LootDto, type RoomDto, type FightSnapshot, type ServerMessage, type SpellInfo } from '@parse-quest/shared'
import { bossImage, bossMeta } from './bossInfo'
import { AbilityTooltip, iconUrl } from './abilityUi'
import { AURA_INFO } from './auraInfo'
import { api } from './api'
import { loadDifficulty } from './difficultySkulls'
import { currentProfile, recordChosenItem, recordFightRewards } from './profile'
import { playAbilitySound, preloadSounds } from './sound'
import { qualityColor, statText } from './format'
import { ItemIcon, ItemTooltip } from './itemUi'
import { AURA_ICONS, SCHOOL_COLORS, SOURCE_ICONS, TARGET_DEBUFFS } from './auraIcons'
import { MACRO_PREFIX, UNKNOWN_ICON, knownSpells, isMacroSlot, macroCasts, macroTargets, resolveMacro, withTrinkets, type MacroEnv } from './macro'
import { PlayerSheet } from './playerSheet'
import { RoomLobby } from './roomLobby'
import { DpsMeterRows, type MeterMode, type MeterRow } from './dpsMeter'
import { UnitFrame, type Aura } from './unitFrame'
import {
  STANCE_IDS,
  barCols,
  barHeightCqw,
  barWidthCqw,
  gapCqw,
  keyCombo,
  loadCharacterBars,
  slotCqw,
  stanceShape,
} from './uiLayout'

/** Warrior abilities ignore haste, so the global cooldown is always 1.5s (same as the server). */
const GCD_MS = 1500

const compact = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(Math.round(n)))

const FLOATER_MS = 1500
const WARNING_MS = 1800
const PRESS_MS = 150
/** Seconds between pressing Pull and the fight starting. */
const PULL_COUNTDOWN = 10
const MAX_FLOATERS = 40

type Phase = 'connecting' | 'ready' | 'running' | 'finished' | 'error'

interface Floater {
  id: number
  text: string
  kind: 'auto' | 'ability' | 'miss'
  crit: boolean
  /** Horizontal offset from the boss centre, in cqw. */
  dx: number
  /** Vertical start offset in cqw, so numbers landing together don't stack exactly. */
  dy: number
}

interface Props {
  character: CharacterDto
  /** Encounter id from the server's boss list. */
  bossId: string
  /** Join this shared room instead of making a private one with two AI players. */
  roomCode?: string
  onLeave: () => void
}

const REASONS: Record<string, string> = { prepull: 'Not usable before the pull', rage: 'Not enough rage', mana: 'Not enough mana', cooldown: 'Not ready yet', gcd: 'Not ready yet', casting: 'Busy casting', combat: 'Only usable on the pull', stance: 'Wrong stance', unusable: 'Not usable right now', talent: 'Talent not learned' }

/** Everything the screen draws is derived from this, advanced smoothly between the server's 100 ms snapshots. */
interface Live {
  snapshot: FightSnapshot | null
  /** serverTime - performance.now(), smoothed so network jitter doesn't make timers stutter. */
  offset: number | null
  cooldownTotal: Record<string, number>
}

export function FightScreen({ character, bossId: initialBossId, roomCode, onLeave }: Props) {
  const [phase, setPhase] = useState<Phase>('connecting')
  const [message, setMessage] = useState('')
  const [result, setResult] = useState<FightResult | null>(null)
  const [loot, setLoot] = useState<LootDto[]>([])
  /** Token id -> the item picked with it. */
  const [picked, setPicked] = useState<Record<number, number>>({})
  const [abilities, setAbilities] = useState<Map<string, AbilityInfo>>(new Map())
  // every class's abilities, so the damage meter can name and draw other players' spells
  const [allAbilities, setAllAbilities] = useState<Map<string, AbilityInfo>>(new Map())
  const [spells, setSpells] = useState<Map<string, SpellInfo>>(new Map())
  const [floaters, setFloaters] = useState<Floater[]>([])
  const [warning, setWarning] = useState<{ id: number; text: string } | null>(null)
  const [meterRows, setMeterRows] = useState<MeterRow[]>([])
  const [tip, setTip] = useState<(({ kind: 'aura'; name: string; text: string; debuff?: boolean; auraId?: string } | { kind: 'ability'; ability: AbilityInfo; keybind: string }) & { x: number; y: number }) | null>(null)
  const [lootHover, setLootHover] = useState<{ loot: LootDto; x: number; y: number } | null>(null)
  const meterSecond = useRef(-1)
  const [meterMode, setMeterModeState] = useState<MeterMode>(() => (localStorage.getItem('parseQuest.meterMode') === 'damage' ? 'damage' : 'dps'))
  const setMeterMode = (mode: MeterMode) => {
    localStorage.setItem('parseQuest.meterMode', mode)
    setMeterModeState(mode)
  }
  /** The player whose ability breakdown is showing, and the meter row it hangs off. */
  const [breakdown, setBreakdown] = useState<{ id: string; rect: DOMRect } | null>(null)
  const [pressed, setPressed] = useState<Set<string>>(new Set())
  const lastWarning = useRef({ text: '', at: 0 })
  const [, setFrame] = useState(0)
  const [attempt, setAttempt] = useState(0)
  /** The shared room's state: who is in it, who hosts and the rules. Only for rooms you join by code. */
  const [room, setRoom] = useState<RoomDto | null>(null)
  const hostRef = useRef<string | null>(null)
  /** In a shared room the host locks the boss in after the players have joined, and may change it before the pull. */
  const bossId = room?.bossId ?? initialBossId
  const bossIdRef = useRef(bossId)
  bossIdRef.current = bossId
  const bossName = !bossId ? '' : bossId === 'training-dummy' ? 'Training Dummy' : bossId === 'raid-boss' ? 'Raid Boss' : bossNameOf(bossId)
  const bossZone = raidOfBoss(bossId)?.name ?? ''
  const [choosing, setChoosing] = useState(false)
  const [lobbyError, setLobbyError] = useState<string | null>(null)
  const [viewing, setViewing] = useState<{ id: string; name: string } | null>(null)

  const isMage = character.class === 'mage'
  const bars = useMemo(() => loadCharacterBars(character.id, character.class), [character.id, character.class])
  const live = useRef<Live>({ snapshot: null, offset: null, cooldownTotal: {} })
  const socket = useRef<WebSocket | null>(null)
  const phaseRef = useRef<Phase>('connecting')
  const floaterId = useRef(0)

  const setPhaseBoth = (p: Phase) => {
    phaseRef.current = p
    setPhase(p)
  }

  useEffect(() => {
    api.abilities(character.class.toLowerCase()).then((list) => {
      setAbilities(new Map(list.map((a) => [a.id, a])))
      preloadSounds(['auto_attack', 'mind_flay', ...list.map((a) => a.id)])
    }, () => undefined)
    api.spellbook(character.class.toLowerCase(), character.race).then((list) => setSpells(new Map(withTrinkets(knownSpells(list, character), character).map((s) => [s.id, s]))), () => undefined)
  }, [character.class, character.race, character.gear.trinket1?.item?.id, character.gear.trinket2?.item?.id])

  useEffect(() => {
    Promise.all(['warrior', 'mage'].map((c) => api.abilities(c))).then((lists) => setAllAbilities(new Map(lists.flat().map((a) => [a.id, a]))), () => undefined)
  }, [])

  const addFloater = useCallback((text: string, kind: Floater['kind'], crit = false) => {
    const id = ++floaterId.current
    // auto attacks scroll up the left of the boss, abilities up the right
    const side = kind === 'auto' ? -1 : kind === 'ability' ? 1 : 0
    const dx = side * (3 + Math.random() * 11) + (side === 0 ? (Math.random() - 0.5) * 6 : 0)
    const dy = (Math.random() - 0.5) * 4
    setFloaters((list) => [...list.slice(-(MAX_FLOATERS - 1)), { id, text, kind, crit, dx, dy }])
    window.setTimeout(() => setFloaters((list) => list.filter((f) => f.id !== id)), FLOATER_MS)
  }, [])

  /** Errors show in one fixed spot; the same message isn't repeated while it is still on screen. */
  const warn = useCallback((text: string) => {
    const now = performance.now()
    if (lastWarning.current.text === text && now - lastWarning.current.at < WARNING_MS) return
    lastWarning.current = { text, at: now }
    const id = ++floaterId.current
    setWarning({ id, text })
    window.setTimeout(() => setWarning((w) => (w?.id === id ? null : w)), WARNING_MS)
  }, [])

  const handleEvents = useCallback(
    (events: CombatEvent[]) => {
      for (const e of events) {
        if (e.sourceId !== character.id) continue
        if (e.type === 'cast' && e.abilityId) playAbilitySound(e.abilityId)
        if (e.type === 'damage' && e.amount !== undefined) {
          addFloater(Math.round(e.amount).toLocaleString('en-US'), e.abilityId === 'auto_attack' ? 'auto' : 'ability', !!e.crit)
        } else if (e.type === 'miss' || e.type === 'dodge') {
          addFloater(e.type === 'miss' ? 'Miss' : 'Dodge', 'miss')
        } else if (e.type === 'cast_failed') {
          warn(REASONS[e.reason ?? ''] ?? 'Cannot cast')
        }
      }
    },
    [addFloater, warn, character.id],
  )

  // connect: make a private room, join it and wait for the pull
  useEffect(() => {
    let cancelled = false
    let ws: WebSocket | null = null
    // deferred so React's dev-mode double mount never opens a connection that is torn down straight away
    const timer = window.setTimeout(async () => {
      try {
        let code = roomCode
        if (!code) {
          const created = await api.createRoom(initialBossId, undefined, loadDifficulty())
          if (cancelled) return
          // two rivals: John plays the list well, Hank plays it badly
          await api.addBot(created.code, 'John Bot', 'perfect', character.class.toLowerCase())
          await api.addBot(created.code, 'Hank Bot', 'sloppy', character.class.toLowerCase())
          code = created.code
        }
        if (cancelled) return
        const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws'
        ws = new WebSocket(`${scheme}://${window.location.host}/ws?room=${code}&character=${character.id}`)
        socket.current = ws
        ws.onopen = () => {
          if (cancelled) return
          // progress is kept in this browser, so the server is told who is joining and shown their profile
          ws?.send(JSON.stringify({ type: 'hello', characterId: character.id, profile: currentProfile() }))
          setPhaseBoth('ready')
        }
        ws.onclose = (ev) => {
          if (cancelled || phaseRef.current === 'finished') return
          setMessage(ev.reason || 'Connection to the server was lost')
          setPhaseBoth('error')
        }
        ws.onmessage = (ev) => {
          const msg = JSON.parse(ev.data as string) as ServerMessage
          if (msg.type === 'room_state') {
            hostRef.current = msg.room.hostId
            setRoom(msg.room)
          } else if (msg.type === 'fight_started' || msg.type === 'tick') {
            const mine = msg.snapshot.players.find((p) => p.id === character.id)
            if (mine) {
              for (const [id, ms] of Object.entries(mine.cooldowns)) {
                if (ms && ms > (live.current.cooldownTotal[id] ?? 0)) live.current.cooldownTotal[id] = ms
              }
            }
            const sample = msg.snapshot.t - performance.now()
            const offset = live.current.offset
            live.current.offset = offset === null || Math.abs(sample - offset) > 400 ? sample : offset + (sample - offset) * 0.08
            live.current.snapshot = msg.snapshot
            // the DPS meter refreshes once a second, in whole numbers
            const second = Math.floor(msg.snapshot.t / 1000)
            if (second !== meterSecond.current) {
              meterSecond.current = second
              setMeterRows(
                msg.snapshot.players
                  .slice()
                  .sort((a, b) => b.damage - a.damage)
                  .slice(0, 10)
                  .map((p) => ({ id: p.id, name: p.name, dps: Math.round(p.dps), damage: Math.round(p.damage), you: p.id === character.id, wowClass: p.wowClass })),
              )
            }
            if (msg.type === 'fight_started') setPhaseBoth('running')
            // the server runs the countdown (t counts up to 0 at the pull), so buffs can be cast during it
            const left = msg.snapshot.t < 0 ? Math.ceil(-msg.snapshot.t / 1000) : null
            countdownRef.current = left
            setCountdown(left)
            handleEvents(msg.snapshot.events)
          } else if (msg.type === 'pull_cancelled') {
            countdownRef.current = null
            setCountdown(null)
            live.current = { snapshot: null, offset: null, cooldownTotal: {} }
            setPhaseBoth('ready')
          } else if (msg.type === 'fight_ended') {
            // loot and the clear are kept in this browser's profile
            recordFightRewards(character.id, bossIdRef.current, msg.loot?.[character.id] ?? [], msg.cleared?.includes(character.id) ?? false)
            setResult(msg.result)
            setLoot(msg.loot?.[character.id] ?? [])
            setPhaseBoth('finished')
          } else if (msg.type === 'error') {
            warn(msg.message)
            setLobbyError(msg.message)
          }
        }
      } catch (error) {
        if (cancelled) return
        setMessage(error instanceof Error ? error.message : 'Could not start a fight')
        setPhaseBoth('error')
      }
    }, 0)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      ws?.close()
      socket.current = null
    }
  }, [character.id, initialBossId, roomCode, attempt, warn, handleEvents])

  // redraw every frame while a fight is on so cooldown sweeps move smoothly
  useEffect(() => {
    if (phase !== 'running') return
    let raf = 0
    const loop = () => {
      setFrame((f) => (f + 1) % 1_000_000)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [phase])

  const pull = useCallback(() => {
    // in a shared room only the host pulls
    if (roomCode && (hostRef.current !== character.id || !bossIdRef.current)) return
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify({ type: 'start_fight' }))
  }, [roomCode, character.id])

  const [countdown, setCountdown] = useState<number | null>(null)
  const countdownRef = useRef<number | null>(null)
  /** Calls off the pull; the server puts the room back to waiting and tells us. */
  const cancelPull = useCallback(() => {
    if (roomCode && hostRef.current !== character.id) return
    if (countdownRef.current !== null && socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify({ type: 'cancel_pull' }))
  }, [roomCode, character.id])
  /** Pull timer: counts down, then starts the fight. */
  const startPull = useCallback(() => {
    if (phaseRef.current === 'ready') pull()
  }, [pull])

  const macroTargetMap = useMemo(() => macroTargets([...spells.values()], character), [spells, character])
  /** What a macro resolves to given the stance and combat state of the latest snapshot. */
  const macroEnv = useCallback((): MacroEnv => {
    const mine = live.current.snapshot?.players.find((p) => p.id === character.id)
    return { targets: macroTargetMap, stance: mine?.stance ?? null, inCombat: phaseRef.current === 'running' }
  }, [macroTargetMap, character.id])
  const onGcd = useCallback((id: string) => !!abilities.get(id)?.gcd, [abilities])

  const castSpell = useCallback(
    (slot: string | null | undefined) => {
      if (!slot || phaseRef.current !== 'running') return
      // macros are resolved here (stance, combat), but every resulting cast goes to the server, which alone decides whether it happens
      const ids = isMacroSlot(slot)
        ? macroCasts(resolveMacro(bars.macros[slot.slice(MACRO_PREFIX.length)]?.body ?? '', macroEnv()).actions, onGcd)
        : [slot]
      for (const abilityId of ids) socket.current?.send(JSON.stringify({ type: 'cast', abilityId }))
    },
    [bars, macroEnv, onGcd],
  )

  // keybinds: bar buttons and the stance bar
  const keyMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const bar of bars.layout.bars) {
      bar.keybinds.forEach((key, i) => {
        const spell = bars.slots[bar.id]?.[i]
        if (key && spell) map.set(key, spell)
      })
    }
    if (!isMage) bars.layout.stanceBar.keybinds.forEach((key, i) => key && map.set(key, STANCE_IDS[i]))
    return map
  }, [bars])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return
      if (e.key === 'Escape' && countdownRef.current !== null) {
        cancelPull()
        return
      }
      if (phaseRef.current === 'ready') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          startPull()
        } else if (e.key === 'Escape') {
          cancelPull()
        }
        return
      }
      const combo = keyCombo(e)
      const spell = combo && keyMap.get(combo)
      if (!spell) return
      e.preventDefault()
      // show the press whether or not the server lets the cast through
      setPressed((s) => new Set(s).add(combo))
      window.setTimeout(() => setPressed((s) => { const n = new Set(s); n.delete(combo); return n }), PRESS_MS)
      castSpell(spell)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [keyMap, castSpell, startPull, cancelPull])

  // ---------------------------------------------------------------- derived, per frame
  const snapshot = live.current.snapshot
  const running = phase === 'running'
  // time since the snapshot's own timestamp, on the smoothed server clock
  const elapsed = running && snapshot && live.current.offset !== null ? Math.max(0, performance.now() + live.current.offset - snapshot.t) : 0
  const me = snapshot?.players.find((p) => p.id === character.id)
  const remaining = (ms: number) => Math.max(0, ms - elapsed)
  const gcdLeft = me ? remaining(me.gcdRemainingMs) : 0
  // the length of the current global cooldown: fixed for a warrior, hasted for a mage
  const gcdTotal = useRef(GCD_MS)
  const lastGcd = useRef(0)
  if (me && me.gcdRemainingMs > lastGcd.current + 50) gcdTotal.current = isMage ? me.gcdRemainingMs : GCD_MS
  lastGcd.current = me?.gcdRemainingMs ?? 0
  const bossHp = snapshot ? snapshot.boss.hp : 1
  const bossMax = snapshot ? snapshot.boss.maxHp : 1
  const seconds = snapshot ? snapshot.t / 1000 + (running ? elapsed / 1000 : 0) : 0

  // a trinket's buff takes the trinket's own icon
  const trinketAuraIcons = useMemo(() => {
    const icons = new Map<string, string>()
    for (const slot of ['trinket1', 'trinket2', 'mainHand'] as const) {
      const item = character.gear[slot]?.item
      if (item?.effect && item.icon) icons.set(effectAuraKey(item.effect.name, item.effect.onUse), item.icon)
    }
    return icons
  }, [character.gear])
  // a trinket's proc says what it gives
  const trinketAuraTips = useMemo(() => {
    const tips = new Map<string, { name: string; text: (stacks: number) => string }>()
    for (const slot of ['trinket1', 'trinket2', 'mainHand'] as const) {
      const effect = character.gear[slot]?.item.effect
      if (!effect) continue
      const secs = effect.durationMs ? ` for ${Math.round(effect.durationMs / 1000)} sec` : ''
      const max = effect.maxStacks ?? 1
      tips.set(effectAuraKey(effect.name, effect.onUse), {
        name: effect.name,
        // a stacking proc says what each stack gives and what all of them give together
        text: (stacks) => (max > 1 ? `${statText(effect.stats)} per stack${secs}, refreshed by every stack. Stacks up to ${max} times.${stacks > 1 ? ` Now ${stacks} stacks: ${statText(Object.fromEntries(Object.entries(effect.stats).map(([k, v]) => [k, (v as number) * stacks])))}.` : ''}` : `${statText(effect.stats)}${secs}.`),
      })
    }
    return tips
  }, [character.gear])
  const auraTip = (id: string, stacks = 1) => {
    const trinketTip = trinketAuraTips.get(id)
    const info = AURA_INFO[id] ?? (trinketTip && { name: trinketTip.name, text: trinketTip.text(stacks) })
    if (info) return info
    const ability = abilities.get(id as AbilityId)
    return { name: ability?.name ?? id.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()), text: ability?.description ?? '' }
  }
  const hoverAura = (aura: Aura | null, el: HTMLElement) => {
    if (!aura?.tip) return setTip(null)
    const r = el.getBoundingClientRect()
    setTip({ kind: 'aura', ...aura.tip, auraId: aura.id, debuff: aura.debuff, x: r.left, y: r.bottom + 8 })
  }
  const auraIcon = (id: string) => AURA_ICONS[id] ?? spells.get(id)?.icon ?? trinketAuraIcons.get(id) ?? 'inv_misc_questionmark'
  const auraText = (ms: number) => {
    const left = Math.max(0, remaining(ms))
    if (ms >= 3_600_000) return '' // lasts until something ends it (armors, Heating Up)
    return left >= 60_000 ? `${Math.ceil(left / 60_000)}m` : left >= 10_000 ? String(Math.ceil(left / 1000)) : (left / 1000).toFixed(1)
  }
  const playerAuras: Aura[] = (me?.buffs ?? [])
    .filter((b) => !TARGET_DEBUFFS.has(b.id))
    .map((b) => ({ id: b.id, icon: auraIcon(b.id), stacks: b.stacks, text: auraText(b.remainingMs), tip: auraTip(b.id, b.stacks) }))
  const targetAuras: Aura[] = [
    ...(me?.buffs ?? []).filter((b) => TARGET_DEBUFFS.has(b.id)).map((b) => ({ id: b.id, icon: auraIcon(b.id), stacks: b.stacks, text: auraText(b.remainingMs), debuff: true, tip: auraTip(b.id, b.stacks) })),
    ...(me && me.rendRemainingMs > 0 ? [{ id: 'rend', icon: auraIcon('rend'), text: auraText(me.rendRemainingMs), debuff: true, tip: auraTip('rend') }] : []),
    ...(me && me.deepWoundsRemainingMs > 0 ? [{ id: 'deep_wounds', icon: auraIcon('deep_wounds'), text: auraText(me.deepWoundsRemainingMs), debuff: true, tip: auraTip('deep_wounds') }] : []),
  ]

  const sourceName = (id: string) => (abilities.get(id) ?? allAbilities.get(id))?.name ?? id.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

  function slotState(spellId: string | null | undefined) {
    if (!spellId || !me) return { sweep: 0, text: '', usable: true, blocked: false, active: false }
    const info = abilities.get(spellId)
    const cooldown = remaining((me.cooldowns as Record<string, number | undefined>)[spellId] ?? 0)
    const onGcd = !!info?.gcd || spellId.endsWith('_stance')
    let sweep = 0
    let text = ''
    if (cooldown > 0 && cooldown >= (onGcd ? gcdLeft : 0)) {
      const total = Math.max(live.current.cooldownTotal[spellId] ?? 0, info?.cooldownMs ?? 0, cooldown)
      sweep = cooldown / total
      text = cooldown >= 10_000 ? String(Math.ceil(cooldown / 1000)) : cooldown >= 1500 ? (cooldown / 1000).toFixed(0) : (cooldown / 1000).toFixed(1)
    } else if (onGcd && gcdLeft > 0) {
      sweep = gcdLeft / Math.max(gcdLeft, gcdTotal.current)
    }
    const usable = !info || (info.manaCost ? (me.mana ?? 0) >= info.manaCost || (spellId === 'pyroblast' && me.buffs.some((b) => b.id === 'hot_streak')) : me.rage >= info.rageCost)
    const blocked = me.blocked.includes(spellId as AbilityId)
    const active = (spellId === 'battle_stance' && me.stance === 'battle') || (spellId === 'berserker_stance' && me.stance === 'berserker') || (spellId === 'defensive_stance' && me.stance === 'defensive')
    return { sweep: Math.min(1, sweep), text, usable, blocked, active }
  }

  /** What a button shows: a spell, or a macro with the spell it currently points at. */
  function slotLook(slot: string | null | undefined): { abilityId: string | null; icon: string | null; name: string; macroName?: string } {
    if (!slot) return { abilityId: null, icon: null, name: '' }
    if (isMacroSlot(slot)) {
      const macro = bars.macros[slot.slice(MACRO_PREFIX.length)]
      if (!macro) return { abilityId: null, icon: null, name: '' }
      const shown = resolveMacro(macro.body, macroEnv()).shown
      const icon = shown?.icon ?? (macro.icon ? spells.get(macro.icon)?.icon : undefined) ?? UNKNOWN_ICON
      return { abilityId: shown?.id ?? macro.icon ?? null, icon, name: macro.name, macroName: macro.name }
    }
    const spell = spells.get(slot)
    return { abilityId: slot, icon: spell?.icon ?? null, name: spell?.name ?? '' }
  }

  function renderSlot(spellId: string | null | undefined, key: string, shape: { scale: number }, k: string | number) {
    const look = slotLook(spellId)
    const st = slotState(look.abilityId)
    return (
      <div
        key={k}
        className={`barSlot fightSlot ${look.icon ? 'filled' : ''} ${st.active ? 'active' : ''} ${!st.usable ? 'noRage' : ''} ${st.blocked ? 'blocked' : ''} ${key && pressed.has(key) ? 'pressed' : ''}`}
        style={{ height: `${slotCqw(shape)}cqw` }}
        onPointerDown={(e) => {
          e.preventDefault()
          castSpell(spellId)
        }}
        onMouseEnter={(e) => {
          const ability = look.abilityId ? abilities.get(look.abilityId as AbilityId) : undefined
          if (!ability) return
          const r = e.currentTarget.getBoundingClientRect()
          setTip({ kind: 'ability', ability, keybind: key.replace('Shift+', '⇧'), x: r.left, y: r.top - 150 })
        }}
        onMouseLeave={() => setTip(null)}
      >
        {look.icon && <img className="slotIcon" src={iconUrl(look.icon, 'medium')} alt={look.name} draggable={false} />}
        {look.macroName && <span className="slotMacroName">{look.macroName}</span>}
        {st.sweep > 0 && <span className="cdSweep" style={{ '--p': st.sweep } as React.CSSProperties} />}
        {st.text && <span className="cdText">{st.text}</span>}
        <span className="slotKey">{key.replace('Shift+', '⇧')}</span>
      </div>
    )
  }

  const casting = me?.casting
  const castLeft = casting ? Math.max(0, remaining(casting.remainingMs)) : 0
  const cast = casting
    ? {
        icon: spells.get(casting.abilityId)?.icon ?? 'inv_misc_questionmark',
        name: abilities.get(casting.abilityId)?.name ?? casting.abilityId,
        progress: casting.totalMs > 0 ? 1 - castLeft / casting.totalMs : 0,
        timeLeft: (castLeft / 1000).toFixed(1),
      }
    : undefined

  if (roomCode && room && phase === 'ready' && (!room.bossId || choosing)) {
    return (
      <>
        <RoomLobby
          room={room}
          me={character}
          error={lobbyError}
          onView={(id, name) => setViewing({ id, name })}
          onSelectBoss={(boss) => {
            setLobbyError(null)
            setChoosing(false)
            if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify({ type: 'select_boss', bossId: boss }))
          }}
          onCancel={room.bossId ? () => setChoosing(false) : undefined}
          onLeave={onLeave}
        />
        {viewing && <PlayerSheet roomCode={roomCode} characterId={viewing.id} name={viewing.name} onClose={() => setViewing(null)} />}
      </>
    )
  }

  return (
    <div className="fightScreen" style={{ '--bossImg': `url(${bossMeta(bossId).art ?? bossImage(bossId)})` } as React.CSSProperties}>
      <div className="fightBackdrop" />
      <div className="fightVignette" />

      <div className="fightCanvas">
        <div className="fightClock">
          {running || phase === 'finished' ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}` : ''}
        </div>

        <button className="fightLeave" onClick={onLeave} title="Leave fight" aria-label="Leave fight">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 21h4a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-4M8 17l-5-5 5-5M3 12h12" /></svg>
        </button>

        <div className="floatLayer">
          {floaters.map((f) => (
            <span
              key={f.id}
              className={`floater ${f.kind} ${f.crit ? 'crit' : ''}`}
              style={{ '--dx': `${f.dx}cqw`, '--dy': `${f.dy}cqw` } as React.CSSProperties}
            >
              {f.text}
              {f.crit && '!'}
            </span>
          ))}
        </div>

        <UnitFrame
          kind="player"
          frame={bars.layout.playerFrame}
          name={character.name}
          level={String(character.level)}
          portrait={specIcon(character.class)}
          health={{ fraction: 1 }}
          power={isMage ? { fraction: (me?.mana ?? 0) / Math.max(1, me?.maxMana ?? 1), text: `${Math.round(((me?.mana ?? 0) / Math.max(1, me?.maxMana ?? 1)) * 100)}%`, mana: true } : { fraction: (me?.rage ?? 0) / 100, text: String(me?.rage ?? 0) }}
          cast={cast}
          auras={playerAuras}
          onAuraHover={hoverAura}
        />
        <UnitFrame
          kind="target"
          frame={bars.layout.targetFrame}
          name={bossName}
          level="??"
          portrait="boss"
          health={{ fraction: bossHp / bossMax, text: [compact(bossHp), `${Math.ceil((bossHp / bossMax) * 100)}%`] }}
          auras={targetAuras}
          onAuraHover={hoverAura}
        />

        {warning && (
          <div key={warning.id} className="fightWarning">
            {warning.text}
          </div>
        )}

        {bars.layout.bars.map((bar) => (
          <div
            key={bar.id}
            className="bar fightBar"
            style={{
              left: `${bar.x}%`,
              top: `${bar.y}%`,
              width: `${barWidthCqw(bar)}cqw`,
              height: `${barHeightCqw(bar)}cqw`,
              gridTemplateColumns: `repeat(${barCols(bar)}, 1fr)`,
              gap: `${gapCqw(bar)}cqw`,
              ...({ '--slot': `${slotCqw(bar)}cqw` } as React.CSSProperties),
            }}
          >
            {bar.keybinds.map((key, i) => renderSlot(bars.slots[bar.id]?.[i], key, bar, i))}
          </div>
        ))}

        {!isMage && (() => {
          const stance = bars.layout.stanceBar
          const shape = stanceShape(stance)
          return (
            <div
              className="bar fightBar"
              style={{
                left: `${stance.x}%`,
                top: `${stance.y}%`,
                width: `${barWidthCqw(shape)}cqw`,
                height: `${barHeightCqw(shape)}cqw`,
                gridTemplateColumns: `repeat(${STANCE_IDS.length}, 1fr)`,
                gap: `${gapCqw(shape)}cqw`,
                ...({ '--slot': `${slotCqw(shape)}cqw` } as React.CSSProperties),
              }}
            >
              {STANCE_IDS.map((id, i) => renderSlot(id, stance.keybinds[i] ?? '', shape, id))}
            </div>
          )
        })()}

        <div
          className="meter live"
          style={{ left: `${bars.layout.dpsMeter.x}%`, top: `${bars.layout.dpsMeter.y}%`, width: `${bars.layout.dpsMeter.width}cqw`, height: `${bars.layout.dpsMeter.height}cqw` }}
        >
          <DpsMeterRows
            rows={meterRows.length ? meterRows : [{ id: character.id, name: character.name, dps: 0, damage: 0, you: true }]}
            mode={meterMode}
            onModeChange={setMeterMode}
            onRowHover={(row, el) => setBreakdown(row ? { id: row.id, rect: el.getBoundingClientRect() } : null)}
          />
        </div>

        {(() => {
          // damage per ability for the hovered player, read from the latest snapshot so it keeps moving
          const player = breakdown && snapshot?.players.find((p) => p.id === breakdown.id)
          if (!breakdown || !player) return null
          const total = Math.max(1, player.damage)
          const list = player.sources.slice().sort((a, b) => b.damage - a.damage)
          const top = Math.max(1, list[0]?.damage ?? 1)
          const { rect } = breakdown
          const left = rect.left > window.innerWidth / 2
          const bottom = rect.top > window.innerHeight / 2
          return (
            <div
              className="meterBreakdown"
              style={{
                ...(left ? { right: window.innerWidth - rect.left + 8 } : { left: rect.right + 8 }),
                ...(bottom ? { bottom: window.innerHeight - rect.bottom } : { top: rect.top }),
              }}
            >
              <div className="mbTitle">
                {player.name} <span>{Math.round(player.damage).toLocaleString('en-US')}</span>
              </div>
              {list.map((s) => (
                <div key={s.id} className="mbRow">
                  <span className="mbFill" style={{ width: `${(s.damage / top) * 100}%`, background: SCHOOL_COLORS[damageSchool(s.id)] }} />
                  <img className="mbIcon" src={iconUrl(SOURCE_ICONS[s.id] ?? spells.get(s.id)?.icon ?? abilities.get(s.id)?.icon ?? allAbilities.get(s.id)?.icon ?? 'inv_misc_questionmark', 'small')} alt="" />
                  <span className="mbName">{sourceName(s.id)}</span>
                  <span className="mbCrit">{s.hits > 0 ? `${Math.round((s.crits / s.hits) * 100)}% crit` : ''}</span>
                  <span className="mbValue">{Math.round(s.damage).toLocaleString('en-US')}</span>
                  <span className="mbPct">{((s.damage / total) * 100).toFixed(1)}%</span>
                </div>
              ))}
            </div>
          )
        })()}

        {tip?.kind === 'ability' && <AbilityTooltip ability={tip.ability} keybind={tip.keybind} x={tip.x} y={tip.y} />}
        {tip?.kind === 'aura' && (() => {
          // the text follows the stacks while the tooltip is open
          const live = tip.auraId ? auraTip(tip.auraId, me?.buffs.find((b) => b.id === tip.auraId)?.stacks ?? 1) : tip
          return (
          <div className="tooltip abilityTooltip" style={{ left: Math.min(tip.x, window.innerWidth - 330), top: Math.max(8, Math.min(tip.y, window.innerHeight - 160)) }}>
            <div className="ttHead">
              <span className="ttName">{live.name}</span>
            </div>
            {tip.debuff && <div className="ttLine"><span>Debuff on the target</span><span /></div>}
            {live.text && <p>{live.text}</p>}
          </div>
          )
        })()}

        {lootHover &&
          (lootHover.loot.item ? (
            <ItemTooltip item={lootHover.loot.item} x={lootHover.x} y={lootHover.y} />
          ) : (
            // items for other classes aren't in the warrior catalog, so all we know is what the loot roll sent
            <div className="tooltip" style={{ left: Math.min(lootHover.x, window.innerWidth - 330), top: Math.max(8, Math.min(lootHover.y, window.innerHeight - 140)) }}>
              <div className="ttName" style={{ color: qualityColor(lootHover.loot.quality) }}>{lootHover.loot.name}</div>
              <div className="ttGreen">Heroic</div>
              {lootHover.loot.itemLevel ? <div className="ttItemLevel">Item Level {lootHover.loot.itemLevel}</div> : null}
              <div className="muted">Bonus item for another class. It is in your stash.</div>
            </div>
          ))}

        {phase === 'running' && countdown !== null && (
          <div className="pullBanner">
            <div className="pullCount" key={countdown}>
              {countdown}
            </div>
            <p>Pulling… cast your buffs and stance now</p>
            {(!roomCode || room?.hostId === character.id) && <button onClick={cancelPull}>Cancel</button>}
          </div>
        )}
        {phase !== 'running' && (
          <div className="fightOverlay">
            {phase === 'connecting' && <p className="overlayText">Entering {bossZone}…</p>}
            {phase === 'ready' && (
              <div className="readyCard">
                <div className="readyBoss" />
                <h2>{bossName}</h2>
                <p className="readySub">{bossZone} · Raid Boss</p>
                {room && (
                  <p className="readyDifficulty" style={{ color: difficultyAt(room.difficulty).color }}>
                    {difficultyAt(room.difficulty).name} difficulty
                  </p>
                )}
                {room && !difficultyAt(room.difficulty).heroicLoot && (
                  <p className="overlayHint readyNoHeroic">You don’t qualify for heroic loot on {difficultyAt(room.difficulty).name} difficulty. Raise it to Normal or higher in the side panel; this fight drops normal loot.</p>
                )}
                    {roomCode && room && (
                      <div className="readyRoom">
                        <div className="readyRoomCode">
                          Room <b>{room.code}</b>
                          <button onClick={() => void navigator.clipboard?.writeText(room.code)}>Copy code</button>
                        </div>
                        <div className="readyRules">
                          <span className={room.rules.sameGear ? 'on' : ''}>{room.rules.sameGear ? 'Same gear for all' : 'Own gear'}</span>
                          <span className={room.rules.sameTalents ? 'on' : ''}>{room.rules.sameTalents ? 'Same talents for all' : 'Own talents'}</span>
                        </div>
                        <ul className="readyMembers">
                          {room.members.map((m) => (
                            <li key={m.id}>
                              <span className="readyMemberName">
                                {m.name}
                                {m.id === character.id && <em> (you)</em>}
                              </span>
                              <span className="readyMemberTag">{m.kind === 'bot' ? 'Bot' : m.id === room.hostId ? 'Host' : ''}</span>
                              <button onClick={() => setViewing({ id: m.id, name: m.name })}>View gear</button>
                            </li>
                          ))}
                        </ul>
                        {(room.rules.sameGear || room.rules.sameTalents) && room.hostId !== character.id && (
                          <p className="overlayHint">You fight with the host's {[room.rules.sameGear && 'gear', room.rules.sameTalents && 'talents'].filter(Boolean).join(' and ')}.</p>
                        )}
                      </div>
                    )}
                    <div className="readyActions">
                      {!roomCode || room?.hostId === character.id ? (
                        <button className="primary pullButton" onClick={startPull}>
                          Pull
                        </button>
                      ) : (
                        <p className="overlayText">Waiting for the host to pull…</p>
                      )}
                    </div>
                    {roomCode && room?.hostId === character.id && (
                      <button className="leaveLink" onClick={() => setChoosing(true)}>
                        Change boss
                      </button>
                    )}
                    <button className="leaveLink" onClick={onLeave}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 21h4a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-4M8 17l-5-5 5-5M3 12h12" /></svg>
                      Leave
                    </button>
                    {(!roomCode || room?.hostId === character.id) && <p className="overlayHint">Pull starts a {PULL_COUNTDOWN} second countdown, or as soon as you hit the boss · Enter to pull</p>}
              </div>
            )}
            {phase === 'error' && (
              <>
                <p className="overlayText error">{message}</p>
                <div className="overlayActions">
                  <button className="primary" onClick={() => { setPhaseBoth('connecting'); setAttempt((a) => a + 1) }}>
                    Try again
                  </button>
                  <button onClick={onLeave}>Leave</button>
                </div>
              </>
            )}
            {phase === 'finished' && result && (
              <>
                <h2>{result.bossDefeated ? `${bossName} defeated` : `${bossName} enraged`}</h2>
                <p className="overlayText">
                  {Math.floor(result.durationMs / 60000)}:{String(Math.floor((result.durationMs / 1000) % 60)).padStart(2, '0')}
                </p>
                {result.bossDefeated && result.players.length > 1 && (() => {
                  const top = result.players.reduce((best, p) => (p.dps > best.dps ? p : best))
                  const first = top.id === character.id
                  return first ? (
                    <p className="resultVerdict won">You beat {bossName} with top damage{loot.length > 0 ? ' and earned loot' : ''}</p>
                  ) : (
                    <p className="resultVerdict lost">You were not top DPS. Try again?</p>
                  )
                })()}
                {!result.bossDefeated && <p className="resultVerdict lost">{bossName} enraged before it fell. Try again?</p>}
                <div className="resultTop">
                <div className="meter live resultMeter">
                  <DpsMeterRows
                    rows={result.players.map((p) => ({ id: p.id, name: p.name, dps: p.dps, damage: p.damage, you: p.id === character.id, wowClass: p.wowClass }))}
                    mode={meterMode}
                    onModeChange={setMeterMode}
                    onRowHover={(row, el) => setBreakdown(row ? { id: row.id, rect: el.getBoundingClientRect() } : null)}
                  />
                </div>
                {loot.length > 0 && (
                  <ul className="lootList">
                    {loot.map((l) => (
                      <li
                        key={l.itemId}
                        onMouseEnter={(e) => {
                          const r = e.currentTarget.getBoundingClientRect()
                          setLootHover({ loot: l, x: r.right + 8, y: r.top })
                        }}
                        onMouseLeave={() => setLootHover(null)}
                      >
                        <ItemIcon icon={l.icon} quality={l.quality} size={40} />
                        <span>
                          <b style={{ color: qualityColor(l.quality) }}>{l.name}</b>
                          <em>
                            {l.source === 'essence'
                              ? picked[l.itemId] !== undefined
                                ? 'Traded for ' + (l.choices?.find((c) => c.itemId === picked[l.itemId])?.name ?? 'a piece')
                                : 'Pick one piece. Leaving without choosing loses it.'
                              : `${l.itemLevel ? `Item level ${l.itemLevel} · ` : ''}${l.source === 'boss' ? 'Boss drop' : 'Bonus'}`}
                          </em>
                          {l.source === 'essence' && picked[l.itemId] === undefined && (
                            <span className="lootChoices">
                              {l.choices?.map((c) => (
                                <button
                                  key={c.itemId}
                                  title={c.name}
                                  onMouseEnter={(e) => {
                                    const r = e.currentTarget.getBoundingClientRect()
                                    setLootHover({ loot: c, x: r.right + 8, y: r.top })
                                  }}
                                  onMouseLeave={() => setLootHover(null)}
                                  onClick={() => {
                                    recordChosenItem(c.itemId)
                                    setPicked((p) => ({ ...p, [l.itemId]: c.itemId }))
                                    setLootHover(null)
                                  }}
                                >
                                  <ItemIcon icon={c.icon} quality={c.quality} size={32} />
                                </button>
                              ))}
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                </div>
                <div className="overlayActions">
                  <button
                    className="primary"
                    onClick={() => {
                      live.current = { snapshot: null, offset: null, cooldownTotal: {} }
                      setResult(null)
                      setLoot([])
                      setPicked({})
                      setMeterRows([])
                      setLootHover(null)
                      setBreakdown(null)
                      meterSecond.current = -1
                      setFloaters([])
                      setWarning(null)
                      // a shared room stays open: everyone goes back to waiting for the host's pull
                      if (roomCode) {
                        setPhaseBoth('ready')
                        return
                      }
                      setPhaseBoth('connecting')
                      setAttempt((a) => a + 1)
                    }}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4" /></svg>
                    Fight again
                  </button>
                  <button className="resultLeave" onClick={onLeave}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 21h4a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-4M8 17l-5-5 5-5M3 12h12" /></svg>
                    Leave
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
      {viewing && roomCode && <PlayerSheet roomCode={roomCode} characterId={viewing.id} name={viewing.name} onClose={() => setViewing(null)} />}
    </div>
  )
}
