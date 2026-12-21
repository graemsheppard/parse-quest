import { randomInt } from 'node:crypto'
import { WebSocket } from 'ws'
import { DEFAULT_DIFFICULTY, difficultyAt, raidOfBoss, raidUnlocked, type Profile, type StashEntry, type AbilityId, type FightResult, type LootDto, type CharacterDto, type RoomDto, type RoomRules, type RoomStatus, type ServerMessage } from '@parse-quest/shared'
import { BOSSES_BY_ID, type BossDef } from '../data/bosses'
import { A_LITTLE_WORSE, CLUMSY, scaleSloppiness } from '../apl/sloppyBrain'
import { aiGearForBoss, aiMageGearForBoss } from './aiGear'
import { PULL_COUNTDOWN_MS, TICK_MS } from '../engine/constants'
import { Fight, type Brain } from '../engine/fight'
import { HttpError } from '../http/httpError'
import { rollLoot } from './loot'
import { CharacterStore, type Character } from './characterStore'
import { StashStore } from './stashStore'

interface Member {
  character: Character
  /** Humans: their own item stash, used to avoid dropping what they already own. */
  stash?: StashStore
  kind: 'human' | 'bot'
  socket?: WebSocket
  brain?: Brain
  /** Bots: how well they play. */
  skill?: 'perfect' | 'sloppy'
}

export class Room {
  status: RoomStatus = 'lobby'
  hostId: string | null = null
  private readonly members = new Map<string, Member>()
  private fight: Fight | null = null
  private timer: NodeJS.Timeout | null = null
  /** When the room was last created or joined, for sweeping rooms nobody ever entered. */
  readonly createdAt = Date.now()
  private startedAt = 0

  constructor(
    readonly code: string,
    public boss: BossDef | null,
    private readonly onEmpty: () => void,
    readonly rules: RoomRules = { sameGear: false, sameTalents: false },
    readonly difficulty: number = DEFAULT_DIFFICULTY,
  ) {}

  /** Characters in this room, players and bots alike. It only lives as long as the room: progress stays in the browser. */
  readonly characters = new CharacterStore(new StashStore([]))

  get humanCount(): number {
    let n = 0
    for (const m of this.members.values()) if (m.kind === 'human') n++
    return n
  }

  /** Stops the fight and frees everything the room holds. */
  dispose(): void {
    this.halt()
    for (const m of this.members.values()) m.character.roomCode = undefined
    this.members.clear()
  }

  dto(): RoomDto {
    return {
      code: this.code,
      bossId: this.boss?.id ?? null,
      status: this.status,
      hostId: this.hostId,
      rules: this.rules,
      difficulty: this.difficulty,
      members: [...this.members.values()].map((m) => ({ id: m.character.id, name: m.character.name, kind: m.kind })),
    }
  }

  /**
   * The character as it fights in this room. With forced gear or talents every other human uses the host's, so the
   * room is a like-for-like contest; race, consumables and action bars stay their own. Bots keep their own set.
   */
  private effective(member: Member): Character {
    const host = this.hostId ? this.members.get(this.hostId) : undefined
    if (member.kind !== 'human' || !host || host === member || host.character.class !== member.character.class || (!this.rules.sameGear && !this.rules.sameTalents)) return member.character
    const source = host.character
    const result = { ...member.character }
    if (this.rules.sameGear) {
      result.gear = structuredClone(source.gear)
      result.professions = [...(source.professions ?? [])]
    }
    if (this.rules.sameTalents) {
      result.talents = { ...source.talents }
      result.glyphs = [...source.glyphs]
    }
    return result
  }

  /** What a member will fight with, for the others to look at. Null if they are not in the room. */
  memberDto(characterId: string): CharacterDto | null {
    const member = this.members.get(characterId)
    return member ? this.characters.toDto(this.effective(member)) : null
  }

