import series from './battlesim4303.js';
import original from './battlesim676.js';

const labels = Object.fromEntries(Object.entries(series)
  .map(([key, value]) => [key.replace('battlesim4303.', ''), value]));
for (const kind of ['tavern', 'kraken', 'hydras', 'ram', 'raiders']) {
  labels['seaKind.' + kind] = original['battlesim676.seaKind.' + kind];
}
Object.assign(labels, {
  title: 'Боен симулатор - През кървавочервеното море',
  created: 'Начален герой: Ранг 3, Издръжливост 16, ризница и 40 къса.',
  note: 'Раните се запазват между битките. Въведи уменията с бонусите от екипировката. Отбелязвай сюжетните награди и последици в Дневника на приключението.',
  canFlee: 'При бягство приложи щетите и продължи към посочения епизод.',
  'effect.calcium': 'Ако имаш кодовата дума Calcium, изключи началните щети. Иначе губиш 3 точки Издръжливост преди боя.',
  'effect.unarmed': 'Морякът атакува първи. Бронята ти не действа. Извади бонуса от оръжието чрез модификатора на атаката.',
});

export default Object.fromEntries(Object.entries(labels).map(([key, value]) => ['battlesim4305.' + key, value]));
