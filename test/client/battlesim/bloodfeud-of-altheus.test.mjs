import { readRosterDocument } from '../../helpers/roster-db.cjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from './simulator-source.mjs';
import vm from 'node:vm';

function fixture(bookId = 400, saved, nameRules, { printedEncounters = false, dice = [] } = {}) {
  const requiresDivineNameRules = nameRules || readRosterDocument(bookId).enemies
    .filter(row => row.stats?.dataset === 'DIVINE_WEAPON_NAME_RULES')
    .map(row => new RegExp(row.stats.entry.namePattern, row.stats.entry.flags));
  const key = `sim${bookId}`;
  const pt = saved ? { [key]: structuredClone(saved) } : {};
  const source = readFileSync(new URL('../../../public/js/battlesim/engines/cretan.js', import.meta.url), 'utf8')
    .replace(/^import .*;\n/gm, '').replace(/^export /gm, '')
    .replace('return { init, render, setVisible };', `_renderAll = () => {}; return { data: _data,
      win: _finishWin, reset: _resetBattle, select: _applyEnemy, round: _runRound, retreat: _retreat,
      surrender: _surrender, resume: _resumeAfterRescue, might: _enemyMight, protection: _enemyProtection };`);
  const MathWithDice = Object.create(Math);
  MathWithDice.random = () => {
    const roll = dice.shift();
    assert.ok(roll >= 1 && roll <= 6, 'The encounter rolled more dice than expected');
    return (roll - 0.5) / 6;
  };
  const context = vm.createContext({ Math: MathWithDice, requiresDivineNameRules, printedEncounters, currentPlaythrough: () => pt,
    saveState() {}, t: k => k, escapeHtml: s => s });
  vm.runInContext(source, context);
  const sim = vm.runInContext(`createCretanSim({bookId:${bookId},idPrefix:'${key}',stateKey:'${key}',i18nPrefix:'${key}',defaultHonour:7,requiresDivineNameRules,printedEncounters})`, context);
  return { sim, data: sim.data() };
}

function encounter(combat, dice, { name = 'Противник', attack = 5, defense = 12 } = {}) {
  const { sim, data } = fixture(4271, undefined, [], { printedEncounters: true, dice });
  sim.select(data, { name, attack, defense, stats: { section: 100, combat } });
  return { sim, data };
}

test('printed groups reduce the Might bonus and the next foe starts uninjured', () => {
  const dice = [6, 6, 1, 1, 6, 6, 6, 6, 6, 6, 1, 1, 6, 6];
  const { sim, data } = encounter({ group: 2, enemyLimit: 2, win: 119 }, dice);
  assert.equal(sim.might(data), 6);
  sim.round();
  assert.equal(data.enemy.stage, 1);
  sim.round();
  assert.equal(data.enemy.stage, 0);
  assert.equal(sim.might(data), 5);
  assert.equal(data.player.stage, 1, 'the fresh foe immediately counterattacks');
  sim.round();
  sim.round();
  assert.equal(data.enemy.stage, 2);
  assert.equal(data.encounterResult.section, 119);
  assert.equal(data.history.length, 1);
  sim.round();
  assert.equal(dice.length, 0);
  assert.equal(data.history.length, 1);
  sim.reset();
  assert.equal(sim.might(data), 6);
  assert.equal(data.encounterResult, undefined);
  assert.equal(data.history.length, 1);
});

test('Minos Endurance damage applies only when hit and is restored by reset', () => {
  const { sim, data } = encounter({ enduranceDamage: 4, roundLimit: 5, roundOutcome: 167 },
    [1, 1, 6, 6, 1, 1, 1, 1]);
  sim.round();
  assert.equal(data.player.endurance, 26);
  sim.round();
  assert.equal(data.player.endurance, 26);
  sim.reset();
  assert.equal(data.player.endurance, 30);
});

test('a confirmed rescue heals Altheus while preserving the current opponent and its wounds', () => {
  const { sim, data } = encounter({ death: 104, resumeAfterRescue: 104, enemyLimit: 3 },
    [6, 6, 6, 6], { attack: 10, defense: 5 });
  data.player.stage = 2;
  data.enemy.stage = 1;
  sim.round();
  assert.equal(data.encounterResult.section, 104);
  assert.equal(data.enemy.stage, 2);
  sim.resume();
  assert.equal(data.encounterResult, undefined);
  assert.equal(data.player.stage, 0);
  assert.equal(data.enemy.stage, 2);
  assert.equal(data.history.length, 1);
});

test('printed groups may rotate between different opponents and restore the first on reset', () => {
  const { sim, data } = encounter({
    opponents: [
      { name: 'Guard', might: 5, protection: 10 },
      { name: 'Captain', might: 7, protection: 12 },
    ],
    enemyLimit: 2,
    win: 243,
  }, [6, 6, 1, 1, 6, 6, 1, 1]);
  assert.equal(sim.might(data), 6);
  sim.round();
  sim.round();
  assert.equal(sim.might(data), 7);
  assert.equal(sim.protection(data), 12);
  assert.equal(data.enemy.stage, 0);
  sim.reset();
  assert.equal(sim.might(data), 6);
  assert.equal(sim.protection(data), 10);
});

