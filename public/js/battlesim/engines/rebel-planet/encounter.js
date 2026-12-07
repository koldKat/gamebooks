// Printed encounters can be selected independently of the reader or run path.
export function startEncounter(d, preset) {
  d.encounter = {
    section: preset.section,
    name: preset.name,
    rules: preset.rules,
    opponents: preset.opponents.map(({ name, skill, stamina }) =>
      ({ name, skill, baseSkill: skill, stamina, staminaMax: stamina })),
    target: 0,
    unarmed: preset.rules.unarmed === true,
    advantage: false,
    result: null,
    wounds: 0,
    dustRounds: 0,
  };
  d.roundsThisBattle = 0;
  d.pendingLuckQueue = [];
}

export function resetEncounter(d) {
  const encounter = d.encounter;
  for (const opponent of encounter.opponents) {
    opponent.skill = opponent.baseSkill;
    opponent.stamina = opponent.staminaMax;
  }
  Object.assign(encounter, {
    target: 0, result: null, wounds: 0, dustRounds: 0, floorReached: false, pendingAntenna: null,
  });
  d.player.stamina = d.player.staminaInitial;
  d.roundsThisBattle = 0;
  d.pendingLuckQueue = [];
}

export function selectTarget(encounter, index) {
  if (encounter.rules.order === 'simultaneous' && encounter.opponents[index]?.stamina > 0) {
    encounter.target = index;
  }
}

function log(context, d, key, values, tone) {
  const line = context.t(`battlesim214.log.${key}`, values);
  context._appendLog(d, tone ? `<span class="bsim-log-${tone}">${line}</span>` : line);
}

function resolve(d, context) {
  if (d.pendingLuckQueue.length) return;
  const encounter = d.encounter;
  const { rules } = encounter;
  const firstAlive = encounter.opponents.findIndex(opponent => opponent.stamina > 0);
  if (rules.staminaFloor && (encounter.floorReached || d.player.stamina <= rules.staminaFloor)) {
    d.player.stamina = rules.staminaFloor;
    encounter.result = 'stopped';
  } else if (rules.fallOnWound && encounter.wounds > 0) {
    d.player.stamina = 0;
    encounter.result = 'loss';
  } else if (d.player.stamina <= 0) {
    d.player.stamina = 0;
    encounter.result = 'loss';
  } else if (firstAlive < 0) {
    encounter.result = 'win';
  } else if ((rules.woundLimit && encounter.wounds >= rules.woundLimit) ||
             (rules.roundLimit && d.roundsThisBattle >= rules.roundLimit)) {
    encounter.result = 'stopped';
  } else if (encounter.opponents[encounter.target].stamina <= 0) {
    encounter.target = firstAlive;
  }

  if (encounter.result === 'stopped') {
    log(context, d, 'encounter_stopped');
  } else if (encounter.result) {
    const won = encounter.result === 'win';
    log(context, d, won ? 'defeated' : 'fallen', {
      enemy: context.escapeHtml(encounter.name), trophy: context.SVG_TROPHY, skull: context.SVG_SKULL,
    }, won ? 'success' : 'danger');
    context._recordOutcome(d, encounter.result);
  }
}

function playerWound(d, context, index) {
  const encounter = d.encounter;
  const { rules } = encounter;
  const opponent = encounter.opponents[index];
  const wound = rules.escalation
    ? context.REBEL_RULES.escalatingBaseDamage + context.REBEL_RULES.escalatingPerHit * encounter.wounds
    : 2;
  encounter.wounds++;
  d.player.stamina -= wound;
  log(context, d, 'enemy_wounds', {
    enemy: context.escapeHtml(opponent.name), dmg: wound,
    stamina: Math.max(0, d.player.stamina), staminaMax: d.player.staminaInitial,
  }, 'danger');
  if (rules.dust && encounter.wounds === 1) {
    const roll = context._roll1d6();
    if (roll >= 4) {
      encounter.dustRounds = 2;
      log(context, d, 'dust', { roll });
    }
  }
  if (rules.staminaFloor && d.player.stamina <= rules.staminaFloor) {
    encounter.floorReached = true;
    return;
  }
  if (!rules.fallOnWound) d.pendingLuckQueue.push({ kind: 'enemy-hit', index });
}

function enemyWound(d, context, index) {
  const encounter = d.encounter;
  const opponent = encounter.opponents[index];
  const enemy = context.escapeHtml(opponent.name);
  opponent.stamina -= 2;
  log(context, d, 'you_wound', {
    enemy, stamina: Math.max(0, opponent.stamina), staminaMax: opponent.staminaMax,
  }, 'success');
  d.pendingLuckQueue.push({ kind: 'player-hit', index });
}

