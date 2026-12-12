import original from './battlesim4274.js';

const base = Object.fromEntries(Object.entries(original)
  .map(([key, value]) => [key.replace('battlesim4274.', 'battlesim4275.'), value]));
const labels = {
  title: 'Нова Гея: Битка',
  equipment: 'Бойна екипировка',
  weapon: 'Оръжие',
  'weapon.none': 'Без бонус от оръжие',
  'weapon.crowbar': 'Лост (+1 към атаката)',
  'weapon.twins': 'Близнаците „Пабло“ (+2 към атаката)',
  'weapon.rpg': 'Микрогранатомет „Дамлер“ (всички противници)',
  shield: 'Виртуален щит (−1 от понесената щета)',
  vest: 'Бронежилетка (при 4–6 поема до 4 точки щета)',
  healingPatch: 'Пластир за бързо заздравяване (наполовина по-малко щета)',
  vestDie: 'Зар за бронежилетката',
  equipmentOrder: 'Щетата се намалява от защитата, преди да се раздели на две. Половин точка Дух се запазва.',
  supportDamage: 'Подкрепа от противници',
  'support.none': 'Без допълнителна щета',
  'support.others': '+1 за всеки друг жив противник',
  'support.all': '+1 за всеки жив противник, включително нападащия',
  manualStory: 'Приложи последствията според текста на книгата. Екипировката тук действа само в тази битка.',
};

export default {
  ...base,
  ...Object.fromEntries(Object.entries(labels).map(([key, value]) => ['battlesim4275.' + key, value])),
};
