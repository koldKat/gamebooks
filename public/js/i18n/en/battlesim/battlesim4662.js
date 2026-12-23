import original from './battlesim570.js';

export default Object.fromEntries(Object.entries(original).map(([key, value]) =>
  [key.replace('battlesim570.', 'battlesim4662.'), value]));
