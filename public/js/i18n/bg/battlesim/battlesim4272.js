import cretan from './battlesim4271.js';

const translations = Object.fromEntries(
  Object.entries(cretan).map(([key, value]) => [key.replace('battlesim4271.', 'battlesim4272.'), value]),
);

export default {
  ...translations,
  'battlesim4272.ui.carry_wounds': 'Запази раните след следващия бой',
  'battlesim4272.status.pankration': 'Избери отново епизод 355, за да започнеш панкратиона.',
  'battlesim4272.log.retreat_no_exit': 'Няма накъде да отстъпиш. Получаваш 1 точка Позор и продължаваш боя.',
  'battlesim4272.log.endurance_damage': 'Губиш {damage} точки Издръжливост. Остават {endurance}.',
  'battlesim4272.log.surrender_refused': 'Противникът отказва да приеме предаването ти. Продължаваш боя.',
  'battlesim4272.btn.rescue_resume': 'Продължи, ако Зевс те спаси',
  'battlesim4272.log.rescue_resume': 'Зевс лекува твоите рани. Останалите противници запазват своите рани.',
  'battlesim4272.boxing.title': 'Панкратион',
  'battlesim4272.boxing.endurance': 'Твоята Издръжливост',
  'battlesim4272.boxing.endurance_summary': 'Издръжливост на противника {endurance}',
  'battlesim4272.boxing.attack': 'Избери къде да удариш.',
  'battlesim4272.boxing.defend': 'Избери коя част да пазиш.',
  'battlesim4272.boxing.target': 'Удар: {area}',
  'battlesim4272.boxing.block': 'Защита: {area}',
  'battlesim4272.boxing.area.head': 'Глава',
  'battlesim4272.boxing.area.groin': 'Слабини',
  'battlesim4272.boxing.area.body': 'Тяло',
  'battlesim4272.boxing.log.hero_hit': 'Зар {roll}. Уцелваш Кремтон ({attack}) и той губи {damage} точки Издръжливост.',
  'battlesim4272.boxing.log.hero_block': 'Зар {roll}. Кремтон блокира удара ({block}) и поема нападението.',
  'battlesim4272.boxing.log.enemy_hit': 'Зар {roll}. Кремтон те улучва ({attack}). Губиш {damage} точки Издръжливост.',
  'battlesim4272.boxing.log.enemy_block': 'Зар {roll}. Блокираш удара ({block}) и поемаш нападението.',
  'battlesim4272.boxing.log.knockout': 'Кремтон губи съзнание.',
  'battlesim4272.boxing.log.death': 'Кремтон е мъртъв.',
  'battlesim4272.boxing.log.reset': 'Двубоят е нулиран. Началната Издръжливост е възстановена.',
};
