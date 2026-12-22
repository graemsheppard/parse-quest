// Reads each item's Wowhead tooltip and works out WHEN its Equip effect fires, which the wowsims item data leaves out:
//   trigger   melee | spell | periodic | heal | defensive | any   (what has to happen for the proc to go off)
//   onCrit    only on a critical strike
//   maxStacks the buff stacks this many times
// Writes src/data/generated/itemEffectMeta.json:  node scripts/fetchItemEffects.mjs
// The engine uses it so that, for example, a healing trinket never procs for a warrior and a stacking trinket stacks.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'generated')
const items = JSON.parse(readFileSync(join(dir, 'items.json'), 'utf8'))
const loot = JSON.parse(readFileSync(join(dir, 'bossLoot.json'), 'utf8'))

const wanted = new Set()
const addAll = (o) => { for (const v of Object.values(o ?? {})) for (const id of v) wanted.add(id) }
for (const t of [loot, loot.normal]) { addAll(t.bosses); addAll(t.raids); addAll(t.shared) }
addAll(loot.trash)
for (const id of Object.values(loot.trashHeroic ?? {})) wanted.add(id)
for (const i of items) if (i.effect || (i.slot === 'trinket' && i.ilvl >= 346)) wanted.add(i.id)

const PLAIN = /^(Equip|Use): (Increases|Improves) (your )?(hit|critical strike|haste|mastery|expertise|spell|attack|dodge|parry|resilience|armor penetration|ranged attack)[^.]*(rating|power)[^.]*\.?\s*$/i

function trigger(t) {
  if (/reduce you below|when you parry/.test(t)) return 'defensive'
  if (/damage or heal|deal damage and heal/.test(t)) return 'any'
  if (/healing and damag/.test(t)) return 'spell'
  if (/\bheal(?:s|ing|ed)?\b/.test(t)) return 'heal'
  if (/periodic/.test(t)) return 'periodic'
  if (/\bspells?\b|spellcast/.test(t)) return 'spell'
  if (/melee/.test(t)) return 'melee'
  if (/ranged/.test(t)) return 'ranged'
  if (/attacks/.test(t)) return 'melee'
  if (/deal damage|dealing damage|deal a damage/.test(t)) return 'any'
  return undefined
}

export function classify(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  const equip = lines.find((l) => /^Equip:/i.test(l) && !PLAIN.test(l) && !/Sockets? /i.test(l))
  if (!equip) return null
  const t = equip.toLowerCase().replace(/spell power/g, 'sp').replace(/spellpower/g, 'sp')
  // what has to happen is the part before "have a chance", "grant", "you gain" and so on
  const cut = t.search(/ have a chance| chance to| grants?| you (?:have|gain)| cause| trigger| increas/)
  const out = {}
  const kind = trigger(cut > 8 ? t.slice(0, cut) : t) ?? trigger(t)
  if (kind) out.trigger = kind
  if (/(melee|ranged|spell|attack|damaging)s?( and ranged)? (critical strike|critical hit)s?(?! rating)/.test(t)) out.onCrit = true
  const stacks = t.match(/(?:stack(?:s|ing)? up to|up to|maximum of) (\d+) times/)
  if (stacks) out.maxStacks = Number(stacks[1])
  return Object.keys(out).length ? out : null
}

const cache = new Map()
const todo = [...wanted]
let next = 0
async function worker() {
  while (next < todo.length) {
    const id = todo[next++]
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(`https://nether.wowhead.com/cata/tooltip/item/${id}`, { headers: { 'User-Agent': 'Mozilla/5.0' } })
        if (res.ok) {
          const j = await res.json()
          cache.set(id, j.tooltip.replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' '))
          break
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 500))
    }
  }
}
await Promise.all(Array.from({ length: 8 }, worker))

const meta = {}
for (const id of [...cache.keys()].sort((a, b) => a - b)) {
  const m = classify(cache.get(id))
  if (m) meta[id] = m
}
writeFileSync(join(dir, 'itemEffectMeta.json'), JSON.stringify(meta, null, 1) + '\n')
console.log(`read ${cache.size} of ${wanted.size} tooltips, ${Object.keys(meta).length} items with a trigger, crit-only or stacking effect`)
