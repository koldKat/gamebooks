// Shared MIGHT/PROTECTION battle engine for the Cretan Chronicles (books 400-402).

import { currentPlaythrough, saveState, apiFetch, currentBookId } from '../run-context.js';
import { showAlert } from '../../ui-helpers/confirm.js';
import { getPlayBtnRow } from '../../play/charsheet.js';
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from '../../core/util.js';
import { t } from '../../i18n.js';
import { PANKRATION_AREAS, resolvePankrationStrike } from './cretan-pankration.js';

const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

// Wound track stages.
const HEALTHY = 0, WOUNDED = 1, SERIOUS = 2, DEAD = 3;

const _die = () => 1 + Math.floor(Math.random() * 6);

export function resolveStrike(attackerMight, defenderProt, { single = false, canHit = true } = {}) {
  if (!canHit) return { dice: [], diceSum: 0, total: 0, hit: false, auto: 'nodivine', single };
  if (single) {
    const r = _die();
    const total = r + attackerMight;
    if (r === 1) return { dice: [r], diceSum: r, total, hit: false, auto: 'miss', single };
    return { dice: [r], diceSum: r, total, hit: total >= defenderProt, auto: null, single };
  }
  const a = _die(), b = _die();
  const sum = a + b;
  const total = sum + attackerMight;
  if (sum >= 11) return { dice: [a, b], diceSum: sum, total, hit: true,  auto: 'hit',  single };
  if (sum <= 3)  return { dice: [a, b], diceSum: sum, total, hit: false, auto: 'miss', single };
  return { dice: [a, b], diceSum: sum, total, hit: sum >= 2 && total >= defenderProt, auto: null, single };
}

// How many dice a striker rolls, per the Seriously-Wounded rules.
export function strikeIsSingle(strikerStage, otherStage) {
  if (strikerStage !== SERIOUS) return false;        // Healthy / Wounded -> two dice
  if (otherStage === SERIOUS)   return false;        // both Serious -> two dice again
  return true;                                       // only this striker Serious -> one die
}

export function resolveCartRoll(crew, total) {
  const target = crew === 'hero' ? 'enemy' : 'hero';
  if (total === 2) return `${crew}Falls`;
  if (total === 9 || total === 10) return `${target}Falls`;
  if (total === 11 || total === 12) return `${target}KnockedOut`;
  return null;
}

export function stageName(stage) {
  if (stage >= DEAD)      return t('battlesim.cretan.stage_dead');
  if (stage === SERIOUS)  return t('battlesim.cretan.stage_serious');
  if (stage === WOUNDED)  return t('battlesim.cretan.stage_wounded');
  return t('battlesim.cretan.stage_healthy');
}

