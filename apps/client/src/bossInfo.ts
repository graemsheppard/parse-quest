/** Client-side presentation for the encounters the server offers. */
export interface BossMeta {
  /** Portrait/backdrop image in /public, when there is one. */
  art?: string
  blurb: string
}

export const BOSS_META: Record<string, BossMeta> = {
  magmaw: { blurb: 'A giant lava worm chained beneath Blackrock Mountain.' },
  omnotron: { blurb: 'Four golems powered by one core, switching on one at a time.' },
  maloriak: { blurb: 'An alchemist who brews a new horror for every phase.' },
  atramedes: { blurb: 'A sound-hunting dragon: stay quiet, stay alive.' },
  chimaeron: { blurb: 'A two-headed experiment with a punishing damage race.' },
  nefarian: { blurb: 'The black dragon himself, finally unmasked.' },
  conclave: { blurb: 'Three wind lords, each strongest on their own platform.' },
  alakir: { blurb: 'The Elemental Lord of Air, in three phases above the clouds.' },
  halfus: { blurb: 'A twilight dragon warden, held together by his captive whelps.' },
  valiona: { blurb: 'Twilight drakes that trade the sky for the ground.' },
  'ascendant-council': { blurb: 'Four elemental ascendants who merge into one.' },
  sinestra: { blurb: 'The consort of Deathwing, hiding in the heights of the Bastion. A cut above Cho’gall.' },
  chogall: { blurb: "The Twilight's Hammer prophet, wielding corruption itself." },
  bethtilac: { blurb: 'The queen of the spiders, atop her great web.' },
  rhyolith: { blurb: 'A volcano-sized lord of stone, steered by his feet.' },
  alysrazor: { blurb: 'A fire hawk who rises and burns brighter each phase.' },
  shannox: { blurb: 'A hunter and his two hounds.' },
  baleroc: { blurb: 'Gatekeeper of the Firelands, wielding a blade that burns.' },
  staghelm: { blurb: 'A druid who shifts between forms as the fight wears on.' },
  ragnaros: { blurb: 'Master of the Firelands. A single target with a hard enrage and an execute phase.' },
  morchok: { blurb: 'A stone giant, and a shadow of himself that follows.' },
  zonozz: { blurb: 'An old god’s warlord who warps gravity and sanity.' },
  yorsahj: { blurb: 'A mass of oozes that mix into new and terrible forms.' },
  hagara: { blurb: 'A storm and ice mage who traps the raid on shifting ground.' },
  ultraxion: { blurb: 'A twilight dragon who raises the stakes every minute.' },
  blackhorn: { blurb: 'An orc warmaster who boards a gunship.' },
  deathwing: { blurb: 'The Destroyer himself: tear his armor off his back, then finish him at the end of the world.' },
  'training-dummy': { blurb: 'Never dies. A steady target for practising your rotation.' },
  'raid-boss': { blurb: 'A plain raid boss to test a rotation against.' },
}

export const bossMeta = (id: string): BossMeta => BOSS_META[id] ?? { blurb: '' }

/** Image file for a boss in public/bosses, named after the boss in camelCase (magmaw.jpg, ascendantCouncil.jpg, ...). */
const WEBP_BOSSES = new Set(['maloriak', 'atramedes', 'chimaeron', 'conclave', 'alysrazor', 'ragnaros', 'zonozz', 'ultraxion', 'blackhorn', 'deathwing'])
export const bossImage = (id: string) => {
  const name = id.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())
  return `/bosses/${name}.${WEBP_BOSSES.has(name) ? 'webp' : 'jpg'}`
}
