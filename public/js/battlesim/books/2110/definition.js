import {createD20Catalog} from '../../engines/d20/catalog.js';

export const definition = Object.freeze({
  id:2110,
  title:'Tyrant of Zhentil Keep',
  family:'d20',
  stateKey:'sim2110',
  i18nPrefix:'battlesim2110',
});

const catalog = createD20Catalog(definition);
export let opponents = [];
export let companions = [];
export let encounters = [];
export let rules;

export async function loadRoster(fetcher) {
  ({opponents, companions, encounters, rules} = await catalog.load(fetcher));
}