// Factory: build a complete per-book simulator object. idPrefix/stateKey/prefix
// and the Honour default are the only things that differ between books.
export function createCretanSim({ bookId, idPrefix, stateKey, i18nPrefix, defaultHonour,
  requiresDivineNameRules = [], printedEncounters = false, supportsPankration = false,
  supportsWoundBlessing = true, supportsWoundCarry = supportsPankration || [401, 402].includes(bookId),
  supportsCombatRescue = supportsPankration, supportsVariableGroups = false, supportsHealingFlower = false,
  initialNaturalMight = 4, initialNaturalProtection = 10 }) {
  const ID = idPrefix;                 // e.g. 'sim400'
  const K  = i18nPrefix;               // e.g. 'battlesim400'
  const tk = (suffix, params) => t(`${K}.${suffix}`, params);
  const printedFamily = printedEncounters || [400, 401, 402].includes(bookId);
  const woundName = stage => printedEncounters
    ? tk(['wound.healthy', 'wound.wounded', 'wound.serious', 'wound.dead'][Math.min(stage, DEAD)])
    : stageName(stage);

  function _data() {
    const pt = currentPlaythrough();
    if (!pt) return null;
    if (!pt[stateKey]) {
      pt[stateKey] = {
        player: {
          naturalMight: initialNaturalMight, weaponMight: 1,
          naturalProtection: initialNaturalProtection, armourProtection: 0,
          divineWeapon: false,
          honour: defaultHonour, honourInitial: defaultHonour,
          honourToMight: 0, honourToProtection: 0, honourReward: 0,
          stage: HEALTHY,
        },
        enemy: { name: '', might: 0, protection: 0, companions: 0, needsDivine: false, pankration: false, stage: HEALTHY, hasStats: false },
        roundsThisBattle: 0,
        ...(printedFamily ? { printedCombatRules: 1 } : {}),
        log: [],
        history: [],
      };
    }
    const d = pt[stateKey];
    const p = d.player, e = d.enemy;
    if (p.naturalMight === undefined) p.naturalMight = initialNaturalMight;
    if (p.weaponMight === undefined) p.weaponMight = 1;
    if (p.naturalProtection === undefined) p.naturalProtection = initialNaturalProtection;
    if (p.armourProtection === undefined) p.armourProtection = 0;
    if (p.divineWeapon === undefined) p.divineWeapon = false;
    if (p.honour === undefined) p.honour = defaultHonour;
    if (p.honourInitial === undefined) p.honourInitial = defaultHonour;
    if (p.honourToMight === undefined) p.honourToMight = 0;
    if (p.honourToProtection === undefined) p.honourToProtection = 0;
    if (p.honourReward === undefined) p.honourReward = 0;
    if (p.stage === undefined) p.stage = HEALTHY;
    if (e.companions === undefined) e.companions = 0;
    if (e.needsDivine === undefined) e.needsDivine = false;
    if (e.pankration === undefined) e.pankration = false;
    if (e.stage === undefined) e.stage = HEALTHY;
    if (e.hasStats === undefined) e.hasStats = false;
    if (!d.history) d.history = [];
    if (d.roundsThisBattle === undefined) d.roundsThisBattle = 0;
    return d;
  }

  function _enemyName(d) {
    const enemy = d.enemy;
    return enemy.encounter?.opponents?.[enemy.opponentIndex]?.name || enemy.name.trim() || tk('ui.enemy');
  }
  function _enemyNameSafe(d) { return escapeHtml(_enemyName(d)); }

  function _appendLog(d, line, tone) {
    d.log.push(printedEncounters && tone ? `<span class="bsim-log-${tone}">${line}</span>` : line);
    if (d.log.length > 200) d.log.shift();
  }

  function _playerMight(d) {
    const rules = d.enemy.encounter;
    return d.player.naturalMight + (rules?.weaponMight ?? d.player.weaponMight) + (rules?.heroMightDelta ?? 0);
  }
  function _playerProt(d) {
    const rules = d.enemy.encounter;
    return d.player.naturalProtection + (rules?.armourProtection ?? d.player.armourProtection)
      + (rules?.weaponProtection ?? 0);
  }
  function _enemyMight(d) {
    const e = d.enemy;
    const rules = e.encounter;
    return e.might + (rules?.noGroupBonus ? 0 : Math.max(0, e.companions))
      - (rules?.crowdHits ? e.hits : 0) - (rules?.decay ?? 0) * d.roundsThisBattle;
  }
  function _enemyProtection(d) {
    return d.enemy.protection - (d.enemy.encounter?.decay ?? 0) * d.roundsThisBattle;
  }

  function _over(d) {
    return d.player.stage >= DEAD || d.enemy.stage >= DEAD || Boolean(d.encounterResult);
  }
  function _ready(d) {
    return d.enemy.hasStats && !d.enemy.pankration;
  }

  function _recordOutcome(d, outcome) {
    d.history.push({
      enemy: d.enemy.encounter?.opponents ? d.enemy.name : _enemyName(d), outcome,
      playerStage: d.player.stage, ts: Date.now(),
    });
  }

  function _diceStr(r) { return r.dice.join('+'); }

  // One full exchange: hero strikes first (thrust); if the foe survives it
  // counter-thrusts.
  function _runRound() {
    const d = _data();
    if (!d || !_ready(d) || _over(d)) return;
    if (d.enemy.encounter) {
      _runPrintedRound(d);
      saveState();
      _renderAll();
      return;
    }
    d.roundsThisBattle++;

    // Spend Honour on temporary boosts for this exchange.
    let mightBoost = Math.max(0, Math.min(d.player.honourToMight, d.player.honour));
    d.player.honour -= mightBoost;
    let protBoost = Math.max(0, Math.min(d.player.honourToProtection, d.player.honour));
    d.player.honour -= protBoost;
    d.player.honourToMight = 0;
    d.player.honourToProtection = 0;

    _appendLog(d, tk('log.round', { round: d.roundsThisBattle }));
    if (mightBoost) _appendLog(d, tk('log.spent_might', { n: mightBoost, honour: d.player.honour }));
    if (protBoost)  _appendLog(d, tk('log.spent_prot',  { n: protBoost,  honour: d.player.honour }));

    // Hero's thrust.
    const heroSingle = strikeIsSingle(d.player.stage, d.enemy.stage);
    const canHit = !d.enemy.needsDivine || d.player.divineWeapon;
    const hero = resolveStrike(_playerMight(d) + mightBoost, d.enemy.protection, { single: heroSingle, canHit });
    _logStrike(d, hero, /*heroAttacks=*/true);
    if (hero.hit) {
      d.enemy.stage++;
      _appendLog(d, tk('log.foe_wounded', { enemy: _enemyNameSafe(d), state: woundName(d.enemy.stage) }));
    }

    if (d.enemy.stage >= DEAD) {
      _finishWin(d);
    } else {
      // Foe's counter-thrust.
      const foeSingle = strikeIsSingle(d.enemy.stage, d.player.stage);
      const foe = resolveStrike(_enemyMight(d), _playerProt(d) + protBoost, { single: foeSingle, canHit: true });
      _logStrike(d, foe, /*heroAttacks=*/false);
      if (foe.hit) {
        d.player.stage++;
        _appendLog(d, tk('log.you_wounded', { state: woundName(d.player.stage) }));
      }
      if (d.player.stage >= DEAD) _finishLoss(d);
    }

    saveState();
    _renderAll();
  }

  function _spendForStrike(d, field, logKey) {
    const amount = Math.max(0, Math.min(d.player[field], d.player.honour));
    d.player[field] = 0;
    d.player.honour -= amount;
    if (amount) _appendLog(d, tk(logKey, { n: amount, honour: d.player.honour }));
    return amount;
  }

  function _setEncounterResult(d, outcome, section) {
    d.encounterResult = { outcome, section };
    if (section) _appendLog(d, tk('log.episode', { n: section }));
  }

  function _pankrationStrike(area) {
    const d = _data();
    const rules = d?.enemy.encounter?.boxing;
    if (!rules || !d.enemy.boxing || _over(d)) return;
    const heroAttacking = d.enemy.boxing.heroAttacking;
    const roll = _die();
    const strike = resolvePankrationStrike(d.enemy.boxing, rules, area, roll);
    if (!strike) return;

    d.enemy.boxing = strike.fight;
    d.roundsThisBattle++;
    const parameters = {
      attack: tk(`boxing.area.${strike.attack}`),
      block: tk(`boxing.area.${strike.block}`),
      damage: strike.damage,
      roll,
    };
    const result = strike.blocked ? 'block' : 'hit';
    const side = heroAttacking ? 'hero' : 'enemy';
    _appendLog(d, tk(`boxing.log.${side}_${result}`, parameters),
      strike.blocked ? undefined : heroAttacking ? 'success' : 'danger');

    if (strike.outcome === 'win') {
      const ending = strike.fight.enemyEndurance === 0 ? 'knockout' : 'death';
      _appendLog(d, `${SVG_TROPHY} ${tk(`boxing.log.${ending}`)}`, 'success');
      _recordOutcome(d, 'win');
    } else if (strike.outcome === 'loss') {
      _finishLoss(d);
    }
    if (strike.outcome) _setEncounterResult(d, strike.outcome, strike.section);
    saveState();
    _renderAll();
  }

  function _printedFoeThrust(d) {
    const e = d.enemy, rules = e.encounter;
    const boost = _spendForStrike(d, 'honourToProtection', 'log.spent_prot');
    const healthyReinforcements = e.companions > 0 && rules.enemyStart !== SERIOUS;
    const single = rules.enemyDice === 1 ||
      (e.stage === SERIOUS && (d.player.stage !== SERIOUS || healthyReinforcements));
    const foe = resolveStrike(_enemyMight(d), _playerProt(d) + boost, { single });
    _logStrike(d, foe, false);
    if (!foe.hit) return;
    if (d.player.absorbWound) {
      d.player.absorbWound = false;
      _appendLog(d, tk('log.absorbed_wound'));
      return;
    }
    if (d.player.stage === SERIOUS && d.player.flowerHits > 0) {
      d.player.flowerHits--;
      _appendLog(d, tk('log.flower_wound', { remaining: d.player.flowerHits }), 'danger');
      return;
    }
    d.player.stage++;
    if (rules.enduranceDamage) {
      d.player.endurance = Math.max(0, d.player.endurance - rules.enduranceDamage);
      _appendLog(d, tk('log.endurance_damage', { damage: rules.enduranceDamage, endurance: d.player.endurance }), 'danger');
      if (d.player.endurance === 0) d.player.stage = DEAD;
    }
    _appendLog(d, tk('log.you_wounded', { state: woundName(d.player.stage) }));
    if (d.player.stage === SERIOUS && rules.heroSeriousSection && !e.heroSeriousShown) {
      e.heroSeriousShown = true;
      _appendLog(d, tk('log.episode', { n: rules.heroSeriousSection }));
    }
    if (d.player.stage >= DEAD) {
      _finishLoss(d);
      _setEncounterResult(d, 'loss', rules.death);
    }
  }

  function _beginPrintedRound(d) {
    const e = d.enemy, rules = e.encounter;
    d.roundsThisBattle++;
    _appendLog(d, tk('log.round', { round: d.roundsThisBattle }));
    if (rules.decay && (_enemyMight(d) <= 0 || _enemyProtection(d) <= 0)) {
      _setEncounterResult(d, 'ended', rules.decayOutcome);
      return false;
    }
    return true;
  }

  function _checkPrintedRoundLimit(d) {
    const rules = d.enemy.encounter;
    if (!_over(d) && rules.roundLimit && d.roundsThisBattle >= rules.roundLimit) {
      _setEncounterResult(d, 'ended', rules.roundOutcome);
    }
  }

  function _canResumeAfterRescue(d) {
    const result = d.encounterResult;
    const episode = d.enemy.encounter?.resumeAfterRescue;
    return Boolean(episode && result?.outcome === 'loss' && !d.rescueUsed && result.section === episode);
  }

  function _resumeAfterRescue() {
    const d = _data();
    if (!d || !_canResumeAfterRescue(d)) return;
    d.rescueUsed = true;
    d.player.stage = HEALTHY;
    const rules = d.enemy.encounter;
    if (rules.rescueHonour !== undefined) d.player.honour = rules.rescueHonour;
    d.enemy.freeHeroStrikes += rules.rescueFreeStrikes ?? 0;
    delete d.encounterResult;
    _appendLog(d, tk('log.rescue_resume'));
    saveState();
    _renderAll();
  }

  function _runPrintedRound(d) {
    const e = d.enemy, rules = e.encounter;
    if (!_beginPrintedRound(d)) return;
    if (rules.cart) {
      _runCartRound(d, rules.cart);
      return;
    }
    if (d.roundsThisBattle === 1 && d.flowerAtStart) {
      _appendLog(d, tk('log.flower_first_strike'));
      _printedFoeThrust(d);
      _checkPrintedRoundLimit(d);
      return;
    }
    const freeStrike = e.freeHeroStrikes > 0;
    if (freeStrike) e.freeHeroStrikes--;
    const enemyFirst = rules.enemyFirst && !freeStrike;
    if (enemyFirst) _printedFoeThrust(d);
    if (_over(d)) return;
    const boost = _spendForStrike(d, 'honourToMight', 'log.spent_might');
    const healthyReinforcements = e.companions > 0 && rules.enemyStart !== SERIOUS;
    const single = rules.heroDice === 1 ||
      (d.player.stage === SERIOUS && (e.stage !== SERIOUS || healthyReinforcements));
    const hero = resolveStrike(_playerMight(d) + boost, _enemyProtection(d), {
      single, canHit: !e.needsDivine || d.player.divineWeapon,
    });
    _logStrike(d, hero, true);

    if (hero.hit) {
      let defeated;
      if (rules.crowdHits) {
        e.hits++;
        _appendLog(d, tk('log.crowd_hit', { hits: e.hits, total: rules.crowdHits, might: _enemyMight(d) }));
        defeated = e.hits >= rules.crowdHits;
      } else {
        e.stage++;
        if (e.stage === SERIOUS && rules.enemySeriousSection && !e.enemySeriousShown) {
          e.enemySeriousShown = true;
          _appendLog(d, tk('log.episode', { n: rules.enemySeriousSection }));
          if (rules.reverseSeriousHit) e.stage = WOUNDED;
        }
        _appendLog(d, tk('log.foe_wounded', { enemy: _enemyNameSafe(d), state: woundName(e.stage) }));
        if (e.stage >= (rules.enemyLimit ?? DEAD)) {
          if ((rules.group || rules.groupRange || rules.opponents) && e.companions > 0) {
            e.companions--;
            e.stage = rules.enemyStart ?? HEALTHY;
            if (rules.opponents) _loadPrintedOpponent(e, e.opponentIndex + 1);
            _appendLog(d, tk('log.next_foe', { count: e.companions + 1 }));
          } else defeated = true;
        }
      }
      if (defeated) {
        const destination = d.player.stage > HEALTHY && rules.winWhenWounded ? rules.winWhenWounded : rules.win;
        if (!rules.intermediate) _finishWin(d);
        _setEncounterResult(d, rules.intermediate ? 'ended' : 'win', destination);
        return;
      }
    }
    if (!enemyFirst && !freeStrike) {
      const strikes = rules.enemyStrikes ?? 1;
      for (let strike = 0; strike < strikes && !_over(d); strike++) _printedFoeThrust(d);
    }
    _checkPrintedRoundLimit(d);
  }

  function _runCartRound(d, rules) {
    for (const role of ['hero', 'enemy']) {
      const dice = [_die(), _die()];
      const outcome = resolveCartRoll(role, dice[0] + dice[1]);
      const who = role === 'hero' ? tk('ui.you') : _enemyNameSafe(d);
      _appendLog(d, tk('cart.roll', { who, dice: dice.join('+') }));
      if (!outcome) continue;
      const fought = outcome.startsWith('enemy') ? 'win' : 'loss';
      _appendLog(d, tk(`cart.${outcome}`), fought === 'win' ? 'success' : 'danger');
      _recordOutcome(d, fought);
      _setEncounterResult(d, fought, rules[outcome]);
      return;
    }
    if (d.roundsThisBattle >= rules.roundLimit) _setEncounterResult(d, 'ended', rules.draw);
  }

  function _retreat() {
    const d = _data();
    const rules = d?.enemy.encounter;
    if (!rules?.retreat || _over(d) || d.retreatTried || d.player.stage >= SERIOUS) return;
    d.retreatTried = true;
    d.player.honour = Math.max(0, d.player.honour - 1);
    if (rules.retreatNoExit) {
      if (rules.retreatWound) {
        d.player.stage++;
        _appendLog(d, tk('log.you_wounded', { state: woundName(d.player.stage) }), 'danger');
        _setEncounterResult(d, 'ended', rules.retreat);
        saveState();
        _renderAll();
        return;
      }
      _appendLog(d, tk('log.episode', { n: rules.retreat }));
      _appendLog(d, tk('log.retreat_no_exit'));
      saveState();
      _renderAll();
      return;
    }
    const roll = _die();
    const success = roll <= (rules.retreatMax ?? 4);
    _appendLog(d, tk(success ? 'log.retreat_ok' : 'log.retreat_failed', { roll }));
    if (success) _setEncounterResult(d, 'ended', rules.retreat);
    else if (_beginPrintedRound(d)) {
      _printedFoeThrust(d);
      _checkPrintedRoundLimit(d);
    }
    saveState();
    _renderAll();
  }

  function _surrender() {
    const d = _data();
    const rules = d?.enemy.encounter;
    if (!rules?.surrender || _over(d) || d.surrenderTried || d.player.stage !== SERIOUS) return;
    _appendLog(d, tk('log.surrender'));
    if (rules.surrenderRefused && !rules.surrenderContinuation) {
      d.surrenderTried = true;
      _appendLog(d, tk('log.episode', { n: rules.surrender }));
      _appendLog(d, tk('log.surrender_refused'));
    } else {
      if (rules.surrenderContinuation) _appendLog(d, tk('log.surrender_refused'));
      _setEncounterResult(d, 'ended', rules.surrender);
    }
    saveState();
    _renderAll();
  }

  function _logStrike(d, r, heroAttacks) {
    const who = heroAttacks ? tk('ui.you') : _enemyNameSafe(d);
    const target = heroAttacks ? _enemyNameSafe(d) : tk('ui.you');
    if (r.auto === 'nodivine') {
      _appendLog(d, tk('log.nodivine', { enemy: _enemyNameSafe(d) }));
      return;
    }
    const dieKind = r.single ? tk('log.one_die') : tk('log.two_dice');
    const tone = r.hit ? (heroAttacks ? 'success' : 'danger') : undefined;
    if (r.auto === 'hit')  { _appendLog(d, tk('log.auto_hit',  { who, target, dice: _diceStr(r) }), tone); return; }
    if (r.auto === 'miss') { _appendLog(d, tk('log.auto_miss', { who, target, dice: _diceStr(r) })); return; }
    const key = r.hit ? 'log.strike_hit' : 'log.strike_miss';
    _appendLog(d, tk(key, { who, target, dice: _diceStr(r), total: r.total, kind: dieKind }), tone);
  }

  function _finishWin(d) {
    _appendLog(d, `${SVG_TROPHY} ${tk('log.victory', { enemy: _enemyNameSafe(d) })}`, 'success');
    const reward = Math.max(0, d.player.honourReward | 0);
    const printedRules = printedFamily && d.printedCombatRules === 1;
    const carryWounds = printedRules && ((supportsWoundCarry && d.carryWounds === true)
      || d.enemy.encounter?.continues === true);
    if (d.enemy.encounter?.restoreHonourOnWin) d.player.honour = d.player.honourInitial;
    else if (reward && (!printedRules || d.player.honour > 0)) {
      d.player.honour += reward;
      _appendLog(d, tk('log.honour_reward', { n: reward, honour: d.player.honour }));
    }
    // Survivors reset their Wound Record to Healthy at the end of a combat.
    _appendLog(d, tk(carryWounds ? 'log.wound_carry' : 'log.wound_reset'));
    _recordOutcome(d, 'win');
    if (printedRules && !carryWounds) d.player.stage = HEALTHY;
  }

  function _finishLoss(d) {
    _appendLog(d, `${SVG_SKULL} ${tk('log.defeat')}`, 'danger');
    _recordOutcome(d, 'loss');
  }

  function _resetBattle() {
    const d = _data();
    if (!d) return;
    if (printedFamily) d.printedCombatRules = 1;
    if (supportsWoundCarry) d.carryWounds = d.nextCarryWounds === true;
    d.player.stage = d.enemy.encounter ? (d.heroStageAtStart ?? HEALTHY) : HEALTHY;
    d.player.honour = d.player.honourInitial;
    d.player.honourToMight = 0;
    d.player.honourToProtection = 0;
    if (d.enemy.encounter) d.player.absorbWound = d.absorbWoundAtStart === true;
    if (supportsHealingFlower) d.player.flowerHits = d.flowerAtStart ? 2 : 0;
    _resetOpponent(d);
    d.roundsThisBattle = 0;
    if (d.log.length) _appendLog(d, tk('log.reset_sep'));
    _appendLog(d, tk(d.enemy.boxing ? 'boxing.log.reset' : 'log.reset'));
    saveState();
    _renderAll();
  }

  function _resetOpponent(d) {
    const e = d.enemy, rules = e.encounter;
    e.stage = e.stageAtStart ?? rules?.enemyStart ?? HEALTHY;
    if (rules?.boxing) {
      d.heroEnduranceAtStart ??= 30;
      e.boxing = {
        heroEndurance: d.heroEnduranceAtStart,
        enemyEndurance: rules.boxing.enemyEndurance,
        heroAttacking: true,
      };
    } else {
      delete e.boxing;
    }
    if (!rules) return;
    delete d.encounterResult;
    if (rules.enduranceDamage) {
      d.heroEnduranceAtStart ??= 30;
      d.player.endurance = d.heroEnduranceAtStart;
    }
    d.retreatTried = false;
    delete d.rescueUsed;
    d.surrenderTried = false;
    e.hits = 0;
    e.freeHeroStrikes = rules.freeHeroStrikes ?? 0;
    e.heroSeriousShown = false;
    e.enemySeriousShown = false;
    e.companions = rules.groupRange ? e.startingGroup - 1 : rules.opponents ? rules.opponents.length - 1 :
      rules.group ? (e.companionsAtStart ?? rules.group - 1) : (rules.mightFromCompanions ?? 0);
    if (rules.opponents) _loadPrintedOpponent(e, 0);
  }

  function _loadPrintedOpponent(enemy, index) {
    const member = enemy.encounter.opponents[index];
    enemy.opponentIndex = index;
    enemy.might = member.might;
    enemy.protection = member.protection;
  }

  // ── Render ───────────────────────────────────────────────────────────────

  function _setVal(id, v) { const el = document.getElementById(id); if (el) el.value = v; }

  function _renderStatus() {
    const d = _data();
    const el = document.getElementById(`${ID}-status`);
    if (!d || !el) return;
    const rules = d.enemy.encounter;
    const result = d.encounterResult;
    if (result?.outcome === 'win') el.innerHTML = `${SVG_TROPHY} ${tk(result.section ? 'status.episode' : 'status.victory', { n: result.section })}`;
    else if (result?.outcome === 'loss') el.innerHTML = `${SVG_SKULL} ${tk(result.section ? 'status.episode' : 'status.defeat', { n: result.section })}`;
    else if (result) el.textContent = tk('status.episode', { n: result.section });
    else if (rules?.cart) el.textContent = tk('cart.ready');
    else if (d.enemy.boxing) el.textContent = tk(d.enemy.boxing.heroAttacking ? 'boxing.attack' : 'boxing.defend');
    else if (d.enemy.pankration)   el.innerHTML = tk('status.pankration');
    else if (!d.enemy.hasStats)    el.innerHTML = tk('status.pick');
    else if (d.player.stage >= DEAD) el.innerHTML = `${SVG_SKULL} ${tk('status.defeat')}`;
    else if (d.enemy.stage >= DEAD)  el.innerHTML = `${SVG_TROPHY} ${tk('status.victory')}`;
    else el.innerHTML = tk('status.fighting', {
      you: woundName(d.player.stage), enemy: _enemyNameSafe(d), estate: woundName(d.enemy.stage),
    });
    const strikeBtn = document.getElementById(`${ID}-strike`);
    if (strikeBtn) {
      strikeBtn.hidden = Boolean(d.enemy.boxing);
      strikeBtn.disabled = !_ready(d) || _over(d);
    }
    const resume = document.getElementById(`${ID}-rescue-resume`);
    if (resume) resume.hidden = !_canResumeAfterRescue(d);
    const retreat = document.getElementById(`${ID}-retreat`);
    const surrender = document.getElementById(`${ID}-surrender`);
    if (retreat) {
      retreat.hidden = !rules?.retreat;
      retreat.disabled = _over(d) || d.retreatTried || d.player.stage >= SERIOUS;
    }
    if (surrender) {
      surrender.hidden = !rules?.surrender;
      surrender.disabled = _over(d) || d.surrenderTried || d.player.stage !== SERIOUS;
    }
  }

  function _renderPankration(d) {
    if (!supportsPankration) return;
    const fight = d.enemy.boxing;
    const usesEndurance = Boolean(d.enemy.encounter?.enduranceDamage);
    document.getElementById(`${ID}-boxing-controls`).hidden = !fight;
    document.getElementById(`${ID}-ordinary-hero`).hidden = Boolean(fight);
    document.getElementById(`${ID}-ordinary-opponent`).hidden = Boolean(fight);
    document.getElementById(`${ID}-endurance-row`).hidden = !usesEndurance;
    const pick = document.getElementById(`${ID}-enemy-pick`);
    pick.disabled = Boolean(fight && d.roundsThisBattle && !_over(d));
    if (usesEndurance) _renderEndurance(`${ID}-endurance`, d.player.endurance, d);
    if (!fight) return;

    _renderEndurance(`${ID}-boxing-endurance`, fight.heroEndurance, d);
    document.getElementById(`${ID}-boxing-opponent`).textContent =
      tk('boxing.endurance_summary', { endurance: fight.enemyEndurance });
    for (const area of PANKRATION_AREAS) {
      const button = document.getElementById(`${ID}-boxing-${area}`);
      button.disabled = _over(d) || fight.heroEndurance <= 0;
      button.setAttribute('aria-label', tk(fight.heroAttacking ? 'boxing.target' : 'boxing.block',
        { area: tk(`boxing.area.${area}`) }));
    }
  }

  function _renderEndurance(id, value, d) {
    const input = document.getElementById(id);
    const locked = Boolean(d.roundsThisBattle || _over(d));
    input.value = value;
    input.disabled = locked;
    for (const step of document.querySelectorAll(`[data-id="${id}"]`)) step.disabled = locked;
  }

  function _renderInputs() {
    const d = _data();
    if (!d) return;
    const p = d.player, e = d.enemy;
    _setVal(`${ID}-p-might`, p.naturalMight);
    _setVal(`${ID}-p-weapon`, e.encounter?.weaponMight ?? p.weaponMight);
    _setVal(`${ID}-p-prot`, p.naturalProtection);
    _setVal(`${ID}-p-armour`, e.encounter?.armourProtection ?? p.armourProtection);
    _setVal(`${ID}-p-honour`, p.honour);
    _setVal(`${ID}-p-h2m`, p.honourToMight);
    _setVal(`${ID}-p-h2p`, p.honourToProtection);
    _setVal(`${ID}-p-reward`, p.honourReward);
    const dw = document.getElementById(`${ID}-p-divine`);
    if (dw) dw.checked = !!p.divineWeapon;
    const carry = document.getElementById(`${ID}-carry-wounds`);
    if (carry) carry.checked = d.nextCarryWounds === true;

    _setVal(`${ID}-e-might`, e.might);
    _setVal(`${ID}-e-prot`, e.protection);
    _setVal(`${ID}-e-companions`, e.companions);
    const nd = document.getElementById(`${ID}-e-divine`);
    if (nd) nd.checked = !!e.needsDivine;
    const pick = document.getElementById(`${ID}-enemy-pick`);
    if (pick && document.activeElement !== pick) pick.value = e.name;

    const pTot = document.getElementById(`${ID}-p-might-total`);
    if (pTot) pTot.textContent = tk('ui.effective', { might: _playerMight(d), prot: _playerProt(d) });
    const pState = document.getElementById(`${ID}-p-state`);
    if (pState) pState.textContent = woundName(p.stage);
    const eState = document.getElementById(`${ID}-e-state`);
    if (eState) eState.textContent = e.encounter?.crowdHits
      ? tk('ui.crowd_hits', { hits: e.hits, total: e.encounter.crowdHits })
      : woundName(e.stage);
    const eTot = document.getElementById(`${ID}-e-might-total`);
    if (eTot) eTot.textContent = tk('ui.effective_foe', { might: _enemyMight(d), prot: _enemyProtection(d) });
    if (printedEncounters) {
      const start = document.getElementById(`${ID}-p-start-stage`);
      if (start) {
        start.value = Math.min(p.stage, SERIOUS);
        start.disabled = d.roundsThisBattle > 0 || _over(d);
      }
      const blessing = document.getElementById(`${ID}-asclepius`);
      if (blessing) {
        blessing.checked = Boolean(p.absorbWound);
        blessing.disabled = !e.encounter || d.roundsThisBattle > 0 || _over(d);
      }
      const flower = document.getElementById(`${ID}-healing-flower`);
      if (flower) {
        flower.checked = Boolean(d.flowerAtStart);
        flower.disabled = !e.encounter || Boolean(e.encounter.cart) || d.roundsThisBattle > 0 || _over(d);
      }
      const locks = {
        'e-might': Boolean(e.encounter),
        'e-prot': Boolean(e.encounter),
        'e-companions': Boolean(e.encounter),
        'e-divine': Boolean(e.encounter),
        'p-weapon': e.encounter?.weaponMight !== undefined,
        'p-armour': e.encounter?.armourProtection !== undefined,
      };
      const group = document.getElementById(`${ID}-e-group`);
      if (group) {
        const range = e.encounter?.groupRange;
        group.closest('.inv-edit-row').hidden = !range;
        group.disabled = !range || Boolean(d.roundsThisBattle || _over(d));
        if (range) {
          [group.min, group.max] = range;
          group.value = e.startingGroup;
        }
        for (const control of document.querySelectorAll(`[data-id="${group.id}"]`)) control.disabled = group.disabled;
      }
      for (const [field, disabled] of Object.entries(locks)) {
        const id = `${ID}-${field}`;
        const input = document.getElementById(id);
        if (input) input.disabled = disabled;
        for (const control of document.querySelectorAll(`[data-id="${id}"]`)) control.disabled = disabled;
      }
    }
    const notes = document.getElementById(`${ID}-encounter-notes`);
    if (notes) {
      const rules = e.encounter;
      notes.textContent = [rules?.note, rules?.weaponNote,
        rules?.divineEquipmentBonus && tk('ui.divine_bonus')].filter(Boolean).join(' ');
      notes.hidden = !notes.textContent;
    }
    const specialRound = Boolean(e.encounter?.cart);
    const ordinaryHero = document.getElementById(`${ID}-ordinary-hero`);
    const ordinaryOpponent = document.getElementById(`${ID}-ordinary-opponent`);
    if (!supportsPankration) {
      if (ordinaryHero) ordinaryHero.hidden = specialRound;
      if (ordinaryOpponent) ordinaryOpponent.hidden = specialRound;
    }

    _renderPankration(d);
    _renderStatus();
  }

  function _renderLog() {
    const d = _data();
    const el = document.getElementById(`${ID}-log`);
    if (!el || !d) return;
    el.innerHTML = d.log.slice().reverse().join('<br>');
  }

  function _renderHistory() {
    const d = _data();
    const sumEl = document.getElementById(`${ID}-history-summary`);
    const listEl = document.getElementById(`${ID}-history-list`);
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = tk('history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${tk('history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? tk('history.won') : tk('history.lost');
      const date = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${date}</span>
      </div>`;
    }).join('');
  }

  function _renderAll() { _renderInputs(); _renderLog(); _renderHistory(); }

  function render() {
    const overlay = document.getElementById(`${ID}-overlay`);
    if (!overlay || !overlay.classList.contains('active')) return;
    if (!_data()) { _close(); return; }
    _renderAll();
  }

  function _open() {
    if (!_data()) { showAlert(t('battlesim.no_active_playthrough')); return; }
    _renderAll();
    document.getElementById(`${ID}-overlay`).classList.add('active');
  }
  function _close() { document.getElementById(`${ID}-overlay`)?.classList.remove('active'); }

  function setVisible(visible) {
    const btn = document.getElementById(`${ID}-btn`);
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) _close();
  }

  // ── Enemy autocomplete (book_enemies) ──────────────────────────────────────

  let _enemyList = null;
  async function _loadEnemyList() {
    if (_enemyList) return _enemyList;
    try {
      const res = await apiFetch(`/api/books/${currentBookId}/enemies`);
      _enemyList = res.ok ? await res.json() : [];
      if (printedEncounters) _enemyList = _enemyList.filter(enemy => !enemy.stats?.supersededPreset);
    } catch (_) { _enemyList = []; }
    return _enemyList;
  }

  function _applyEnemy(d, enemy) {
    const combat = enemy.stats?.combat;
    const followsPreviousFight = d.encounterResult?.outcome === 'ended' &&
      d.encounterResult.section === enemy.stats?.section;
    const preserveOpponent = followsPreviousFight && combat?.preserveOpponentWounds;
    d.enemy.stageAtStart = preserveOpponent ? d.enemy.stage : undefined;
    d.enemy.companionsAtStart = preserveOpponent ? d.enemy.companions : undefined;
    const carryPreviousWounds = (supportsWoundCarry && d.printedCombatRules === 1 && d.carryWounds === true)
      || (printedEncounters && (
        (d.encounterResult?.outcome !== 'loss' && d.encounterResult?.section
          && d.encounterResult.section === enemy.stats?.section)
        || enemy.stats?.combat?.keepStartingWounds === true));
    if (printedFamily) d.printedCombatRules = 1;
    if (supportsWoundCarry) d.carryWounds = d.nextCarryWounds === true;
    const attack = enemy.attack, defense = enemy.defense;
    d.enemy.name = enemy.name;
    d.enemy.pankration = Boolean(enemy.stats?.combat?.boxing) ||
      /pankration/i.test(enemy.name) || attack == null || defense == null;
    if (d.enemy.pankration) {
      d.enemy.hasStats = false;
      d.enemy.might = 0;
      d.enemy.protection = 0;
    } else {
      d.enemy.might = (attack || 0) + (enemy.pb || 0);  // pb = foe's weapon Might bonus
      d.enemy.protection = (defense || 0) + (enemy.stats?.combat?.enemyArmourProtection ?? 0);
      d.enemy.hasStats = true;
    }
    d.enemy.needsDivine = requiresDivineNameRules.some(rule => rule.test(enemy.name));
    if (!carryPreviousWounds) d.player.stage = HEALTHY;
    if (printedEncounters) {
      if (combat) {
        d.enemy.encounter = combat;
        d.enemy.startingGroup = d.enemy.encounter.groupRange?.[0];
        d.player.stage = d.heroStageAtStart = d.enemy.encounter.heroStart ?? d.player.stage;
        d.absorbWoundAtStart = false;
        d.player.absorbWound = false;
      } else {
        delete d.enemy.encounter;
        delete d.encounterResult;
      }
      if (supportsHealingFlower) {
        d.flowerAtStart = false;
        d.player.flowerHits = 0;
      }
      d.player.honourInitial = d.player.honour;
    }
    d.enemy.companions = 0;
    _resetOpponent(d);
    d.roundsThisBattle = 0;
  }

  function _setupEnemyAutocomplete() {
    const input = document.getElementById(`${ID}-enemy-pick`);
    const dropdown = document.getElementById(`${ID}-enemy-pick-dropdown`);
    let matches = [];
    let activeIdx = -1;

    function closeDropdown() {
      dropdown.classList.remove('open');
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
    }
    function renderList(q) {
      const list = _enemyList || [];
      const ql = q.trim().toLowerCase();
      matches = ql ? list.filter(e => e.name.toLowerCase().includes(ql)) : list.slice();
      if (printedEncounters) matches.unshift({ name: tk('ui.custom'), attack: 0, defense: 0 });
      if (!matches.length) { closeDropdown(); return; }
      dropdown.innerHTML = matches.map((e, i) => {
        const might = e.attack == null ? '?' : (e.attack + (e.pb || 0));
        const prot = e.defense == null ? '?' : e.defense + (e.stats?.combat?.enemyArmourProtection ?? 0);
        const stats = e.stats?.combat?.cart ? '' : `<span class="ac-sub">M:${might} P:${prot}</span>`;
        return `<li role="option" id="${ID}-enemy-pick-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}${stats}</li>`;
      }).join('');
      activeIdx = -1;
      dropdown.classList.add('open');
      input.setAttribute('aria-expanded', 'true');
      input.removeAttribute('aria-activedescendant');
    }
    function select(enemy) {
      const d = _data();
      if (!d || !enemy) return;
      input.value = enemy.name;
      _applyEnemy(d, enemy);
      closeDropdown();
      saveState();
      _renderAll();
    }
    dropdown.addEventListener('mousedown', e => {
      const li = e.target.closest('li');
      if (!li) return;
      select(matches[+li.dataset.idx]);
      e.preventDefault();
    });
    input.addEventListener('focus', async () => { input.removeAttribute('readonly'); await _loadEnemyList(); renderList(input.value); });
    input.addEventListener('input', async () => { await _loadEnemyList(); renderList(input.value); });
    input.addEventListener('blur', () => setTimeout(closeDropdown, 150));
    input.addEventListener('keydown', e => {
      const items = dropdown.querySelectorAll('li');
      if (!items.length) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(activeIdx + 1, items.length - 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = Math.max(activeIdx - 1, 0); }
      else if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); select(matches[activeIdx]); return; }
      else if (e.key === 'Escape') { closeDropdown(); return; }
      else return;
      items.forEach((li, i) => { li.classList.toggle('ac-active', i === activeIdx); li.setAttribute('aria-selected', String(i === activeIdx)); });
      if (activeIdx >= 0) input.setAttribute('aria-activedescendant', items[activeIdx].id);
      else input.removeAttribute('aria-activedescendant');
      items[activeIdx]?.scrollIntoView({ block: 'nearest' });
    });
  }

  // ── Init ───────────────────────────────────────────────────────────────────

  function _numField(label, id) {
    return `
      <div class="inv-edit-row">
        <span class="inv-edit-label bsim-stat-label">${label}</span>
        <div class="inv-qty-wrap">
          <button class="inv-qty-btn" data-id="${id}" data-delta="-1">−</button>
          <input id="${id}" class="inv-edit-input inv-qty-input" type="text" inputmode="numeric">
          <button class="inv-qty-btn" data-id="${id}" data-delta="1">+</button>
        </div>
      </div>`;
  }
  function _checkField(label, id) {
    return `
      <div class="inv-edit-row">
        <span class="inv-edit-label bsim-stat-label">${label}</span>
        <input id="${id}" class="bsim-check" type="checkbox">
      </div>`;
  }

  function init() {
    const overlay = document.createElement('div');
    overlay.id = `${ID}-overlay`;
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${t('battlesim.title')}</span>
          <button id="${ID}-close" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side" id="${ID}-ordinary-hero">
              <div class="bsim-side-title">${tk('ui.you')}</div>
              ${_numField(tk('ui.natural_might'), `${ID}-p-might`)}
              ${_numField(tk('ui.weapon_might'), `${ID}-p-weapon`)}
              ${_numField(tk('ui.natural_prot'), `${ID}-p-prot`)}
              ${_numField(tk('ui.armour'), `${ID}-p-armour`)}
              ${_checkField(tk('ui.divine_weapon'), `${ID}-p-divine`)}
              <div class="bsim-ae-display" id="${ID}-p-might-total"></div>
              <div class="inv-edit-row"><span class="inv-edit-label bsim-stat-label">${tk('ui.wound')}</span><span id="${ID}-p-state" class="bsim-ae-display"></span></div>
              ${printedEncounters ? `
                <div class="inv-edit-row">
                  <label for="${ID}-p-start-stage" class="inv-edit-label bsim-stat-label">${tk('ui.starting_wound')}</label>
                  <select id="${ID}-p-start-stage" class="inv-edit-input">
                    ${[HEALTHY, WOUNDED, SERIOUS].map(stage => `<option value="${stage}">${woundName(stage)}</option>`).join('')}
                  </select>
                </div>
                ${supportsWoundBlessing ? _checkField(tk('ui.asclepius'), `${ID}-asclepius`) : ''}` : ''}
              ${supportsHealingFlower ? _checkField(tk('ui.healing_flower'), `${ID}-healing-flower`) : ''}
              ${_numField(tk('ui.honour'), `${ID}-p-honour`)}
              ${_numField(tk('ui.honour_to_might'), `${ID}-p-h2m`)}
              ${_numField(tk('ui.honour_to_prot'), `${ID}-p-h2p`)}
              ${_numField(tk('ui.honour_reward'), `${ID}-p-reward`)}
              ${supportsPankration ? `<div id="${ID}-endurance-row" hidden>
                ${_numField(tk('boxing.endurance'), `${ID}-endurance`)}
              </div>` : ''}
              ${supportsWoundCarry ? _checkField(tk('ui.carry_wounds'), `${ID}-carry-wounds`) : ''}
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${tk('ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${tk('ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${ID}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${ID}-enemy-pick-dropdown">
                  <ul id="${ID}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              <div id="${ID}-ordinary-opponent">
              ${_numField(tk('ui.might'), `${ID}-e-might`)}
              ${_numField(tk('ui.protection'), `${ID}-e-prot`)}
              ${_numField(tk('ui.companions'), `${ID}-e-companions`)}
              ${_checkField(tk('ui.needs_divine'), `${ID}-e-divine`)}
              ${supportsVariableGroups ? _numField(tk('ui.group_count'), `${ID}-e-group`) : ''}
              <div class="bsim-ae-display" id="${ID}-e-might-total"></div>
              <div class="inv-edit-row"><span class="inv-edit-label bsim-stat-label">${tk('ui.wound')}</span><span id="${ID}-e-state" class="bsim-ae-display"></span></div>
              </div>
              ${printedEncounters ? `<p id="${ID}-encounter-notes" class="bsim-ae-display" hidden></p>` : ''}
            </div>
            ${supportsPankration ? `
              <div class="bsim-side" id="${ID}-boxing-controls" hidden>
                <div class="bsim-side-title">${tk('boxing.title')}</div>
                ${_numField(tk('boxing.endurance'), `${ID}-boxing-endurance`)}
                <div id="${ID}-boxing-opponent" class="bsim-ae-display"></div>
                <div class="inv-modal-ftr">
                  ${PANKRATION_AREAS.map(area => `<button id="${ID}-boxing-${area}" class="inv-add-btn">${tk(`boxing.area.${area}`)}</button>`).join('')}
                </div>
              </div>` : ''}
            <div id="${ID}-status" class="bsim-status"></div>
            <div class="inv-modal-ftr">
              <button id="${ID}-strike" class="inv-add-btn bsim-action-primary">${tk('btn.strike')}</button>
              ${printedEncounters ? `
                ${supportsCombatRescue ? `<button id="${ID}-rescue-resume" class="inv-add-btn" hidden>${tk('btn.rescue_resume')}</button>` : ''}
                <button id="${ID}-retreat" class="inv-add-btn" hidden>${tk('btn.retreat')}</button>
                <button id="${ID}-surrender" class="inv-add-btn" hidden>${tk('btn.surrender')}</button>` : ''}
              <button id="${ID}-reset" class="inv-add-btn">${tk('btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history" open>
              <summary id="${ID}-history-summary">${tk('history.summary', { n: 0 })}</summary>
              <div id="${ID}-history-list" class="bsim-history-list"></div>
            </details>
            <div id="${ID}-log" class="bsim-log"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const btn = document.createElement('button');
    btn.id = `${ID}-btn`;
    btn.innerHTML = shortcutLabel(t('battlesim.title'));
    btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn);

    btn.addEventListener('click', _open);
    document.getElementById(`${ID}-close`).addEventListener('click', _close);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) _close(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== `${ID}-overlay`),
      open:  _open,
      close: _close,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) _close();
    });

    document.getElementById(`${ID}-strike`).addEventListener('click', _runRound);
    if (supportsPankration) {
      for (const area of PANKRATION_AREAS) {
        document.getElementById(`${ID}-boxing-${area}`).addEventListener('click', () => _pankrationStrike(area));
      }
    }
    document.getElementById(`${ID}-rescue-resume`)?.addEventListener('click', _resumeAfterRescue);
    document.getElementById(`${ID}-retreat`)?.addEventListener('click', _retreat);
    document.getElementById(`${ID}-surrender`)?.addEventListener('click', _surrender);
    document.getElementById(`${ID}-p-start-stage`)?.addEventListener('change', event => {
      const d = _data();
      const stage = Number(event.target.value);
      if (!d || d.roundsThisBattle || _over(d) || ![HEALTHY, WOUNDED, SERIOUS].includes(stage)) return;
      d.player.stage = d.heroStageAtStart = stage;
      saveState();
      _renderInputs();
    });
    document.getElementById(`${ID}-asclepius`)?.addEventListener('change', event => {
      const d = _data();
      if (!d?.enemy.encounter || d.roundsThisBattle || _over(d)) return;
      d.player.absorbWound = d.absorbWoundAtStart = event.target.checked;
      saveState();
    });
    document.getElementById(`${ID}-healing-flower`)?.addEventListener('change', event => {
      const d = _data();
      if (!d?.enemy.encounter || d.enemy.encounter.cart || d.roundsThisBattle || _over(d)) return;
      d.flowerAtStart = event.target.checked;
      d.player.flowerHits = d.flowerAtStart ? 2 : 0;
      saveState();
    });
    document.getElementById(`${ID}-reset`).addEventListener('click', _resetBattle);
    document.getElementById(`${ID}-carry-wounds`)?.addEventListener('change', e => {
      const d = _data(); if (!d) return;
      d.nextCarryWounds = e.target.checked;
      saveState();
    });

    document.getElementById(`${ID}-p-divine`).addEventListener('change', e => {
      const d = _data(); if (!d) return;
      d.player.divineWeapon = e.target.checked; saveState(); _renderInputs();
    });
    document.getElementById(`${ID}-e-divine`).addEventListener('change', e => {
      const d = _data(); if (!d) return;
      d.enemy.needsDivine = e.target.checked; saveState(); _renderInputs();
    });

    const FIELD_MAP = {
      [`${ID}-p-might`]:      ['player', 'naturalMight'],
      [`${ID}-p-weapon`]:     ['player', 'weaponMight'],
      [`${ID}-p-prot`]:       ['player', 'naturalProtection'],
      [`${ID}-p-armour`]:     ['player', 'armourProtection'],
      [`${ID}-p-honour`]:     ['player', 'honour'],
      [`${ID}-p-h2m`]:        ['player', 'honourToMight'],
      [`${ID}-p-h2p`]:        ['player', 'honourToProtection'],
      [`${ID}-p-reward`]:     ['player', 'honourReward'],
      [`${ID}-e-might`]:      ['enemy', 'might'],
      [`${ID}-e-prot`]:       ['enemy', 'protection'],
      [`${ID}-e-companions`]: ['enemy', 'companions'],
      [`${ID}-e-group`]:      ['enemy', 'startingGroup'],
      [`${ID}-boxing-endurance`]: ['enemy', 'heroEndurance'],
      [`${ID}-endurance`]: ['player', 'endurance'],
    };
    function _applyField(id, val) {
      const d = _data();
      if (!d) return;
      const map = FIELD_MAP[id];
      if (!map) return;
      if (document.getElementById(id)?.disabled) return;
      val = Math.max(0, val);
      if (id === `${ID}-boxing-endurance`) {
        if (!d.enemy.boxing || d.roundsThisBattle) return;
        d.enemy.boxing.heroEndurance = d.heroEnduranceAtStart = val;
        saveState();
        _renderInputs();
        return;
      }
      if (id === `${ID}-endurance`) {
        if (!d.enemy.encounter?.enduranceDamage || d.roundsThisBattle) return;
        d.heroEnduranceAtStart = val;
      }
      if (id === `${ID}-e-group`) {
        const range = d.enemy.encounter?.groupRange;
        if (!range || d.roundsThisBattle || _over(d)) return;
        d.enemy.startingGroup = Math.max(range[0], Math.min(range[1], val));
        _resetOpponent(d);
        saveState();
        _renderInputs();
        return;
      }
      if (map[0] === 'enemy' && (id === `${ID}-e-might` || id === `${ID}-e-prot`)) d.enemy.hasStats = true;
      d[map[0]][map[1]] = val;
      saveState();
      _renderInputs();
    }
    overlay.querySelectorAll('.inv-qty-input[id^="' + ID + '-"]').forEach(input => {
      if (!FIELD_MAP[input.id]) return;
      input.addEventListener('input', () => {
        const raw = String(input.value).replace(/[^0-9]/g, '');
        if (raw !== input.value) input.value = raw;
        _applyField(input.id, Number(raw) || 0);
      });
    });
    overlay.querySelectorAll('.inv-qty-btn[data-id^="' + ID + '-"]').forEach(btnEl => {
      btnEl.addEventListener('click', () => {
        const input = document.getElementById(btnEl.dataset.id);
        if (!input || !FIELD_MAP[btnEl.dataset.id]) return;
        const next = Math.max(0, (Number(input.value) || 0) + Number(btnEl.dataset.delta));
        _applyField(btnEl.dataset.id, next);
      });
    });

    _setupEnemyAutocomplete();
  }

  return { init, render, setVisible };
}
