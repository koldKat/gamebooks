import { createCombatHeroesRosters } from '../../engines/combat-heroes/roster.js';

export const definition = Object.freeze({
  id: 2310, title: 'Black Baron', family: 'combat-heroes', stateKey: 'sim2310', i18nPrefix: 'battlesim2310',
  weapon: 'axe', opponentWeapon: 'sword',
});

export const { getRules, getOpponentRules, loadRoster } = createCombatHeroesRosters(definition.id, 2309);
