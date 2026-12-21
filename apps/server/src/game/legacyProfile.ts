import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Profile } from '@parse-quest/shared'

const DATA = join(__dirname, '..', '..', 'data')

/** Progress saved in the server's data folder before it moved to the browser, so it can be carried over once. */
export function legacyProfile(): Profile {
  const read = <T>(file: string): T | null => {
    try {
      return existsSync(join(DATA, file)) ? (JSON.parse(readFileSync(join(DATA, file), 'utf8')) as T) : null
    } catch {
      return null
    }
  }
  const characters = read<unknown[]>('characters.json') ?? []
  const stash = read<{ items: Profile['stash'] }>('stash.json')
  return { characters, stash: stash?.items ?? null }
}
