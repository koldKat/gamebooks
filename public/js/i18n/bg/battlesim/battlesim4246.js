import freewayWarrior from './battlesim4245.js';

export default {
  ...Object.fromEntries(Object.entries(freewayWarrior).map(([key, text]) =>
    [key.replace(/^battlesim4245\./, 'battlesim4246.'), text])),
  'battlesim4246.ui.title': 'Симулатор · Зоната Омега',
};
