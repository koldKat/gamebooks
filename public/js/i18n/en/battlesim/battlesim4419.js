export default Object.fromEntries(Object.entries({
  title: 'When They Come for Me', rules: 'Roll two dice, subtract the negative die from the positive die, and add the skill, difficulty, applicable adjectives and drama points spent. Subtract the wound penalty. A total of zero or more is a success.',
  martial_arts: 'Martial arts', athletics: 'Athletics', firearms: 'Firearms', streetwise: 'Streetwise',
  wounds: 'Wounds', drama: 'Drama points', spend: 'Drama to spend (+1 per point)', encounter: 'Encounter',
  name: 'Opponent or section', skill: 'Skill', difficulty: 'Difficulty', applicable: 'Applicable adjectives',
  none: 'none', custom: 'Custom encounter', customNote: 'Enter the difficulty, skill and total adjective bonuses specified in the book.',
  customTraitBonus: 'Adjective bonus', modifiers: 'Adjectives', strong: 'Strong', agile: 'Agile', deft: 'Deft', daring: 'Daring', attractive: 'Good-looking', logical: 'Logical', cool: 'Cold', tenacious: 'Tenacious', violent: 'Violent', educated: 'Educated',
  manualDice: 'Manual dice', positiveDie: 'Positive die', negativeDie: 'Negative die', roll: 'Roll dice', reset: 'Clear result',
  ready: 'Ready for the check', 'status.win': 'Success', 'status.loss': 'Failure', continue: 'Go to section',
  history: 'Combat history', invalid: 'Check the encounter values.', add: 'Add', remove: 'Remove',
}).map(([key, value]) => [`battlesim4419.${key}`, value]));
