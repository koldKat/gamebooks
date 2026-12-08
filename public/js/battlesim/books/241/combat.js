import { chooseSpectralOpponent, setupSpectralEncounter } from './state.js';

export function createCombat(getContext) {
  function _roll1d6() {
    return 1 + Math.floor(Math.random() * 6);
  }

  function _roll2d6() {
    const { _roll1d6 } = getContext();
    return _roll1d6() + _roll1d6();
  }

  function _enemyName(d) {
    const { t } = getContext();
    return d.enemy.name.trim() || t('battlesim.default_enemy');
  }

  function _enemyNameSafe(d) {
    const { _enemyName, escapeHtml } = getContext();
    return escapeHtml(_enemyName(d));
  }

  function log(d, key, values) {
    const { _appendLog, t } = getContext();
    _appendLog(d, t('battlesim241.log.' + key, values));
  }

  function save() {
    const { saveState, _renderAll } = getContext();
    saveState();
    _renderAll();
  }

  function finish(d, result, reason) {
    const { SVG_SKULL, SVG_TROPHY, _appendLog, _enemyNameSafe, _recordOutcome, t } = getContext();
    d.result = result;
    if (reason) log(d, reason);
    if (result === 'stopped') return;
    const message = result === 'win' ? t('battlesim241.log.defeated', { enemy: _enemyNameSafe(d) }) :
      t('battlesim241.log.' + (d.player.stamina <= 0 ? 'fallen' : 'lost_bout'));
    _appendLog(d, (result === 'win' ? SVG_TROPHY : SVG_SKULL) + ' ' + message);
    _recordOutcome(d, result);
  }

  function compare(d, phase) {
    const { _enemyNameSafe, _roll2d6 } = getContext();
    const playerAS = _roll2d6() + Math.max(0, d.player.skill - (d.encounter?.playerSkillPenalty ?? 0) - Number(!!d.player.carriesHarp));
    const enemyAS = _roll2d6() + d.enemy.skill / (d.player.carriesHarp && d.humanoidOpponent ? 2 : 1);
    log(d, phase, { round: d.roundsThisBattle, playerAS, enemy: _enemyNameSafe(d), enemyAS });
    return Math.sign(playerAS - enemyAS);
  }

  function wound(d, attacker, n) {
    const { _enemyNameSafe } = getContext();
    const target = attacker === 'player' ? d.enemy : d.player;
    target.stamina = Math.max(0, target.stamina - n);
    log(d, attacker === 'player' ? 'you_wound' : 'enemy_wounds', {
      enemy: _enemyNameSafe(d), n, stamina: target.stamina,
      staminaMax: attacker === 'player' ? target.staminaMax : target.staminaInitial,
    });
  }

  function finishRound(d) {
    const { _roll2d6 } = getContext();
    const rule = d.encounter?.rule;
    if (d.result || d.pendingLuck) return;
    if (d.player.stamina <= 0 || rule === 'grappler' && d.player.skill <= 0) {
      finish(d, 'loss', rule === 'grappler' ? 'captured' : undefined);
      return;
    }
    if (d.pendingExchange) {
      const { phase, damage } = d.pendingExchange;
      d.pendingExchange = null;
      if (d.enemy.stamina > 0 && (rule !== 'mantir' ||
          d.duelStartingStamina - d.player.stamina < 4 && d.enemy.staminaMax - d.enemy.stamina < 4) &&
          compare(d, phase) < 0) {
        wound(d, 'enemy', damage);
        if (d.player.stamina <= 0) return finish(d, 'loss');
        if (rule !== 'acid') {
          d.pendingLuck = 'enemy-hit';
          return;
        }
      }
    }
    if (rule === 'mantir') {
      if (d.duelStartingStamina - d.player.stamina >= 4) return finish(d, 'loss', 'duel_limit');
      if (d.enemy.staminaMax - d.enemy.stamina >= 4) return finish(d, 'win', 'duel_limit');
    }
    const defeated = rule === 'grappler' ? d.enemy.skill <= 0 : rule !== 'logic-dog' && d.enemy.stamina <= 0;
    if (defeated) {
      if (rule === 'sequential' && d.opponentIndex + 1 < d.opponents.length) {
        chooseSpectralOpponent(d, d.opponentIndex + 1);
        log(d, 'next_opponent', { enemy: getContext()._enemyNameSafe(d) });
      } else {
        finish(d, 'win');
        return;
      }
    }
    if (rule === 'necromon') {
      const roll = _roll2d6();
      log(d, 'gaze_check', { roll });
      if (roll > d.player.skill - Number(!!d.player.carriesHarp)) return finish(d, 'stopped', 'gaze_caught');
      if (d.roundsThisBattle === d.encounter.roundLimit) {
        wound(d, 'enemy', 2);
        return finish(d, d.player.stamina ? 'stopped' : 'loss', 'escape_cut');
      }
    }
    if (d.roundsThisBattle >= d.encounter?.roundLimit) finish(d, 'stopped', 'round_limit');
  }

  function _runRound() {
    const { _data, _notReady, _roll1d6 } = getContext();
    const d = _data();
    const rule = d?.encounter?.rule;
    if (!d || _notReady(d) || d.result || d.pendingLuck || d.player.stamina <= 0 ||
        (rule !== 'logic-dog' && rule !== 'grappler' && d.enemy.stamina <= 0) ||
        (rule === 'grappler' && (d.player.skill <= 0 || d.enemy.skill <= 0))) return;
    d.duelStartingStamina ??= d.player.stamina;
    d.roundsThisBattle++;
    if (rule === 'feliti') chooseSpectralOpponent(d, Math.floor((_roll1d6() - 1) / 2));
    const winner = compare(d, 'round');
    if (rule === 'grappler') {
      if (winner > 0) {
        const roll = _roll1d6();
        if (roll >= 5) d.enemy.skill = Math.max(0, d.enemy.skill - 3);
        log(d, roll >= 5 ? 'grappler_damage' : 'grappler_armour', { roll, skill: d.enemy.skill });
      } else if (winner < 0) {
        d.player.skill = Math.max(0, d.player.skill - 2);
        log(d, 'grappler_grab', { skill: d.player.skill });
      } else log(d, 'both_avoided');
      finishRound(d);
      save();
      return;
    }

    if (winner > 0 && rule !== 'logic-dog') {
      wound(d, 'player', d.player.heatedSword && rule !== 'mantir' ? 3 : 2);
      if (d.enemy.stamina > 0 && rule !== 'acid') d.pendingLuck = 'player-hit';
    } else if (winner < 0 && rule !== 'sandsnake') {
      wound(d, 'enemy', 2);
      if (d.player.stamina > 0 && rule !== 'acid') d.pendingLuck = 'enemy-hit';
    } else if (winner > 0) {
      log(d, 'dog_evades');
    } else if (rule === 'sandsnake') {
      d.player.skill = Math.max(0, d.player.skill - 2);
      log(d, 'snake_coils', { skill: d.player.skill });
    } else log(d, 'both_avoided');

    if (rule === 'acid') d.pendingExchange = { phase: 'acid_roll', damage: 2 };
    if (rule === 'sandsnake') d.pendingExchange = { phase: 'fangs_roll', damage: 4 };
    if (rule === 'mantir') d.pendingExchange = { phase: 'tail_roll', damage: 2 };
    if (d.player.stamina <= 0) d.pendingLuck = null;
    finishRound(d);
    save();
  }

  function _testLuck() {
    const { _data, _enemyNameSafe, _roll2d6 } = getContext();
    const d = _data();
    if (!d || !d.pendingLuck || d.player.luck <= 0) return;
    if (d.result || d.player.stamina <= 0 || (d.enemy.stamina <= 0 && d.encounter?.rule !== 'logic-dog')) {
      d.pendingLuck = null;
      save();
      return;
    }
    const roll = _roll2d6();
    const lucky = roll <= d.player.luck--;
    if (d.pendingLuck === 'player-hit') {
      d.enemy.stamina = lucky ? Math.max(0, d.enemy.stamina - 2) : Math.min(d.enemy.staminaMax, d.enemy.stamina + 1);
      log(d, lucky ? 'luck_player_hit_lucky' : 'luck_player_hit_unlucky', {
        roll, enemy: _enemyNameSafe(d), stamina: d.enemy.stamina, staminaMax: d.enemy.staminaMax,
      });
    } else {
      d.player.stamina = lucky ? Math.min(d.player.staminaInitial, d.player.stamina + 1) : Math.max(0, d.player.stamina - 1);
      log(d, lucky ? 'luck_hit_lucky' : 'luck_hit_unlucky', { roll, stamina: d.player.stamina, staminaMax: d.player.staminaInitial });
    }
    d.pendingLuck = null;
    finishRound(d);
    save();
  }

  function _skipLuck() {
    const d = getContext()._data();
    if (!d?.pendingLuck) return;
    d.pendingLuck = null;
    finishRound(d);
    save();
  }

  function _useSerpentLuck() {
    const { _data, _notReady, _roll2d6 } = getContext();
    const d = _data();
    if (!d || _notReady(d) || d.encounter?.rule !== 'acid' || d.result ||
        d.player.stamina <= 0 || d.enemy.stamina <= 0 || d.player.luck <= 0) return;
    const roll = _roll2d6();
    const lucky = roll <= d.player.luck--;
    log(d, lucky ? 'acid_lucky' : 'acid_unlucky', { roll });
    if (lucky) finish(d, 'stopped');
    save();
  }

  function _resetBattle() {
    const { _data, _enemyNameSafe } = getContext();
    const d = _data();
    if (!d) return;
    if (d.encounter) setupSpectralEncounter(d, { stats: { spectralEncounter: d.encounter } });
    else {
      d.enemy.stamina = d.enemy.staminaMax;
      d.roundsThisBattle = 0;
      d.pendingLuck = null;
      d.result = null;
      d.pendingExchange = null;
      d.duelStartingStamina = null;
    }
    d.player.stamina = d.player.staminaInitial;
    if (d.log.length) log(d, 'reset_sep');
    log(d, 'reset', { enemy: _enemyNameSafe(d) });
    save();
  }

  return { _roll2d6, _roll1d6, _enemyName, _enemyNameSafe, _runRound, _testLuck, _skipLuck, _useSerpentLuck, _resetBattle };
}
