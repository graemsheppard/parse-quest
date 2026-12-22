import { SOUND_URLS } from './soundSources'

/**
 * Ability sounds. A sound plays when the server reports it has executed the ability (a 'cast' event), never when a key
 * is pressed. The file (or one of several, at random) comes from the URL(s) listed for the ability in soundSources.ts; failing that, from public/sounds
 * named after the ability in camelCase (mortalStrike.ogg, overpower.ogg, ...); failing that, a short synthesized
 * stand-in plays.
 */
const EXTENSIONS = ['ogg', 'mp3', 'wav']
const camel = (id: string) => id.replace(/_(\w)/g, (_, c: string) => c.toUpperCase())

/** The files an ability can play, by URL. Abilities that share a file share one loaded copy of it. */
const candidates = new Map<string, string[]>()
const loaded = new Map<string, HTMLAudioElement[]>()
const loading = new Set<string>()

/** Load one file. A failed load is retried a few times, so one dropped request does not silence an ability for good. */
function loadFile(url: string, onGiveUp?: () => void, attempt = 0): void {
  if (attempt === 0) {
    if (loading.has(url)) return
    loading.add(url)
  }
  const audio = new Audio(url)
  audio.preload = 'auto'
  let done = false
  const ready = () => {
    if (done) return
    done = true
    loaded.set(url, [...(loaded.get(url) ?? []), audio])
  }
  audio.addEventListener('canplaythrough', ready, { once: true })
  audio.addEventListener('canplay', ready, { once: true })
  audio.addEventListener(
    'error',
    () => {
      if (done) return
      if (onGiveUp && attempt === 0) return onGiveUp()
      console.warn(`Sound file would not load (try ${attempt + 1}): ${url}`)
      if (attempt < 3) window.setTimeout(() => loadFile(url, undefined, attempt + 1), 1500 * (attempt + 1))
    },
    { once: true },
  )
}

const readyFor = (abilityId: string): HTMLAudioElement[] => (candidates.get(abilityId) ?? []).flatMap((url) => loaded.get(url) ?? [])

/** Load every sound file for each ability up front, so the first cast already knows whether it has one. */
export function preloadSounds(abilityIds: string[]): void {
  for (const id of abilityIds) {
    if (candidates.has(id)) continue
    const listed = SOUND_URLS[id]
    const urls = listed ? (Array.isArray(listed) ? listed : [listed]) : []
    if (urls.length) {
      candidates.set(id, urls)
      urls.forEach((url) => loadFile(url))
    } else {
      // no listed file: look for public/sounds/<camelCaseId>.<ogg|mp3|wav>
      const found: string[] = []
      candidates.set(id, found)
      const tryNext = (index: number) => {
        if (index >= EXTENSIONS.length) return
        const url = `/sounds/${camel(id)}.${EXTENSIONS[index]}`
        found.push(url)
        loading.delete(url)
        loadFile(url, () => {
          found.splice(found.indexOf(url), 1)
          tryNext(index + 1)
        })
      }
      tryNext(0)
    }
  }
}

let context: AudioContext | null = null
let noise: AudioBuffer | null = null
let muted = false
export const setSoundMuted = (value: boolean) => {
  muted = value
}

function audio(): AudioContext | null {
  if (!context) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    context = new Ctor()
  }
  if (context.state === 'suspended') void context.resume()
  return context
}

function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  return noise
}

type Kind = 'swing' | 'strike' | 'slam' | 'shout' | 'blast'
const KIND: Record<string, Kind> = {
  auto_attack: 'swing',
  heroic_strike: 'swing',
  cleave: 'swing',
  overpower: 'strike',
  mortal_strike: 'strike',
  colossus_smash: 'strike',
  execute: 'strike',
  slam: 'slam',
  thunder_clap: 'slam',
  rend: 'swing',
  battle_shout: 'shout',
  commanding_shout: 'shout',
  recklessness: 'shout',
  deadly_calm: 'shout',
  inner_rage: 'shout',
  bladestorm: 'blast',
  fireball: 'blast',
  pyroblast: 'blast',
  scorch: 'swing',
  fire_blast: 'blast',
  living_bomb: 'blast',
  combustion: 'blast',
  flame_orb: 'blast',
  mirror_image: 'shout',
  molten_armor: 'shout',
  mage_armor: 'shout',
  mana_gem: 'shout',
}

