import { createDragonRoadRoster } from '../../engines/dragon-road/catalogue.js';
export { CHARACTER_FIELDS } from '../../engines/dragon-road/catalogue.js';

export const definition = Object.freeze({
  id: 768, title: 'Пътят на дракона', family: 'dragon-road', language: 'bg',
  stateKey: 'sim768', i18nPrefix: 'battlesim768',
});

const roster = createDragonRoadRoster(definition.id);
export const values = roster.values;
// Keep live named exports for the original edition’s callers.
export let WARRIORS = Object.freeze([]);
export let NECROMOR = null;
export let IRON_DRAGON = null;
export async function loadRoster(fetcher) {
  await roster.loadRoster(fetcher);
  ({WARRIORS, NECROMOR, IRON_DRAGON} = values);
}

export const TABLE_IMAGES = Object.freeze({
  simple: '/api/books/768/reading-images/591e394ffd6ae08358f843178b3cd5c63d403f18298beaef6fa5946d67acf5b9.png',
  hits: '/api/books/768/reading-images/041240bf4cbf8bf7fe2f51cb082f25b6c852ad391b575ac140cc91ff5d69c366.png',
  damage: '/api/books/768/reading-images/b676a7e9a72973256e15d81f6a56ba10b0edbd930a36d4904bf020d4f88174d3.png',
});