test('the first serious wound may be undone once without losing the two earlier round outcomes', () => {
  const { sim, data } = encounter({
    enemySeriousSection: 380,
    reverseSeriousHit: true,
    win: 442,
  }, [6, 6, 1, 1, 6, 6, 1, 1, 6, 6, 1, 1, 6, 6]);
  sim.round();
  sim.round();
  assert.equal(data.enemy.stage, 1);
  assert.equal(data.encounterResult, undefined);
  sim.round();
  assert.equal(data.enemy.stage, 2);
  sim.round();
  assert.equal(data.encounterResult.section, 442);
  assert.equal(data.history.length, 1);
});

test('free opening strikes do not concede a counterattack or replace subsequent rounds', () => {
  const { sim, data } = encounter({ freeHeroStrikes: 2 }, [1, 1, 1, 1, 1, 1, 6, 6]);
  sim.round();
  sim.round();
  assert.equal(data.player.stage, 0);
  sim.round();
  assert.equal(data.player.stage, 1);
});

test('the mob makes one counterattack and loses one Might per casualty', () => {
  const dice = Array.from({ length: 4 }, () => [6, 6, 1, 1]).flat().concat(6, 6);
  const { sim, data } = encounter({ crowdHits: 5, win: 151 }, dice, { attack: 8, defense: 11 });
  for (let n = 1; n <= 5; n++) {
    sim.round();
    assert.equal(sim.might(data), 8 - n);
    assert.equal(data.enemy.stage, 0);
    assert.equal(data.player.stage, 0);
    assert.equal(data.enemy.hits, n);
  }
  assert.equal(data.encounterResult.section, 151);
  assert.equal(data.history[0].outcome, 'win');
  assert.equal(dice.length, 0);
});

test('Talos reaches the five-round passage and its separate ichor outcome without recording a fabricated win', () => {
  const timed = encounter({ weaponMight: 2, roundLimit: 5, roundOutcome: 162, win: 464 },
    Array(20).fill(1), { attack: 14, defense: 18 });
  for (let n = 0; n < 6; n++) timed.sim.round();
  assert.equal(timed.data.roundsThisBattle, 5);
  assert.equal(timed.data.encounterResult.section, 162);
  assert.equal(timed.data.history.length, 0);

  const throughIchor = encounter({ decay: 3, decayOutcome: 469, win: 617 }, Array(16).fill(1), { attack: 14, defense: 18 });
  throughIchor.sim.round();
  assert.equal(throughIchor.sim.might(throughIchor.data), 11);
  assert.equal(throughIchor.sim.protection(throughIchor.data), 15);
  for (let n = 0; n < 5; n++) throughIchor.sim.round();
  assert.equal(throughIchor.data.roundsThisBattle, 5);
  assert.equal(throughIchor.data.encounterResult.section, 469);
  assert.equal(throughIchor.data.history.length, 0);
});

test('an ambush ends before the hero can spend Honour if the first strike is fatal', () => {
  const dice = [6, 6];
  const { sim, data } = encounter({ enemyFirst: true, enemyLimit: 2, win: 159, death: 165 }, dice);
  data.player.stage = 2;
  data.player.honourToMight = 2;
  sim.round();
  assert.equal(data.enemy.stage, 0);
  assert.equal(data.player.honour, 7);
  assert.equal(data.encounterResult.section, 165);
  assert.equal(data.history[0].outcome, 'loss');
  assert.equal(dice.length, 0);
});

test('a failed retreat costs Honour once, and wounds determine the rats’ winning passage', () => {
  const dice = [6, 6, 6, 6, 6];
  const { sim, data } = encounter({ win: 213, winWhenWounded: 451, retreat: 490 }, dice);
  sim.retreat();
  sim.retreat();
  assert.equal(data.player.honour, 6);
  assert.equal(data.encounterResult, undefined);
  assert.equal(data.player.stage, 1, 'an unsuccessful retreat gives the opponent a strike');
  data.enemy.stage = 2;
  sim.round();
  assert.equal(data.encounterResult.section, 451);
  assert.equal(data.history[0].playerStage, 1);
  assert.equal(data.player.stage, 0);
});

test('new Altheus fights heal survivors and award Honour only above zero', () => {
  for (const honour of [0, 1, 7]) {
    const { sim, data } = fixture();
    data.player.stage = 2;
    data.player.honour = honour;
    data.player.honourReward = 5;
    sim.win(data);
    assert.equal(data.player.stage, 0);
    assert.equal(data.player.honour, honour ? honour + 5 : 0);
    assert.equal(data.history[0].playerStage, 2);
  }
});

