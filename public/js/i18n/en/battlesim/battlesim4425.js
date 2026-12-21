export default Object.fromEntries(Object.entries({
  title: 'Fallen Angels', rules: 'Combat check: roll two dice and subtract the second from the first. Add the attribute, difficulty and +2 for each applicable adjective. You may spend an Action Point to add +2. A result of zero or higher is a success.',
  combat: 'Combat', firearms: 'Shooting', actionPoints: 'Action Points', difficultyLevel: 'Difficulty level',
  useAction: 'Spend an Action Point (+2)', encounter: 'Encounter', name: 'Opponent or section', skill: 'Attribute',
  difficulty: 'Difficulty', difficultyMin: 'Minimum difficulty', difficultyMax: 'Maximum difficulty',
  applicable: 'Applicable adjectives (+2 each)', none: 'none', custom: 'Custom encounter',
  customNote: 'Select only the adjectives that apply to the check specified by the book.', modifiers: 'Adjectives',
  strong: 'Strong', tenacious: 'Tenacious', agile: 'Agile', impassive: 'Unflappable', skilful: 'Skilful', elegant: 'Stylish',
  savage: 'Savage', bold: 'Bold', perceptive: 'Perceptive', intelligent: 'Intelligent', manualDice: 'Manual dice',
  positiveDie: 'Positive die', negativeDie: 'Negative die', roll: 'Roll dice', reset: 'Reset result',
  ready: 'Ready for the check', 'status.win': 'Success', 'status.loss': 'Failure', continue: 'Go to section',
  history: 'Combat history', invalid: 'Check the values for this encounter.', add: 'Add', remove: 'Remove',
}).map(([key, value]) => [`battlesim4425.${key}`, value]));
