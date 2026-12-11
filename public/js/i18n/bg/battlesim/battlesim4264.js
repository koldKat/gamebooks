import newOrder from './battlesim4258.js';

const shared = Object.fromEntries(Object.entries(newOrder).map(([key, text]) => [
  key.replace('battlesim4258.', 'battlesim4264.'), text,
]));

export default {
  ...shared,
  'battlesim4264.title': 'Вампириум',
  'battlesim4264.flame': 'Слънчев властелин: възпламени немагическо метално оръжие',
  'battlesim4264.kaiBlast': 'Слънчев властелин: Кай-взрив (две числа за щетите, струва 4 точки Издръжливост)',
  'battlesim4264.kaiScreen': 'Кай-щит',
  'battlesim4264.log.psychic_damage': 'Мисловната атака отнема още {n} точки Издръжливост.',
  'battlesim4264.note': 'Въведи текущите си показатели и поправката от оръжието на Кай и майсторството. Мисловните атаки не се съчетават. Отбелязвай началните рани и сюжетните последствия в читателя. Избавлението трябва да е готово и се използва само веднъж на 20 дни.',
};
