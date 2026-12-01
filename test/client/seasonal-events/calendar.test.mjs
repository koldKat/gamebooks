import test from 'node:test';
import assert from 'node:assert/strict';
import { activeSeasonalEvent, activeSeasonalEvents, nextSeasonalEvent, seasonalEvents, seasonWindow, nextSeasonalRefreshDelay } from '../../../public/js/seasonal-events/calendar.js';
import {activeSeasons, nextSeason} from '../../../public/js/seasonal-events/schedule.js';

test('Halloween runs from October 28 through November 3, inclusive, every year', () => {
  for (const year of [2026, 2027, 2028]) {
    assert.equal(activeSeasonalEvents(new Date(`${year}-10-27T20:59:00Z`)).some(event => event.id === 'halloween'), false);
    for (const [month, day] of [[9,28],[9,29],[9,30],[9,31],[10,1],[10,2],[10,3]]) {
      assert.ok(activeSeasons(seasonalEvents.filter(e=>e.id==='halloween'), new Date(Date.UTC(year, month, day, 12))).some(event => event.id === 'halloween'));
    }
    assert.equal(activeSeasonalEvent(new Date(`${year}-11-03T21:59:00Z`))?.id, 'halloween');
    assert.equal(activeSeasonalEvent(new Date(`${year}-11-03T22:00:00Z`)), null);
    assert.equal(activeSeasonalEvent(new Date(`${year}-01-01T12:00:00Z`))?.id, 'new-year');
  }
});

test('winter events activate and expire at Sofia midnight across the year boundary', () => {
  const christmas=seasonalEvents.find(event=>event.id==='christmas'),newYear=seasonalEvents.find(event=>event.id==='new-year');
  for(const year of [2026,2027,2035,2050]) {
    assert.deepEqual(seasonWindow(christmas,year),{start:year+'-12-22',end:year+'-12-28',center:year+'-12-25'});
    assert.deepEqual(seasonWindow(newYear,year),{start:year+'-12-29',end:(year+1)+'-01-04',center:(year+1)+'-01-01'});
    for(const [date,id]of [[year+'-12-21T21:59:59Z',undefined],[year+'-12-21T22:00:00Z','christmas'],[year+'-12-28T21:59:59Z','christmas'],[year+'-12-28T22:00:00Z','new-year'],[(year+1)+'-01-04T21:59:59Z','new-year'],[(year+1)+'-01-04T22:00:00Z','three-kings-day']])
      assert.equal(activeSeasonalEvent(new Date(date))?.id,id,date);
  }
});

test('Diwali has an inclusive seven-day window around each year’s moving date', () => {
  const diwali = seasonalEvents.find(event => event.id === 'diwali');
  assert.deepEqual(seasonWindow(diwali,2026), {start:'2026-11-05',end:'2026-11-11',center:'2026-11-08'});
  assert.deepEqual(seasonWindow(diwali,2027), {start:'2027-10-26',end:'2027-11-01',center:'2027-10-29'});
  for (const center of Object.values(diwali.dates)) {
    const day = Date.parse(center + 'T10:00:00Z');
    for (let offset = -4; offset <= 4; offset++) {
      assert.equal(activeSeasons([diwali], new Date(day + offset * 86400000)).some(event => event.id === 'diwali'), Math.abs(offset)<=3);
    }
  }
  assert.equal(activeSeasonalEvent(new Date('2026-11-04T21:59:59Z')),null);
  assert.equal(activeSeasonalEvent(new Date('2026-11-04T22:00:00Z'))?.id,'diwali');
  assert.equal(activeSeasonalEvent(new Date('2026-11-11T21:59:59Z'))?.id,'diwali');
  assert.equal(activeSeasonalEvent(new Date('2026-11-11T22:00:00Z'))?.id,'friday-13');
  assert.equal(seasonWindow(diwali,2040),null); // Never pretend the moving date is fixed.
});

test('overlapping calendar windows select the nearest festival by default', () => {
  assert.equal(activeSeasonalEvent(new Date('2027-10-29T12:00:00Z'))?.id,'diwali');
  assert.equal(activeSeasonalEvent(new Date('2027-10-31T12:00:00Z'))?.id,'halloween');
  const date = new Date('2027-10-31T12:00:00Z');
  assert.deepEqual(activeSeasons(seasonalEvents, date).map(event=>event.id),['halloween']);
  assert.deepEqual(activeSeasonalEvents(date).map(event=>event.id),['halloween']);
});

test('open-tab checks schedule both event boundaries on Sofia time', () => {
  for (const [before, after] of [
    ['2026-10-27T21:59:59Z', '2026-10-27T22:00:00Z'],
    ['2026-11-03T21:59:59Z', '2026-11-03T22:00:00Z'],
  ]) {
    assert.equal(nextSeasonalRefreshDelay(new Date(before)), 1100);
    assert.notEqual(activeSeasonalEvent(new Date(before))?.id, activeSeasonalEvent(new Date(after))?.id);
  }
});

