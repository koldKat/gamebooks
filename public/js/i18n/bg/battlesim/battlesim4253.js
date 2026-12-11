import grandMaster from './battlesim4251.js';

const shared = Object.fromEntries(Object.entries(grandMaster).map(([key, text]) => [
  key.replace('battlesim4251.', 'battlesim4253.'), text,
]));

export default {
  ...shared,
  'battlesim4253.title': 'Наследството на Вашна',
  'battlesim4253.note': 'Въведи текущите си показатели и отделно поправката от оръжието, включително майсторството. Приложи началните рани и възстановяването от Сомерския меч в читателя. Използвай само мисловни атаки, които владееш. Кай-взривът замества другите мисловни атаки за рунда. При двете тегления за щета нулата се брои за единица. Избавлението се използва веднъж на 20 дни.',
  'battlesim4253.trainedMountedCombat': 'Велико оръжейно майсторство от ранг Слънчев рицар нагоре',
  'battlesim4253.huntmastery': 'Велико ловно майсторство',
  'battlesim4253.flame': 'Слънчев властелин: запали немагическо метално оръжие',
  'battlesim4253.deathstaff': 'Използваш Жезъла на смъртта',
  'battlesim4253.helshezag': 'Използваш Хелшезаг',
  'battlesim4253.ranksAboveGrandGuardian': 'Рангове над Велик страж на Кай',
  'battlesim4253.kaiBlast': 'Кай-взрив (две тегления за щета срещу 4 точки Издръжливост)',
  'battlesim4253.log.psychic_damage': 'Кай-взривът отнема още {n} точки Издръжливост.',
};
