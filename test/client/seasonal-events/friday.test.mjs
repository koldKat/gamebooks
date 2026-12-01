import test from 'node:test';
import assert from 'node:assert/strict';
import {activeSeasons, availableSeasonWindows, seasonWindows, nextSeason} from '../../../public/js/seasonal-events/schedule.js';
import {seasonalEvents} from '../../../public/js/seasonal-events/calendar.js';
const friday = seasonalEvents.find(event => event.id === 'friday-13');

test('every Friday the 13th has exactly the day before and after, at Sofia midnight', () => {
  assert.deepEqual(seasonWindows(friday, 2026).map(w => w.center), ['2026-02-13','2026-03-13','2026-11-13']);
  for (const [stamp, active] of [['2026-11-11T21:59:59Z',false],['2026-11-11T22:00:00Z',true],
    ['2026-11-14T21:59:59Z',true],['2026-11-14T22:00:00Z',false]]) {
    assert.equal(activeSeasons(seasonalEvents, new Date(stamp)).some(e => e.id === friday.id), active, stamp);
  }
  for (const year of [2027,2035,2100]) for (const window of seasonWindows(friday, year)) {
    assert.equal(new Date(window.center).getUTCDay(),5);
    assert.equal(new Date(window.center).getUTCDate(),13);
    assert.equal(Date.parse(window.end)-Date.parse(window.start),2*86400000);
  }
});

test('Friday the 13th hands over to a later festival on its main day', () => {
  const other = {id:'future-event',start:1112,end:1117,day:1114};
  const events = [friday, other];
  assert.equal(nextSeason(events,new Date('2026-11-01T12:00:00Z'))?.id,friday.id);
  assert.deepEqual(availableSeasonWindows(events,friday,2026).find(w=>w.center==='2026-11-13'),
    {start:'2026-11-12',end:'2026-11-13',center:'2026-11-13'});
  assert.deepEqual(activeSeasons(events,new Date('2026-11-14T12:00:00Z')).map(e=>e.id),[other.id]);
});

test('a same-day festival takes priority over Friday the 13th', () => {
  assert.equal(availableSeasonWindows(seasonalEvents,friday,2026).some(w=>w.center==='2026-11-13'),true);
  assert.equal(availableSeasonWindows(seasonalEvents,friday,2030).some(w=>w.center==='2030-12-13'),false);
  assert.deepEqual(activeSeasons(seasonalEvents,new Date('2030-12-13T12:00:00Z')).map(e=>e.id),['st-lucia']);
});
