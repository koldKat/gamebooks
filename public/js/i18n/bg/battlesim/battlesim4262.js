import newOrder from './battlesim4258.js';

const shared = Object.fromEntries(Object.entries(newOrder).map(([key, text]) => [
  key.replace('battlesim4258.', 'battlesim4262.'), text,
]));

export default {
  ...shared,
  'battlesim4262.title': 'По следите на вълка',
  'battlesim4262.kaiScreen': 'Кай-щит',
  'battlesim4262.note': 'Въведи текущите си показатели и поправката от оръжието и майсторството. Поправките от платинения амулет и Кай-щита са включени в съответните срещи със Зоркаан. Мисловните атаки не се съчетават. Отбелязвай началните рани и сюжетните последствия в читателя. Избавлението трябва да е готово и се използва само веднъж на 20 дни.',
};
