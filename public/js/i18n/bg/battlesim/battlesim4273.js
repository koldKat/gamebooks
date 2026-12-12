import cretan from './battlesim4272.js';

const translations = Object.fromEntries(
  Object.entries(cretan).map(([key, value]) => [key.replace('battlesim4272.', 'battlesim4273.'), value]),
);

export default {
  ...translations,
  'battlesim4273.ui.group_count': 'Противници в началото',
  'battlesim4273.ui.healing_flower': 'Използвай бялото цвете (епизод 205)',
  'battlesim4273.log.flower_first_strike': 'Пропускаш първия си удар, за да използваш бялото цвете.',
  'battlesim4273.log.flower_wound': 'Бялото цвете отлага смъртоносната рана.',
  'battlesim4273.cart.ready': 'Хвърли заровете за двамата бойци, като започнеш с Алтей.',
  'battlesim4273.cart.roll': '{who} хвърля {dice}.',
  'battlesim4273.cart.heroFalls': 'Алтей пада от каруцата.',
  'battlesim4273.cart.enemyFalls': 'Селянинът пада от каруцата.',
  'battlesim4273.cart.heroKnockedOut': 'Алтей губи съзнание.',
  'battlesim4273.cart.enemyKnockedOut': 'Селянинът губи съзнание.',
};
