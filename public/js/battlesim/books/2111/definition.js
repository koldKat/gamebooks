import {createD20Catalog} from '../../engines/d20/catalog.js';

export const definition = Object.freeze({
  id:2111,
  title:'The Tortured Land',
  family:'d20',
  stateKey:'sim2111',
  i18nPrefix:'battlesim2111',
});

const catalog = createD20Catalog(definition);
export let opponents = [];
export let companions = [];
export let encounters = [];
export let rules;

export async function loadRoster(fetcher) {
  ({opponents, companions, encounters, rules} = await catalog.load(fetcher));
}
