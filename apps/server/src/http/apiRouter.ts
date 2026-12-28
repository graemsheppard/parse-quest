import { Router } from 'express'
import { z } from 'zod'
import pkg from '../../package.json'
import { GEAR_SLOTS, GLYPH_IDS, RACES, TOTAL_TALENT_POINTS, WOW_CLASSES, glyphsOfClass, type ProfessionId, type StashEntry } from '@parse-quest/shared'
import { parseApl } from '../apl/aplParser'
import { BOSSES } from '../data/bosses'
import { CLASSES, isWowClass } from '../data/classes'
import { listConsumables } from '../data/consumables'
import { DEFAULT_ARMS_APL } from '../data/defaultApl'
import { ENCHANTS, GEMS, REFORGES, TALENT_TREES_BY_CLASS, RANDOM_SUFFIXES } from '../data/catalog'
import { GEAR_PRESET_IDS, MAGE_PRESET_IDS } from '../data/gearPresets'
import { mageAbilityInfo } from '../engine/mage/mageActor'
import mageSpellbookJson from '../data/generated/spellbook.mage.json'
import { abilityInfo } from '../engine/abilities'
import spellbookJson from '../data/generated/spellbook.json'
import type { SpellInfo } from '@parse-quest/shared'
import { CharacterStore } from '../game/characterStore'
import { StashStore } from '../game/stashStore'
import { bossLootTable } from '../game/loot'
import { legacyProfile } from '../game/legacyProfile'
import { itemSlotsFor, listItems } from '../game/itemRules'
import type { RoomManager } from '../game/roomManager'
import { HttpError } from './httpError'

const profileRequest = z.object({
  profile: z.object({ characters: z.array(z.unknown()), stash: z.array(z.unknown()).nullable() }),
  body: z.unknown().optional(),
  query: z.record(z.string(), z.string()).optional(),
})
const createCharacterBody = z.object({
  name: z.string().trim().min(1).max(24),
  race: z.enum(RACES),
  wowClass: z.enum(WOW_CLASSES).default('warrior'),
})
const updateCharacterBody = z.object({ name: z.string().trim().min(1).max(24).optional(), race: z.enum(RACES).optional() })
const equipBody = z.object({
  itemId: z.number().int(),
  randomSuffixId: z.number().int().optional(),
  gemIds: z.array(z.number().int().nullable()).max(6).optional(),
  enchantId: z.number().int().optional(),
  tinkerId: z.number().int().optional(),
  reforgeId: z.number().int().optional(),
})
const glyphsBody = z.object({ slots: z.array(z.enum(GLYPH_IDS).nullable()) })
const professionsBody = z.object({ professions: z.array(z.string()) })
const consumablesBody = z.object({
  flask: z.number().int().optional(),
  elixirs: z.array(z.number().int()).max(2).optional(),
  food: z.number().int().optional(),
  potion: z.number().int().optional(),
  prepot: z.number().int().optional(),
})
const presetBody = z.object({ preset: z.enum([...GEAR_PRESET_IDS, ...MAGE_PRESET_IDS]) })
const talentsBody = z.object({ allocation: z.record(z.string(), z.number()) })
const createRoomBody = z.object({ bossId: z.string().min(1).optional(), sameGear: z.boolean().default(false), sameTalents: z.boolean().default(false), difficulty: z.number().int().min(0).max(4).optional() })
const addBotBody = z.object({
  name: z.string().trim().min(1).max(24),
  race: z.enum(RACES).default('orc'),
  apl: z.string().max(20000).optional(),
  skill: z.enum(['perfect', 'sloppy']).default('perfect'),
  wowClass: z.enum(WOW_CLASSES).optional(),
})
const parseAplBody = z.object({ text: z.string().max(20000) })
const slotParam = z.enum(GEAR_SLOTS)

function parseClass(raw: string) {
  if (!isWowClass(raw)) throw new HttpError(404, `Class '${raw}' not found`)
  return raw
}

/** Spells that a talent teaches: they are not in the spellbook until a point is spent in it. */
const TALENT_SPELLS: Record<string, string> = {
  // warrior
  sweeping_strikes: 'sweepingStrikes',
  deadly_calm: 'deadlyCalm',
  throwdown: 'throwdown',
  bladestorm: 'bladestorm',
  // mage
  presence_of_mind: 'presenceOfMind',
  arcane_power: 'arcanePower',
  blast_wave: 'blastWave',
  combustion: 'combustion',
  dragons_breath: 'dragonsBreath',
  living_bomb: 'livingBomb',
  icy_veins: 'icyVeins',
  cold_snap: 'coldSnap',
  ice_barrier: 'iceBarrier',
}
const withTalent = (spells: SpellInfo[]): SpellInfo[] => spells.map((s) => (TALENT_SPELLS[s.id] ? { ...s, talent: TALENT_SPELLS[s.id] } : s))
const SPELLBOOK = withTalent(spellbookJson as SpellInfo[])

