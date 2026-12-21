'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const Database = require('better-sqlite3');
const { migrateBookFiles } = require('../server/migrate-book-files');
const { legacyBookDownload, canDownloadBookPdf } = require('../server/book-files');

test('the owner and authorized library members can see a private attached PDF', t => {
  const db = new Database(':memory:');
  t.after(() => db.close());
  db.exec(`CREATE TABLE books (id INTEGER PRIMARY KEY, pdf_path TEXT, is_public INTEGER, created_by INTEGER);
    CREATE TABLE user_books (user_id INTEGER, book_id INTEGER);
    INSERT INTO books VALUES (1, 'pdfs/private.pdf', 0, 7), (2, 'pdfs/public.pdf', 1, 7);
    INSERT INTO user_books VALUES (8, 1);`);
  assert.equal(canDownloadBookPdf(db, 'pdfs/private.pdf', 7), true);
  assert.equal(canDownloadBookPdf(db, 'pdfs/private.pdf', 8), true);
  assert.equal(canDownloadBookPdf(db, 'pdfs/private.pdf', 9), false);
  assert.equal(canDownloadBookPdf(db, 'pdfs/public.pdf', 9), true);
  assert.equal(canDownloadBookPdf(db, 'pdfs/unattached.pdf', 9), true);
  db.exec("INSERT INTO books VALUES (3, 'pdfs/private.pdf', 1, 7)");
  assert.equal(canDownloadBookPdf(db, 'pdfs/private.pdf', 9), true);
});

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'book-folders-'));
  const db = new Database(':memory:');
  db.exec(`CREATE TABLE books(id INTEGER PRIMARY KEY,pdf_path TEXT,name TEXT);
    CREATE TABLE user_books(book_id INTEGER,state_data TEXT);
    INSERT INTO books VALUES(1,'one.pdf','One'),(2,'one.pdf','Shared');
    INSERT INTO user_books VALUES(1,'preserved run');`);
  for (const file of ['one.pdf', 'unreferenced.pdf']) fs.writeFileSync(path.join(directory, file), file);
  t.after(() => { db.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  return { db, directory };
}

test('staging preserves original bytes, shared files, unrelated fields and runs; cleanup is repeatable', t => {
  const { db, directory } = fixture(t);
  const original = fs.statSync(path.join(directory, 'one.pdf'));
  assert.deepEqual(migrateBookFiles(db, directory), { stagedFiles: 2, updatedReferences: 2, removedFlatFiles: 0 });
  assert.deepEqual(db.prepare('SELECT * FROM books ORDER BY id').all(), [
    { id: 1, pdf_path: 'pdfs/one.pdf', name: 'One' },
    { id: 2, pdf_path: 'pdfs/one.pdf', name: 'Shared' },
  ]);
  assert.equal(db.prepare('SELECT state_data FROM user_books').get().state_data, 'preserved run');
  assert.equal(fs.statSync(path.join(directory, 'pdfs/one.pdf')).ino, original.ino);
  assert.equal(fs.readFileSync(path.join(directory, 'pdfs/unreferenced.pdf'), 'utf8'), 'unreferenced.pdf');
  assert.equal(migrateBookFiles(db, directory).updatedReferences, 0);
  assert.equal(migrateBookFiles(db, directory, { cleanup: true }).removedFlatFiles, 2);
  assert.deepEqual(fs.readdirSync(directory).sort(), ['pdfs']);
  assert.equal(migrateBookFiles(db, directory, { cleanup: true }).removedFlatFiles, 0);
  assert.equal(legacyBookDownload('/books/one.pdf', directory), path.join(directory, 'pdfs/one.pdf'));
  for (const url of ['/books/../one.pdf', '/books/..\\one.pdf', '/books/pdfs/one.pdf', '/books/no.pdf', '/other/one.pdf'])
    assert.equal(legacyBookDownload(url, directory), null);
});

test('destination conflict leaves the original and database paths untouched', t => {
  const { db, directory } = fixture(t);
  fs.mkdirSync(path.join(directory, 'pdfs'));
  fs.writeFileSync(path.join(directory, 'pdfs/one.pdf'), 'conflicting bytes');
  assert.throws(() => migrateBookFiles(db, directory, { cleanup: true }), /Conflicting destination/);
  assert.equal(db.prepare('SELECT pdf_path FROM books WHERE id=1').get().pdf_path, 'one.pdf');
  assert.equal(fs.readFileSync(path.join(directory, 'one.pdf'), 'utf8'), 'one.pdf');
});

test('missing sources and concurrent database edits cannot partially update book paths', t => {
  const { db, directory } = fixture(t);
  fs.unlinkSync(path.join(directory, 'one.pdf'));
  assert.throws(() => migrateBookFiles(db, directory), /Missing book file/);
  assert.equal(db.prepare('SELECT pdf_path FROM books WHERE id=1').get().pdf_path, 'one.pdf');
  fs.writeFileSync(path.join(directory, 'one.pdf'), 'one.pdf');
  db.exec("CREATE TRIGGER reject_path BEFORE UPDATE ON books WHEN NEW.id=2 BEGIN SELECT RAISE(ABORT,'blocked'); END");
  assert.throws(() => migrateBookFiles(db, directory, { cleanup: true }), /blocked/);
  assert.equal(db.prepare('SELECT pdf_path FROM books WHERE id=1').get().pdf_path, 'one.pdf');
  assert.ok(fs.existsSync(path.join(directory, 'one.pdf')));
});

test('PDF uploads save and return the organized relative path without granting upload XP', async () => {
  const vm = require('node:vm');
  const routePath = require.resolve('../server/routes/profile');
  const realRequire = require('node:module').createRequire(routePath);
  const calls = [];
  const validate = () => true;
  const dependencies = {
    '../sse': {},
    '../runtime-state': {},
    '../paths': { BOOKS_DIR: '/books' },
    '../db': { getBookById: () => ({ pdf_path: 'existing.pdf' }),
      setBookPdf: (id, file) => { assert.equal(id, 42); assert.match(file, /^pdfs\/42_\d+\.pdf$/); calls.push('saved'); },
      awardPdfXp: () => assert.fail('Replacing a PDF must not award first-upload XP'),
      getUserById: () => ({ is_admin: 1 }) },
    '../request-helpers': { isLocalhost: () => false, authenticate: async () => 1,
      send: (_res, status, body) => { assert.equal(status, 200); assert.match(body.pdfUrl, /^\/books\/pdfs\/42_\d+\.pdf$/); calls.push('sent'); } },
    '../file-transfer': { isPdfFile: validate, receiveUpload: async (_req, file, options) => {
      assert.match(file, /^\/books\/pdfs\/42_\d+\.pdf$/); assert.equal(options.validateFile, validate); calls.push('uploaded');
    } },
  };
  const context = vm.createContext({ module: { exports: {} }, Buffer, Date,
    require: name => Object.hasOwn(dependencies, name) ? dependencies[name] : realRequire(name) });
  vm.runInContext(fs.readFileSync(routePath, 'utf8'), context);
  await context.module.exports.handleUploadPdf({}, {}, 42);
  assert.deepEqual(calls, ['uploaded', 'saved', 'sent']);
});
