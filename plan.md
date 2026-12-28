# parse-quest: Project Plan

A game where players (optionally multiplayer) execute a DPS rotation against a raid boss, using **WoW Cataclysm 4.3.4 (level 85)** stats and mechanics. **Arms Warrior is the first spec.** Bots compete against players and are driven by SimC-style Action Priority Lists (APLs), importable from Warcraft Logs "Copy SimC" output.

## 1. Conventions

- **All files are camelCase**, including class files (`playerSim.ts`, `aplBrain.ts`). Do not mix styles.
- Yarn Berry 3.5.1, `nodeLinker: node-modules`, Node 24. `yarn workspaces foreach` is unavailable, so root scripts chain `yarn workspace ...` explicitly.
- No Go or protoc is installed locally, so the wowsims Go sim cannot be run. Reference numbers come from its `TestArms.results`.
- Tests were deliberately skipped for now. The bar is "it compiles" (`yarn type-check`) plus the headless sim harness.

## 1b. Game version (important assumption)

The mechanics, formulas and data come from **wowsims/cata**, which models **Cataclysm Classic (4.4.x)**, not retail 4.3.4. Stat scaling, ability coefficients and talents differ between patches and re-releases. This project therefore targets **the last Cata Classic patch as modeled by wowsims**, and the DPS comparison against the sim is only meaningful on that basis. Items marked "4.3.4" elsewhere in this file are nominal. If a different patch is ever wanted, the constants file, the importer and the ability formulas must be audited against that patch.

## 2. Monorepo layout

```
apps/client            Vite + React + TS (currently a bare <h1>)
apps/server            Express 4 + ws + zod 4, run with tsx
  scripts/importWowsimsData.mjs   re-runnable data importer
  scripts/simulate.ts             headless DPS harness (yarn sim)
  src/data/generated/*.json       importer output (items, gems, enchants, ...)
  src/data/                       catalog, gearStats, gearPresets, races, bosses, defaultApl
  src/engine/                     constants, setup, playerSim, abilities, fight, rng
  src/apl/                        aplParser, expression, aplContext, aplBrain
  src/game/                       characterStore, itemRules, talentRules, room, roomManager
  src/http/apiRouter.ts           REST
  src/ws/socketServer.ts          WebSocket
packages/shared        types consumed as TS source: stats, talents, gear, character, combat
```

Scripts: `yarn dev` (server :3001 + Vite :5173), `yarn build`, `yarn type-check`, and in the server `yarn sim` and `yarn import-data`.

## 3. Verified Cata mechanics (implemented)

Source of truth: wowsims/cata (`sim/*`, `db.json`, gear presets). Raw files are fetchable from `https://raw.githubusercontent.com/wowsims/cata/master/`.

### Constants
- GCD is a **fixed 1.5s**. Warrior abilities ignore haste. The **spell queue window is 400ms**.
- Rating per 1%: hit 120.1088, crit 179.28004, haste 128.05716, mastery 179.28004. Expertise is 30.027197 per point (0.25% dodge reduction per point).
- Armor constant is 26070 (`85*2167.5 - 158167.5`). Boss armor is 11977, reduced 12% by the best major armor debuff.
- Boss (level 88): miss 8%, dodge 6.5%, glance 24% at 0.75 damage, crit suppression 4.8%.

### Stats model (matches the sim's `character_stats` for the P4 Orc setup)
- Str = (189 + race + gear + 549 shout/SoE + 300 flask + 90 food) x 1.05 Kings x 1.05 plate specialization.
- Agi = (123 + race + gear + 549) x 1.05. Sta = (173 + race + gear + 585 + 90) x 1.05.
- AP = (2·Str + 235 + gear AP) x 1.2.
- Crit% = rating/179.28 + Agi x 0.0041 + 5 (Elemental Oath).
- Raid melee haste x1.1. Bloodlust x1.3 for 40s, applied at t=0.
- Raid debuffs and buffs: Communion +3% damage, Blood Frenzy +4% physical damage taken, +30% bleed damage taken.
- Races (Orc, Dwarf, Tauren, Human, Draenei, Worgen, Goblin, etc.) are in `data/races.ts`. They carry stat offsets and racials: Blood Fury, Berserking, weapon-specialization expertise, Draenei +1% hit, Worgen +1% crit, Goblin x1.01 haste.

