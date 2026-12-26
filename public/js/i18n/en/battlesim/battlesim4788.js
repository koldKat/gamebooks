import original from './battlesim817.js';

const translated = Object.fromEntries(Object.entries(original).map(([key, text]) =>
  [key.replace('battlesim817.', 'battlesim4788.'), text]));

export default {
  ...translated,
  'battlesim4788.title': "Area 51 · Battle Simulator",
  'battlesim4788.character': 'Record sheet',
};