/** A small, original stand-in: filtered noise for swings, plus a low thump for heavier hits. */
function synth(abilityId: string, volume: number): void {
  const ctx = audio()
  if (!ctx) return
  const kind = KIND[abilityId] ?? 'swing'
  const now = ctx.currentTime
  const out = ctx.createGain()
  out.gain.value = volume
  out.connect(ctx.destination)

  const burst = (freq: number, q: number, length: number, level: number, sweepTo?: number) => {
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer(ctx)
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(freq, now)
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, now + length)
    filter.Q.value = q
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(level, now + length * 0.25)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length)
    src.connect(filter).connect(gain).connect(out)
    src.start(now)
    src.stop(now + length + 0.05)
  }
  const tone = (type: OscillatorType, from: number, to: number, length: number, level: number) => {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(from, now)
    osc.frequency.exponentialRampToValueAtTime(to, now + length)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(level, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length)
    osc.connect(gain).connect(out)
    osc.start(now)
    osc.stop(now + length + 0.05)
  }

  if (kind === 'swing') burst(900, 1.2, 0.16, 0.5, 2600)
  else if (kind === 'strike') {
    burst(1400, 0.8, 0.12, 0.7, 500)
    tone('triangle', 150, 55, 0.18, 0.7)
  } else if (kind === 'slam') {
    burst(700, 0.7, 0.2, 0.6, 250)
    tone('sine', 110, 40, 0.3, 0.9)
  } else if (kind === 'shout') {
    tone('sawtooth', 180, 140, 0.35, 0.22)
    burst(800, 2, 0.35, 0.2)
  } else {
    burst(1800, 1.5, 0.5, 0.5, 600)
    tone('square', 300, 120, 0.4, 0.18)
  }
}

const VOLUME_KEY = 'parseQuest.volume'
let master = (() => {
  const saved = Number(localStorage.getItem(VOLUME_KEY))
  return localStorage.getItem(VOLUME_KEY) !== null && saved >= 0 && saved <= 1 ? saved : 1
})()
/** The master volume, 0 to 1, kept in this browser. */
export const getVolume = () => master
export function setVolume(value: number): void {
  master = Math.min(1, Math.max(0, value))
  localStorage.setItem(VOLUME_KEY, String(master))
}

/** Play the sound for an ability the server has just executed. */
export function playAbilitySound(abilityId: string, base = 0.6): void {
  const volume = base * master
  if (muted || volume <= 0) return
  const ready = readyFor(abilityId)
  if (ready.length) {
    const source = ready[Math.floor(Math.random() * ready.length)]
    // Reuse the loaded element when it is free (no re-download, no delay); clone it only for overlapping casts.
    const sound = source.paused || source.ended ? source : (source.cloneNode() as HTMLAudioElement)
    sound.currentTime = 0
    sound.volume = volume
    void sound.play().catch((error) => {
      console.warn(`Sound for ${abilityId} would not play`, error)
      synth(abilityId, volume)
    })
    return
  }
  // Nothing has finished loading yet: try the listed file directly before settling for the synthesized stand-in.
  const direct = candidates.get(abilityId)?.[0]
  if (direct) {
    const sound = new Audio(direct)
    sound.volume = volume
    void sound.play().catch(() => synth(abilityId, volume))
    return
  }
  synth(abilityId, volume)
}

/** How many sound files are loaded for an ability (0 means the synthesized stand-in plays). */
export const loadedSoundCount = (abilityId: string): number => readyFor(abilityId).length
