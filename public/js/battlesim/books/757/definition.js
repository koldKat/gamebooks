import { createMagicRoster } from '../../engines/true-magic/catalogue.js';
export { DEFAULT_CHARACTER } from '../../engines/true-magic/catalogue.js';

export const definition = Object.freeze({
  id: 757, title: 'Истинска магия', family: 'true-magic', language: 'bg',
  stateKey: 'sim757', i18nPrefix: 'battlesim757',
});
const roster = createMagicRoster(definition.id);
export const values = roster.values;
export let ATTACKERS = Object.freeze([]);
export let RITUAL_ENEMY = null;
export let RITUAL_CHOICES = Object.freeze({});
export let DUEL_CHOICES = Object.freeze({});
export let SPELL_COSTS = Object.freeze({});
export async function loadRoster(fetcher) {
  await roster.loadRoster(fetcher);
  ATTACKERS = values.ATTACKERS;
  RITUAL_ENEMY = values.RITUAL_ENEMY;
  RITUAL_CHOICES = values.RITUAL_CHOICES;
  DUEL_CHOICES = values.DUEL_CHOICES;
  SPELL_COSTS = values.SPELL_COSTS;
}
