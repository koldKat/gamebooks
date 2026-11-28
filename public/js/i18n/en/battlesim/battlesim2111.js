import labels from './d20.js';

const messages = {
  ...labels,
  title:'The Tortured Land',
  rules:'Choose a fight and the number of player characters, or enter your own opponents. Use the book’s battle maps for movement, cover, and terrain.',
  partySize:'Player characters',
  rangedAttack:'Ranged attack',
  conditionalArrivals:'The guards codeword applies',
  summoningToken:'I have the amulet codeword',
  sourceEntry:'Encounter opening',
  standardOpening:'Roll initiative normally',
  sourceOpeningResolved:'Skip this opening or record it as already resolved',
  outsideSummoningSilence:'Outside the Cone of Silence',
  breakSummoningBond:'Invoke the amulet',
  summonedAlly:'Now fights with the party',
  frozenLimbMovement:'Movement penalty, capped at half speed:',
  'event.breakSummoningBond':'The minions change sides',
  'event.minionCollapsed':'Ice minion collapses',
  'event.reinforcement':'Reinforcement arrives',
  'event.damageShield':'Shield absorbs the attack',
  'event.sacrificedAttacker':'The orc is consumed by the blast',
  'event.groupStands':'The pack stands its ground',
  'event.groupFlees':'The rest of the pack flees',
  'condition.frozenLimb':'Frozen limb',
  'event.freezeAttached':'Ice minion attaches',
  'event.freezeShattered':'Ice minion shatters',
  'event.freezeDamage':'The ice bites deeper',
};

export default Object.fromEntries(Object.entries(messages).map(([key, value]) => ['battlesim2111.' + key, value]));
