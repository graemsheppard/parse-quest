// Builds src/data/generated/bossLoot.json (what each raid boss drops) from the wowsims item database.
//   node scripts/importBossLoot.mjs <wowsimsDir>      where <wowsimsDir> contains db.json
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const src = process.argv[2]
if (!src) throw new Error('Usage: node scripts/importBossLoot.mjs <wowsimsDir>')
const db = JSON.parse(readFileSync(join(src, 'db.json'), 'utf8'))

const RAID_ZONES = { 5094: 'blackwing-descent', 5638: 'throne-of-the-four-winds', 5334: 'bastion-of-twilight', 5723: 'firelands', 5892: 'dragon-soul' }
const BOSS_IDS = {
  Magmaw: 'magmaw', 'Omnotron Defense System': 'omnotron', Maloriak: 'maloriak', Atramedes: 'atramedes', Chimaeron: 'chimaeron', "Nefarian's End": 'nefarian',
  'The Conclave of Wind': 'conclave', "Al'Akir": 'alakir',
  'Halfus Wyrmbreaker': 'halfus', 'Theralion and Valiona': 'valiona', 'Ascendant Council': 'ascendant-council', "Cho'gall": 'chogall',
  "Beth'tilac": 'bethtilac', 'Lord Rhyolith': 'rhyolith', Alysrazor: 'alysrazor', Shannox: 'shannox', 'Baleroc, the Gatekeeper': 'baleroc', 'Majordomo Staghelm': 'staghelm', Ragnaros: 'ragnaros',
  Morchok: 'morchok', "Warlord Zon'ozz": 'zonozz', "Yor'sahj the Unsleeping": 'yorsahj', 'Hagara the Stormbinder': 'hagara', Ultraxion: 'ultraxion', 'Warmaster Blackhorn': 'blackhorn', 'Spine of Deathwing': 'deathwing', 'Madness of Deathwing': 'deathwing', Sinestra: 'sinestra',
}

// wowsims difficulty ids: 1 and 5 are normal (Firelands / Dragon Soul, and the 25 player normal of the older raids), 2, 4 and 6 are heroic
const TABLES = { normal: new Set([1, 5]), heroic: new Set([2, 4, 6]) }

const items = {} // display info for every dropped item
const build = (difficulties) => {
  const bosses = {} // boss id -> item ids
  const raidWide = {} // raid id -> every item that drops anywhere in it (bosses, shared loot, trash)
  for (const item of db.items) {
    for (const source of item.sources ?? []) {
      const drop = source.drop
      const raid = drop && RAID_ZONES[drop.zoneId]
      if (!raid) continue
      if (!difficulties.has(drop.difficulty)) continue
      const scaling = Object.values(item.scalingOptions ?? {})[0]
      items[item.id] = { name: item.name, icon: item.icon, quality: item.quality, ilvl: scaling?.ilvl ?? 0 }
      ;(raidWide[raid] ??= new Set()).add(item.id)
      const boss = BOSS_IDS[drop.otherName]
      if (boss) (bosses[boss] ??= new Set()).add(item.id)
      else if (drop.otherName === 'Shared Boss Loot') (raidWide[`${raid}:shared`] ??= new Set()).add(item.id)
    }
  }
  const list = (set) => [...(set ?? [])].sort((a, b) => a - b)
  return {
    bosses: Object.fromEntries(Object.entries(bosses).map(([k, v]) => [k, list(v)])),
    raids: Object.fromEntries(Object.entries(raidWide).filter(([k]) => !k.endsWith(':shared')).map(([k, v]) => [k, list(v)])),
    shared: Object.fromEntries(Object.entries(raidWide).filter(([k]) => k.endsWith(':shared')).map(([k, v]) => [k.replace(':shared', ''), list(v)])),
  }
}
// Trash drops: the same in every table (the item database lists them at one difficulty only). Firelands and Dragon Soul trash also
// had heroic versions, which the database lists with no source: the same name at a higher item level.
const TRASH = 'Trash Mobs'
const HEROIC_TRASH_RAIDS = new Set(['firelands', 'dragon-soul'])
const ilvlOf = (item) => Object.values(item.scalingOptions ?? {})[0]?.ilvl ?? 0
const trash = {}
const trashHeroic = {}
for (const item of db.items) {
  for (const source of item.sources ?? []) {
    const drop = source.drop
    const raid = drop && RAID_ZONES[drop.zoneId]
    if (!raid || drop.otherName !== TRASH) continue
    ;(trash[raid] ??= new Set()).add(item.id)
    items[item.id] ??= { name: item.name, icon: item.icon, quality: item.quality, ilvl: ilvlOf(item) }
    if (!HEROIC_TRASH_RAIDS.has(raid)) continue
    const better = db.items
      .filter((o) => o.id !== item.id && o.name === item.name && o.quality === item.quality && ilvlOf(o) > ilvlOf(item) && !(o.sources ?? []).length)
      .sort((a, b) => ilvlOf(a) - ilvlOf(b))[0]
    if (!better) continue
    trashHeroic[item.id] = better.id
    items[better.id] = { name: better.name, icon: better.icon, quality: better.quality, ilvl: ilvlOf(better) }
  }
}
const trashLists = Object.fromEntries(Object.entries(trash).map(([k, v]) => [k, [...v].sort((a, b) => a - b)]))
const heroic = build(TABLES.heroic)
const normal = build(TABLES.normal)
// Sinestra only existed on heroic, so the normal table gives her the same loot
if (!normal.bosses.sinestra && heroic.bosses.sinestra) normal.bosses.sinestra = heroic.bosses.sinestra
const out = { ...heroic, normal, trash: trashLists, trashHeroic, items } // top level stays the heroic table
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'generated', 'bossLoot.json'), JSON.stringify(out))
console.log(`${Object.values(trashLists).flat().length} trash items, ${Object.keys(trashHeroic).length} with a heroic version`)
console.log(`${Object.keys(heroic.bosses).length} heroic bosses, ${Object.keys(normal.bosses).length} normal bosses, ${Object.keys(items).length} items`)
