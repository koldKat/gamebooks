import freewayWarrior from './battlesim3932.js';

export default {
  ...Object.fromEntries(Object.entries(freewayWarrior).map(([key, text]) =>
    [key.replace(/^battlesim3932\./, 'battlesim4245.'), text])),
  'battlesim4245.ui.title': 'Симулатор · През планините',
  'battlesim4245.btn.evade': 'Избягай',
  'battlesim4245.log.evaded': 'Измъкна се. Следвай указанията в епизода.',
};
