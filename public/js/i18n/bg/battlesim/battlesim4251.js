import grandMaster from './battlesim4250.js';

const common = Object.fromEntries(Object.entries(grandMaster).map(([key, text]) => [
  key.replace('battlesim4250.', 'battlesim4251.'), text,
]));

export default {
  ...common,
  'battlesim4251.title': 'Пленниците на Кааг',
  'battlesim4251.surge': 'Пси-порив (+6 за 1 точка Издръжливост)',
  'battlesim4251.kai': 'Кай-порив (+8 за 1 точка Издръжливост)',
  'battlesim4251.guardianKai': 'Владееш Кай-порив и си Велик страж на Кай',
};
