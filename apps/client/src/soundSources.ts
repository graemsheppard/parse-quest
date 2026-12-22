/**
 * Optional sound files for abilities, by ability id. Each value is a URL (or a list of URLs, one picked at random per
 * cast) of an ogg/mp3/wav file, streamed from there when the fight screen loads; nothing is stored in the repo.
 * Abilities without an entry fall back to public/sounds/<camelCaseId>.<ogg|mp3|wav> and then to the synthesized stand-in.
 * Only point these at audio you are allowed to use.
 */
const Z = 'https://wow.zamimg.com/sound-ids/cata/enus'

const shout = `${Z}/220/568028/BattleShoutTarget.ogg`
const swings = [
  `${Z}/227/569827/SwingWeaponSpecialWarriorC.ogg`,
  `${Z}/228/569828/SwingWeaponSpecialWarriorA.ogg`,
  `${Z}/229/569829/SwingWeaponSpecialWarriorD.ogg`,
  `${Z}/230/569830/SwingWeaponSpecialWarriorB.ogg`,
  `${Z}/231/569831/SwingWeaponSpecialWarriorE.ogg`,
]
const fireCast = [
  `${Z}/9/568585/Spell_Uni_FireCast_01.ogg`,
  `${Z}/74/568906/Spell_Uni_FireCast_05.ogg`,
  `${Z}/135/568967/Spell_Uni_FireCast_06.ogg`,
  `${Z}/160/569248/Spell_Uni_FireCast_02.ogg`,
  `${Z}/48/569392/Spell_Uni_FireCast_03.ogg`,
  `${Z}/141/569741/Spell_Uni_FireCast_04.ogg`,
]
const fireImpact = [
  `${Z}/109/568429/FireBallImpactB.ogg`,
  `${Z}/141/568461/FireBallImpactA.ogg`,
  `${Z}/105/569449/FireBallImpactC.ogg`,
  `${Z}/215/569559/MoltenBlastImpact.ogg`,
]
const leap = `${Z}/136/568712/HeroricLeap.ogg`
const throws = [
  `${Z}/128/567936/mWooshLarge1.ogg`,
  `${Z}/133/567941/mWooshLarge3.ogg`,
  `${Z}/135/567943/mWooshLarge2.ogg`,
]

