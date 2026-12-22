import type { ProfessionId, RoomDto, RoomRules, SpellInfo, AbilityInfo, CharacterDto, ConsumableInfo, ConsumableKind, ConsumableSelection, GlyphId, ClassInfo, EnchantInfo, EquippedItemSpec, GearItem, GearSlot, StashDto, GemInfo, Race, ReforgeInfo, TalentAllocation, TalentDef, TalentTree } from '@parse-quest/shared'

export interface TalentTreeDef {
  tree: TalentTree
  talents: TalentDef[]
}

export interface TalentData {
  totalPoints: number
  trees: TalentTreeDef[]
}

import { loadProfile, saveProfile } from './profile'

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.error ?? payload?.message ?? `Request failed (${response.status})`)
  return payload as T
}

/** Calls that read or change the player's progress. The profile goes up with the request and the changed one comes back. */
let queue: Promise<unknown> = Promise.resolve()
function stateful<T>(verb: string, path: string, body?: unknown, query?: Record<string, string>): Promise<T> {
  // one at a time, so a slow read can never overwrite a change made after it
  const run = async (): Promise<T> => {
    const profile = await loadProfile()
    const response = await fetch(`/api/profile/${verb}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, body, query }),
    })
    const payload = await response.json().catch(() => null)
    if (!response.ok) throw new Error(payload?.error ?? payload?.message ?? `Request failed (${response.status})`)
    saveProfile(payload.profile)
    return payload.data as T
  }
  const next = queue.then(run, run)
  queue = next.catch(() => undefined)
  return next
}

export const api = {
  classes: () => request<ClassInfo[]>('GET', '/classes'),
  bosses: () => request<BossDto[]>('GET', '/bosses'),
  /** What a boss can drop for this class, with which of it the player already owns. */
  bossLoot: (bossId: string, wowClass: string, heroic: boolean) => stateful<BossLootEntry[]>('GET', `/boss-loot/${encodeURIComponent(bossId)}`, undefined, { class: wowClass, heroic: String(heroic) }),
  talents: (classId: string) => request<TalentData>('GET', `/classes/${classId}/talents`),
  spellbook: (classId: string, race: string) => request<SpellInfo[]>('GET', `/classes/${classId}/spellbook?race=${race}`),
  abilities: (classId: string) => request<AbilityInfo[]>('GET', `/classes/${classId}/abilities`),
  characters: () => stateful<CharacterDto[]>('GET', '/characters'),
  character: (id: string) => stateful<CharacterDto>('GET', `/characters/${id}`),
  updateCharacter: (id: string, changes: { name?: string; race?: Race }) => stateful<CharacterDto>('PATCH', `/characters/${id}`, changes),
  deleteCharacter: (id: string) => stateful<null>('DELETE', `/characters/${id}`),
  createCharacter: (name: string, race: Race, wowClass: string = 'warrior') => stateful<CharacterDto>('POST', '/characters', { name, race, wowClass }),
  createRoom: (bossId?: string, rules?: RoomRules, difficulty?: number) => request<RoomDto>('POST', '/rooms', { bossId, ...rules, difficulty }),
  room: (code: string) => request<RoomDto>('GET', `/rooms/${encodeURIComponent(code)}`),
  roomMember: (code: string, characterId: string) => request<CharacterDto>('GET', `/rooms/${encodeURIComponent(code)}/members/${characterId}`),
  addBot: (code: string, name: string, skill: 'perfect' | 'sloppy', wowClass: string) => request<{ characterId: string }>('POST', `/rooms/${code}/bots`, { name, skill, wowClass }),
  setTalents: (characterId: string, allocation: TalentAllocation) =>
    stateful<CharacterDto>('PUT', `/characters/${characterId}/talents`, { allocation }),
}

export interface BossDto {
  id: string
  name: string
  level: number
  hp: number
  armor: number
  enrageMs: number
  recommendedItemLevel?: number
}

export interface BossLootEntry {
  itemId: number
  name: string
  icon?: string
  quality?: number
  itemLevel?: number
  owned: boolean
  tier: boolean
  item?: GearItem
  tokenText?: string
}

export interface RandomSuffix { id: number; name: string }

export const gearApi = {
  items: (slot: string) => stateful<StashDto>('GET', '/stash', undefined, { slot }).then((s) => s.items),
  gems: () => request<GemInfo[]>('GET', '/classes/warrior/gems'),
  enchants: (slot: string) => request<EnchantInfo[]>('GET', `/classes/warrior/enchants?slot=${slot}`),
  reforges: () => request<{ multiplier: number; reforges: Partial<ReforgeInfo>[] }>('GET', '/reforges'),
  suffixes: () => request<RandomSuffix[]>('GET', '/random-suffixes'),
  presets: () => stateful<string[]>('GET', '/gear-presets'),
  equip: (id: string, slot: GearSlot, spec: Omit<EquippedItemSpec, never>) => stateful<CharacterDto>('PUT', `/characters/${id}/gear/${slot}`, spec),
  unequip: (id: string, slot: GearSlot) => stateful<CharacterDto>('DELETE', `/characters/${id}/gear/${slot}`),
  applyPreset: (id: string, preset: string) => stateful<CharacterDto>('PUT', `/characters/${id}/gear-preset`, { preset }),
}

export const stashApi = {
  list: () => stateful<StashDto>('GET', '/stash'),
}

export const extrasApi = {
  consumables: (kind: ConsumableKind) => request<ConsumableInfo[]>('GET', `/consumables?kind=${kind}`),
  setGlyphs: (id: string, slots: (GlyphId | null)[]) => stateful<CharacterDto>('PUT', `/characters/${id}/glyphs`, { slots }),
  setProfessions: (id: string, professions: ProfessionId[]) => stateful<CharacterDto>('PUT', `/characters/${id}/professions`, { professions }),
  setConsumables: (id: string, selection: ConsumableSelection) => stateful<CharacterDto>('PUT', `/characters/${id}/consumables`, selection),
}
