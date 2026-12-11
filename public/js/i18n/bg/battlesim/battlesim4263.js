import newOrder from './battlesim4258.js';

const shared = Object.fromEntries(Object.entries(newOrder).map(([key, text]) => [
  key.replace('battlesim4258.', 'battlesim4263.'), text,
]));

export default {
  ...shared,
  'battlesim4263.title': 'Падането на Кървавата планина',
  'battlesim4263.kaiScreen': 'Кай-щит',
  'battlesim4263.note': 'Въведи текущите си показатели и поправката от оръжието на Кай и майсторството. Мисловните атаки не се съчетават. Отбелязвай началните рани и сюжетните последствия в читателя. Избавлението трябва да е готово и се използва само веднъж на 20 дни.',
};
