import freewayWarrior from './battlesim4245.js';

export default {
  ...Object.fromEntries(Object.entries(freewayWarrior).map(([key, text]) =>
    [key.replace(/^battlesim4245\./, 'battlesim4247.'), text])),
  'battlesim4247.ui.title': 'Симулатор · Обратно броене до Калифорния',
  'battlesim4247.log.round_limit': 'Схватката спира след рунд {round}. Виж в епизода накъде да продължиш.',
};
