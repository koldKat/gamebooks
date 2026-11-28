import labels from './d20.js';

const messages = {
  ...labels,
  title:'Tyrant of Zhentil Keep',
  rules:'Choose a fight or enter your own opponents. Use the book’s battle maps for movement, cover, and terrain.',
  starterCompanions:'Starting companions',
  secondPlayer:'Add a second player character',
  deathSaveTarget:'Downed character',
  deathSave:'Death saving throw',
  stable:'Stable',
  'event.deathSave':'Death saving throw',
  'event.reinforcement':'Reinforcements arrive',
};

export default Object.fromEntries(Object.entries(messages).map(([key, value]) => ['battlesim2110.' + key, value]));
