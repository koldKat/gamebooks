import original from './battlesim677.js';
import series from './battlesim4303.js';

const labels = Object.fromEntries(Object.entries(original)
  .map(([key, value]) => [key.slice('battlesim677.'.length), value]));
for (const key of ['characterStatus', 'scouting', 'thievery', 'shards', 'sea', 'seaRoll', 'seaResult',
  'ability.scouting', 'ability.thievery', 'profession.mage', 'profession.rogue', 'status.fled']) {
  labels[key] = series['battlesim4303.' + key];
}
Object.assign(labels, {
  title: 'Боен симулатор - Равнините на виещия мрак',
  created: 'Начален герой: Ранг 4, Издръжливост 20, плетена ризница и 65 къса.',
  'profession.wayfarer': 'Странник',
  'enemy.Blue Cap': 'Синия калпак',
  'effect.snake': labels['effect.snake'].replace('Обаяние', 'Харизма'),
  'effect.blight': labels['effect.blight'].replace('Обаяние', 'Харизма'),
});

export default Object.fromEntries(Object.entries(labels).map(([key, value]) => ['battlesim4306.' + key, value]));
