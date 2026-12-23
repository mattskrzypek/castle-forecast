import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pushData } from '../src/push.js';

const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function setup() {
  const base = mkdtempSync(join(tmpdir(), 'push-'));
  const remote = join(base, 'remote.git'), a = join(base, 'collector'), b = join(base, 'laptop');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  for (const dir of [a, b]) {
    execFileSync('git', ['clone', '-q', remote, dir], { stdio: 'ignore' });
    git(dir, 'config', 'user.name', 'T'); git(dir, 'config', 'user.email', 't@example.invalid');
    git(dir, 'checkout', '-q', '-B', 'main');
  }
  mkdirSync(join(a, 'data'));
  writeFileSync(join(a, 'data', 'x'), '1\n'); writeFileSync(join(a, 'code.js'), 'one\n');
  git(a, 'add', '-A'); git(a, 'commit', '-qm', 'start'); git(a, 'push', '-q', '-u', 'origin', 'main');
  git(b, 'pull', '-q', 'origin', 'main');
  return { remote, a, b };
}

test('new data reaches the remote, and nothing is pushed when nothing changed', () => {
  const { remote, a } = setup();
  writeFileSync(join(a, 'data', 'x'), '1\n2\n');
  assert.equal(pushData(a, 'data: test'), true);
  assert.equal(git(remote, 'show', 'main:data/x'), '1\n2');
  assert.equal(pushData(a, 'data: test'), false);
});

test('only data is committed, never other edits in the checkout', () => {
  const { remote, a } = setup();
  writeFileSync(join(a, 'data', 'x'), '2\n'); writeFileSync(join(a, 'stray'), 'secret\n');
  pushData(a, 'data: test');
  assert.deepEqual(git(remote, 'ls-tree', '-r', '--name-only', 'main').split('\n'), ['code.js', 'data/x']);
});

test('code pushed from elsewhere does not block the collector', () => {
  const { remote, a, b } = setup();
  writeFileSync(join(b, 'code.js'), 'two\n'); git(b, 'commit', '-qam', 'code'); git(b, 'push', '-q', 'origin', 'main');
  writeFileSync(join(a, 'data', 'x'), '3\n');
  assert.equal(pushData(a, 'data: test'), true);
  assert.equal(git(remote, 'show', 'main:data/x'), '3');
  assert.equal(git(remote, 'show', 'main:code.js'), 'two');
});

test('data committed during an outage goes out once the remote is back', () => {
  const { remote, a } = setup();
  writeFileSync(join(a, 'data', 'x'), '4\n');
  renameSync(remote, `${remote}.away`);
  assert.throws(() => pushData(a, 'data: test'));
  renameSync(`${remote}.away`, remote);
  assert.equal(pushData(a, 'data: test'), true);
  assert.equal(git(remote, 'show', 'main:data/x'), '4');
});