export function runEncounterRound(d, context, useAntenna = false) {
  const encounter = d.encounter;
  if (encounter.result || d.pendingLuckQueue.length || d.player.stamina <= 0) return;
  const { rules, opponents, target, unarmed, advantage } = encounter;
  if (encounter.pendingAntenna != null) {
    const index = encounter.pendingAntenna;
    encounter.pendingAntenna = null;
    if (useAntenna) {
      const opponent = opponents[index];
      opponent.skill = Math.max(0, opponent.skill - 1);
      log(context, d, 'antenna', { enemy: context.escapeHtml(opponent.name), skill: opponent.skill });
    } else {
      enemyWound(d, context, index);
    }
    resolve(d, context);
    return;
  }
  if (useAntenna) return;
  const roll = context._roll2d6, die = context._roll1d6;
  d.roundsThisBattle++;

  if (rules.opening && d.roundsThisBattle === 1) {
    const opening = die();
    log(context, d, 'opening', { roll: opening });
    if (opening === 6) {
      opponents[0].stamina = 0;
      resolve(d, context);
      return;
    }
  }
  if (rules.threshold) {
    const check = roll();
    log(context, d, 'threshold', { round: d.roundsThisBattle, roll: check });
    if (check >= rules.threshold) enemyWound(d, context, 0);
    else playerWound(d, context, 0);
    resolve(d, context);
    return;
  }

  // Eligibility for an independent tail roll is established before blows land.
  const rollTail = rules.tail && d.roundsThisBattle % rules.tail.every === 0 &&
    opponents[rules.tail.opponent].stamina > 0;
  const skill = d.player.skill + d.player.attackModifier +
    (unarmed ? rules.unarmedModifier ?? 0 : rules.armedModifier ?? 0) -
    (encounter.dustRounds > 0 ? 1 : 0);
  if (encounter.dustRounds > 0) encounter.dustRounds--;

  const primaryAttack = roll() + skill;
  const participants = rules.order === 'simultaneous'
    ? [target, ...opponents.keys()].filter((index, i) => opponents[index].stamina > 0 && (i === 0 || index !== target))
    : [target];
  for (const index of participants) {
    const opponent = opponents[index];
    const playerAS = index !== target && rules.rerollDefense ? roll() + skill : primaryAttack;
    const enemyAS = roll() + opponent.skill - (rules.opponentPenalty && advantage ? 1 : 0);
    const enemy = context.escapeHtml(opponent.name);
    log(context, d, 'round', { round: d.roundsThisBattle, playerAS, enemy, enemyAS });
    if (playerAS > enemyAS && index === target) {
      if (unarmed && die() === 6) {
        opponent.stamina = 0;
        log(context, d, 'vital_hit', { enemy }, 'success');
      } else {
        if (rules.antenna && advantage) {
          encounter.pendingAntenna = index;
          return;
        }
        enemyWound(d, context, index);
      }
    } else if (enemyAS > playerAS) {
      if (rules.enemyUnarmed && die() === 6) {
        d.player.stamina = 0;
        d.pendingLuckQueue = [];
        log(context, d, 'enemy_vital_hit', { enemy }, 'danger');
        break;
      }
      playerWound(d, context, index);
      if (rules.staminaFloor && d.player.stamina <= rules.staminaFloor) break;
    } else {
      log(context, d, 'both_avoided');
    }
  }
  if (rollTail && d.player.stamina > 0) {
    const tail = die();
    const hit = tail >= context.REBEL_RULES.tailHitMin;
    if (hit) d.player.stamina -= context.REBEL_RULES.tailDamage;
    log(context, d, hit ? 'tail_hit' : 'tail_miss', {
      roll: tail, stamina: Math.max(0, d.player.stamina), staminaMax: d.player.staminaInitial,
    }, hit ? 'danger' : undefined);
  }
  resolve(d, context);
}

export function resolveEncounterLuck(d, context, testLuck) {
  if (!d.pendingLuckQueue.length || (testLuck && d.player.luck <= 0)) return;
  const { kind, index } = d.pendingLuckQueue.shift();
  const opponent = d.encounter.opponents[index];
  if (testLuck) {
    const roll = context._roll2d6();
    const lucky = roll <= d.player.luck;
    d.player.luck--;
    const values = { roll, enemy: context.escapeHtml(opponent.name) };
    if (kind === 'player-hit') {
      opponent.stamina = Math.min(opponent.staminaMax, opponent.stamina + (lucky ? -2 : 1));
      log(context, d, lucky ? 'luck_player_hit_lucky' : 'luck_player_hit_unlucky', {
        ...values, stamina: Math.max(0, opponent.stamina), staminaMax: opponent.staminaMax,
      });
    } else {
      d.player.stamina = Math.min(d.player.staminaInitial, d.player.stamina + (lucky ? 1 : -1));
      log(context, d, lucky ? 'luck_enemy_hit_lucky' : 'luck_enemy_hit_unlucky', {
        ...values, stamina: Math.max(0, d.player.stamina), staminaMax: d.player.staminaInitial,
      });
    }
  }
  if (!d.pendingLuckQueue.length) {
    for (const enemy of d.encounter.opponents) enemy.stamina = Math.max(0, enemy.stamina);
    resolve(d, context);
  }
}
