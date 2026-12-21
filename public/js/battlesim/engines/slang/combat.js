const integer = (value, min, max) => {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new RangeError('Invalid combat value');
  return value;
};

export const combatSkills = ['combat', 'firearms'];
export const extendedCombatSkills = [...combatSkills, 'athletics', 'stealth'];
export const equipmentModifiers = ['knife', 'rope', 'lockpick', 'shotgun', 'submachineGun'];
export const adjectives = ['strong', 'tenacious', 'agile', 'impassive', 'skilful',
  'elegant', 'savage', 'bold', 'perceptive', 'intelligent'];

export function normalizeEncounter(value) {
  const {name, skill, modifiers, difficultyMin, difficultyMax} = value;
  if (typeof name !== 'string' || !name.trim() || !extendedCombatSkills.includes(skill)
    || !Array.isArray(modifiers) || new Set(modifiers).size !== modifiers.length
    || modifiers.some(modifier => ![...adjectives, ...equipmentModifiers].includes(modifier))) throw new RangeError('Invalid encounter');
  integer(difficultyMin, -20, 20);
  integer(difficultyMax, difficultyMin, 20);
  const section = value.section == null ? null : integer(value.section, 1, 9999);
  const successThreshold = value.successThreshold ?? 0;
  integer(successThreshold, -20, 20);
  return {key: String(value.key ?? ''), name: name.trim(), skill, modifiers: [...modifiers],
    difficultyMin, difficultyMax, section,
    ...(successThreshold !== 0 ? {successThreshold} : {}),
    ...(value.reverseOutcome ? {reverseOutcome: true} : {}),
    win: section == null ? null : integer(value.win, 1, 9999),
    loss: section == null ? null : integer(value.loss, 1, 9999)};
}

const randomInteger = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

// The original check uses the difference of two independent six-sided dice.
export function resolveCombatCheck(player, encounter, options = {}, random = randomInteger) {
  const opponent = normalizeEncounter(encounter);
  const availableSkills = extendedCombatSkills.filter(skill => combatSkills.includes(skill) || Object.hasOwn(player, skill) || skill === opponent.skill);
  const stats = Object.fromEntries(availableSkills.map(skill => [skill, integer(player[skill], 0, 20)]));
  const actionPoints = integer(player.actionPoints, 0, 99);
  const difficultyLevel = integer(player.difficultyLevel, -20, 20);
  if (options.useAction && actionPoints === 0) throw new RangeError('No action points');
  const owned = Array.isArray(options.adjectives) ? options.adjectives : [];
  if (new Set(owned).size !== owned.length || owned.some(value => ![...adjectives, ...equipmentModifiers].includes(value))) throw new RangeError('Invalid adjectives');
  const matched = opponent.modifiers.filter(value => owned.includes(value));
  const dice = options.dice ?? [random(1, 6), random(1, 6)];
  if (!Array.isArray(dice) || dice.length !== 2) throw new RangeError('Invalid dice');
  const [positive, negative] = dice.map(value => integer(value, 1, 6));
  const difficulty = integer(opponent.difficultyMin === opponent.difficultyMax ? opponent.difficultyMin
    : random(opponent.difficultyMin, opponent.difficultyMax), opponent.difficultyMin, opponent.difficultyMax);
  const spent = options.useAction ? 1 : 0;
  const total = positive - negative + stats[opponent.skill] + difficulty + matched.length * 2 + spent * 2 + difficultyLevel;
  const success = total >= (opponent.successThreshold ?? 0);
  const status = success !== Boolean(opponent.reverseOutcome) ? 'win' : 'loss';
  return {rulesVersion: 1, status, round: 1, player: {...stats, actionPoints: actionPoints - spent, difficultyLevel},
    opponent, dice: [positive, negative], difficulty, matched, spent, total, destination: opponent[status]};
}

export function validateCombatCheck(fight) {
  if (fight?.rulesVersion !== 1 || !['win', 'loss'].includes(fight.status) || fight.round !== 1) throw new RangeError('Invalid combat result');
  const expected = resolveCombatCheck({...fight.player, actionPoints: fight.player.actionPoints + fight.spent},
    fight.opponent, {adjectives: fight.matched, dice: fight.dice, useAction: Boolean(fight.spent)}, () => fight.difficulty);
  if (expected.total !== fight.total || expected.status !== fight.status || expected.destination !== fight.destination
    || expected.spent !== fight.spent || expected.difficulty !== fight.difficulty
    || expected.matched.length !== fight.matched.length) throw new RangeError('Invalid combat result');
  return fight;
}