  /** A player joins with their saved progress, which they keep in their browser. */
  join(characterId: string, profile: Profile, socket: WebSocket): Character {
    const stash = new StashStore(profile.stash as StashEntry[] | null)
    const saved = new CharacterStore(stash, profile.characters).find(characterId)
    if (!saved) throw new HttpError(404, 'Character not found')
    const character = this.characters.import(saved)
    this.addHuman(character, stash, socket)
    return character
  }

  private addHuman(character: Character, stash: StashStore, socket: WebSocket): void {
    this.assertJoinable(character)
    const raid = this.boss ? raidOfBoss(this.boss.id) : undefined
    if (raid && !raidUnlocked(raid, character.cleared ?? [])) throw new HttpError(403, `${raid.name} is still locked`)
    this.members.set(character.id, { character, kind: 'human', socket, stash })
    character.roomCode = this.code
    this.hostId ??= character.id
    this.broadcast({ type: 'room_state', room: this.dto() })
  }

  addBot(character: Character, brain: Brain | undefined, skill: 'perfect' | 'sloppy' = 'perfect'): void {
    this.assertJoinable(character)
    this.members.set(character.id, { character, kind: 'bot', brain, skill })
    character.roomCode = this.code
    this.broadcast({ type: 'room_state', room: this.dto() })
  }

  removeHuman(characterId: string, socket: WebSocket): void {
    const member = this.members.get(characterId)
    if (!member || member.kind !== 'human' || member.socket !== socket) return

    this.members.delete(characterId)
    member.character.roomCode = undefined
    member.character.locked = false

    const humans = [...this.members.values()].filter((m) => m.kind === 'human')
    if (humans.length === 0) {
      this.halt()
      for (const m of this.members.values()) m.character.roomCode = undefined
      this.members.clear()
      this.onEmpty()
      return
    }
    if (this.hostId === characterId) this.hostId = humans[0].character.id
    this.broadcast({ type: 'room_state', room: this.dto() })
  }

  start(requesterId: string): void {
    if (requesterId !== this.hostId) throw new HttpError(403, 'Only the host can start the fight')
    if (this.status === 'running') throw new HttpError(409, 'Fight already running')
    const boss = this.boss
    if (!boss) throw new HttpError(409, 'The host has not chosen a boss yet')

    const members = [...this.members.values()]
    const brains = new Map<string, Brain>()
    for (const m of members) if (m.brain) brains.set(m.character.id, m.brain)

    this.fight = new Fight(
      boss,
      members.map((m) => this.characters.combatant(this.effective(m), m.kind === 'bot', m.kind === 'bot' ? scaleSloppiness(m.skill === 'sloppy' ? CLUMSY : A_LITTLE_WORSE, difficultyAt(this.difficulty).sharpness) : undefined)),
      brains,
      randomInt(1, 2 ** 31),
      { prepullMs: PULL_COUNTDOWN_MS },
    )
    for (const m of members) m.character.locked = true
    this.status = 'running'

    this.broadcast({ type: 'room_state', room: this.dto() })
    this.broadcast({ type: 'fight_started', snapshot: this.fight.snapshot([]) })
    this.startedAt = performance.now() + PULL_COUNTDOWN_MS
    this.timer = setInterval(() => this.tick(), TICK_MS)
  }

  /** The host locks in the boss for everyone; it can be changed again until the pull. Bots re-gear for the new boss. */
  selectBoss(requesterId: string, bossId: string): void {
    if (requesterId !== this.hostId) throw new HttpError(403, 'Only the host can choose the boss')
    if (this.status === 'running') throw new HttpError(409, 'Fight already running')
    const boss = BOSSES_BY_ID.get(bossId)
    if (!boss) throw new HttpError(404, 'Boss not found')
    const raid = raidOfBoss(bossId)
    if (raid) {
      for (const m of this.members.values()) {
        if (m.kind === 'human' && !raidUnlocked(raid, m.character.cleared ?? [])) throw new HttpError(403, `${m.character.name} has not unlocked ${raid.name}`)
      }
    }
    this.boss = boss
    for (const m of this.members.values()) if (m.kind === 'bot') m.character.gear = m.character.class === 'mage' ? aiMageGearForBoss(boss.id) : aiGearForBoss(boss.id)
    this.status = 'lobby'
    this.broadcast({ type: 'room_state', room: this.dto() })
  }

