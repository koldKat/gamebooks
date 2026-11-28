import {createD20Catalog} from '../../engines/d20/catalog.js';

export const definition = Object.freeze({
  id: 2107,
  title: 'Citadel of the Raven',
  family: 'd20',
  stateKey: 'sim2107',
  i18nPrefix: 'battlesim2107',
});

export let opponents = [];
export let companions = [];
export let encounters = [];
export let rules;
const catalog = createD20Catalog(definition);

export async function loadRoster(fetcher) {
  ({opponents, companions, encounters, rules} = await catalog.load(fetcher));
}
