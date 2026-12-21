import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveDramaCheck, validateDramaCheck, woundPenalty} from '../../../public/js/battlesim/engines/drama-check/combat.js';
import {getRosterRows} from '../../helpers/roster-db.cjs';

const player = {martial_arts:0, athletics:0, firearms:0, streetwise:0, wounds:3, drama:5};
const rows = getRosterRows(4418).map(row => row.stats.entry);
const encounter = rows.find(row => row.section === 2);

test('English edition preserves all Spanish encounter mechanics', () => {
  const mechanics = entries => entries.map(({name, ...entry}) => entry).sort((a,b) => a.section-b.section);
  const english = getRosterRows(4419).map(row => row.stats.entry);
  assert.equal(english.find(row => row.section === 2).name, 'Dock gunman');
  assert.deepEqual(mechanics(english), mechanics(rows));
});

test('source encounter applies unequal adjective modifiers, injury penalty and chosen drama expenditure', () => {
  assert.equal(rows.length, 74);
  assert.equal(encounter.difficulty, -3);
  assert.deepEqual(encounter.modifiers, [{trait:'logical',bonus:2},{trait:'deft',bonus:1}]);
  for(let positive=1;positive<=6;positive++) for(let negative=1;negative<=6;negative++) {
    const fight = resolveDramaCheck(player, encounter, {adjectives:['logical','deft'], spend:2, dice:[positive,negative]});
    const expected = positive-negative-3+3+2-1;
    assert.equal(fight.total, expected);
    assert.equal(fight.status, expected>=0?'win':'loss');
    assert.equal(fight.destination,expected>=0?136:83);
    assert.equal(fight.player.drama,3);
    assert.equal(fight.player.wounds,3);
    assert.equal(validateDramaCheck(fight),fight);
  }
  assert.deepEqual([0,1,2,3,4,5,6].map(woundPenalty),[0,0,0,-1,-1,-2,-2]);
});

test('custom encounter works without selection and keeps the story state out of combat', () => {
  const custom={name:'Custom',skill:'athletics',difficulty:-2,customTraitBonus:2};
  const fight=resolveDramaCheck({...player,athletics:1,wounds:5},custom,{spend:1,dice:[4,4]});
  assert.equal(fight.total,0); assert.equal(fight.destination,null); assert.equal(fight.player.drama,4);
  assert.equal(validateDramaCheck(fight),fight);
  assert.throws(()=>resolveDramaCheck(player,custom,{spend:6,dice:[1,6]}),RangeError);
  assert.throws(()=>resolveDramaCheck({...player,firearms:4},encounter),RangeError);
  assert.throws(()=>validateDramaCheck({...fight,total:1}),RangeError);
});