  /** The host can call off the pull while the countdown is still running. */
  cancelPull(requesterId: string): void {
    if (requesterId !== this.hostId) throw new HttpError(403, 'Only the host can cancel the pull')
    if (this.status !== 'running' || !this.fight || this.fight.engaged) return
    this.halt()
    this.fight = null
    this.status = 'lobby'
    this.broadcast({ type: 'pull_cancelled' })
    this.broadcast({ type: 'room_state', room: this.dto() })
  }

  /** Casts are applied at the moment they arrive and sent straight back, so cast bars start on time. */
  cast(characterId: string, abilityId: AbilityId): void {
    if (this.status === 'running') this.publish(() => this.fight?.queueCast(characterId, abilityId))
  }

  private tick(): void {
    this.publish()
  }

  private publish(action?: () => void): void {
    const fight = this.fight
    if (!fight || fight.finished) return
    // the fight clock follows real time, so a late timer never makes it fall behind
    const events = fight.stepTo(performance.now() - this.startedAt)
    action?.()
    events.push(...fight.takeEvents())
    this.broadcast({ type: 'tick', snapshot: fight.snapshot(events) })
    if (fight.finished) {
      this.halt()
      this.status = 'finished'
      const result = fight.result()
      const cleared = this.recordClear(result)
      this.broadcast({ type: 'fight_ended', result, loot: this.awardLoot(result), cleared })
      this.broadcast({ type: 'room_state', room: this.dto() })
    }
  }

  /** Beating a boss as the top DPS (bots count) is what opens the next raids. */
  private recordClear(result: FightResult): string[] {
    if (!result.bossDefeated || this.members.size < 2) return []
    const top = [...result.players].sort((a, b) => b.dps - a.dps)[0]
    return top && !top.isBot ? [top.id] : []
  }

  /**
   * Winning the boss with the top DPS in the room, bots included, earns loot: one drop from the boss and one
   * bonus item, never something already owned. It goes straight into the stash.
   */
  private awardLoot(result: FightResult): Record<string, LootDto[]> {
    const loot: Record<string, LootDto[]> = {}
    // nobody to beat, nothing to win
    if (!result.bossDefeated || this.members.size < 2) return loot
    for (const [id, member] of this.members) {
      if (member.kind !== 'human') continue
      const mine = result.players.find((p) => p.id === id)
      if (!mine) continue
      const beatenBy = result.players.filter((p) => p.id !== id && p.dps > mine.dps)
      if (beatenBy.length > 0) continue
      if (!member.stash) continue
      const won = rollLoot(this.boss?.id ?? '', member.stash, Math.random, difficultyAt(this.difficulty).heroicLoot, difficultyAt(this.difficulty).bonusItems, member.character.class)
      for (const item of won) if (item.source !== 'essence') member.stash.add(item.itemId)
      if (won.length) loot[id] = won
    }
    return loot
  }

  private halt(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    for (const m of this.members.values()) m.character.locked = false
  }

  private assertJoinable(character: Character): void {
    if (this.status === 'running') throw new HttpError(409, 'Fight in progress')
    if (this.members.has(character.id)) throw new HttpError(409, 'Character already in this room')
    if (character.roomCode && character.roomCode !== this.code) throw new HttpError(409, 'Character is in another room')
  }

  private broadcast(message: ServerMessage): void {
    const payload = JSON.stringify(message)
    for (const m of this.members.values()) {
      if (m.socket?.readyState === WebSocket.OPEN) m.socket.send(payload)
    }
  }
}
