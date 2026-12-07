'use strict';

const { execFile } = require('node:child_process');
const { watch } = require('node:fs');
const { mkdir, opendir, rename, stat, unlink, writeFile } = require('node:fs/promises');
const { getPriority } = require('node:os');
const { join } = require('node:path');
const { promisify } = require('node:util');
const { COVERS_DIR } = require('./paths');
const { serveFile } = require('./file-transfer');

const run = promisify(execFile);
const THUMBNAILS_DIR = join(COVERS_DIR, 'thumbs');
const COVER_NAME = /^[\p{L}\p{N}_. -]+\.(?:jpe?g|png|webp|gif|avif)$/iu;
const jobs = new Map();
let worker = Promise.resolve();

function isCoverName(name) {
  return typeof name === 'string' && !name.startsWith('.') && COVER_NAME.test(name);
}

function thumbnailPath(name) {
  return join(THUMBNAILS_DIR, name + '.jpg');
}

async function currentThumbnail(name, source) {
  const saved = await stat(thumbnailPath(name)).catch(() => null);
  return saved?.isFile() && saved.size > 0 && saved.mtimeMs >= source.mtimeMs;
}

function prepareCoverThumbnail(name) {
  if (!isCoverName(name)) return Promise.resolve(false);
  if (jobs.has(name)) return jobs.get(name);

  const task = worker.then(async () => {
    const filename = join(COVERS_DIR, name);
    const target = thumbnailPath(name);
    const source = await stat(filename).catch(() => null);
    if (!source?.isFile()) {
      await unlink(target).catch(() => {});
      return false;
    }
    if (await currentThumbnail(name, source)) return true;

    const priority = getPriority();
    const [command, ...prefix] = priority < 15 ? ['nice', '-n', String(15 - priority), 'convert'] : ['convert'];
    const { stdout } = await run(command, [...prefix,
      '-limit', 'thread', '1', '-limit', 'memory', '32MiB', '-limit', 'map', '64MiB',
      '-limit', 'disk', '0', '-limit', 'time', '4',
      '-define', 'jpeg:size=416x624', filename + '[0]', '-auto-orient', '-thumbnail', '208x312>',
      '-background', 'white', '-alpha', 'remove', '-colorspace', 'sRGB', '-strip', '-quality', '82', 'jpeg:-',
    ], { encoding: 'buffer', timeout: 5000, killSignal: 'SIGKILL', maxBuffer: 128 * 1024 });
    const latest = await stat(filename).catch(() => null);
    if (!stdout.length || latest?.mtimeMs !== source.mtimeMs || latest?.size !== source.size) return false;

    const staging = target + '.' + process.pid + '.tmp';
    await mkdir(THUMBNAILS_DIR, { recursive: true });
    try {
      await writeFile(staging, stdout);
      await rename(staging, target);
    } finally {
      await unlink(staging).catch(() => {});
    }
    return true;
  }).catch(() => false).finally(() => jobs.delete(name));
  jobs.set(name, task);
  worker = task;
  return task;
}

async function syncCoverThumbnails() {
  await mkdir(THUMBNAILS_DIR, { recursive: true });
  const covers = await opendir(COVERS_DIR);
  let ready = 0;
  let unavailable = 0;
  for await (const entry of covers) {
    if (!entry.isFile() || !isCoverName(entry.name)) continue;
    if (await prepareCoverThumbnail(entry.name)) ready++;
    else unavailable++;
  }
  const thumbnails = await opendir(THUMBNAILS_DIR);
  for await (const entry of thumbnails) {
    const name = entry.name.slice(0, -4);
    if (!entry.isFile() || !entry.name.endsWith('.jpg') || !isCoverName(name)) continue;
    const source = await stat(join(COVERS_DIR, name)).catch(() => null);
    if (!source?.isFile()) await prepareCoverThumbnail(name);
  }
  return { ready, unavailable };
}

function startCoverThumbnailMaintenance() {
  let scanning = false;
  const sync = async () => {
    if (scanning) return;
    scanning = true;
    try { await syncCoverThumbnails(); }
    catch (error) { console.warn('Cover thumbnail maintenance:', error.message); }
    finally { scanning = false; }
  };
  try {
    const watcher = watch(COVERS_DIR, { persistent: false }, (_event, name) => {
      if (jobs.size < 64) void prepareCoverThumbnail(name);
    });
    watcher.on('error', error => console.warn('Cover thumbnail watcher:', error.message));
  } catch (error) {
    console.warn('Cover thumbnail watcher:', error.message);
  }
  setTimeout(sync, 30_000).unref();
  setInterval(sync, 3_600_000).unref();
}

function notFound(_req, res) {
  res.writeHead(404, { 'Cache-Control': 'no-store' }).end();
}

async function serveCoverThumbnail(req, res, encodedName) {
  let name;
  try { name = decodeURIComponent(encodedName); }
  catch { name = ' '; }
  if (!isCoverName(name)) return notFound(req, res);
  const source = await stat(join(COVERS_DIR, name)).catch(() => null);
  if (!source?.isFile() || !await currentThumbnail(name, source)) return notFound(req, res);

  serveFile(req, res, thumbnailPath(name), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
    onNotFound: notFound,
  });
}

if (require.main === module) {
  syncCoverThumbnails().then(console.log).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { prepareCoverThumbnail, serveCoverThumbnail, startCoverThumbnailMaintenance };
