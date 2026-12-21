import type { LootDto } from './stash'
import type { Profile } from './profile'
import type { AbilityId, FightResult, FightSnapshot } from './combat'

export type RoomStatus = 'lobby' | 'running' | 'finished'

export interface RoomMemberDto {
  id: string
  name: string
  kind: 'human' | 'bot'
}

/** What the host can force on everyone who joins: they fight with the host's gear and/or talents (glyphs come with talents). */
export interface RoomRules {
  sameGear: boolean
  sameTalents: boolean
}

export interface RoomDto {
  code: string
  /** Null until the host picks one in a shared room. */
  bossId: string | null
  status: RoomStatus
  hostId: string | null
  rules: RoomRules
  /** Skull level 0-4 (see DIFFICULTIES): how sharp the AI plays and whether a kill drops heroic loot. */
  difficulty: number
  members: RoomMemberDto[]
}

export type ClientMessage = { type: 'cast'; abilityId: AbilityId } | { type: 'start_fight' } | { type: 'cancel_pull' }
  /** Host only: lock in the boss for the room (every player must have its raid unlocked). */
  | { type: 'select_boss'; bossId: string }
  /** First message on a connection: who is joining, with their saved progress (it is kept in the browser). */
  | { type: 'hello'; characterId: string; profile: Profile }

export type ServerMessage =
  | { type: 'room_state'; room: RoomDto }
  | { type: 'pull_cancelled' }
  | { type: 'fight_started'; snapshot: FightSnapshot }
  | { type: 'tick'; snapshot: FightSnapshot }
  | { type: 'fight_ended'; result: FightResult; /** Items won, by character id. */ loot?: Record<string, LootDto[]>; /** Characters that topped the meter on a kill, so the client records the clear. */ cleared?: string[] }
  | { type: 'error'; code: string; message: string }