### Attack tables
- Specials: miss/dodge roll, then a separate crit roll against `(crit% + bonus - 4.8)`.
- Overpower: cannot be dodged. It rolls miss only, then crit.
- White swings: one roll in the order miss, dodge, glance, crit, hit.
- Rend application: miss/dodge only, no crit.
- Crit multiplier is 2.0 x 1.03 (meta gem). Impale adds +0.1 per rank to MS/Slam/OP.
- Damage = base x spell multiplier x (1 + additive) x stance (battle 1.05, berserker 1.1) x Communion. Physical also gets x1.12 two-handed specialization, Wrecking Crew, Burning Rage, x1.04 target physical taken, and the armor reduction (Colossus Smash ignores armor).

### Rage
- White hit gives `6.5 x weaponBaseSpeed x 1.25` (no crit bonus). Anger Management gives +1 per 3s. Blood Frenzy has a 5%/rank chance of +20 rage on a landed MH auto.
- Specials refund 80% of cost on miss or dodge. Max rage is 100. Stance swap keeps 25 + 25 x Tactical Mastery rage. Battle Shout gives +20 rage (60s CD, on the GCD).

### Abilities (S = 1125.2274)
| Ability | Formula / notes |
|---|---|
| Mortal Strike | (0.376S + normalized weapon damage) x 1.5, cost 20, CD 4.5s |
| Colossus Smash | (120 + normalized weapon damage) x 1.5, 6s armor-ignore aura, CD 20s |
| Overpower | non-normalized weapon damage x 1.25, cost 5, Battle Stance, needs Taste for Blood or a dodge proc |
| Slam | (0.383S + normalized weapon damage) x 1.4503, cost 15, hardcast (1.5 - 0.5·ImpSlam)/castSpeed, delays swing |
| Heroic Strike | 8 + 0.6·AP, cost 30, off-GCD, 3s CD (1.5s with Inner Rage) |
| Execute | 10 + 0.437·AP + (0.874·AP - 1) x extra/20, spends up to 20 extra rage, below 20% HP |
| Rend | tick = 0.094S + 0.25 x avg weapon damage, 5 ticks at 3s plus one on application, bleed |
| Deep Wounds | on physical crit, 6 x 1s dot, 0.16 x rank x avg weapon damage, accumulating |

Normalized weapon speed is 3.3 and AP per DPS is 14.

### Talents, procs, sets
- **Arms:** War Academy, Lambs to the Slaughter (stacking +10% per stack, MS reapplies and ticks Rend), Wrecking Crew, Taste for Blood, Sudden Death (resets CS), Impale, Improved Slam, Blood Frenzy, Anger Management, Tactical Mastery.
- **Mastery:** Strikes of Opportunity. Chance = 17.6 + 2.2 x masteryPoints percent, 100ms ICD, casts normalized MH damage.
- **Outside points** (10 in the preset): Battle Trance, Cruelty, Executioner, Incite.
- **Glyphs** (3 modeled): Mortal Strike +10%, Overpower +10%, Slam +5% crit. Deadly Calm and Inner Rage are exclusive, and Deadly Calm shares a lockout with Recklessness.
- **Sets:** T11 (2pc +5% MS, 4pc Rage of the Ages), T12 (2pc Burning Rage, 4pc fire proc on MS), T13 (2pc Volatile Outrage, 4pc CS proc on MS).
- **Item effects:** generic proc trinkets, Fury of Angerforge, Apparatus of Khaz'goroth, Vessel of Acceleration, Bone-Link Fetish, Landslide.

