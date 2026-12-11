import newOrder from './battlesim4258.js';

const shared = Object.fromEntries(Object.entries(newOrder).map(([key, text]) => [
  key.replace('battlesim4258.', 'battlesim4261.'), text,
]));

export default {
  ...shared,
  'battlesim4261.title': 'Войната на руните',
  'battlesim4261.kaiScreen': 'Кай-щит',
  'battlesim4261.note': 'Въведи текущите си показатели и поправката от оръжието и майсторството. Поправките от ампулите и Кай-щита са включени в съответните срещи със Зоркаан. Мисловните атаки не се съчетават. Отбелязвай началните рани и сюжетните последствия в читателя. Избавлението трябва да е готово и се използва само веднъж на 20 дни.',
};
