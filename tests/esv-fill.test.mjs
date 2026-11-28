// Tests for scripts/fill-esv.mjs: stores ESV text for new episodes' readings, within the verse cap.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plan, toEntry, fill } from '../scripts/fill-esv.mjs';

const eps = [
  { number: 156, scripture: ['Luke 6:38', 'Isaiah 55:1-3'] },
  { number: 155, scripture: ['Revelation 22'] },
  { number: 120, scripture: ['John 3:16'] }, // older than the cutoff: never filled
];

test('plans only missing references from episodes at or after the cutoff, newest first', () => {
  const store = { 'Luke 6:38': { verses: [{ n: 38, text: 'x' }] } };
  assert.deepEqual(plan(eps, store, 125), ['Isaiah 55:1-3', 'Revelation 22']);
});

test('a whole chapter keeps the first 12 verses and records the last verse number', () => {
  const verses = Array.from({ length: 21 }, (_, i) => ({ n: i + 1, text: `v${i + 1}` }));
  const e = toEntry('Revelation 22', verses);
  assert.equal(e.verses.length, 12);
  assert.equal(e.more, 21);
  assert.deepEqual(toEntry('Isaiah 55:1-3', verses.slice(0, 3)), { verses: verses.slice(0, 3) });
});

test('fills from the site API, stops before the verse cap, and reports what it skipped', async () => {
  const calls = [];
  const fetchVerses = async (ref) => {
    calls.push(ref);
    if (ref === 'Luke 6:38') return [{ n: 38, text: 'Give' }];
    if (ref === 'Isaiah 55:1-3') return [1, 2, 3].map((n) => ({ n, text: `Isa ${n}` }));
    return Array.from({ length: 21 }, (_, i) => ({ n: i + 1, text: `Rev ${i + 1}` }));
  };
  const store = {};
  const r = await fill({ episodes: eps, store, fetchVerses, cap: 10, from: 125 });
  assert.deepEqual(Object.keys(store), ['Luke 6:38', 'Isaiah 55:1-3']); // Revelation (12) would pass 10
  assert.deepEqual(r.added, ['Luke 6:38', 'Isaiah 55:1-3']);
  assert.deepEqual(r.skipped, ['Revelation 22']);
  assert.equal(r.total, 4);
  assert.ok(!calls.includes('John 3:16'));
});

test('an empty API answer stores nothing for that reference', async () => {
  const store = {};
  const r = await fill({ episodes: [eps[0]], store, fetchVerses: async () => [], cap: 450, from: 125 });
  assert.deepEqual(store, {});
  assert.deepEqual(r.failed, ['Luke 6:38', 'Isaiah 55:1-3']);
});
