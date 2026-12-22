// Fetches the warrior spellbook (every learnable spell plus racials) from Wowhead's Cata Classic tooltip endpoint (only ids are sent).
// Output: src/data/generated/spellbook.json. Ids of spells the engine simulates match the engine's ability ids.
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// [id, kind, wowheadId, section, race?]
const SPELLS = [
  ['mortal_strike', 'spell', 12294, 'arms'],
  ['colossus_smash', 'spell', 86346, 'arms'],
  ['overpower', 'spell', 7384, 'arms'],
  ['slam', 'spell', 1464, 'arms'],
  ['execute', 'spell', 5308, 'arms'],
  ['rend', 'spell', 772, 'arms'],
  ['heroic_strike', 'spell', 78, 'arms'],
  ['deadly_calm', 'spell', 85730, 'arms'],
  ['bladestorm', 'spell', 46924, 'arms'],
  ['sweeping_strikes', 'spell', 12328, 'arms'],
  ['throwdown', 'spell', 85388, 'arms'],
  ['cleave', 'spell', 845, 'general'],
  ['thunder_clap', 'spell', 6343, 'general'],
  ['hamstring', 'spell', 1715, 'general'],
  ['pummel', 'spell', 6552, 'general'],
  ['charge', 'spell', 100, 'general'],
  ['intercept', 'spell', 20252, 'general'],
  ['heroic_leap', 'spell', 6544, 'general'],
  ['heroic_throw', 'spell', 57755, 'general'],
  ['shattering_throw', 'spell', 64382, 'general'],
  ['victory_rush', 'spell', 34428, 'general'],
  ['sunder_armor', 'spell', 7386, 'general'],
  ['taunt', 'spell', 355, 'general'],
  ['disarm', 'spell', 676, 'general'],
  ['battle_shout', 'spell', 6673, 'general'],
  ['commanding_shout', 'spell', 469, 'general'],
  ['demoralizing_shout', 'spell', 1160, 'general'],
  ['intimidating_shout', 'spell', 5246, 'general'],
  ['challenging_shout', 'spell', 1161, 'general'],
  ['rallying_cry', 'spell', 97462, 'general'],
  ['berserker_rage', 'spell', 18499, 'general'],
  ['recklessness', 'spell', 1719, 'general'],
  ['inner_rage', 'spell', 1134, 'general'],
  ['retaliation', 'spell', 20230, 'general'],
  ['shield_wall', 'spell', 871, 'general'],
  ['shield_block', 'spell', 2565, 'general'],
  ['spell_reflection', 'spell', 23920, 'general'],
  ['intervene', 'spell', 3411, 'general'],
  ['enraged_regeneration', 'spell', 55694, 'general'],
  ['battle_stance', 'spell', 2457, 'general'],
  ['defensive_stance', 'spell', 71, 'general'],
  ['berserker_stance', 'spell', 2458, 'general'],
  ['every_man_for_himself', 'spell', 59752, 'racial', 'human'],
  ['stoneform', 'spell', 20594, 'racial', 'dwarf'],
  ['escape_artist', 'spell', 20589, 'racial', 'gnome'],
  ['shadowmeld', 'spell', 58984, 'racial', 'night_elf'],
  ['gift_of_the_naaru', 'spell', 28880, 'racial', 'draenei'],
  ['darkflight', 'spell', 68992, 'racial', 'worgen'],
  ['blood_fury', 'spell', 33697, 'racial', 'orc'],
  ['will_of_the_forsaken', 'spell', 7744, 'racial', 'undead'],
  ['war_stomp', 'spell', 20549, 'racial', 'tauren'],
  ['berserking', 'spell', 26297, 'racial', 'troll'],
  ['arcane_torrent', 'spell', 69179, 'racial', 'blood_elf'],
  ['rocket_barrage', 'spell', 69041, 'racial', 'goblin'],
  ['synapse_springs', 'spell', 96230, 'items'],
  ['hyperspeed_accelerators', 'spell', 54758, 'items'],
  ['potion', 'item', 58146, 'items'],
]

const strip = (html) =>
  html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim()

// text Wowhead leaves unresolved (formulas) or that is not a spell tooltip (items)
const OVERRIDES = {
  enraged_regeneration: { description: 'You regenerate 30% of your total health over 10 sec. Usable while stunned, frozen, incapacitated, feared or asleep.' },
  cleave: { description: 'A sweeping attack that strikes the target and an additional nearby enemy, dealing (6 + Attack power * 0.45) physical damage.' },
  intimidating_shout: { description: 'Causes the targeted enemy to cower in fear. Lasts 8 sec.' },
  synapse_springs: { description: 'Requires the Synapse Springs glove tinker (Engineering). Increases your highest primary stat by 480 for 10 sec.', cooldown: '1 min' },
  hyperspeed_accelerators: { description: 'Requires the Hyperspeed Accelerators glove tinker (Engineering). Increases your haste rating by 240 for 12 sec.', cooldown: '1 min' },
  potion: { description: 'Increases your Strength by 1200 for 25 sec.', cooldown: '1 min' },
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
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'generated', 'spellbook.json'), JSON.stringify(out, null, 1))
