# Parse Quest

A web game where you play a World of Warcraft: Cataclysm Classic DPS rotation by hand against raid bosses. You press the buttons and try to out-damage everyone else in the raid.

It is a TypeScript monorepo: a React client and a Node server.

## Classes

- **Arms Warrior**
- **Fire Mage**

You can bring several classes into the same fight.

## The fight

- You get a 10 second pull countdown, then you cast abilities against the boss in real time.
- Bots fill out the raid. They play their class with a standard priority list, and you compete with them on damage.
- Each boss has an enrage timer. If it isn't dead in time, you lose.
- You win by killing the boss with the highest damage in the raid. Beat it without top damage and you get nothing.
- Play alone against bots, or share a room with friends.
- Pick a difficulty from one to five skulls. Higher difficulty means smarter bots and better loot.

## Raids

| Raid | Bosses |
| --- | --- |
| Blackwing Descent (Tier 11) | Magmaw, Omnotron Defense System, Maloriak, Atramedes, Chimaeron, Nefarian |
| Throne of the Four Winds (Tier 11) | Conclave of Wind, Al'Akir |
| Bastion of Twilight (Tier 11) | Halfus Wyrmbreaker, Valiona & Theralion, Ascendant Council, Cho'gall, Sinestra |
| Firelands (Tier 12) | Shannox, Lord Rhyolith, Alysrazor, Beth'tilac, Baleroc the Gatekeeper, Majordomo Staghelm, Ragnaros |
| Dragon Soul (Tier 13) | Morchok, Yor'sahj the Unsleeping, Warlord Zon'ozz, Hagara the Stormbinder, Ultraxion, Warmaster Blackhorn, Deathwing |

Each boss recommends an item level. Tier 11 bosses run from 356 to 369 (Sinestra expects 375), Firelands from 371 to 389, and Dragon Soul from 394 to 410. The boss list shows how your gear compares.

Dragon Soul's bosses come in four steps: Morchok and Yor'sahj, then Zon'ozz and Hagara, then Ultraxion and Blackhorn, and finally Deathwing, whose loot is the Spine and Madness drops together. Sinestra was heroic-only, so she drops the same loot on every difficulty.

## Gear and loot

- Bosses drop gear for your class, and each kill can also give bonus items from the raid's other bosses and trash. Firelands and Dragon Soul drop heroic versions when you beat a boss on a difficulty that gives heroic loot.
- Gear has gems (including meta gems with their requirements), enchants, reforging, random suffixes, set bonuses and trinket effects.
- Hold Shift while hovering an item to see how it compares with what you're wearing.
- Items you don't want go in your stash.

## Your character

- Choose a race, talents, glyphs (prime, major and minor) and consumables.
- Customize your fight screen layout and key bindings.
- Your characters and progress are saved in your browser. There are no accounts.

## License

[PolyForm Noncommercial 1.0.0](LICENSE). Free for personal and other noncommercial use, not for commercial use.

This is a fan project and is not affiliated with Blizzard Entertainment. World of Warcraft and its names, icons and artwork belong to Blizzard.
