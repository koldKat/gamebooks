export function resolveDarksnakes(fight, attack, roll) {
  const {rules, snakes, opponents} = fight;
  const activeSnakes = snakes.filter(snake => snake.endurance > 0);
  const activeFoes = opponents.filter(foe => foe.endurance > 0);
  const victim = rules.charmer ? null : fight.snakeTarget && fight[fight.snakeTarget];
  const formRoll = (actor, side) => ({actor, side, score:attack(actor.skill, 1, roll)});
  const lineup = [...activeSnakes.map(actor => formRoll(actor, 'snake')),
    ...activeFoes.map(actor => formRoll(actor, 'boss'))];
  if (victim?.endurance > 0) lineup.push(formRoll(victim, 'hero'));
  lineup.sort((a, b) => b.score.total - a.score.total);

  const exchanges = [];
  for (const winner of lineup.slice(0, 2)) {
    if (!winner.actor.endurance) continue;
    const defender = lineup.findLast(actor => actor.side !== winner.side && actor.actor.endurance > 0
      && (winner.side !== 'hero' || actor.side === 'snake')
      && (winner.side !== 'snake' || actor.side === (victim?.endurance > 0 ? 'hero' : 'boss')));
    if (!defender || winner.score.total <= defender.score.total) continue;
    defender.actor.endurance = Math.max(0, defender.actor.endurance - 2);
    const result = winner.side === 'boss' || defender.side === 'hero' ? -1 : 1;
    exchanges.push({
      fighter: 'player', opponent: 0, result, damage: 2,
      fighterName: winner.actor.name, enemyName: defender.actor.name,
      playerRoll: winner.score, enemyRoll: defender.score, loserName: defender.actor.name,
    });
  }

  if (!rules.charmer && activeSnakes.some(snake => snake.endurance > 0) &&
    activeFoes.some(foe => foe.endurance > 0)) {
    const face = roll(6);
    const target = face === 5 ? 'player' : face === 6 ? 'ally' : null;
    if (target && fight[target]?.endurance > 0) {
      fight.snakeTarget = target;
      fight.roundNote = {kind:'snakeTurns', name:fight[target].name, dice:[face]};
    } else {
      fight.roundNote = {kind:'snakeLoyalty', dice:[face]};
    }
  }
  return exchanges;
}
