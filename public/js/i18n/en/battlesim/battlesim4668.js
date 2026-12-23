import original from './battlesim648.js';

export default Object.fromEntries(Object.entries(original).map(([key, value]) =>
  [key.replace('battlesim648.', 'battlesim4668.'), value.replaceAll('Cosmic Scout', 'Space Scout').replaceAll('Krotal', 'Rattlesnake').replaceAll('Kilarti', 'Kilrathi').replaceAll('Torpedo boat', 'Torpedo bomber')]));
