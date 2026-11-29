const rollPair = roll => [roll(6), roll(6)];
const sum = ([first, second]) => first + second;

function testFortune(player, roll) {
  const dice = rollPair(roll);
  const passed = sum(dice) <= player.fortune;
  player.fortune = Math.max(0, player.fortune - 1);
  return {dice, passed};
}

export function applyOpeningFortune(player, rules, roll) {
  if (!rules.fortuneOpening) return null;
  const test = testFortune(player, roll);
  if (!test.passed) player.endurance = Math.max(0, player.endurance - 2);
  return {kind:'openingFortune', ...test};
}

export function applySurprise(fight, roll) {
  const {player, opponents, rules} = fight;
  const dice = rollPair(roll);
  const passed = sum(dice) <= player.skill + (rules.skill || 0);
  const fortune = passed && rules.doubleSurprise ? testFortune(player, roll) : null;
  const damage = passed ? fortune?.passed ? 4 : 2 : 0;
  opponents[0].endurance = Math.max(0, opponents[0].endurance - damage);
  if (damage) fight.playerWounds++;
  return {kind:'surprise', dice, passed, damage, fortune};
}

export function applyRoundEffect(fight, roll) {
  if (fight.rules.afterRound !== 'eel-doubles') return null;
  const dice = rollPair(roll);
  const face = dice[0];
  if (face !== dice[1]) return null;
  if (fight.usedDoubles.includes(face)) return {kind:'repeatDouble', face};
  fight.usedDoubles.push(face);
  const {player} = fight;
  const damage = face === 1 ? player.endurance : face === 2 ? roll(6) : face === 4 ? 2 : 0;
  player.endurance = Math.max(0, player.endurance - damage);
  if (face === 3) player.skill = Math.max(0, player.skill - 1);
  if (face === 5) player.lostKnife = true;
  return {kind:'eelDouble', face, damage};
}
