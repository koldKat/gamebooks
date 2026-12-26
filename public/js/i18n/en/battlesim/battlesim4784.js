import original from './battlesim812.js';

const translated = Object.fromEntries(Object.entries(original).map(([key, text]) =>
  [key.replace('battlesim812.', 'battlesim4784.'), text]));

export default {
  ...translated,
  'battlesim4784.title': "In the Forest of Forgetting · Battle Simulator",
};