test('opening and finishing legacy fights preserves their original rules', () => {
  const fresh = fixture().data;
  delete fresh.printedCombatRules;
  fresh.player.stage = 2;
  fresh.player.honour = 0;
  fresh.player.honourReward = 5;
  fresh.roundsThisBattle = 4;
  fresh.log.push('Saved round');
  const saved = JSON.parse(JSON.stringify(fresh));
  const { sim, data } = fixture(400, saved);
  assert.deepEqual(JSON.parse(JSON.stringify(data)), saved);
  sim.win(data);
  assert.equal(data.player.stage, 2);
  assert.equal(data.player.honour, 5);
});

test('new enemy selection or explicit reset opts legacy state into corrected fights', () => {
  for (const start of ['select', 'reset']) {
    const old = fixture().data;
    delete old.printedCombatRules;
    const { sim, data } = fixture(400, old);
    if (start === 'select') sim.select(data, { name: 'Wolf', attack: 2, defense: 12, pb: 0 });
    else sim.reset();
    assert.equal(data.printedCombatRules, 1);
    data.player.stage = 1;
    data.player.honour = 0;
    data.player.honourReward = 3;
    sim.win(data);
    assert.equal(data.player.stage, 0);
    assert.equal(data.player.honour, 0);
  }
});

test('approved new fights in 401 and 402 heal and prohibit Honour at zero', () => {
  for (const id of [401, 402]) {
    const { sim, data } = fixture(id);
    assert.equal(data.printedCombatRules, 1);
    data.player.stage = 2;
    data.player.honour = 0;
    data.player.honourReward = 4;
    sim.win(data);
    assert.equal(data.player.stage, 0);
    assert.equal(data.player.honour, 0);
  }
});

test('legacy 401 and 402 fights retain their saved rules and character values', () => {
  for (const id of [401, 402]) {
    const saved = fixture(id).data;
    delete saved.printedCombatRules;
    saved.player.stage = 2;
    saved.player.honour = 0;
    saved.player.honourReward = 4;
    const expected = JSON.parse(JSON.stringify(saved));
    const { sim, data } = fixture(id, expected);
    assert.deepEqual(JSON.parse(JSON.stringify(data)), expected);
    sim.win(data);
    assert.equal(data.player.stage, 2);
    assert.equal(data.player.honour, 4);
  }
});

for (const id of [401, 402]) {
test(`${id} carries wounds only when captured for the next fight`, () => {
  const { sim, data } = fixture(id);
  data.nextCarryWounds = true;
  sim.select(data, { name: 'Ant', attack: 2, defense: 8, pb: 0 });
  assert.equal(data.carryWounds, true);
  data.player.stage = 2;
  data.player.honour = 0;
  data.player.honourReward = 4;
  data.nextCarryWounds = false;
  sim.win(data);
  assert.equal(data.player.stage, 2);
  assert.equal(data.player.honour, 0);
  assert.equal(data.history[0].playerStage, 2);
  sim.select(data, { name: 'Wolf', attack: 3, defense: 9, pb: 0 });
  assert.equal(data.player.stage, 2);
  assert.equal(data.carryWounds, false);
  sim.win(data);
  assert.equal(data.player.stage, 0);
});
}

test('changing next-fight options never changes the current or legacy fight', () => {
  for (const id of [400, 401, 402]) {
    const saved = fixture(id).data;
    delete saved.printedCombatRules;
    saved.player.stage = 2;
    const { sim, data } = fixture(id, saved);
    data.nextCarryWounds = true;
    sim.win(data);
    assert.equal(data.player.stage, 2);
    assert.equal(data.carryWounds, undefined);
  }
});


test('every Cretan book loads the original case-insensitive divine-weapon name predicate', () => {
  for (const id of [400,401,402]) {
    const {sim,data}=fixture(id);
    for (const [name,needsDivine] of [['The Minotaur (§176)',true],['MINOTAUR',true],['Custom Minotaur champion',true],['Notaminotaur',true],['Procrustes (berserk)',false],['',false]]) {
      sim.select(data,{name,attack:5,defense:12,hp:3,pb:0});
      assert.equal(data.enemy.needsDivine,needsDivine,`${id}: ${name}`);
    }
  }
});

test('Cretan matching follows installed rules and never rewrites a saved divine-weapon flag on load', () => {
  const configured=fixture(401,undefined,[/^custom guardian$/i]);
  configured.sim.select(configured.data,{name:'Custom Guardian',attack:4,defense:12});
  assert.equal(configured.data.enemy.needsDivine,true);
  configured.sim.select(configured.data,{name:'Minotaur',attack:4,defense:12});
  assert.equal(configured.data.enemy.needsDivine,false);
  for (const id of [400,401,402]) for (const enabled of [true,false]) {
    const saved=fixture(id).data;saved.enemy.name='The Minotaur';saved.enemy.needsDivine=enabled;saved.roundsThisBattle=2;
    const expected=JSON.parse(JSON.stringify(saved));
    assert.deepEqual(JSON.parse(JSON.stringify(fixture(id,expected).data)),expected);
  }
});
