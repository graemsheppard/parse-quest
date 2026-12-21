// Fetches icons and tooltips for the engine's abilities from Wowhead's Cata Classic tooltip endpoint (only ids are sent).
// Output: src/data/generated/abilityTooltips.json
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SPELLS = {
  rend: ['spell', 772],
  mortal_strike: ['spell', 12294],
  colossus_smash: ['spell', 86346],
  overpower: ['spell', 7384],
  slam: ['spell', 1464],
  heroic_strike: ['spell', 78],
  execute: ['spell', 5308],
  deadly_calm: ['spell', 85730],
  recklessness: ['spell', 1719],
  inner_rage: ['spell', 1134],
  battle_stance: ['spell', 2457],
  berserker_stance: ['spell', 2458],
  battle_shout: ['spell', 6673],
  blood_fury: ['spell', 33697],
  berserking: ['spell', 26297],
  potion: ['item', 58146],
}

const text = (html) =>
  html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

const out = {}
for (const [id, [kind, wowheadId]] of Object.entries(SPELLS)) {
  const res = await fetch(`https://nether.wowhead.com/cata/tooltip/${kind}/${wowheadId}`, { headers: { 'User-Agent': 'Mozilla/5.0' } })
  if (!res.ok) throw new Error(`${id}: HTTP ${res.status}`)
  const data = await res.json()
  const tables = [...data.tooltip.matchAll(/<table>([\s\S]*?)<\/table>/g)].map((m) => m[1])
  out[id] = { name: data.name, icon: data.icon, tooltip: text(tables[tables.length - 1] ?? '') }
  console.log(id, '|', data.name, '|', data.icon, '|', out[id].tooltip.slice(0, 160))
  await new Promise((r) => setTimeout(r, 150))
}
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'generated', 'abilityTooltips.json'), JSON.stringify(out, null, 1))
