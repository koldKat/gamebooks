import { loadBountyHunterData } from '../1578/definition.js';

export const definition = Object.freeze({
  id: 3994,
  title: 'Ловецът на глави',
  family: 'lost-jedi',
  stateKey: 'sim3994',
  i18nPrefix: 'battlesim3994',
});

export let ENCOUNTERS = [];
export let RULES = null;
let pending;

export function loadRoster(fetcher) {
  if (RULES) return Promise.resolve();
  pending ??= loadBountyHunterData(definition.id, fetcher).then(({ encounters, rules }) => {
    ENCOUNTERS = encounters;
    RULES = rules;
  }).finally(() => { pending = null; });
  return pending;
}
