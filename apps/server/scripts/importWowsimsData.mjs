// Re-runnable importer: turns the wowsims/cata item database + gear presets into the compact JSON the server
// loads at startup. Usage:
//   node scripts/importWowsimsData.mjs <wowsimsDir>
// where <wowsimsDir> contains db.json, warrior.json (talent tree), and a gear/ folder of *.gear.json presets.
// Source data: https://github.com/wowsims/cata (item db / presets are generated from Wowhead + game data).
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const src = process.argv[2]
if (!src) {
  console.error('usage: node scripts/importWowsimsData.mjs <wowsimsDir>')
  process.exit(1)
}
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'generated')
mkdirSync(out, { recursive: true })

const db = JSON.parse(readFileSync(join(src, 'db.json'), 'utf8'))
// the item database's own class ids (alphabetical: Druid 1, Hunter 2, Mage 3, ... Warrior 9)
const CLASS_IDS = { 3: 'mage', 9: 'warrior' }
const TYPE_SLOT = {
  1: 'head', 2: 'neck', 3: 'shoulder', 4: 'back', 5: 'chest', 6: 'wrist', 7: 'hands', 8: 'waist',
  9: 'legs', 10: 'feet', 11: 'ring', 12: 'trinket', 13: 'weapon', 14: 'ranged',
}
const TWO_HAND_WEAPON_TYPES = { 1: 'axe', 4: 'mace', 6: 'polearm', 8: 'staff', 9: 'sword' }
const RANGED_TYPES = { 1: 'bow', 2: 'crossbow', 3: 'gun', 4: 'relic', 5: 'thrown', 6: 'wand' }

/** Which of our classes can equip an item: its class restriction, else armor type and weapon proficiency. */
function classesFor(it, slot) {
  let base
  if (['head', 'shoulder', 'chest', 'wrist', 'hands', 'waist', 'legs', 'feet'].includes(slot)) {
    base = it.armorType === 4 ? ['warrior'] : it.armorType === 1 ? ['mage'] : []
  } else if (slot === 'weapon') {
    if (it.handType === 4) base = [...(TWO_HAND_WEAPON_TYPES[it.weaponType] ? ['warrior'] : []), ...(it.weaponType === 8 ? ['mage'] : [])]
    else if (it.weaponType === 5) base = ['mage']
    else base = [2, 9].includes(it.weaponType) ? ['mage'] : []
  } else if (slot === 'ranged') {
    base = it.rangedWeaponType === 6 ? ['mage'] : [1, 2, 3, 5].includes(it.rangedWeaponType) ? ['warrior'] : []
  } else base = ['warrior', 'mage']
  if (!it.classAllowlist) return base
  const allowed = it.classAllowlist.map((c) => CLASS_IDS[c]).filter(Boolean)
  return base.filter((c) => allowed.includes(c))
}

// Stat indices used by the source data (only the ones we care about are kept).
const STAT = { strength: 0, agility: 1, stamina: 2, intellect: 3, spirit: 4, hitRating: 5, critRating: 6, hasteRating: 7, expertiseRating: 8, dodgeRating: 9, parryRating: 10, masteryRating: 11, attackPower: 12, spellPower: 14, spellPenetration: 15, resilienceRating: 16, armor: 22 }
const STAT_NAMES = Object.entries(STAT)
const compactStats = (obj) => {
  const r = {}
  for (const [name, idx] of STAT_NAMES) {
    const v = Array.isArray(obj) ? obj[idx] : obj?.[idx]
    if (v) r[name] = v
  }
  return r
}

const items = []
for (const it of db.items) {
  if ((it.quality ?? 0) < 3) continue
  const slot = TYPE_SLOT[it.type]
  if (!slot) continue
  const classes = classesFor(it, slot)
  if (classes.length === 0) continue
  let weaponType
  let itemSlot = slot
  if (slot === 'weapon') {
    weaponType = { 1: 'axe', 2: 'dagger', 4: 'mace', 5: 'offhand', 6: 'polearm', 8: 'staff', 9: 'sword' }[it.weaponType]
    if (!weaponType) continue
    itemSlot = it.handType === 4 ? 'twoHand' : it.weaponType === 5 ? 'offHand' : 'oneHand'
  }
  const scaling = it.scalingOptions?.['0']
  if (!scaling) continue
  if ((scaling.ilvl ?? 0) < 300) continue
  const entry = {
    id: it.id,
    name: it.name,
    icon: it.icon,
    quality: it.quality,
    slot: itemSlot,
    classes,
    ilvl: scaling.ilvl,
    stats: compactStats(scaling.stats),
    randPropPoints: scaling.randPropPoints,
  }
  if (it.gemSockets?.length) entry.sockets = it.gemSockets
  if (it.socketBonus) entry.socketBonus = compactStats(it.socketBonus)
  if (it.setName) entry.setName = it.setName
  if (it.randomSuffixOptions?.length) entry.randomSuffixes = it.randomSuffixOptions
  if (it.unique) entry.unique = true
  if (weaponType) {
    entry.weapon = { type: weaponType, min: scaling.weaponDamageMin, max: scaling.weaponDamageMax, speed: it.weaponSpeed }
  }
  if (slot === 'ranged') entry.rangedType = RANGED_TYPES[it.rangedWeaponType] ?? 'other'
  if (it.itemEffect) {
    const e = it.itemEffect
    entry.effect = {
      buffId: e.buffId,
      name: e.buffName,
      durationMs: e.effectDurationMs,
      stats: compactStats(e.scalingOptions?.['0']?.stats),
      proc: e.proc ? { chance: e.proc.procChance, icdMs: e.proc.icdMs, ppm: e.proc.ppm } : undefined,
      onUse: e.onUse ? { cooldownMs: e.onUse.cooldownMs } : undefined,
    }
  }
  items.push(entry)
}

