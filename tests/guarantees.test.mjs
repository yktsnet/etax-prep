import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('docs/guarantees.md matches the Guarantee comments', () => {
  const done = spawnSync('python3', ['.claude/scripts/guarantees.py', 'list', '--check'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8',
  });
  assert.equal(done.status, 0, done.stderr);
});
