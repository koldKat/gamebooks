import mastersOfDarkness from './battlesim4249.js';

const common = Object.fromEntries(Object.entries(mastersOfDarkness).map(([key, text]) => [
  key.replace('battlesim4249.', 'battlesim4250.'), text,
]));

export default {
  ...common,
  'battlesim4250.title': 'Чумните властелини на Руел',
  'battlesim4250.note': 'Въведи текущите си показатели и отделно поправката от оръжието, включително майсторството. Началните рани, стрелите и последиците от избора се отразяват в читателя. Избери само мисловна атака, която владееш. Избавлението може да се използва веднъж на 20 дни.',
  'battlesim4250.blast': 'Мисловен удар (+4)',
  'battlesim4250.surge': 'Пси-устрем (+6 за 1 точка Издръжливост)',
  'battlesim4250.kai': 'Кай-устрем (+8 за 1 точка Издръжливост)',
  'battlesim4250.screen': 'Кай-щит',
  'battlesim4250.nonEdged': 'Боздуган, боен прът или боен чук',
  'battlesim4250.longWeapon': 'Широк меч, копие или боен прът',
  'battlesim4250.sommerwerd': 'Използваш Сомерския меч',
  'battlesim4250.deliverance': 'Владееш Избавление',
  'battlesim4250.curingReady': 'Избавлението е готово (веднъж на 20 дни)',
  'battlesim4250.heal': 'Използвай Избавление',
  'battlesim4250.log.combat_healed': 'Избавлението възстанови {restored} точки Издръжливост. Отбележи използването му в читателя. Умението е недостъпно за 20 дни.',
};
