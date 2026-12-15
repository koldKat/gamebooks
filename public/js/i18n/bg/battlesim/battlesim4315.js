import { labels } from './battlesim689.js';

const translatedLabels = {
  ...labels,
  title: 'Боен симулатор - Долината на костите',
  recruitSkullcracker: 'Наеми Черепотрошач',
  recruitConfirm: 'Да заменим ли този герой с Черепотрошач? Другите герои остават непроменени.',
  skullcrackerNote: 'Само след наемане в 245. Черепотрошач не носи екипировка и не може да бъде обезоръжен. Изключвай го от битки в градове и го премахни при плаване или напускане на тези земи.',
  'army.610': 'Поход към Клифтоп',
  fighting: 'Бой',
  lore: 'Познание',
};

export default Object.fromEntries(Object.entries(translatedLabels).map(([key, value]) => ['battlesim4315.' + key, value]));