/** The mage spells this game simulates, with how they really cast (the generated book was written before their talents were known). */
const MAGE_CASTS: Record<string, { cast: string; cooldown?: string; description?: string }> = {
  fireball: { cast: '2.5 sec cast' },
  pyroblast: { cast: '3.5 sec cast', description: 'Hurls an immense fiery boulder that causes Fire damage and an additional Fire damage over 12 sec. Instant and free after Hot Streak.' },
  scorch: { cast: '1.5 sec cast' },
  fire_blast: { cast: 'Instant', cooldown: '8 sec cooldown' },
  living_bomb: { cast: 'Instant', description: 'The target becomes a Living Bomb, taking Fire damage over 12 sec and then exploding. Only three bombs can be active.' },
  combustion: { cast: 'Instant', cooldown: '2 min cooldown', description: 'Ignites the target, dealing the combined damage of your Living Bomb, Pyroblast and Ignite each second for 10 sec.' },
  flame_orb: { cast: 'Instant', cooldown: '1 min cooldown' },
  mirror_image: { cast: 'Instant', cooldown: '3 min cooldown', description: 'Summons three Mirror Images for 30 sec that attack your target once the fight has begun.' },
}
const MAGE_SPELLBOOK = withTalent(mageSpellbookJson as SpellInfo[])
  .map((s) => ({ ...s, ...(MAGE_CASTS[s.id] ?? {}) }))

