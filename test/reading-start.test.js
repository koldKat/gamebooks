'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Database = require('better-sqlite3');

test('book state supplies the imported opening without replacing alternate starts or saved progress', t => {
  const db = new Database(':memory:');
  t.after(() => db.close());
  db.exec(`CREATE TABLE user_books(user_id,book_id,state_data);
    CREATE TABLE books(id,name,total_sections,max_section_number);
    CREATE TABLE book_reading_entries(book_id,section_id,counts_as_section,start_section_id);
    CREATE TABLE book_sections(book_id,section_id);
    CREATE TABLE xp_events(user_id,event,ref);
    INSERT INTO books VALUES(988,'Дугулите и вълшебното листо',34,34);
    INSERT INTO book_reading_entries VALUES(988,'opening',0,'opening');
    INSERT INTO books VALUES(3549,'Твоят първи покемон!',65,120);
    INSERT INTO book_reading_entries VALUES(3549,'5',0,'5');
    INSERT INTO book_sections VALUES(3549,'5'),(3549,'31');`);
  require('../server/db/reading-section-counts').initializeReadingSupplements(db);
  const original = JSON.stringify({ graph:{opening:{choices:['1']}},playthroughs:[{path:['opening','1']}],notebook:'keep' });
  db.prepare('INSERT INTO user_books VALUES(1,988,?)').run(original);
  const source = fs.readFileSync('server/db/books.js','utf8');
  const start = source.indexOf('function getBookState('), end = source.indexOf('// Portal-paused books',start);
  const resetStart = source.indexOf('function resetBookProgress(');
  const resetEnd = source.indexOf('function updateBook(', resetStart);
  const { get, reset } = vm.runInNewContext(`${source.slice(start,end)}\n${source.slice(resetStart,resetEnd)}
    ({get:getBookState,reset:resetBookProgress})`, {
    db, ...require('../server/db/reading-section-counts'), RESETTABLE_PROGRESS_EVENTS: ['start_run'],
    saveBookState: (userId, bookId, state) => {
      db.prepare('UPDATE user_books SET state_data=? WHERE user_id=? AND book_id=?').run(JSON.stringify(state), userId, bookId);
      return true;
    },
  });
  const state = get(1,988);
  assert.equal(state.startSection,'opening');
  assert.deepEqual(Array.from(state.uncountedSections),['opening']);
  assert.equal(JSON.stringify(state.playthroughs),JSON.stringify([{path:['opening','1']}]));
  assert.equal(db.prepare('SELECT state_data FROM user_books').get().state_data,original);
  db.prepare('UPDATE user_books SET state_data=?').run(JSON.stringify({startSection:7}));
  assert.equal(get(1,988).startSection,7,'explicit alternate starts survive');
  db.prepare('UPDATE user_books SET state_data=?').run(JSON.stringify({startSection:1}));
  assert.equal(get(1,988).startSection,'opening','legacy default resolves to the printed opening');

  const save = state => db.prepare('UPDATE user_books SET state_data=? WHERE book_id=3549').run(JSON.stringify(state));
  db.prepare("INSERT INTO user_books VALUES(1,3549,'{}')").run();
  const resetState = reset(1, 3549);
  assert.equal(resetState.startSection,5);
  assert.equal(resetState.readingStartSection,5);
  assert.deepEqual(Array.from(resetState.uncountedSections),['5']);
  const placeholder = { graph:{1:{choices:[], discovered:true},5:{choices:[31]}}, positions:{1:{x:1,y:2}},
    playthroughs:[{path:[1],mVisited:[1],startedAt:123}], activePtIndex:0 };
  save(placeholder);
  const repaired = get(1,3549);
  assert.equal(repaired.graph[1],undefined);
  assert.equal(repaired.positions[1],undefined);
  assert.equal(JSON.stringify(repaired.playthroughs[0]), JSON.stringify({path:[5],mVisited:[5],startedAt:123}));
  save({ ...placeholder, playthroughs:[], activePtIndex:null });
  assert.equal(get(1,3549).graph[1],undefined,'deleting the run also clears the unused phantom node on reload');
  save({ ...placeholder, playthroughs:[{path:[1,31]}] });
  assert.equal(JSON.stringify(get(1,3549).playthroughs[0].path),'[1,31]');
  db.exec("INSERT INTO book_sections VALUES(3549,'1')");
  save(placeholder);
  assert.equal(JSON.stringify(get(1,3549).playthroughs[0].path),'[1]','real section 1 is preserved');
});
