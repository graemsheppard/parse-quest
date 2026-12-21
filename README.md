# Parse Quest

A game where you play a World of Warcraft: Cataclysm Classic DPS rotation by hand against raid bosses. It is a game, not a simulator: you press the buttons, and the server decides what happens.

You can play alone or share a room with friends. Bots fill out the raid and follow the same priority lists the simulation community uses.

## What you can do

- Play **Arms Warrior** or **Fire Mage**. Several classes can fight the same boss in one room.
- Fight the Tier 11 raids (Blackwing Descent, The Bastion of Twilight, Throne of the Four Winds) and Firelands.
- Gear up from boss drops and trash loot, with random suffixes, gems (including meta gems and their requirements), enchants, reforging, set bonuses and trinket procs.
- Pick talents and glyphs (prime, major and minor), and choose consumables.
- Watch your buffs, cooldowns and a live damage meter during the fight.

Your progress is saved in your browser's local storage. The server keeps no accounts and no player data.

## How it works

- The server is authoritative. It runs the fight, rolls the attack tables and checks every cast.
- Only the live fight uses a WebSocket (`/ws?room=<code>`). Everything else is a plain REST call.
- Rooms live in server memory, so the server runs as a single instance.
- Mechanics, formulas and item data follow [wowsims/cata](https://github.com/wowsims/cata), which models Cataclysm Classic 4.4.x.
- The Arms Warrior bots use SimC-style action priority lists. The Fire Mage bots use the wowsims Fire priority list.

Design notes and verified mechanics are in [plan.md](plan.md).

## Getting started

You need Node 24 and Yarn 3.5.1 (Corepack handles Yarn).

```
yarn install
yarn dev
```

This starts the server on port 3001 and the Vite client on port 5173. Open http://localhost:5173.

| Command | What it does |
| --- | --- |
| `yarn dev` | Server and client together, with reload |
| `yarn build` | Builds shared, server and client |
| `yarn type-check` | Type-checks all three workspaces |

Useful scripts in `apps/server`:

| Command | What it does |
| --- | --- |
| `yarn sim` | Headless DPS run |
| `yarn ai-gear` | Reports the bot gear sets and their DPS |
| `yarn import-data <wowsimsDir>` | Re-imports item, gem and enchant data from a wowsims checkout |

## Project layout

```
apps/client      Vite, React and TypeScript
apps/server      Express, ws and zod, run with tsx
  src/engine     fight engine and the mage simulation
  src/apl        action priority list parser and bot brain
  src/game       characters, loot, rooms, gear rules
  src/data       catalog and generated item data
packages/shared  types and rules used by both sides
```

All files are camelCase.

## Deploying

The root `Dockerfile` builds one container that serves the client, the API and the WebSocket on port 3001. Health check: `GET /api/health`, which returns `{ status, version, rooms }`.

Rooms are held in memory, so a deploy ends any fights in progress.

## Credits and legal

- Game mechanics, item data and priority lists come from [wowsims/cata](https://github.com/wowsims/cata), MIT licensed, Copyright (c) 2022 wowsims team.
- Spell and talent text comes from public Cataclysm Classic tooltip data.
- World of Warcraft, Cataclysm and all related names, icons and artwork are trademarks and property of Blizzard Entertainment, Inc. This is a fan project. It is not affiliated with or endorsed by Blizzard Entertainment, and those assets are not covered by this repository's license.

The code is released under the [PolyForm Noncommercial License 1.0.0](LICENSE). You can use it for personal use, study and other noncommercial purposes. You cannot sell it or use it commercially. This is a source-available license, not an open source one.
