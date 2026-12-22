// Arms priority list adapted from the wowsims Cataclysm reference APL (single target).
export const DEFAULT_ARMS_APL = `
actions=auto_attack
actions+=/potion,if=fight_remains<26.5
actions+=/blood_fury,if=buff.recklessness.up|fight_remains<=16.5|buff.forged_fury.up|buff.rageheart.up
actions+=/berserking,if=buff.recklessness.up|fight_remains<=16.5
actions+=/synapse_springs,if=time>=1.5
actions+=/hyperspeed_accelerators,if=time>=1.5
actions+=/recklessness,if=time>=1.5
actions+=/deadly_calm,if=(fight_remains>122&time>=1.5&cooldown.heroic_strike.remains<1.5)|(fight_remains<122&execute&(cooldown.heroic_strike.remains<1.5|fight_remains<11))
actions+=/inner_rage
actions+=/battle_stance,if=!dot.rend.ticking&!stance.battle
actions+=/rend,if=!dot.rend.ticking
actions+=/battle_stance,if=buff.taste_for_blood.up&!execute&buff.taste_for_blood.remains<=5
actions+=/overpower,if=buff.taste_for_blood.up&!execute&buff.taste_for_blood.remains<=5
actions+=/berserker_stance,if=can_cast.mortal_strike|(can_cast.colossus_smash&!debuff.colossus_smash.up)
actions+=/battle_shout,if=set_bonus.t12_2pc&fight_remains>6
actions+=/mortal_strike,if=fight_remains>1.5&!(execute&(debuff.colossus_smash.up|(set_bonus.t13_4pc&debuff.colossus_smash.remains>=3))&buff.wrecking_crew.up)
actions+=/colossus_smash,if=!debuff.colossus_smash.up&fight_remains>3
actions+=/heroic_strike,if=rage>75|(buff.incite.up&rage>=65)|buff.deadly_calm.up|buff.battle_trance.up|(cooldown.deadly_calm.remains<1&cooldown.recklessness.remains>=1&rage>30&fight_remains>=123)|(rage>=50&(cooldown.mortal_strike.remains>=1.5|buff.incite.up)&execute)|(fight_remains<2&rage>=40)|(set_bonus.t13_2pc&buff.inner_rage.up&(rage>70|(buff.incite.up&rage>=35)))
actions+=/battle_stance,if=buff.taste_for_blood.up&!can_cast.mortal_strike&!(can_cast.colossus_smash&debuff.colossus_smash.remains<1)&rage>=5&(!execute|(!can_cast.colossus_smash&!buff.deadly_calm.up&!buff.recklessness.up&rage<50))&!buff.deadly_calm.up
actions+=/overpower,if=buff.taste_for_blood.up|buff.overpower_ready.up
actions+=/berserker_stance,if=!buff.taste_for_blood.up|execute
actions+=/execute
actions+=/battle_shout
actions+=/colossus_smash,if=debuff.colossus_smash.remains<=1.5
actions+=/slam
`

/** Hank's habit: Overpower the moment it is up, ahead of Mortal Strike, instead of holding it until Taste for Blood is about to fall off. */
export const MESSY_ARMS_APL = DEFAULT_ARMS_APL.replace(
  /actions\+=\/battle_stance,if=buff\.taste_for_blood\.up&!execute&buff\.taste_for_blood\.remains<=5\nactions\+=\/overpower,if=buff\.taste_for_blood\.up&!execute&buff\.taste_for_blood\.remains<=5/,
  'actions+=/battle_stance,if=(buff.taste_for_blood.up|buff.overpower_ready.up)&!stance.battle\nactions+=/overpower,if=buff.taste_for_blood.up|buff.overpower_ready.up',
)