export const SOUND_URLS: Record<string, string | string[]> = {
  battle_stance: shout,
  berserker_stance: shout,
  battle_shout: shout,
  commanding_shout: shout,
  rend: `${Z}/195/568003/RendTarget.ogg`,
  execute: `${Z}/195/568003/RendTarget.ogg`,
  thunder_clap: `${Z}/134/569222/ThunderClap.ogg`,
  cleave: `${Z}/163/568227/CleaveTarget.ogg`,
  overpower: `${Z}/10/569098/DecisiveStrike.ogg`,
  slam: swings,
  // Mortal Strike had no entry in the list; it borrows the sounds of Strike (spell 88161), the closest match.
  mortal_strike: [`${Z}/10/569098/DecisiveStrike.ogg`, ...swings],
  heroic_strike: [
    `${Z}/159/568223/SPELL_WR_HeroicStrike_Impact_04.ogg`,
    `${Z}/40/568872/SPELL_WR_HeroicStrike_Impact_03.ogg`,
    `${Z}/46/568878/SPELL_WR_HeroicStrike_Impact_05.ogg`,
    `${Z}/239/569327/SPELL_WR_HeroicStrike_Impact_02.ogg`,
    `${Z}/94/569694/SPELL_WR_HeroicStrike_Impact_01.ogg`,
  ],
  colossus_smash: [
    `${Z}/9/568073/SPELL_WR_ColossusSmash_Impact_03.ogg`,
    `${Z}/214/568278/SPELL_WR_ColossusSmash_Impact_02.ogg`,
    `${Z}/88/568664/SPELL_WR_ColossusSmash_Impact_01.ogg`,
    `${Z}/156/569244/SPELL_WR_ColossusSmash_Impact_04.ogg`,
    `${Z}/35/569635/SPELL_WR_ColossusSmash_Impact_05.ogg`,
  ],
  inner_rage: [
    `${Z}/242/568306/SPELL_WR_InnerRage_Impact_05.ogg`,
    `${Z}/174/568494/SPELL_WR_InnerRage_Impact_04.ogg`,
    `${Z}/168/569000/SPELL_WR_InnerRage_Impact_01.ogg`,
    `${Z}/19/569363/SPELL_WR_InnerRage_Impact_02.ogg`,
    `${Z}/56/569400/SPELL_WR_InnerRage_Impact_03.ogg`,
  ],
  recklessness: [`${Z}/147/569491/RecklessnessTarget.ogg`, `${Z}/9/568585/Spell_Uni_FireCast_01.ogg`, `${Z}/74/568906/Spell_Uni_FireCast_05.ogg`, `${Z}/135/568967/Spell_Uni_FireCast_06.ogg`, `${Z}/160/569248/Spell_Uni_FireCast_02.ogg`, `${Z}/48/569392/Spell_Uni_FireCast_03.ogg`, `${Z}/141/569741/Spell_Uni_FireCast_04.ogg`],
  deadly_calm: `${Z}/82/568146/BullRush.ogg`,
  victory_rush: `${Z}/195/568003/RendTarget.ogg`,
  hamstring: `${Z}/52/569396/MaimImpact.ogg`,
  charge: leap,
  intercept: leap,
  intervene: leap,
  heroic_leap: `${Z}/132/567940/mWooshLargeCrit.ogg`,
  heroic_throw: throws,
  shattering_throw: throws,
  sunder_armor: swings,
  taunt: `${Z}/204/568268/Taunt.ogg`,
  disarm: `${Z}/162/568994/Disarm.ogg`,
  demoralizing_shout: shout,
  intimidating_shout: `${Z}/142/567950/Fear.ogg`,
  challenging_shout: `${Z}/148/569236/ChallengingShout.ogg`,
  rallying_cry: shout,
  pummel: `${Z}/136/567944/mWooshMediumCrit.ogg`,
  shield_block: `${Z}/129/569473/ShieldWallTarget.ogg`,
  shield_wall: `${Z}/190/568510/DefensiveStance.ogg`,
  defensive_stance: `${Z}/190/568510/DefensiveStance.ogg`,
  berserker_rage: `${Z}/204/568524/Cower.ogg`,
  retaliation: [
    `${Z}/9/568585/Spell_Uni_FireCast_01.ogg`,
    `${Z}/74/568906/Spell_Uni_FireCast_05.ogg`,
    `${Z}/135/568967/Spell_Uni_FireCast_06.ogg`,
    `${Z}/160/569248/Spell_Uni_FireCast_02.ogg`,
    `${Z}/48/569392/Spell_Uni_FireCast_03.ogg`,
    `${Z}/141/569741/Spell_Uni_FireCast_04.ogg`,
  ],
  spell_reflection: `${Z}/119/568951/spellreflection_state_shield.ogg`,
  enraged_regeneration: `${Z}/13/568589/EndlessRage_State_Head.ogg`,
  sweeping_strikes: [
    `${Z}/145/567953/InnerFireB.ogg`,
    `${Z}/191/568511/InnerFireC.ogg`,
    `${Z}/183/569015/InnerFireA.ogg`,
  ],
  throwdown: [`${Z}/136/567944/mWooshMediumCrit.ogg`, `${Z}/118/567926/UnarmedAttackMediumCrit.ogg`],
  // Nothing in the list for auto_attack or bladestorm: they use the synthesized stand-in.

  // Mage. Mirror Image had no sounds in the list, so it uses the synthesized stand-in.
  fireball: fireCast,
  scorch: fireCast,
  pyroblast: [...fireCast, `${Z}/215/569559/MoltenBlastImpact.ogg`],
  fire_blast: fireImpact,
  living_bomb: [
    `${Z}/109/568173/Mage_LivingBombState3.ogg`,
    `${Z}/207/569295/Mage_LivingBombState2.ogg`,
    `${Z}/5/569349/Mage_LivingBombState1.ogg`,
  ],
  combustion: `${Z}/141/568717/Halion_Fiery_Explosion.ogg`,
  flame_orb: [`${Z}/213/569045/PreCastFireLow.ogg`, ...fireCast],
  molten_armor: `${Z}/136/568968/Molten_Armor_Head1.ogg`,
  mage_armor: `${Z}/88/569432/MAgeArmorImpact.ogg`,
  mana_gem: `${Z}/227/568291/PreCastNatureMagicHigh.ogg`,
  presence_of_mind: `${Z}/223/568287/HealingAura.ogg`,
  arcane_power: [`${Z}/252/569084/LightningShieldImpact.ogg`, `${Z}/199/569031/LifeDrainLoop.ogg`],
  blast_wave: [`${Z}/41/568361/BoneGolem_FlamestrikeSmall_Blue_Impact_Base_02.ogg`, `${Z}/17/568593/BoneGolem_FlamestrikeSmall_Blue_Impact_Base_01.ogg`, `${Z}/124/569468/BoneGolem_FlamestrikeSmall_Blue_Impact_Base_03.ogg`],
  dragons_breath: `${Z}/62/568894/mage_dragons_breath.ogg`,
  icy_veins: [`${Z}/48/568112/IceVeinsE.ogg`, `${Z}/179/568243/IceVeinsC.ogg`, `${Z}/191/568767/IceVeinsA.ogg`, `${Z}/4/569092/IceVeinsD.ogg`, `${Z}/29/569117/IceVeinsF.ogg`, `${Z}/4/569604/IceVeinsB.ogg`],
  cold_snap: [`${Z}/165/569765/IceCast.ogg`, `${Z}/19/568083/FrostWardTarget.ogg`],
  ice_barrier: `${Z}/186/569018/IceBarrirerImpact.ogg`,
  // the tentacle from Gurthalak channelling Mind Flay
  mind_flay: `${Z}/179/569779/HolyMissileLoop.ogg`,
}
