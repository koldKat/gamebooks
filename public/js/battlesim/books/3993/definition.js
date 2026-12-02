import { loadLostJediData } from '../1577/definition.js';

export const definition = Object.freeze({
  id: 3993,
  title: 'Зората на джедаите',
  family: 'lost-jedi',
  stateKey: 'sim3993',
  i18nPrefix: 'battlesim3993',
});

export let ENCOUNTERS = [];
export let RULES = null;
let pending;

export function loadRoster(fetcher) {
  if (RULES) return Promise.resolve();
  pending ??= loadLostJediData(definition.id, fetcher).then(({ encounters, rules }) => {
    ENCOUNTERS = encounters;
    RULES = rules;
  }).finally(() => { pending = null; });
  return pending;
}
