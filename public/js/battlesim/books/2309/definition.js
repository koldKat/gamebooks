import { createCombatHeroesRosters } from '../../engines/combat-heroes/roster.js';

export const definition = Object.freeze({
  id: 2309, title: 'White Warlord', family: 'combat-heroes', stateKey: 'sim2309', i18nPrefix: 'battlesim2309',
  weapon: 'sword', opponentWeapon: 'axe',
});

export const { getRules, getOpponentRules, loadRoster } = createCombatHeroesRosters(definition.id, 2310, { allowSingleBook: true });
