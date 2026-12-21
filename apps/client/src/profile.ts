import { EMPTY_PROFILE, type LootDto, type Profile } from '@parse-quest/shared'

/**
 * The player's progress (characters and item stash) lives in this browser. The server never stores it: each request
 * carries the profile in, and the changed profile comes back to be saved here.
 */
const KEY = 'parseQuest.profile'

let cached: Profile | null = null
let migration: Promise<Profile> | null = null

function read(): Profile | null {
  if (cached) return cached
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    cached = JSON.parse(raw) as Profile
    return cached
  } catch {
    return null
  }
}

export function saveProfile(profile: Profile): void {
  cached = profile
  localStorage.setItem(KEY, JSON.stringify(profile))
}

/**
 * The saved profile. A browser with none yet starts fresh, unless a development server still holds progress from before
 * it moved to the browser, in which case that is carried over once.
 */
export async function loadProfile(): Promise<Profile> {
  const have = read()
  if (have) return have
  migration ??= fetch('/api/legacy-profile')
    .then((r) => (r.ok ? (r.json() as Promise<Profile>) : EMPTY_PROFILE))
    .catch(() => EMPTY_PROFILE)
    .then((profile) => {
      saveProfile(profile)
      return profile
    })
  return migration
}

/** The profile as saved right now, for handing to the server when joining a fight. */
export const currentProfile = (): Profile => read() ?? EMPTY_PROFILE

/** A won fight puts the loot in the stash and records the clear. */
export function recordFightRewards(characterId: string, bossId: string, loot: LootDto[], cleared: boolean): void {
  const profile = currentProfile()
  const stash = [...(profile.stash ?? [])]
  for (const l of loot) if (l.source !== 'essence') stash.push({ id: crypto.randomUUID(), itemId: l.itemId })
  const characters = profile.characters.map((c) => {
    const character = c as { id: string; cleared?: string[] }
    if (!cleared || character.id !== characterId || character.cleared?.includes(bossId)) return c
    return { ...character, cleared: [...(character.cleared ?? []), bossId] }
  })
  saveProfile({ characters, stash: profile.stash === null && loot.length === 0 ? null : stash })
}

/** The piece picked with a token such as the Essence of the Forlorn goes into the stash. */
export function recordChosenItem(itemId: number): void {
  const profile = currentProfile()
  saveProfile({ characters: profile.characters, stash: [...(profile.stash ?? []), { id: crypto.randomUUID(), itemId }] })
}
