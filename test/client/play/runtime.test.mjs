import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('play preserves runs, choices, undo, portals, rewards, dialogs and render ordering', () => {
  const source = readFileSync(new URL('./runtime-check.fixture', import.meta.url), 'utf8');
  const root = fileURLToPath(new URL('../../../public/js/', import.meta.url));
  const result = spawnSync(process.execPath, ['--experimental-vm-modules', '--input-type=module', '--eval', source, root], { encoding: 'utf8', timeout: 15000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const { digest, cases, exports } = JSON.parse(result.stdout);
  assert.equal(cases, 42);
  assert.equal(exports, 31);
  // Snapshot after removing the obsolete pulse controls and aligning the last-run save fixture.
  assert.equal(digest, '3c56e387e7a2be0fbfe7009f396eb6189bdb10137010f82ae7fc8a3e5b7e60b3');
});
