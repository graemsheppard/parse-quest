// Fetches the mage spellbook (every learnable spell plus racials) from Wowhead's Cata Classic tooltip endpoint (only ids are sent).
// Output: src/data/generated/spellbook.json. Ids of spells the engine simulates match the engine's ability ids.
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// [id, kind, wowheadId, section, race?]
const SPELLS = [
  ['fireball', 'spell', 133, 'fire'],
  ['pyroblast', 'spell', 11366, 'fire'],
  ['scorch', 'spell', 2948, 'fire'],
  ['fire_blast', 'spell', 2136, 'fire'],
  ['living_bomb', 'spell', 44457, 'fire'],
  ['combustion', 'spell', 11129, 'fire'],
  ['flame_orb', 'spell', 82731, 'fire'],
  ['dragons_breath', 'spell', 31661, 'fire'],
  ['blast_wave', 'spell', 11113, 'fire'],
  ['flamestrike', 'spell', 2120, 'fire'],
  ['frostfire_bolt', 'spell', 44614, 'fire'],
  ['mirror_image', 'spell', 55342, 'fire'],
  ['molten_armor', 'spell', 30482, 'general'],
  ['mage_armor', 'spell', 6117, 'general'],
  ['frost_armor', 'spell', 7302, 'general'],
  ['arcane_brilliance', 'spell', 1459, 'general'],
  ['arcane_explosion', 'spell', 1449, 'general'],
  ['arcane_missiles', 'spell', 5143, 'general'],
  ['arcane_power', 'spell', 12042, 'general'],
  ['presence_of_mind', 'spell', 12043, 'general'],
  ['frostbolt', 'spell', 116, 'general'],
  ['frost_nova', 'spell', 122, 'general'],
  ['cone_of_cold', 'spell', 120, 'general'],
  ['icy_veins', 'spell', 12472, 'general'],
  ['ice_barrier', 'spell', 11426, 'general'],
  ['ice_block', 'spell', 45438, 'general'],
  ['cold_snap', 'spell', 11958, 'general'],
  ['counterspell', 'spell', 2139, 'general'],
  ['blink', 'spell', 1953, 'general'],
  ['invisibility', 'spell', 66, 'general'],
  ['polymorph', 'spell', 118, 'general'],
  ['evocation', 'spell', 12051, 'general'],
  ['mana_shield', 'spell', 1463, 'general'],
  ['slow_fall', 'spell', 130, 'general'],
  ['spellsteal', 'spell', 30449, 'general'],
  ['remove_curse', 'spell', 475, 'general'],
  ['conjure_refreshment', 'spell', 42955, 'general'],
  ['conjure_mana_gem', 'spell', 759, 'general'],
  ['time_warp', 'spell', 80353, 'general'],
  ['every_man_for_himself', 'spell', 59752, 'racial', 'human'],
  ['stoneform', 'spell', 20594, 'racial', 'dwarf'],
  ['escape_artist', 'spell', 20589, 'racial', 'gnome'],
  ['shadowmeld', 'spell', 58984, 'racial', 'night_elf'],
  ['gift_of_the_naaru', 'spell', 28880, 'racial', 'draenei'],
  ['darkflight', 'spell', 68992, 'racial', 'worgen'],
  ['will_of_the_forsaken', 'spell', 7744, 'racial', 'undead'],
  ['berserking', 'spell', 26297, 'racial', 'troll'],
  ['arcane_torrent', 'spell', 69179, 'racial', 'blood_elf'],
  ['rocket_barrage', 'spell', 69041, 'racial', 'goblin'],
  ['synapse_springs', 'spell', 96230, 'items'],
  ['hyperspeed_accelerators', 'spell', 54758, 'items'],
  ['potion', 'item', 58091, 'items'],
]

const strip = (html) =>
  html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim()

// text Wowhead leaves unresolved (formulas) or that is not a spell tooltip (items)
const OVERRIDES = {
  synapse_springs: { description: 'Requires the Synapse Springs glove tinker (Engineering). Increases your highest primary stat by 480 for 10 sec.', cooldown: '1 min' },
  hyperspeed_accelerators: { description: 'Requires the Hyperspeed Accelerators glove tinker (Engineering). Increases your haste rating by 240 for 12 sec.', cooldown: '1 min' },
  potion: { description: 'Increases your Intellect by 1200 for 25 sec.', cooldown: '1 min' },
}

const out = []
for (const [id, kind, wid, section, race] of SPELLS) {
  const res = await fetch(`https://nether.wowhead.com/cata/tooltip/${kind}/${wid}`, { headers: { 'User-Agent': 'Mozilla/5.0' } })
  if (!res.ok) {
    console.warn(`SKIPPED ${id}: HTTP ${res.status}`)
    continue
  }
  const data = await res.json()
  const html = data.tooltip
  // header rows: "<td>left</td><th>right</th>" pairs are cost|range and cast|cooldown; some spells put the range loose under the name
  const head = html.split('<div class="wowhead-tooltip-requirements">')[0]
  let cost, range, cast = 'Instant', cooldown
  for (const [, left, right] of head.matchAll(/<tr><td>([^<]*)<\/td><th>([\s\S]*?)<\/th><\/tr>/g)) {
    if (/cast|^Instant/i.test(left)) {
      cast = left.replace(/ cast$/i, '')
      cooldown = right.match(/<!--cooldownText-->([^<]*)<!--cooldownText-->/)?.[1]?.replace(/ cooldown$/i, '')
    } else {
      cost = left
      range = strip(right)
    }
  }
  // cast time sits loose under the cost row for spells with a cast time
  const loose = head.match(/<\/table>(\d+(?:\.\d+)? sec cast|Channeled[^<]*)/)?.[1]
  if (loose) cast = loose.replace(/ cast$/i, '')
  cost ??= strip(head).match(/\d+ Rage|\d+% of base mana/)?.[0]
  range ??= head.match(/<br \/>([^<]*range)/)?.[1]
  const requires = [...html.matchAll(/<span class="wowhead-tooltip-requirements">(Requires [^<]*Stance[^<]*)<\/span>/g)].map((m) => m[1])[0]
  const description = strip((html.match(/<div class="q">([\s\S]*?)<\/div><\/td><\/tr><\/table>/)?.[1]) ?? '')
    .replace(/\[[^\]]*\]/g, '') // glyph-conditional text
    .replace(/\s+([.,])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim()
  const entry = { id, name: data.name, icon: data.icon, section, ...(race && { race }), cost, range, cast, cooldown, requires, description, ...OVERRIDES[id] }
  out.push(entry)
  console.log(id, '|', entry.name, '|', entry.cost, '|', entry.range, '|', entry.cast, '|', entry.cooldown, '|', entry.requires, '|', description.slice(0, 70))
  await new Promise((r) => setTimeout(r, 150))
}
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'generated', 'spellbook.mage.json'), JSON.stringify(out, null, 1))
