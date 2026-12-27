import original from './battlesim860.js';

const translated = Object.fromEntries(Object.entries(original).map(([key, text]) =>
  [key.replace('battlesim860.', 'battlesim4821.'), text]));

export default {
  ...translated,
  'battlesim4821.title': 'House of Death',
  'battlesim4821.special': 'Judge Death: wounded means section 78; otherwise section 85. Severe damage specifies no numerical Energy loss.',
  'battlesim4821.heavyResult': 'Severe wound: follow section 78 without inventing numerical damage.',
};
