import original from './battlesim678.js';

const prefix = 'battlesim4307.';
const labels = Object.fromEntries(Object.entries(original)
  .map(([key, value]) => [prefix + key.slice('battlesim678.'.length), value]));

labels[prefix + 'title'] = 'Боен симулатор - Дворът на скритите лица';
labels[prefix + 'created'] = 'Начален герой: Ранг 5, Издръжливост 23, плетена ризница и 65 къса.';
labels[prefix + 'shards'] = 'Късове';
labels[prefix + 'sea'] = 'Морски бой';
labels[prefix + 'note'] = 'Раните се запазват между битките. Въведи уменията с добавките от екипировката. Прилагай наградите, проклятията и загубите на кораба според книгата.';

export default labels;
