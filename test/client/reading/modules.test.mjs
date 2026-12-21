import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const dir = new URL('../../../public/js/', import.meta.url);
test('dedicated mobile reader constrains original artwork and tables without shrinking prose', () => {
  const css = readFileSync(new URL('../css/mobile/app.css', dir), 'utf8');
  assert.match(css, /\.m-top > \*\s*\{[^}]*flex-shrink:\s*0/);
  assert.match(css, /\.m-top figure\s*\{[^}]*margin:\s*0 0/);
  assert.match(css, /\.m-top img\s*\{[^}]*max-width:\s*100%[^}]*height:\s*auto/);
  assert.match(css, /\.m-top table\s*\{[^}]*width:\s*100%[^}]*table-layout:\s*fixed/);
});

test('reading modules preserve their location, public exports and dependency targets', () => {
  const exports = {
    liveread: ['previewSection', 'setLiveReadVisible', 'renderLiveRead', 'initLiveRead'],
    'liveread-shared': ['TROPHY_SVG', 'BROKEN_SHIELD_SVG', 'terminalHeadingKey'],
  };
  for (const [name, names] of Object.entries(exports)) {
    assert.equal(existsSync(new URL(name + '.js', dir)), false);
    const source = readFileSync(new URL('reading/' + name + '.js', dir), 'utf8');
    assert.deepEqual([...source.matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)]
      .map(match => match[1]), names);
  }
  assert.equal(existsSync(new URL('reading.js', dir)), false);
  const moduleUrl = new URL('reading/liveread.js', dir);
  const source = readFileSync(moduleUrl, 'utf8');
  const imports = [...source.matchAll(/^import .*from '([^']+)';$/gm)]
    .map(match => fileURLToPath(new URL(match[1], moduleUrl)));
  assert.deepEqual(imports, ['core/state.js', 'core/section-labels.js', 'play.js', 'graph.js', 'i18n.js', 'core/util.js', 'reading/liveread-shared.js', 'reading/access.js', 'reading/content.js', 'reading/map-entry.js', 'reading/previous-entry.js', 'reading/source-flipbook.js', 'reading/source-sheet.js']
    .map(path => fileURLToPath(new URL(path, dir))));
});

test('mobile uses shared reader modules without importing the desktop reader', async () => {
  const sharedUrl = new URL('reading/liveread-shared.js', dir);
  const shared = readFileSync(sharedUrl, 'utf8');
  assert.doesNotMatch(shared, /^import\s|\bimport\s*\(/m);
  const mobileUrl = new URL('../mobile/js/reader.js', dir);
  const mobile = readFileSync(mobileUrl, 'utf8');
  assert.deepEqual([...mobile.matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)]
    .map(match => match[1]), ['renderReader']);
  const imports = [...mobile.matchAll(/^import[\s\S]*?from '([^']+)';$/gm)]
    .map(match => new URL(match[1], mobileUrl));
  const desktopImports = imports.filter(url => url.href.startsWith(dir.href));
  assert.deepEqual(desktopImports.map(url => url.href),
    ['core/state.js', 'graph.js', 'core/section-labels.js', 'ui-helpers/confirm.js', 'core/graph-library.js', 'progression/floaties.js', 'i18n.js', 'reading/liveread-shared.js', 'reading/access.js', 'reading/content.js', 'reading/map-entry.js', 'reading/previous-entry.js', 'reading/source-flipbook.js', 'reading/source-sheet.js'].map(path => new URL(path, dir).href));
  const module = await import(sharedUrl);
  assert.equal(module.terminalHeadingKey(true), 'liveread.victory_heading');
  assert.equal(module.terminalHeadingKey(false), 'liveread.death_heading');
  assert.match(module.TROPHY_SVG, /<svg class="end-icon"/);
  assert.match(module.BROKEN_SHIELD_SVG, /<svg class="end-icon"/);
});

test('relocated desktop reader still loads, prefetches and commits sections', () => {
  const fixture = readFileSync(new URL('./runtime.fixture', import.meta.url), 'utf8');
  const path = fileURLToPath(new URL('reading/liveread.js', dir));
  const result = spawnSync(process.execPath, ['--experimental-vm-modules', '--input-type=module', '--eval', fixture, path], { encoding: 'utf8', timeout: 15000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
