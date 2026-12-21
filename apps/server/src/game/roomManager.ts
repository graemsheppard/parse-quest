import { randomInt } from 'node:crypto'
import { difficultyAt, type WowClass, type Race, type RoomRules } from '@parse-quest/shared'
import { AplBrain } from '../apl/aplBrain'
import { parseApl } from '../apl/aplParser'
import { A_LITTLE_WORSE, CLUMSY, SloppyBrain } from '../apl/sloppyBrain'
import { BOSSES_BY_ID } from '../data/bosses'
import { DEFAULT_ARMS_APL, MESSY_ARMS_APL } from '../data/defaultApl'
import { HttpError } from '../http/httpError'
import { aiGearForBoss, aiMageGearForBoss } from './aiGear'
import { Room } from './room'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

/** Rooms nobody ever joined are dropped after this long. */
const EMPTY_ROOM_TTL_MS = 10 * 60_000
/** The server keeps rooms in memory, so cap how many can exist at once. */
const MAX_ROOMS = 400

export class RoomManager {
  private readonly rooms = new Map<string, Room>()

  constructor() {
    setInterval(() => this.sweep(), 60_000).unref()
  }

  get size(): number {
    return this.rooms.size
  }

  /** Drops rooms that were created over the API but never joined (a closed tab leaves no socket to clean up). */
  private sweep(): void {
    const now = Date.now()
    for (const [code, room] of this.rooms) {
      if (room.humanCount === 0 && now - room.createdAt > EMPTY_ROOM_TTL_MS) {
        room.dispose()
        this.rooms.delete(code)
      }
    }
  }

  /** A shared room is made without a boss: the host picks it once the players have joined. */
  create(bossId?: string, rules?: RoomRules, difficulty?: number): Room {
    const boss = bossId ? (BOSSES_BY_ID.get(bossId) ?? null) : null
    if (bossId && !boss) throw new HttpError(404, `Boss '${bossId}' not found`)
    if (this.rooms.size >= MAX_ROOMS) throw new HttpError(503, 'The server is full right now, try again in a few minutes')
    const code = this.generateCode()
    const room = new Room(code, boss, () => this.rooms.delete(code), rules, difficulty)
    this.rooms.set(code, room)
    return room
  }

  find(code: string): Room | undefined {
    return this.rooms.get(code.toUpperCase())
  }

  get(code: string): Room {
    const room = this.find(code)
    if (!room) throw new HttpError(404, 'Room not found')
    return room
  }

  addBot(code: string, input: { name: string; race: Race; aplText?: string; skill?: 'perfect' | 'sloppy'; wowClass?: WowClass }): { characterId: string; warnings: string[] } {
    const room = this.get(code)
    const sloppy = input.skill === 'sloppy'
    if (input.wowClass === 'mage') {
      // mage bots are driven by the built-in fire priority list inside the fight, so there is no brain to build
      const bossId = room.boss?.id ?? 'magmaw'
      const mage = room.characters.create({ name: input.name, race: input.race, wowClass: 'mage', gear: aiMageGearForBoss(bossId), temporary: true })
      room.addBot(mage, undefined, input.skill ?? 'perfect')
      return { characterId: mage.id, warnings: [] }
    }
    const { actions, warnings } = parseApl(input.aplText ?? (sloppy ? MESSY_ARMS_APL : DEFAULT_ARMS_APL))
    if (actions.length === 0) throw new HttpError(400, `APL contains no usable actions. ${warnings.join('; ')}`)

    const character = room.characters.create({ name: input.name, race: input.race, gear: aiGearForBoss(room.boss?.id ?? 'magmaw'), temporary: true })
    const apl = new AplBrain(actions)
    room.addBot(character, new SloppyBrain(apl, sloppy ? CLUMSY : A_LITTLE_WORSE, difficultyAt(room.difficulty).sharpness), input.skill ?? 'perfect')
    return { characterId: character.id, warnings }
  }

  private generateCode(): string {
    for (;;) {
      const code = Array.from({ length: 5 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
      if (!this.rooms.has(code)) return code
    }
  }
}