### Consumables
- Catalog is imported from the sim's `db.json` (`generated/consumables.json`, 79 entries: flasks, elixirs, food, potions) and exposed at `GET /api/consumables?kind=`.
- A character selects `{flask, elixirs[<=2], food, potion, prepot}` (`PUT /characters/:id/consumables`). Defaults: Flask of Titanic Strength, Beer-Basted Crocolisk, Golemblood Potion (combat and pre-pull).
- Flask/elixir/food stats enter as pre-multiplier primary stats or ratings. The flask wins over elixirs.
- The pre-pull potion is drunk 1s before the pull (24s aura, cooldown already running). The combat potion has a 60s cooldown, so the APL line `potion,if=fight_remains<26.5` can use it at the end.
- Bloodlust stays on by default (as in the sim's full-buff setup). Its contribution to the DPS gap is deliberately left out of scope for now.

### Spell queueing (as in the sim's `spell_queueing.go`)
- A spell can be queued if the hardcast ends within 400ms, the GCD is ready within 400ms (GCD spells), and its cooldown is ready within 400ms. Rage and other conditions must already be met.
- It fires at `max(hardcast end, cooldown ready, GCD ready) + 0.001ms`.
- Only one queued spell exists. Any new queue or cast cancels the old one.
- The brain is re-evaluated after every event, so a queue can be cancelled at the last second.
- Major cooldowns (Recklessness, Deadly Calm, Inner Rage, racials, potion) only fire with the GCD ready.

### Execute phase
HP < 20% on real bosses. For infinite-health sim mode, it is the last 20% of the enrage timer, which matches the reference sim.

## 4. Data pipeline

`node apps/server/scripts/importWowsimsData.mjs <wowsimsDir>` (or `yarn import-data`). The directory must contain `db.json`, `warrior.json` (talent tree) and `gear/*.gear.json`.

- It filters to warrior-usable items with quality >= 3 and ilvl >= 300: plate, 2H axe/mace/polearm/staff/sword, rings, trinkets, neck, back, ranged. That gives 1792 items.
- It writes `src/data/generated/`: `items`, `gems`, `enchants` (with slots), `randomSuffixes`, `reforges`, `talentTrees`, `gearPresets` (preraid_arms, p1_arms_bis, p3_arms_bis, p4_arms_bis).
- `catalog.ts` loads the JSON. `gearStats.ts` handles suffix stats (floor(coefficient x randPropPoints / 10000)), reforge (-ceil(0.4·from), +floor(0.4·from)), gems, and socket bonus (only if every gem matches its socket color). Extra gems beyond an item's sockets still count (belt buckle, blacksmithing).

## 5. Engine design

- `fight.ts` is event-driven (timer heap, 100ms snapshot frames). It holds the auras, attack tables, procs, queueing, dots and per-source damage breakdown.
- `playerSim.ts` holds auras, cooldown groups, ICDs, dots and dynamic stats (`dyn`). Derived getters (strength, attackPower, critPercent, haste and so on) recompute from `setup.base`.
- `setup.ts` computes final stats from race, gear, talents, glyphs and the raid environment (`FULL_RAID`).
- `abilities.ts` holds the ability definitions. `constants.ts` holds the numbers above. `rng.ts` is seeded.

## 6. APL and bots

- SimC-style APL text is parsed (`aplParser`, `expression`) into action lists with conditions.
- `aplContext.ts` identifiers: `rage`, `time`, `fight_remains`, `execute`, `buff.<id>.{up,down,react,remains,stack}`, `debuff.colossus_smash.*`, `dot.{rend,deep_wounds}.*`, `cooldown.<ability>.*`, `can_cast.<ability>`, `stance.{battle,berserker}`, `set_bonus.t1{1,2,3}_{2,4}pc`, `target.health.pct`.
- `aplBrain.ts` calls `fight.canCastOrQueue`. The default Arms APL (`defaultApl.ts`) is adapted from the sim's reference APL.
- Planned: import Warcraft Logs "Copy SimC" output as bot rotations (the parser path exists via `/apl/parse`).

## 7. API

### REST (`/api`)
- Health, `/classes`, `/classes/:id/abilities`, `/classes/:id/talents` (trees + glyphs), `/classes/:id/items?slot=&minItemLevel=`, `/classes/:id/gems`, `/classes/:id/enchants?slot=`, `/reforges`, `/random-suffixes`, `/gear-presets`, `/bosses`.
- Characters: `GET/POST /characters`, `GET/PATCH/DELETE /characters/:id` (PATCH = name and race only; class is fixed), `PUT /characters/:id/gear/:slot` (itemId, randomSuffixId?, gemIds?, enchantId?, reforgeId?), `PUT .../talents`, `PUT .../glyphs`, `PUT .../consumables`, `PUT .../gear-preset`, `GET /consumables?kind=`. Characters are saved to `apps/server/data/characters.json` (git-ignored); bots are temporary and never saved. There are no accounts yet, so all characters are shared.
- Everything except the live fight is REST; only the fight goes over the WebSocket.
- APL default and parse, rooms, bots.
- Validation: item fits slot, gem count <= sockets + 2, enchant slot, reforge, talents (41 points, 31 primary, <= 10 other, 5 per row, prerequisites).

### WebSocket (`/ws`)
Room lifecycle (lobby, running, fight_started, tick), `cast` messages, and `cast_failed` replies. Humans and bots share a room. A character is locked while in a room and unlocked when the human leaves.

## 8. Validation results

Headless sim: Orc, full raid, default APL, infinite-health boss, 300s, 30 seeds (`yarn sim <gear> <talentString> <race> <runs>`).

| Gear | This engine | Reference sim | Gap |
|---|---|---|---|
| P4 BiS | ~43.6k | 53,605 | about -20% |
| P3 BiS | ~37.0k | 41,388 | about -11.5% |
| preraid_arms | ~28.0k | none | n/a |

- The stats pipeline matches the reference exactly for Str, Agi, Sta, AP and crit. Hit, expertise, haste and mastery differ by ±1-3 rating (unexplained, possibly reforge rounding).
- The gap is attributed mainly to unimplemented effects: Gurthalak tentacles (P4) and Sulfuras (P3). Synapse Springs (+480 Str, 10s per 60s) is now in, used on cooldown from 1.5s as in the wowsims APL. The pre-pull potion is now in. The gap is **not** isolated or quantified, because the Go sim cannot be run locally.
- P4 breakdown: MS 18%, OP 14%, Slam 13%, SoO 13%, auto 10.5%, Execute 8%, HS 8%, Rend 6%, DW 5.6%, CS 3.6%. The GCD is saturated.

## 9. Known gaps and roadmap

1. **Close the DPS gap:** Gurthalak, Sulfuras, then re-measure. Also audit ability coefficients against the sim's patch (see section 1b). Re-check the ±1-3 rating deltas.
2. Multi-target and mobility: Bladestorm, Sweeping Strikes, Charge/Juggernaut.
3. More glyphs (only 3 are modeled) and more racials.
4. **Client UI:** talents, gear, glyphs/consumables, character list and layout editor are done (section 10). Still to do: the fight screen (rotation HUD, boss frame, uses the saved layout) and the `/ws` Vite proxy.
5. Room/WS layer: richer human input beyond `cast`, spectating, results screen and leaderboards.
6. Warcraft Logs "Copy SimC" import UI for bots. Bot difficulty levels.
7. Other classes and specs (the data importer and engine are Arms-shaped but generalizable).
8. Tests (skipped so far), production bundling of the server, and persistence beyond in-memory.

## 10. User interface
1. A crisp modern UI using WoW icons and class colors where applicable
2. Styled to look like WoW UI

### Client status (apps/client)
- Bloodlust is **off** by default (`FULL_RAID.bloodlust = false`): this is a game the player controls, not a sim.
- Flow: character list -> New character (class, name, race -> talents -> gear -> create) or Edit (tabs: Details, Talents, Gear, Glyphs & Consumables; everything but class). The view is kept in the URL hash (`#/create`, `#/layout`, `#/edit/<id>/<tab>`).
- Talents: WoW-style icon trees with prerequisite arrows and Wowhead tooltips (text fetched once by `scripts/fetchTalentTooltips.mjs`).
- Gear: paper doll with quality-coloured item icons, item tooltips, gem/enchant/reforge/suffix editing, presets, live stats.
- Layout editor (full screen, grey grid background, optional grid size, no snapping yet): action bars (default 3 bars of 12 buttons in 2 rows, about 40px buttons at 1600px wide, keys 1-6 / QERFTG / ZXCVBN and their Shift variants; each bar has a button count 1-12, rows 1-4 and a size 50-200%), movable DPS meter, rebindable keys, and a spellbook to drag abilities onto slots. The layout is stored in localStorage (`parseQuest.uiLayout.v2`), shared by all characters.
- Icons are hot-linked from Wowhead's image CDN. The data importer now keeps item/gem/enchant/consumable icon and quality, and `scripts/fetchAbilityTooltips.mjs` gets ability icons.
- Visual checks: Chrome headless screenshots against a second dev server (`API_PORT` env var points Vite's proxy at another server port).
- Look: modelled on the wowrogue.gg handbook (without its seasonal decoration): near-black canvas, flat hairline panels, a left sidebar (characters, active character tabs, interface), big condensed Archivo titles, Literata headings, Source Sans body, IBM Plex Mono labels, warrior-tan accent. Fonts are self-hosted via @fontsource packages.

## Single-player fight screen

- Character list → **Fight** (`#/fight/<id>`): full-screen Ragnaros (Firelands) backdrop with a radial vignette, the character's own action bars, stance bar and DPS meter loaded from their saved layout.
- Flow: `POST /api/rooms {bossId:'ragnaros'}` → WebSocket `/ws?room&character` (Vite proxies `/ws`) → **Pull** sends `start_fight`; keybinds/clicks send `cast`. Only sim abilities cast; other spellbook spells show "isn't playable yet".
- Floating combat text from `damage` events: auto attacks white (left of the boss), abilities yellow (right), crits larger with `!`; miss/dodge grey; `cast_failed` red.
- Cooldown/GCD sweeps are conic-gradient overlays driven by server snapshots, interpolated per animation frame; DPS meter rows come from `players[].dps` in each snapshot.
- Backdrop `apps/client/public/ragnaros.jpg` is a small Wowhead screenshot (268×429), masked and blurred slightly.

## Unit frames and the full spellbook in the sim

- Player and target frames (retail style: ringed portrait with level badge, name strip, green health bar, power bar, auras underneath) are part of the layout (`playerFrame`/`targetFrame`: position + size), draggable and resizable in both editors. The sim has no player health, so the player's health bar is always full; the power bar is rage. Target debuffs (Colossus Smash, Rend, Deep Wounds, Thunder Clap, …) show on the target frame.
- Every spellbook spell is castable now. Area effects hit only the one target; spells with nothing to act on (taunt, shield wall, racial escapes…) apply a timed aura and spend their cost/cooldown. Real effects: Cleave, Thunder Clap, Intercept, Heroic Leap/Throw, Shattering Throw (-20% armor), Bladestorm (7 hits, locks out other casts and white swings), Charge (+15 rage), Commanding Shout, Arcane Torrent, Rocket Barrage, Defensive Stance (-10% damage). Stance and race requirements are enforced. Victory Rush needs a recent kill, so it never fires.
- **Charge is opener-only**: usable in the first 3s of the fight (`OPENER_WINDOW_MS`), otherwise "Only usable on the pull". Damage coefficients for the new spells are from the Wowhead tooltips and are approximate.

## Macros

- Per-character macros live next to the action-bar slots (`CharacterBars.macros`, localStorage). A button holds a spell id or `macro:<id>`. Edited in the **Macros** tab of the spellbook in the action-bar editor (max 36, 255 characters each); drag one onto a button.
- Syntax (`apps/client/src/macro.ts`): `#showtooltip [clauses]`, `/cast` and `/use` (also `/spell`) with `;`-separated clauses, each optionally prefixed by one or more `[cond,cond]` groups (several groups = OR). Conditions: `stance:N[/M]` / `nostance:N` (1 Battle, 2 Defensive, 3 Berserker, 0 none, or names; `form` is an alias), `combat`, `nocombat`; `@target`, `harm`, `exists` are accepted and ignored. Names are spells (by name or id), equipped trinkets (by name, or slot `13`/`14`). Problems are listed under the editor.
- The client resolves the macro on each press from the latest snapshot's stance and sends the resulting ordinary `cast` messages, stopping after the first spell on the global cooldown; the server still decides every cast. `#showtooltip` drives the button's icon and cooldown sweep.
- Server: `trinket1`/`trinket2` abilities use the on-use trinket in that slot manually (off the GCD, shared 20s cooldown; stack trinkets need their stacks). Bots still fire theirs automatically; people no longer get that for free.
- The room's fight clock now follows real time and casts are applied and broadcast the moment they arrive, so cast bars start at 0% (they were starting around 50% because the sim clock drifted behind real time).

## Fire Mage engine (in progress, not started in code)

Method, same as Arms Warrior: port the wowsims/cata reference sim, then validate our numbers against its published test results.

- **Reference sources** (raw GitHub, `wowsims/cata` master): `sim/mage/{mage,fireball,scorch,fire_blast,living_bomb,combustion,flame_orb,flamestrike,frostfire_bolt,dragons_breath,blast_wave,mirror_image,mana_gems,evocation,items,glyphs,talents_fire}.go`, `sim/mage/fire/{fire,pyroblast}.go`, `ui/mage/fire/apls/fire.apl.json`, `ui/mage/fire/gear_sets/p4_fire.gear.json`, plus core `sim/core/{spell,dot,mana,character,class_spell_scaling}.go`.
- **Validation target**: `sim/mage/fire/TestFire.results` (character stats and DPS for Troll P4 gear, talents `203-230330221120121213031-03`, glyphs Fireball/Pyroblast/Molten Armor, flask of the Frost Wyrm, Firecracker Salmon, Potion of Speed).
- **Spell scaling**: damage = coefficient x class spell scaling (mage, level 85) + bonus coefficient x spell power. Known coefficients: Fireball 1.20 / 1.236, Pyroblast 1.5 / 1.545 (+DoT 0.175 / 0.18, 4 ticks of 3 s), Scorch 0.781 / 0.512, Fire Blast 1.113 / 0.429. Crit multiplier 1.33 (before meta gem). Missile speed 24 yd/s (Fireball, Pyroblast), 28 (Frostfire Bolt); the player stands 25 yards away.
- **Mechanics to port**: Ignite (with Mastery: Flashburn, 22.4 + 2.8 per point), Hot Streak (proc chance 0.9230 - 2.67 x min(crit, 0.3402), Improved Hot Streak crit counter), Impact (Fire Blast reset), Master of Elements, Fire Power, Critical Mass, Molten Fury (execute 35%), Combustion, Living Bomb, Flame Orb, Pyromaniac (multi-target only), Mirror Image, mana (regen, Mage Armor, Evocation, gems, Replenishment), haste on cast time and GCD, set bonuses T11/T12/T13.
- **Integration plan**: separate `engine/mage/` module with its own item/gem/enchant catalog (generated from `db.json`), reached from `Fight` through a class dispatch so warriors and mages can share one fight later.

### Fire Mage progress
- Done: item class tags (`classes` on every catalog item, filters in item list / AI gear / loot), mage talent trees + tooltips, glyphs (`packages/shared/src/mageGlyphs.ts`, from `scripts/fetchMageGlyphs.mjs`), consumables with Intellect / Spirit / Spell Power / main-stat food, spellbook (`spellbook.mage.json`), mage presets (`p1_fire`, `p3_fire`, `p4_fire`).
- Done: `engine/mage/mageSetup.ts` + `mageConstants.ts`. For Troll, P4 gear, Flask of the Frost Wyrm, Firecracker Salmon, it matches the wowsims character stats exactly for Intellect, Spell Power, Hit, Crit rating, Mana, Stamina and Mp5 (haste is 6 and mastery 5 rating short, unexplained; spell crit percent is 3 points under, probably Molten Armor, which the engine will apply as a buff).
- Next: spells (Fireball, Scorch, Pyroblast + Hot Streak, Fire Blast + Impact, Living Bomb, Combustion, Flame Orb, Ignite + Flashburn), mana, haste/GCD, bot APL, DPS check against `TestFire.results`, then the Fight class dispatch and the UI.

### Fire Mage engine status
- `apps/server/src/engine/mage/mageSim.ts`: standalone single-target Fire Mage engine ported from wowsims/cata (own event queue, mana, haste, Ignite, Hot Streak/Improved Hot Streak, Living Bomb x3 cap, Pyroblast DoT, Combustion, Flame Orb, Master of Elements, Molten Fury, T11/T12/T13 bonuses, Mana Gem, Mage/Molten Armor swap, Berserking, Volcanic Potion) plus `fireBrain` (reduced wowsims APL) and `runFireFight`.
- Validate with `yarn workspace server tsx scripts/_mageSim.ts <seconds> <runs> <yards>` (script is a throwaway; recreate from git-less notes if deleted). Troll P4 preset, 300 s, no lust: about 43k DPS; wowsims reports 50.1k with Bloodlust, trinkets and Mirror Image, which this engine does not yet model.
- Still to do: trinket procs and on-use trinkets, Mirror Image, Synapse Springs, Fire Blast usage, Fight class dispatch (multi-class), UI/sounds, mage tier set names in loot, enabling `playable`.

### Fire Mage is playable (opt-in)
- Mage is `playable: true`: it shows in class selection, creates with a starter outfit (best pre-raid cloth, no tier, no raid drops), default P4-style talents and glyphs, Flask of the Draconic Mind, Volcanic Potion.
- `Fight` holds `players` (warriors) and `mages` (`MageActor`, wrapping `MageSim`) side by side on one clock, so both classes fight the same boss; snapshot/result merge them (`PlayerSnapshot.wowClass/mana/maxMana`).
- Server API is per class: abilities, spellbook, talents, glyphs, items, presets. Loot rolls use the character's class (tier sets: Firelord's Vestments, Firehawk Robes of Conflagration, Time Lord's Regalia).
- Client: class select/create flow, per-class talents, glyph board, gear screen (stats, off hand slot, presets), prepare screen, fight screen (mana bar, hasted GCD sweep, debuffs, no stance bar), Fire spellbook tab, default action bar for new mages.
- Mage trinkets (procs, stacking, on-use buttons with the shared 20 sec lockout), Synapse Springs and Hyperspeed Accelerators are implemented. Known gaps: no mage bots (bots stay warriors); mage sounds use synthesized stand-ins until URLs are added to `soundSources.ts`; Mage Armor/Molten Armor swap is manual for humans.

## New class checklist (do not ship a class without all of this)

A class is not done when the rotation works. Every class must also have:

1. **On-use trinkets and tinkers**: Trinket 1 / Trinket 2 buttons, the shared 20 sec offensive trinket lockout, and bots that use them; glove tinkers (Synapse Springs, Hyperspeed Accelerators) and racials as buttons.
2. **Proc items done properly**: stacking procs (max stacks), the trigger the item is worded for (melee, ranged, spell, periodic, healing), crit-only procs, internal cooldowns, and weapon and cloak enchant procs (Landslide, Hurricane, Power Torrent, Swordguard/Lightweave/Darkglow). Healing or tank-only trinkets must do nothing for a DPS class. Run `apps/server/scripts/fetchItemEffects.mjs` and compare with wowsims `sim/common/cata/*.go` before shipping; custom-coded items (Apparatus of Khaz'goroth, Bone-Link Fetish, Matrix Restabilizer...) are not in the generated data and need an entry in `MISSING_EFFECTS` in `catalog.ts`.
3. **Set bonuses**: every tier 2pc/4pc that affects damage is implemented and its effect is visible as a buff where the game shows one (for example Burning Rage from the Molten Giant 2pc).
4. **Every buff and debuff is shown**: any aura the engine adds (`gain()`, snapshot buffs) needs an icon in `auraIcons.ts` (or a spellbook/trinket icon) and a tooltip in `auraInfo.ts`. Casting a shout, stance, cooldown or consumable shows its buff too.
5. **An audit pass**: list every aura id the engine produces and check icon + tooltip exist; list every equippable trinket, weapon and enchant for the class and check it does what its tooltip says.


## Dragon Soul and Sinestra

- Dragon Soul bosses come in four steps (394, 400, 406, 410 recommended item level): Morchok and Yor'sahj, Zon'ozz and Hagara, Ultraxion and Blackhorn, Deathwing. Deathwing's loot is the Spine and Madness pools combined (`importBossLoot.mjs` maps both to `deathwing`).
- Sinestra closes Bastion of Twilight, tuned a little above Cho'gall (375 ilvl, 13.5M health, 11 min enrage). She was heroic-only, so her normal loot table is the heroic one. Her AI set is built untuned at her level; the other Tier 11 sets were not retuned.
- AI sets for Dragon Soul were tuned with `aiGearTune.ts dragon-soul` and `mageGearTune.ts dragon-soul`.
- Gurthalak, Voice of the Deeps: 2% on a melee hit summons a Tentacle of the Old Ones for 12 sec (up to 10 out, the wowsims pool), each channelling Mind Flay (3 ticks of 9881 / 11155 / 12591 shadow damage by version, rolled against the owner's spell hit and crit). The channel's `cast` event plays the `mind_flay` sound for the owner.

## Desktop app (Electron)

- `apps/desktop` (`@parse-quest/desktop`): `src/main.cjs` starts the game server in-process (`apps/server/src/start.ts`, bundled by esbuild into `build/server.cjs`) on `127.0.0.1:47615` (next free port if taken) and opens a window on it. `src/preload.cjs` marks the page as standalone (`window.parseQuestDesktop`).
- Commands: `yarn desktop` (build the client and run it in Electron), `yarn package` (Windows NSIS installer in `apps/desktop/release/`), `yarn package:dir` (unpacked folder only). `scripts/skipInstall.cjs` stops electron-builder running yarn inside the workspace, which rewrites `yarn.lock`.
- First `yarn package` on Windows: electron-builder's winCodeSign archive fails to unpack without symlink rights (Developer Mode or an admin shell fixes it; otherwise copy the extracted `winCodeSign/<number>` folder in `%LOCALAPPDATA%\electron-builder\Cache` to `winCodeSign-2.6.0`).
- Multiplayer is greyed out (`STANDALONE` in `standalone.ts`; the server refuses shared rooms with `soloOnly`).
- Progress: the page still uses localStorage (`parseQuest.*`), but the desktop app keeps the real copy in `%APPDATA%\Parse Quest\saveData.json` (previous save beside it as `saveData.backup.json`). The preload seeds localStorage from that file before the page runs; `saveData.ts` writes it back on every change. Settings has Export data / Import data (same JSON, so browser and desktop saves are interchangeable).
- Version: `apps/desktop/package.json` is the fifth file the versioning skill bumps.
- Not done: GitHub Actions release build, code signing (unsigned exe triggers SmartScreen), Mac/Linux builds untested, multiplayer in the desktop app.
- Release: pushing a tag `v<version>` runs `.github/workflows/release.yml` (Windows runner: `yarn install --immutable`, type-check, `yarn package`, then the installer is attached to a GitHub Release). `scripts/releaseVersion.mjs check <tag>` fails the build unless the tag is `v` + the version in all five package.json files; `yarn release:tag` makes that tag locally from the current version. The workflow has not run yet (the repo is a SHA-256 repo, so checkout is the first thing to watch).
