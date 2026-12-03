import labels from './battlesim3993.js';

export default {
  ...Object.fromEntries(Object.entries(labels).map(([key, value]) => [key.replace('battlesim3993.', 'battlesim3994.'), value])),
  'battlesim3994.title': 'Бой в „Ловецът на глави“',
};
