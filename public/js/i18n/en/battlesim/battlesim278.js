import freewayWarrior from './battlesim276.js';

export default {
  ...Object.fromEntries(Object.entries(freewayWarrior).map(([key, text]) =>
    [key.replace(/^battlesim276\./, 'battlesim278.'), text])),
  'battlesim278.ui.title': 'Simulator - Slaughter Mountain Run',
  'battlesim278.btn.evade': 'Evade',
  'battlesim278.log.evaded': 'You escaped. Follow the instructions in the section.',
};