/** soloOnly (the desktop app): only private rooms with a boss and two bots, no shared rooms to join by code. */
export function createApiRouter(rooms: RoomManager, options: { soloOnly?: boolean } = {}): Router {
  const router = Router()

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', version: pkg.version, rooms: rooms.size })
  })

  router.get('/classes', (_req, res) => {
    res.json(Object.values(CLASSES).filter((c) => c.playable))
  })

  router.get('/classes/:classId/abilities', (req, res) => {
    const wowClass = parseClass(req.params.classId)
    res.json(wowClass === 'mage' ? mageAbilityInfo() : abilityInfo())
  })

  router.get('/classes/:classId/spellbook', (req, res) => {
    const wowClass = parseClass(req.params.classId)
    const race = typeof req.query.race === 'string' ? req.query.race : undefined
    res.json((wowClass === 'mage' ? MAGE_SPELLBOOK : SPELLBOOK).filter((s) => !s.race || s.race === race))
  })

  router.get('/classes/:classId/talents', (req, res) => {
    const wowClass = parseClass(req.params.classId)
    res.json({ totalPoints: TOTAL_TALENT_POINTS, trees: TALENT_TREES_BY_CLASS[wowClass], glyphs: wowClass === 'mage' ? glyphsOfClass('mage').map((g) => g.id) : GLYPH_IDS })
  })

  router.get('/classes/:classId/items', (req, res) => {
    const wowClass = parseClass(req.params.classId)
    const slot = typeof req.query.slot === 'string' ? req.query.slot : undefined
    const minItemLevel = typeof req.query.minItemLevel === 'string' ? Number(req.query.minItemLevel) || 0 : 0
    res.json(listItems(slot, minItemLevel, wowClass))
  })

  router.get('/classes/:classId/gems', (req, res) => {
    parseClass(req.params.classId)
    res.json(GEMS)
  })

  router.get('/classes/:classId/enchants', (req, res) => {
    parseClass(req.params.classId)
    const slot = typeof req.query.slot === 'string' ? req.query.slot : undefined
    // a gear slot (mainHand) stands for every item slot that fits it (twoHand, oneHand)
    const allowed = slot ? itemSlotsFor(slot) : null
    res.json(allowed ? ENCHANTS.filter((e) => e.slots.some((x) => allowed.includes(x))) : ENCHANTS)
  })

  router.get('/reforges', (_req, res) => {
    res.json({ multiplier: 0.4, reforges: REFORGES })
  })

  router.get('/random-suffixes', (_req, res) => {
    res.json(RANDOM_SUFFIXES)
  })

  router.get('/consumables', (req, res) => {
    const kind = z.enum(['flask', 'elixir', 'food', 'potion']).optional().parse(req.query.kind)
    res.json(listConsumables(kind))
  })

  router.get('/bosses', (_req, res) => {
    res.json(BOSSES)
  })

  // Everything below reads or changes the player's own progress. That lives in the browser, so each call carries the
  // whole profile in, runs against a throwaway copy of it, and sends the changed profile back with the answer.
  function stateful(verb: string, path: string, handler: (ctx: { characters: CharacterStore; stash: StashStore }, req: { params: Record<string, string>; body: unknown; query: Record<string, string> }) => unknown): void {
    router.post(`/profile/${verb}${path}`, (req, res) => {
      const input = profileRequest.parse(req.body)
      const stash = new StashStore(input.profile.stash as StashEntry[] | null)
      const characters = new CharacterStore(stash, input.profile.characters)
      const data = handler({ characters, stash }, { params: req.params, body: input.body, query: input.query ?? {} })
      res.json({ data: data ?? null, profile: { characters: characters.snapshot(), stash: stash.snapshot() } })
    })
  }

  stateful('GET', '/gear-presets', ({ characters }) => [...GEAR_PRESET_IDS, ...MAGE_PRESET_IDS].filter((id) => characters.presetAvailable(id)))
  stateful('GET', '/boss-loot/:bossId', ({ stash }, req) => bossLootTable(req.params.bossId, stash, req.query.heroic !== 'false', parseClass(req.query.class ?? 'warrior')))
  stateful('GET', '/stash', ({ stash }, req) => stash.list(req.query.slot))
  stateful('GET', '/characters', ({ characters }) => characters.list().map((c) => characters.toDto(c)))
  stateful('POST', '/characters', ({ characters }, req) => {
    const body = createCharacterBody.parse(req.body)
    return characters.toDto(characters.create({ name: body.name, race: body.race, wowClass: body.wowClass }))
  })
  stateful('GET', '/characters/:id', ({ characters }, req) => characters.toDto(characters.get(req.params.id)))
  stateful('PATCH', '/characters/:id', ({ characters }, req) => characters.toDto(characters.update(req.params.id, updateCharacterBody.parse(req.body))))
  stateful('DELETE', '/characters/:id', ({ characters }, req) => {
    characters.remove(req.params.id)
    return null
  })
  stateful('PUT', '/characters/:id/gear/:slot', ({ characters }, req) => characters.toDto(characters.equip(req.params.id, slotParam.parse(req.params.slot), equipBody.parse(req.body))))
  stateful('DELETE', '/characters/:id/gear/:slot', ({ characters }, req) => characters.toDto(characters.unequip(req.params.id, slotParam.parse(req.params.slot))))
  stateful('PUT', '/characters/:id/talents', ({ characters }, req) => characters.toDto(characters.setTalents(req.params.id, talentsBody.parse(req.body).allocation)))
  stateful('PUT', '/characters/:id/glyphs', ({ characters }, req) => characters.toDto(characters.setGlyphs(req.params.id, glyphsBody.parse(req.body).slots)))
  stateful('PUT', '/characters/:id/professions', ({ characters }, req) => characters.toDto(characters.setProfessions(req.params.id, professionsBody.parse(req.body).professions as ProfessionId[])))
  stateful('PUT', '/characters/:id/consumables', ({ characters }, req) => characters.toDto(characters.setConsumables(req.params.id, consumablesBody.parse(req.body))))
  stateful('PUT', '/characters/:id/gear-preset', ({ characters }, req) => characters.toDto(characters.applyPreset(req.params.id, presetBody.parse(req.body).preset)))

  /** A one-off for the developer's machine: the progress that used to be kept in the server's data folder. */
  if (process.env.NODE_ENV !== 'production') {
    router.get('/legacy-profile', (_req, res) => {
      res.json(legacyProfile())
    })
  }

  router.get('/apl/default', (_req, res) => {
    res.json({ text: DEFAULT_ARMS_APL.trim() })
  })

  router.post('/apl/parse', (req, res) => {
    const { text } = parseAplBody.parse(req.body)
    const { actions, warnings } = parseApl(text)
    res.json({ actions: actions.map((action) => ({ ability: action.ability, source: action.source })), warnings })
  })

  router.post('/rooms', (req, res) => {
    const { bossId, sameGear, sameTalents, difficulty } = createRoomBody.parse(req.body)
    if (options.soloOnly && !bossId) return void res.status(403).json({ error: 'Multiplayer is not available in the desktop version yet' })
    res.status(201).json(rooms.create(bossId, { sameGear, sameTalents }, difficulty).dto())
  })

  router.get('/rooms/:code', (req, res) => {
    res.json(rooms.get(req.params.code).dto())
  })

  /** A player's character as it fights in the room, so everyone can look at each other's gear and talents. */
  router.get('/rooms/:code/members/:id', (req, res) => {
    const dto = rooms.get(req.params.code).memberDto(req.params.id)
    if (!dto) throw new HttpError(404, 'Player not in this room')
    res.json(dto)
  })

  router.post('/rooms/:code/bots', (req, res) => {
    const body = addBotBody.parse(req.body)
    const { characterId, warnings } = rooms.addBot(req.params.code, {
      name: body.name,
      race: body.race,
      aplText: body.apl,
      skill: body.skill,
      wowClass: body.wowClass,
    })
    res.status(201).json({ characterId, warnings, room: rooms.get(req.params.code).dto() })
  })

  return router
}
