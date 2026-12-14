import common from './battlesim4303.js';
import source from './battlesim675.js';

const labels = Object.fromEntries(Object.entries(common)
  .map(([key, value]) => [key.replace('battlesim4303.', ''), value]));
for (const key of ['canFlee', 'effect.hydra', 'effect.spider', 'effect.unarmed']) {
  labels[key] = source['battlesim675.' + key];
}
Object.assign(labels, {
  title: 'Боен симулатор - Градове на злато и слава',
  created: 'Начален герой: Ранг 2, Издръжливост 13, кожен елек и 16 къса.',
  note: 'Раните се запазват между битките. Въведи уменията с бонусите от екипировката. Отбелязвай сюжетните награди и последици в дневника на приключението.',
  'effect.paladin': 'Ако избягаш и носиш званието Паладин на Равейн, зачеркни го в дневника на приключението.',
  externalDestination: 'Продължи на епизод {section} в „{book}“.',
  'volume.bookOne': 'Разкъсаното от войната кралство',
  'volume.bookFive': 'Дворът на скритите лица',
});

export default Object.fromEntries(Object.entries(labels).map(([key, value]) => ['battlesim4304.' + key, value]));
