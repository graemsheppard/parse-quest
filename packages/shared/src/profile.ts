import type { StashEntry } from './stash'

/**
 * Everything a player keeps: their characters and their item stash. It lives in the browser, and the server only sees it
 * while handling a request or running a fight, so it never stores anything between visits.
 */
export interface Profile {
  /** Saved characters, in the shape the server hands back (the client treats them as opaque). */
  characters: unknown[]
  /** Null until the first request, which seeds the starter items. */
  stash: StashEntry[] | null
}

export const EMPTY_PROFILE: Profile = { characters: [], stash: null }
