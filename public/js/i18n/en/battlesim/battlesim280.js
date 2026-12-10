import freewayWarrior from './battlesim276.js';

export default {
  ...Object.fromEntries(Object.entries(freewayWarrior).map(([key, text]) =>
    [key.replace(/^battlesim276\./, 'battlesim280.'), text])),
  'battlesim280.ui.title': 'Simulator - California Countdown',
  'battlesim280.btn.evade': 'Evade',
  'battlesim280.log.evaded': 'You escaped. Follow the instructions in the section.',
  'battlesim280.log.round_limit': 'The encounter stops after round {round}. Check the section to see where to continue.',
};
