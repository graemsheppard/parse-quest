/** Set bonuses by set name, as the tooltip shows them. The text matches the game; the engine implements the ones that matter to a DPS rotation. */
export interface SetBonusInfo {
  pieces: number
  text: string
}

export const SET_BONUSES: Record<string, SetBonusInfo[]> = {
  "Deathspeaker": [
    {
      "pieces": 2,
      "text": "Increases Intellect by 40."
    }
  ],
  "Spiritmender": [
    {
      "pieces": 2,
      "text": "Increases Spirit by 40."
    }
  ],
  "Firelord's Vestments": [
    {
      "pieces": 2,
      "text": "Increases the critical strike chance of Pyroblast by 5%."
    },
    {
      "pieces": 4,
      "text": "Reduces the cast time of Fireball by 10%."
    }
  ],
  "Earthen Warplate": [
    {
      "pieces": 2,
      "text": "Increases the damage done by your Bloodthirst and Mortal Strike abilities by 5%."
    },
    {
      "pieces": 4,
      "text": "Each time you use Overpower or Raging Blow you gain a 1% increase to attack power for 30 sec stacking up to 3 times."
    }
  ],
  "Earthen Battleplate": [
    {
      "pieces": 2,
      "text": "Increases the damage done by your Shield Slam ability by 5%."
    },
    {
      "pieces": 4,
      "text": "Increases the duration of your Shield Wall ability by 50%."
    }
  ],
  "Gladiator's Battlegear": [
    {
      "pieces": 2,
      "text": "+400 resilience rating. Increases Strength by 70."
    },
    {
      "pieces": 4,
      "text": "Disarm duration reduced by 60%. Increases Strength by 90."
    }
  ],
  "Gladiator's Regalia": [
    {
      "pieces": 2,
      "text": "+400 resilience rating. Increases Intellect by 70."
    },
    {
      "pieces": 4,
      "text": "Increases the damage done by your Arcane Blast, Fireball, Frostbolt, Scorch, and Frostfire Bolt spells by 5%. Increases Intellect by 90."
    }
  ],
  "Bloodthirsty Pyrium": [
    {
      "pieces": 2,
      "text": "+400 resilience rating."
    }
  ],
  "Bloodthirsty Ornate Pyrium": [
    {
      "pieces": 2,
      "text": "+400 resilience rating."
    }
  ],
  "Bloodthirsty Fireweave": [
    {
      "pieces": 2,
      "text": "+400 resilience rating."
    }
  ],
  "Bloodthirsty Embersilk": [
    {
      "pieces": 2,
      "text": "+400 resilience rating."
    }
  ],
  "Molten Giant Battleplate": [
    {
      "pieces": 2,
      "text": "Your Shield Slam deals 20% additional damage as Fire damage over 4 sec."
    },
    {
      "pieces": 4,
      "text": "When your Shield Block expires, your parry chance is increased by 6% for 10 sec."
    }
  ],
  "Molten Giant Warplate": [
    {
      "pieces": 2,
      "text": "Your Battle Shout and Commanding Shout abilities increase all physical damage you deal by 10% for 6 sec."
    },
    {
      "pieces": 4,
      "text": "Your Mortal Strike and Raging Blow abilities have a 30% chance to trigger a Fiery Attack, dealing 100% instant weapon damage as Fire."
    }
  ],
  "Firehawk Robes of Conflagration": [
    {
      "pieces": 2,
      "text": "You have a chance to summon a Mirror Image to assist you in battle for 15 sec when you cast Fireball. (Proc chance: 20%, 45s cooldown)"
    },
    {
      "pieces": 4,
      "text": "Your spells have an increased chance to trigger Hot Streak."
    }
  ],
  "Time Lord's Regalia": [
    {
      "pieces": 2,
      "text": "Your Fireball and Pyroblast spells have a 50% chance to grant Stolen Time, increasing your haste rating by 50 for 30 sec and stacking up to 10 times. When Combustion expires, all stacks of Stolen Time are lost."
    },
    {
      "pieces": 4,
      "text": "Each stack of Stolen Time also reduces the cooldown of Combustion by 5 sec."
    }
  ],
  "Colossal Dragonplate Battlegear": [
    {
      "pieces": 2,
      "text": "Heroic Strike costs 10 less rage while Inner Rage is active."
    },
    {
      "pieces": 4,
      "text": "Your Bloodthirst has a 6% chance and your Mortal Strike has a 13% chance to apply the Colossus Smash effect on your target for 6 sec."
    }
  ],
  "Colossal Dragonplate Armor": [
    {
      "pieces": 2,
      "text": "Your Revenge ability now also grants a physical absorption shield equal to 20% of the damage done by Revenge to its primary target."
    },
    {
      "pieces": 4,
      "text": "Your Shield Wall ability now grants 50% of its effect to all party and raid members."
    }
  ]
}
