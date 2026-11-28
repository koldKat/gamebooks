import {createD20Catalog} from '../../engines/d20/catalog.js';

export const definition = Object.freeze({
  id:2108,
  title:'Drums at Daggerford',
  family:'d20',
  stateKey:'sim2108',
  i18nPrefix:'battlesim2108',
});

const catalog = createD20Catalog(definition);
export let opponents = [];
export let companions = [];
export let encounters = [];
export let rules;

export async function loadRoster(fetcher) {
  ({opponents, companions, encounters, rules} = await catalog.load(fetcher));
}
