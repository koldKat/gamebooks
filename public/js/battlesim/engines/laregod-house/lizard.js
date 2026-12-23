import { validateOpponents } from '../../opponents.js';
import { createRosterLoader } from '../../roster-data.js';
import { integer, die, draw, resolveLaregodRound } from './core.js';

const equipmentKeys = ['sword', 'mail', 'dagger', 'scimitar', 'coin', 'walnut', 'tassel', 'blood', 'deadMan', 'success'];
const customFields = [{key:'points',max:10000030},{key:'endurance',min:1,max:10000},
  {key:'playerPoints',max:10000030},{key:'playerEndurance',min:1,max:10000}];

export function createLizardRules(bookId) {
  let encounters = new Map();
  const loadRoster = createRosterLoader(bookId, 'ENCOUNTERS', rows => {
    encounters = new Map(rows.map(row => [row.context, row]));
    if (encounters.size !== 11) throw new Error('Incomplete House of the Lizard catalog');
  });
  function encounter(context) {
    const row = encounters.get(context);
    if (!row) throw new RangeError('Invalid encounter');
    return row;
  }
  function points(equipment = {}, _opponent, context = 'manual') {
    if (context === 'manual') return 20;
    const row = encounter(context);
    let total = row.playerBase;
    for (const [key, bonus] of Object.entries(row.bonuses)) if (equipment[key]) total += bonus;
    if (row.swordMailTogether != null && equipment.sword && equipment.mail)
      total += row.swordMailTogether - row.bonuses.sword - row.bonuses.mail;
    return total;
  }
  function enemyNumber(row, supplied, roll) {
    if (row.enemy.fixedPoints != null) return null;
    return supplied === undefined ? draw(roll) : integer(supplied);
  }
  function enemy(row, number) {
    return {points: row.enemy.fixedPoints ?? number * row.enemy.pointsPerNumber,
      endurance: row.enemy.endurance};
  }
  function start(context, options = {}, roll = die) {
    if (context === 'manual') {
      const custom = validateOpponents(options.opponents, customFields);
      if (custom.length !== 1) throw new RangeError('Choose one opponent');
      const row = custom[0];
      return {rulesVersion:1, context, opponent:'other', custom:true,
        displayName:row.displayName, player:{points:row.playerPoints,endurance:row.playerEndurance},
        enemy:{points:row.points,endurance:row.endurance}, enemyNumber:null,
        encounter:{enemy:{damage:2,endurance:row.endurance}, count:1}, enemyIndex:0,
        round:0, status:'fighting'};
    }
    const row = encounter(context);
    const number = enemyNumber(row, options.enemyNumber, roll);
    return {rulesVersion:1, context, opponent:row.opponent, encounter:structuredClone(row),
      equipment:structuredClone(options.equipment ?? {}), enemyNumber:number,
      player:{points:points(options.equipment, row.opponent, context),endurance:row.playerEndurance},
      enemy:enemy(row, number), enemyIndex:0, round:0, status:'fighting'};
  }
  function round(fight, options = {}, roll = die) {
    if (fight.rulesVersion !== 1 || fight.status !== 'fighting' || fight.awaitingNext)
      throw new RangeError('No active opponent');
    const row = fight.encounter;
    integer(fight.player.points,10000030); integer(fight.enemy.points,10000030);
    if (!integer(fight.player.endurance,10000) || !integer(fight.enemy.endurance,10000))
      throw new RangeError('Fight already ended');
    const number = options.number === undefined ? draw(roll) : integer(options.number);
    const result = resolveLaregodRound(fight, number, row.enemy.damage);
    if (result.fight.status === 'win' && fight.enemyIndex + 1 < row.count) {
      result.fight.status = 'fighting';
      result.fight.awaitingNext = true;
    }
    return result;
  }
  function nextOpponent(fight, options = {}, roll = die) {
    if (!fight.awaitingNext || fight.status !== 'fighting' || fight.player.endurance <= 0)
      throw new RangeError('No defeated opponent to continue from');
    const next = structuredClone(fight);
    next.enemyIndex++;
    // Episode 83 explicitly grants ten points after the first attacker.
    if (next.enemyIndex === 1) next.player.points += next.encounter.afterFirstBonus ?? 0;
    next.enemyNumber = enemyNumber(next.encounter, options.number, roll);
    next.enemy = enemy(next.encounter, next.enemyNumber);
    next.awaitingNext = false;
    return next;
  }
  return { loadRoster, points, start, round, nextOpponent, equipmentKeys,
    contexts: () => ['manual', ...encounters.keys()],
    contextLabel: (context, tk) => context === 'manual' ? tk('context.manual') : encounter(context).name,
    opponent: context => context === 'manual' ? 'other' : encounter(context).opponent,
    hasRandomEnemy: context => context !== 'manual' && encounter(context).enemy.fixedPoints == null,
    bonus: (context, key) => context === 'manual' ? 0 : encounter(context).bonuses[key] ?? 0,
    opponents:['other','rottensword'], customOnly:true };
}
