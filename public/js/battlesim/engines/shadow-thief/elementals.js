import {offenceSkill, outgoingDamage, shieldDamage} from './hero-effects.js';

const damage = (fighter, amount) => { fighter.endurance = Math.max(0, fighter.endurance - amount); };

export function mergeElementals(player, elementals) {
  const powers = {};
  for (const {type, skill, endurance, special} of elementals ?? []) {
    if (endurance <= 0) continue;
    player.skill += skill;
    player.endurance += endurance;
    powers[type] = {special, used:false};
  }
  return powers;
}

export function resolveElementalRound(fight, attack, roll) {
  const {elemental, opponents} = fight;
  const foe = opponents[0];
  const playerRoll = attack(elemental.skill, 1, roll);
  const enemyRoll = attack(foe.skill, 1, roll);
  const result = Math.sign(playerRoll.total - enemyRoll.total);
  const wound = result ? result > 0 && elemental.effect === 'air-golem' && roll(6) % 2 === 0 ? 3 : 2 : 0;
  if (wound) damage(result > 0 ? foe : elemental, wound);
  return [{fighter:'elemental', opponent:0, playerRoll, enemyRoll, result, damage:wound}];
}

export function resolveBaelRound(fight, power, attack, roll) {
  const {player, opponents, powers, rules} = fight;
  const foe = opponents[0];
  const playerRoll = attack(player.skill + offenceSkill(rules), 1, roll);
  const exchanges = ['fire', 'ice'].map(chain => {
    const enemyRoll = attack(foe.skill, 1, roll);
    return {fighter:'player', opponent:0, playerRoll, enemyRoll, chain,
      result:Math.sign(playerRoll.total - enemyRoll.total), damage:0};
  });
  const blow = exchanges.find(entry => entry.result > 0);
  if (blow) {
    blow.damage = outgoingDamage(fight, 'player', 2, roll);
    const selected = power && Object.hasOwn(powers, power) ? powers[power] : null;
    if (selected?.special && !selected.used) {
      const dice = [roll(6), roll(6)];
      const passed = dice[0] + dice[1] <= player.fortune;
      if (rules.elementalFortuneCost) player.fortune = Math.max(0, player.fortune - 1);
      selected.used = true;
      if (passed) blow.damage += selected.special;
      fight.roundNote = {kind:'elementalAttack', name:power, dice, passed, damage:passed ? selected.special : 0};
    }
    damage(foe, blow.damage);
  }
  for (const hit of exchanges.filter(entry => entry.result < 0)) {
    const elementalStrike = roll(6) === 6;
    const protection = hit.chain === 'ice' ? powers.ice || powers.water : powers.fire;
    hit.damage = elementalStrike && protection ? 0 : shieldDamage(fight, elementalStrike ? 4 : 2, roll);
    damage(player, hit.damage);
  }
  return exchanges;
}
