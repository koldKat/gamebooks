import test from 'node:test';
import assert from 'node:assert/strict';
import {seasonalThemes} from '../../../public/js/seasonal-events/themes.js';
import {santaCursorSvg} from '../../../public/js/seasonal-events/santa-artwork.js';
import {diyaCursorSvg} from '../../../public/js/seasonal-events/diya-artwork.js';
import {cursorDesigns} from '../../../public/js/seasonal-events/cursor-designs.js';
import {seasonalEvents} from '../../../public/js/seasonal-events/calendar.js';
import collectibleItems from '../../../public/js/seasonal-events/collectible-items.json' with {type:'json'};

test('every seasonal theme contains only its mouse companion',()=>{
 assert.deepEqual(Object.keys(seasonalThemes),Object.keys(cursorDesigns));
 for(const theme of Object.values(seasonalThemes)){
  assert.equal(typeof theme.cursor,'function');assert.deepEqual(Object.keys(theme),['cursor']);
 }
});
test('each event has three distinct companions with their occasional actions',()=>{
 const ids=new Set();
 assert.deepEqual(Object.keys(cursorDesigns).sort(),seasonalEvents.map(event=>event.id).sort());
 for(const [season,designs] of Object.entries(cursorDesigns)){
  assert.equal(designs.length,3);
  for(const design of designs){assert.ok(!ids.has(design.id));ids.add(design.id);assert.equal(collectibleItems[design.id],season);assert.equal(design.actions.length,design.id==='zombie'?4:3);assert.equal(typeof design.create,'function');}
 }
 assert.equal(ids.size,Object.keys(collectibleItems).length);
});
test('Santa and the diya use smooth artwork with their existing animation hooks',()=>{
 for(const svg of [santaCursorSvg,diyaCursorSvg]){assert.doesNotMatch(svg,/crispEdges/);assert.match(svg,/<path/);}
 for(const hook of ['eyes','pupils','mouth','ho','bell','gift'])assert.ok(santaCursorSvg.includes('seasonal-santa__'+hook));
 for(const hook of ['fire','flame','embers','smoke'])assert.ok(diyaCursorSvg.includes('seasonal-diya__'+hook));
 assert.match(santaCursorSvg,/<ellipse/);
});