test('midnight scheduling follows Sofia daylight-saving changes', () => {
  assert.equal(nextSeasonalRefreshDelay(new Date('2026-03-28T22:00:00Z')), 23 * 3600000 + 100);
  assert.equal(nextSeasonalRefreshDelay(new Date('2026-10-24T21:00:00Z')), 25 * 3600000 + 100);
});

test('the next event uses activation windows, moving dates and the next year', () => {
  const next = nextSeasonalEvent(new Date('2026-11-03T22:00:00Z'));
  assert.equal(next.id, 'diwali'); assert.equal(next.window.start, '2026-11-05');
  assert.equal(nextSeasonalEvent(new Date('2026-11-11T22:00:00Z')).id, 'thanksgiving');
  assert.equal(nextSeasonalEvent(new Date('2027-01-04T21:59:59Z')).id, 'three-kings-day');
  assert.equal(nextSeasonalEvent(new Date('2027-01-04T22:00:00Z')).id, 'surova');
  assert.equal(nextSeasonalEvent(new Date('2034-11-14T22:00:00Z')).id, 'thanksgiving');
  const winter = seasonalEvents.filter(e => e.id === 'new-year');
  assert.equal(nextSeason(winter, new Date('2027-01-05T12:00:00Z')).window.start, '2027-12-29');
});

test('winter festivals use their own dates, including a moving Lunar New Year', () => {
  for (const [id, start, end, center] of [
    ['three-kings-day', '2027-01-05', '2027-01-07', '2027-01-06'],
    ['surova', '2027-01-13', '2027-01-14', '2027-01-14'],
    ['sinulog', '2027-01-16', '2027-01-18', '2027-01-17'],
    ['lunar-new-year', '2027-02-03', '2027-02-09', '2027-02-06'],
    ['sinulog', '2028-01-15', '2028-01-17', '2028-01-16'],
    ['lunar-new-year', '2028-01-23', '2028-01-29', '2028-01-26'],
  ]) {
    const active = activeSeasonalEvent(new Date(center + 'T12:00:00Z'));
    assert.equal(active?.id, id);
    assert.deepEqual(active.window, { start, end, center });
  }
});

test('new calendar entries participate without event-specific code or a fixed year horizon', () => {
  const future = {id: 'future', title: 'Future event active', dates: {2038: '2038-02-02'}, daysAround: 2};
  assert.deepEqual(nextSeason([future], new Date('2026-01-05T12:00:00Z')).window,
    {start: '2038-01-31', end: '2038-02-04', center: '2038-02-02'});
  const added = {id: 'new-event', title: 'New event active', start: 1115, end: 1121, day: 1118};
  assert.equal(nextSeason([...seasonalEvents, added], new Date('2026-11-12T12:00:00Z')).id, 'new-event');
  assert.equal(nextSeason([], new Date()), null);
  assert.equal(nextSeason([future], new Date('2039-01-05T12:00:00Z')), null);
});


test('Thanksgiving follows the fourth Thursday forever, with three days on either side', () => {
  const season=seasonalEvents.find(e=>e.id==='thanksgiving');
  for(const [year,day] of [[2026,26],[2027,25],[2028,23],[2029,22],[2030,28]]) {
    const window=seasonWindow(season,year);
    assert.equal(window.center,`${year}-11-${day}`);
    const center=Date.parse(window.center+'T12:00:00Z');
    for(let offset=-4;offset<=4;offset++)assert.equal(activeSeasonalEvents(new Date(center+offset*86400000)).some(e=>e.id===season.id),Math.abs(offset)<=3);
  }
  for(const year of [2040,2100,2200]) {
    const center=new Date(seasonWindow(season,year).center+'T12:00:00Z');
    assert.equal(center.getUTCDay(),4);assert.ok(center.getUTCDate()>=22&&center.getUTCDate()<=28);
  }
});
test('St. Nicholas and St. Lucia hand over at Sofia midnight without overlap',()=>{
  for(const year of [2026,2027,2050]) {
    for(const [id,start,end,center] of [['st-nicholas','12-03','12-09','12-06'],['st-lucia','12-10','12-16','12-13']])
      assert.deepEqual(seasonWindow(seasonalEvents.find(e=>e.id===id),year),{start:year+'-'+start,end:year+'-'+end,center:year+'-'+center});
    assert.equal(activeSeasonalEvent(new Date(year+'-12-02T21:59:59Z')),null);
    assert.equal(activeSeasonalEvent(new Date(year+'-12-02T22:00:00Z')).id,'st-nicholas');
    assert.equal(activeSeasonalEvent(new Date(year+'-12-09T21:59:59Z')).id,'st-nicholas');
    assert.equal(activeSeasonalEvent(new Date(year+'-12-09T22:00:00Z')).id,'st-lucia');
    assert.equal(activeSeasonalEvent(new Date(year+'-12-16T22:00:00Z')),null);
  }
});
