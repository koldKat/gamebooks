import { createDragonRoadRoster } from '../../engines/dragon-road/catalogue.js';
export { CHARACTER_FIELDS } from '../../engines/dragon-road/catalogue.js';

export const definition = Object.freeze({
  id: 4752, title: 'The Dragon Road', family: 'dragon-road', language: 'en',
  stateKey: 'sim4752', i18nPrefix: 'battlesim4752',
});

export const { values, loadRoster } = createDragonRoadRoster(definition.id);

export const TABLE_IMAGES = Object.freeze({
  simple: '/api/books/4752/reading-images/83d038fa817cc57637f99517e9464d283bc7b056a2b6b99c07f3fdb732930068.jpg',
  hits: '/api/books/4752/reading-images/65e07302efc10e34deb5bafd2d3ccfdf6ecdb82b3c7aa50b96b005c195e3ce4c.jpg',
  damage: '/api/books/4752/reading-images/0ea006ae2336f6f948c4219379284bc47d2ee30051a2608edd316573661a976d.jpg',
});
