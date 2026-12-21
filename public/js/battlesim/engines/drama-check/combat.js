const integer = (value, min, max) => {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new RangeError('Invalid combat value');
  return value;
};

export const combatSkills = ['martial_arts', 'athletics', 'firearms', 'streetwise'];
export const adjectives = ['strong', 'agile', 'deft', 'daring', 'attractive', 'logical', 'cool', 'tenacious', 'violent', 'educated'];

export function woundPenalty(wounds) {
  integer(wounds, 0, 6);
  return wounds >= 5 ? -2 : wounds >= 3 ? -1 : 0;
}

export function normalizeEncounter(value) {
  const {name, skill, difficulty, modifiers = []} = value;
  if (typeof name !== 'string' || !name.trim() || !combatSkills.includes(skill) || !Array.isArray(modifiers)) throw new RangeError('Invalid encounter');
  integer(difficulty, -20, 20);
  const traits = modifiers.map(({trait, bonus}) => {
    if (!adjectives.includes(trait)) throw new RangeError('Invalid adjective');
    return {trait, bonus: integer(bonus, 1, 3)};
  });
  if (new Set(traits.map(entry => entry.trait)).size !== traits.length) throw new RangeError('Duplicate adjective');
  const section = value.section == null ? null : integer(value.section, 1, 9999);
  const customTraitBonus = section == null ? integer(value.customTraitBonus ?? 0, 0, 30) : 0;
  return {key: String(value.key ?? ''), name: name.trim(), skill, difficulty, modifiers: traits, customTraitBonus, section,
    win: section == null ? null : integer(value.win, 1, 9999), loss: section == null ? null : integer(value.loss, 1, 9999)};
}

const randomDie = () => Math.floor(Math.random() * 6) + 1;

// The authored system accumulates wounds, subtracts their penalty and adds one
// point per drama spent. The reader controls injuries and story transitions.
export function resolveDramaCheck(player, encounter, options = {}, rollDie = randomDie) {
  const opponent = normalizeEncounter(encounter);
  const stats = Object.fromEntries(combatSkills.map(skill => [skill, integer(player[skill], 0, 3)]));
  const drama = integer(player.drama, 0, 999);
  const wounds = integer(player.wounds, 0, 6);
  const spent = integer(options.spend ?? 0, 0, drama);
  const owned = Array.isArray(options.adjectives) ? options.adjectives : [];
  if (owned.length > 4 || new Set(owned).size !== owned.length || owned.some(value => !adjectives.includes(value))) throw new RangeError('Invalid adjectives');
  const matched = opponent.modifiers.filter(value => owned.includes(value.trait));
  const traitBonus = matched.reduce((sum, value) => sum + value.bonus, opponent.customTraitBonus);
  const dice = options.dice ?? [rollDie(), rollDie()];
  if (!Array.isArray(dice) || dice.length !== 2) throw new RangeError('Invalid dice');
  const [positive, negative] = dice.map(value => integer(value, 1, 6));
  const penalty = woundPenalty(wounds);
  const total = positive - negative + opponent.difficulty + stats[opponent.skill] + traitBonus + spent + penalty;
  const status = total >= 0 ? 'win' : 'loss';
  return {rulesVersion: 1, status, round: 1, player: {...stats, wounds, drama: drama - spent}, opponent,
    dice: [positive, negative], matched, traitBonus, spent, penalty, total, destination: opponent[status]};
}

export function validateDramaCheck(fight) {
  if (fight?.rulesVersion !== 1 || !['win', 'loss'].includes(fight.status) || fight.round !== 1) throw new RangeError('Invalid combat result');
  const expected = resolveDramaCheck({...fight.player, drama: fight.player.drama + fight.spent}, fight.opponent,
    {adjectives: fight.matched.map(value => value.trait), spend: fight.spent, dice: fight.dice});
  if (expected.total !== fight.total || expected.status !== fight.status || expected.destination !== fight.destination
    || expected.spent !== fight.spent || expected.penalty !== fight.penalty || expected.traitBonus !== fight.traitBonus
    || JSON.stringify(expected.matched) !== JSON.stringify(fight.matched)) throw new RangeError('Invalid combat result');
  return fight;
}
