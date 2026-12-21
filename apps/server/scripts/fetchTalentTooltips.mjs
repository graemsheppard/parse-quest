// Fetches talent names, icons and per-rank descriptions from Wowhead's Cata Classic tooltip endpoint.
// Only spell ids are sent. Output: src/data/generated/talentTooltips.json (committed, so nothing is fetched at runtime).
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
// usage: node fetchTalentTooltips.mjs <wowsimsDir> [class]   (class defaults to warrior; results are merged into the file)
const wowClass = process.argv[3] ?? 'warrior'
const wowsimsTrees = join(process.argv[2] ?? '', 'ui', 'core', 'talents', 'trees', `${wowClass}.json`)
const trees = JSON.parse(readFileSync(wowsimsTrees, 'utf8'))

const text = (html) =>
  html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

async function tooltip(spellId) {
  const res = await fetch(`https://nether.wowhead.com/cata/tooltip/spell/${spellId}`, { headers: { 'User-Agent': 'Mozilla/5.0' } })
  if (!res.ok) throw new Error(`spell ${spellId}: HTTP ${res.status}`)
  const data = await res.json()
  // the description is the last table's text; the first holds name / "Talent" / class requirement
  const tables = [...data.tooltip.matchAll(/<table>([\s\S]*?)<\/table>/g)].map((m) => m[1])
  const description = text(tables[tables.length - 1] ?? '')
  return { name: data.name, icon: data.icon, description }
}

const outFile = join(here, '..', 'src', 'data', 'generated', 'talentTooltips.json')
const out = JSON.parse(readFileSync(outFile, 'utf8'))
for (const tree of trees) {
  for (const talent of tree.talents) {
    const ranks = []
    let name = talent.fancyName
    let icon = ''
    for (const id of talent.spellIds) {
      const t = await tooltip(id)
      name = t.name || name
      icon = icon || t.icon
      ranks.push(t.description)
      await new Promise((r) => setTimeout(r, 120))
    }
    out[talent.fieldName] = { name, icon, ranks }
    console.log(talent.fieldName, '-', ranks[0])
  }
}
writeFileSync(outFile, JSON.stringify(out, null, 1))
