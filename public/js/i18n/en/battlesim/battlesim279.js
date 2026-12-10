import freewayWarrior from './battlesim276.js';

export default {
  ...Object.fromEntries(Object.entries(freewayWarrior).map(([key, text]) =>
    [key.replace(/^battlesim276\./, 'battlesim279.'), text])),
  'battlesim279.ui.title': 'Simulator - The Omega Zone',
  'battlesim279.btn.evade': 'Evade',
  'battlesim279.log.evaded': 'You escaped. Follow the instructions in the section.',
};
