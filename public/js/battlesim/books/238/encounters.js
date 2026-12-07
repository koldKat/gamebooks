// Section-specific rules for the two editions. Custom and legacy fights use combat.js alone.
export function selectEncounter(data, entry) {
  const rules = entry.stats?.blackVein;
  if (!rules) {
    delete data.encounter;
    return false;
  }
  data.encounter = { rules, index: 0, name: entry.name, started: false, traderDamage: 0 };
  setOpponent(data.enemy, rules.foes[0]);
  if (rules.mode === 'pair') {
    data.secondEnemy.active = true;
    setOpponent(data.secondEnemy, rules.foes[1]);
  }
  return true;
}

function setOpponent(opponent, foe) {
  Object.assign(opponent, { name: foe.name, skill: foe.skill, stamina: foe.stamina, staminaMax: foe.stamina });
}

export function beginEncounter(data) {
  const encounter = data.encounter;
  if (!encounter || encounter.started) return;
  const { rules } = encounter;
  encounter.started = true;
  encounter.openingStamina = data.player.stamina;
  data.player.stamina = Math.max(0, data.player.stamina - (rules.entryDamage || 0));
  if (rules.mirror) {
    setOpponent(data.enemy, { name: rules.foes[0].name, skill: data.player.skill, stamina: encounter.openingStamina });
  }
}

export function attackPenalty(encounter) {
  const rules = encounter?.rules;
  if (encounter?.talisman) return Math.max(4, rules.attackPenalty || 0);
  return (rules?.attackPenalty || 0) + (encounter?.unarmed ? rules.unarmedPenalty || 0 : 0);
}

export function encounterAttackRoll(data, roll2d6, roll1d6) {
  const encounter = data.encounter;
  if (!encounter?.rules.doubleFourSection) return roll2d6();
  const first = roll1d6();
  const second = roll1d6();
  if (first === 4 && second === 4) encounter.destination = encounter.rules.doubleFourSection;
  return first + second;
}

export function restartEncounter(data) {
  const encounter = data.encounter;
  if (!encounter) return false;
  const { rules, name, openingStamina, unarmed } = encounter;
  selectEncounter(data, { name, stats: { blackVein: rules } });
  data.encounter.unarmed = unarmed;
  if (openingStamina != null) data.player.stamina = openingStamina;
  return true;
}

// Evaluate after the round and after each Luck choice. Only final elimination records victory.
export function settleEncounter(data, allDefeated) {
  const encounter = data.encounter;
  if (!encounter) return null;
  if (encounter.finished) return {};
  const { rules } = encounter;
  if (data.player.stamina <= 0) {
    encounter.finished = 'loss';
  } else if (data.pendingLuckQueue.length) {
    return {};
  } else if (encounter.destination || encounter.traderDamage > rules.traderDamageLimit || encounter.escaped) {
    encounter.destination ||= encounter.escaped ? rules.escapeSection : rules.traderDamageSection;
    encounter.finished = 'branch';
  } else if (allDefeated) {
    const next = rules.mode === 'sequential' && rules.foes[encounter.index + 1];
    if (next) {
      encounter.index++;
      setOpponent(data.enemy, next);
      return { next: next.name };
    }
    encounter.finished = 'win';
    encounter.destination = rules.victory;
  }
  if (encounter.finished) data.pendingLuckQueue = [];
  return { outcome: encounter.finished };
}
