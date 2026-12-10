import prisonersOfTime from './battlesim4248.js';

const otherEditionKeys = new Set([
  'curingMentora', 'awkwardWeapon', 'psychicRing', 'greyRing', 'extraDisciplines', 'visitedTomb',
]);
const common = Object.fromEntries(Object.entries(prisonersOfTime).flatMap(([key, text]) => {
  const suffix = key.slice('battlesim4248.'.length);
  return otherEditionKeys.has(suffix) ? [] : [[`battlesim4249.${suffix}`, text]];
}));

export default {
  ...common,
  'battlesim4249.title': 'Мрачните властелини',
  'battlesim4249.note': 'Въведи текущите си показатели и отделно въведи поправката от оръжието. Описанията на срещите посочват кои добавки вече са включени. Началните рани и екипировката се отразяват в читателя. Отбележи, че Изцерението на Архмайстор е готово само ако владееш умението и не си го използвал през последните 100 дни.',
  'battlesim4249.modifier': 'Поправка от оръжие (вж. срещата)',
  'battlesim4249.armorEndurance': 'Добавка от екипировка, включена в началната Издръжливост',
  'battlesim4249.openingModifier': 'Начална поправка от оръжие (само в епизод 75)',
  'battlesim4249.blast': 'Мозъчен взрив (+2, при Архмайстор +3)',
  'battlesim4249.surge': 'Пси-устрем (+4 за 2 точки Издръжливост, при Архмайстор +6 за 1 точка)',
  'battlesim4249.divination': 'Предсказване',
  'battlesim4249.screen': 'Пси-преграда',
  'battlesim4249.unarmedMastery': 'Майсторство с оръжие при ранг Покровител или по-висок',
  'battlesim4249.scion': 'Майсторство с оръжие при ранг Сион-кай или по-висок',
  'battlesim4249.archmaster': 'Ранг Архмайстор',
  'battlesim4249.nexusArchmaster': 'Връзка при ранг Архмайстор',
  'battlesim4249.longWeapon': 'Широк меч, копие или боен жезъл (епизод 68)',
  'battlesim4249.dagger': 'Кинжалът на Вашна през първите три рунда (епизод 75)',
  'battlesim4249.helshezag': 'Използваш Хелшезаг (трайна загуба на Издръжливост след първия рунд)',
  'battlesim4249.curingReady': 'Изцерението на Архмайстор е готово (веднъж на 100 дни)',
  'battlesim4249.lastingWounds': 'Продължаваш епизод 268 с вече увредено зрение',
  'battlesim4249.heal': 'Използвай Изцерението на Архмайстор',
  'battlesim4249.log.permanent_loss': 'Началната ти Издръжливост е намалена трайно с {n} точки.',
  'battlesim4249.log.combat_healed': 'Изцерението на Архмайстор възстанови {restored} точки Издръжливост. Отбележи го в читателя. Умението е недостъпно за 100 дни.',
};
