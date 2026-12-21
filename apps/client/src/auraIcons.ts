/** Wowhead icon names for buffs and debuffs that aren't spellbook spells (spellbook spells use their own icon). */
export const AURA_ICONS: Record<string, string> = {
  taste_for_blood: 'ability_rogue_hungerforblood',
  overpower_ready: 'ability_meleedamage',
  battle_trance: 'inv_helmet_06',
  slaughter: 'ability_rogue_bloodsplatter',
  executioner: 'inv_sword_48',
  wrecking_crew: 'ability_warrior_trauma',
  incite: 'ability_warrior_incite',
  bloodlust: 'spell_nature_bloodlust',
  landslide: 'ability_paladin_sacredcleansing',
  burning_rage: 'ability_warrior_focusedrage',
  rage_of_the_ages: 'spell_nature_shamanrage',
  volatile_outrage: 'ability_warrior_stalwartprotector',
  rageheart: 'inv_misc_ahnqirajtrinket_03',
  raw_fury: 'inv_misc_ahnqirajtrinket_03',
  forged_fury: 'inv_misc_ahnqirajtrinket_03',
  deep_wounds: 'ability_backstab',
  rend: 'ability_gouge',
  colossus_smash: 'ability_warrior_colossussmash',
  hot_streak: 'ability_mage_hotstreak',
  heating_up: 'ability_mage_hotstreak',
  molten_armor: 'ability_mage_moltenarmor',
  mage_armor: 'spell_magearmor',
  stolen_time: 'inv_misc_pocketwatch_01',
  living_bomb: 'ability_mage_livingbomb',
  pyroblast: 'spell_fire_fireball02',
  ignite: 'spell_fire_incinerate',
  combustion: 'spell_fire_sealoffire',
  flame_orb: 'spell_mage_flameorb',
  mirror_image: 'spell_magic_lesserinvisibilty',
  power_torrent: 'ability_paladin_sacredcleansing',
  heartsong: 'ability_paladin_sacredcleansing',
  hurricane: 'spell_nature_cyclone',
  lightweave_embroidery: 'spell_arcane_prismaticcloak',
  darkglow_embroidery: 'spell_nature_giftofthewaterspirit',
  swordguard_embroidery: 'ability_rogue_throwingspecialization',
}

/** Icons for damage sources that aren't spellbook spells. */
export const SOURCE_ICONS: Record<string, string> = {
  auto_attack: 'inv_sword_04',
  avalanche: 'spell_fire_burnout',
  darkmoon_hurricane: 'inv_inscription_tarot_hurricanecard',
  darkmoon_volcano: 'inv_inscription_tarot_volcanocard',
  strikes_of_opportunity: 'ability_backstab',
  deep_wounds: 'ability_backstab',
  fiery_attack: 'spell_fire_fireball02',
  bone_link_fetish: 'inv_misc_coin_12',
  pyroblast_dot: 'spell_fire_fireball02',
  living_bomb_dot: 'ability_mage_livingbomb',
  living_bomb_explosion: 'ability_mage_livingbomb',
  combustion_dot: 'spell_fire_sealoffire',
  ignite: 'spell_fire_incinerate',
  flame_orb_tick: 'spell_mage_flameorb',
  flame_orb_explosion: 'spell_mage_flameorb',
  mirror_image_hit: 'spell_magic_lesserinvisibilty',
}

/** Meter colours by kind of damage. */
export const SCHOOL_COLORS: Record<string, string> = {
  physical: 'rgba(201, 166, 107, .6)',
  bleed: 'rgba(204, 58, 44, .65)',
  fire: 'rgba(255, 122, 46, .65)',
  nature: 'rgba(120, 200, 90, .65)',
}

/** Buffs the engine tracks on the player that are really debuffs on the target. */
export const TARGET_DEBUFFS = new Set(['colossus_smash', 'thunder_clap', 'demoralizing_shout', 'sunder_armor', 'shattering_throw', 'hamstring', 'throwdown', 'intimidating_shout', 'challenging_shout', 'disarm', 'taunt', 'living_bomb', 'pyroblast', 'ignite', 'combustion'])
