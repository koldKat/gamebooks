import controls from './battlesim4268.js';

export default Object.fromEntries(Object.entries(controls).map(([key, value]) => [
  key.replace('battlesim4268.', 'battlesim4269.'),
  key === 'battlesim4268.title' ? 'Проклятието на фараона' : value,
]));
