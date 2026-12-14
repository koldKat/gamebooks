import common from './battlesim674.js';

const labels = Object.fromEntries(Object.entries(common)
  .filter(([key]) => !key.startsWith('battlesim674.enemy.'))
  .map(([key, value]) => [key.replace('battlesim674.', ''), value]));

Object.assign(labels, {
  title: 'Боен симулатор - Разкъсаното от войната кралство',
  characterStatus: 'Бой {combat} · Защита {defence} · Издръжливост {stamina}/{staminaInitial}\nРанг {rank} · Късове {shards}',
  'profession.mage': 'Магьосник',
  'profession.rogue': 'Хитрец',
  'profession.wayfarer': 'Пътешественик',
  created: 'Начален герой: Ранг 1, Издръжливост 9, кожен елек и 16 къса.',
  scouting: 'Разузнаване',
  thievery: 'Кражба',
  shards: 'Късове',
  sea: 'Морски битки',
  seaRoll: 'Разреши морската битка',
  seaResult: 'Морска битка · сбор {total} · загубена Издръжливост {damage}.',
  underwater: 'Стойностите вече отчитат подводното наказание.',
  'ability.scouting': 'Разузнаване',
  'ability.thievery': 'Кражба',
  'status.fled': 'Избяга',
});

export default Object.fromEntries(Object.entries(labels).map(([key, value]) => ['battlesim4303.' + key, value]));
