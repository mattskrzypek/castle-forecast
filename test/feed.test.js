import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed } from '../src/feed.js';

const castle = {
  index: 4, block_x: 8, block_y: 4, captured: '2026-12-18T17:03:31Z', faction: 'Maraketh',
  account: 'Someone#1234', relative_strength: 0.5, commanders: 12,
  adjacent_castle_indices: [9, 2], flags: { UnderAttack: true },
};
const payload = (over = {}) => ({ data: [{ ...castle, ...over }], meta: { last_update: '2026-12-18T17:04:58Z' } });

test('turns a GGG payload into a snapshot keyed by castle index', () => {
  assert.deepEqual(parseFeed(payload()), {
    t: '2026-12-18T17:04:58Z',
    castles: { 4: { x: 8, y: 4, adj: [2, 9], cap: '2026-12-18T17:03:31Z', f: 'Maraketh', a: 'Someone#1234', s: 0.5, c: 12, ua: true } },
  });
});

test('rejects an API error body instead of recording an empty war', () => {
  assert.throws(() => parseFeed({ error: { code: 1, message: 'Resource not found' } }), /Resource not found/);
  assert.throws(() => parseFeed({ data: [], meta: { last_update: '2026-12-18T17:04:58Z' } }), /no castles/);
});

test('rejects castles with unusable fields', () => {
  assert.throws(() => parseFeed(payload({ relative_strength: 'high' })), /relative_strength/);
  assert.throws(() => parseFeed(payload({ captured: 'yesterday' })), /captured/);
  assert.throws(() => parseFeed(payload({ index: '__proto__' })), /index/);
});