const gems = db.gems.map((g) => ({ id: g.id, name: g.name, icon: g.icon, quality: g.quality, color: g.color, stats: compactStats(g.stats), requiredProfession: g.requiredProfession }))
const enchantSlot = (t) => (t === 13 ? ['twoHand', 'oneHand'] : [TYPE_SLOT[t]])
const enchants = db.enchants.map((e) => ({
  effectId: e.effectId,
  name: e.name,
  icon: e.icon,
  itemId: e.itemId,
  requiredProfession: e.requiredProfession,
  slots: [e.type, ...(e.extraTypes ?? [])].flatMap(enchantSlot).filter(Boolean),
  stats: compactStats(e.stats),
}))
const suffixes = db.randomSuffixes.map((s) => ({ id: s.id, name: s.name, stats: compactStats(s.stats) }))
const reforges = db.reforgeStats.map((r) => ({ id: r.id, from: STAT_NAMES.find(([, i]) => i === r.fromStat)?.[0], to: STAT_NAMES.find(([, i]) => i === r.toStat)?.[0], multiplier: r.multiplier }))

const readTrees = (file) => JSON.parse(readFileSync(join(src, file), 'utf8')).map((tree) => ({
  name: tree.name,
  talents: tree.talents.map((t) => ({
    id: t.fieldName,
    name: t.fieldName,
    spellId: t.spellIds?.[0],
    row: t.location.rowIdx,
    column: t.location.colIdx,
    maxRank: t.maxPoints,
    prerequisite: t.prereqLocation ? { row: t.prereqLocation.rowIdx, column: t.prereqLocation.colIdx } : undefined,
  })),
}))

const presets = {}
const gearDir = join(src, 'gear')
for (const f of readdirSync(gearDir)) {
  if (!f.endsWith('.gear.json')) continue
  presets[f.replace('.gear.json', '')] = JSON.parse(readFileSync(join(gearDir, f), 'utf8')).items.map((i) => ({
    id: i.id, enchant: i.enchant, gems: i.gems, randomSuffix: i.randomSuffix, reforging: i.reforging,
  }))
}

const write = (name, data) => writeFileSync(join(out, name), JSON.stringify(data))
write('items.json', items)
write('gems.json', gems)
write('enchants.json', enchants)
write('randomSuffixes.json', suffixes)
write('reforges.json', reforges)
write('talentTrees.json', { warrior: readTrees('warrior.json'), mage: readTrees('mage.json') })
write('gearPresets.json', presets)
console.log({ items: items.length, gems: gems.length, enchants: enchants.length, suffixes: suffixes.length, reforges: reforges.length, presets: Object.keys(presets) })

// ---- consumables (flasks, elixirs, food, potions) ----
const CONSUMABLE_KINDS = { 1: 'potion', 2: 'flask', 3: 'food', 6: 'elixir' }
const CONSUMABLE_STAT_INDEX = { strength: 0, agility: 1, stamina: 2, hitRating: 5, critRating: 6, hasteRating: 7, expertiseRating: 8, masteryRating: 11, intellect: 3, spirit: 4, spellPower: 14 }
const consumables = []
for (const c of db.consumables) {
  const kind = CONSUMABLE_KINDS[c.type]
  if (!kind) continue
  const stats = {}
  for (const [key, idx] of Object.entries(CONSUMABLE_STAT_INDEX)) if (c.stats?.[idx]) stats[key] = c.stats[idx]
  // "buffsMainStat" food (e.g. Seafood Magnifique Feast) gives its stat value to whichever stat is the class's main one.
  if (c.buffsMainStat && c.stats?.[2]) stats.mainStat = c.stats[2]
  if (!Object.keys(stats).length) continue
  consumables.push({ id: c.id, name: c.name, icon: c.icon, kind, stats, duration: c.buffDuration })
}
write('consumables.json', consumables)
console.log({ consumables: consumables.length })
