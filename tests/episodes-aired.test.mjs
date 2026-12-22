// Scheduled livestreams appear in the channel feed before they air. They must not reach
// episodes.json (and so recaps, devotionals and episode emails) until YouTube says the
// stream has ended. Run: npm run test:episodes
import test from 'node:test';
import assert from 'node:assert/strict';
import { AIRED_URL, airedInfo, fetchVideoDetails, youtubeVideoStatus } from '../src/lib/youtube-status.mjs';
import { keepAired, dropUnaired } from '../scripts/update-content.mjs';

const upcoming = { id: 'UP', snippet: { liveBroadcastContent: 'upcoming', publishedAt: '2026-12-15T04:00:00Z' }, liveStreamingDetails: { scheduledStartTime: '2026-12-22T13:30:00Z' } };
const liveNow = { id: 'LIVE', snippet: { liveBroadcastContent: 'live', publishedAt: '2026-12-15T04:00:00Z' }, liveStreamingDetails: { actualStartTime: '2026-12-17T13:30:00Z' } };
const ended = { id: 'DONE', snippet: { liveBroadcastContent: 'none', publishedAt: '2026-12-10T04:00:00Z' }, liveStreamingDetails: { actualStartTime: '2026-12-15T13:31:00Z', actualEndTime: '2026-12-15T14:40:00Z' } };
const upload = { id: 'VID', snippet: { liveBroadcastContent: 'none', publishedAt: '2026-12-12T18:00:00Z' } };
const details = new Map([ended, upcoming, liveNow, upload].map((v) => [v.id, v]));

const ep = (number, youtubeId, date = '2026-12-15') => ({ number, youtubeId, date, title: `Ep ${number}` });

test('a scheduled or live stream has not aired', () => {
  assert.equal(airedInfo(upcoming).aired, false);
  assert.equal(airedInfo(liveNow).aired, false);
  assert.equal(airedInfo(undefined).aired, false);
});

test('an ended stream has aired, dated the Arizona day it started', () => {
  assert.deepEqual(airedInfo(ended), { aired: true, date: '2026-12-15' });
  // 1am UTC on the 16th is still the 15th in Arizona
  const late = { ...ended, liveStreamingDetails: { actualStartTime: '2026-12-16T01:00:00Z', actualEndTime: '2026-12-16T02:00:00Z' } };
  assert.equal(airedInfo(late).date, '2026-12-15');
});

test('a regular upload has aired on its publish day', () => {
  assert.deepEqual(airedInfo(upload), { aired: true, date: '2026-12-12' });
});

test('keepAired drops scheduled, live and unknown videos and uses the air date', () => {
  const out = keepAired([ep(160, 'DONE', '2026-12-10'), ep(162, 'UP'), ep(163, 'LIVE'), ep(164, 'MISSING'), null], details);
  assert.deepEqual(out.map((e) => [e.number, e.date]), [[160, '2026-12-15']]);
});

test('dropUnaired removes stored episodes YouTube says are scheduled or live, and keeps the rest', () => {
  const out = dropUnaired([ep(163, 'UP'), ep(162, 'LIVE'), ep(161, 'DONE'), ep(160, 'GONE')], details);
  assert.deepEqual(out.map((e) => e.number), [161, 160]);
});

const airedFile = (updated, items) => async (url) => {
  assert.equal(url, AIRED_URL);
  return { ok: true, json: async () => ({ updated, items }) };
};

test('without a key, fetchVideoDetails reads uploadinator aired.json', async () => {
  const now = Date.parse('2026-12-22T15:00:00Z');
  const { id: _a, ...endedItem } = ended;
  const { id: _b, ...upcomingItem } = upcoming;
  const map = await fetchVideoDetails(['DONE', 'UP', 'OTHER'], { key: '', now, fetch: airedFile('2026-12-22T14:10:00Z', { DONE: endedItem, UP: upcomingItem }) });
  assert.deepEqual([...map.keys()], ['DONE', 'UP']);
  assert.deepEqual(airedInfo(map.get('DONE')), { aired: true, date: '2026-12-15' });
  assert.equal(airedInfo(map.get('UP')).aired, false);
  assert.equal(await youtubeVideoStatus('DONE', { key: '', now, fetch: airedFile('2026-12-22T14:10:00Z', { DONE: endedItem }) }), 'available');
});

test('without a key, a stale or missing aired.json holds everything back', async () => {
  const now = Date.parse('2026-12-22T15:00:00Z');
  await assert.rejects(fetchVideoDetails(['A'], { key: '', now, fetch: airedFile('2026-12-22T08:00:00Z', {}) }), /stale/);
  await assert.rejects(fetchVideoDetails(['A'], { key: '', now, fetch: airedFile(undefined, {}) }), /stale/);
  await assert.rejects(fetchVideoDetails(['A'], { key: '', now, fetch: async () => ({ ok: false, status: 404 }) }), /aired.json 404/);
});

test('fetchVideoDetails fails on an API error', async () => {
  const bad = async () => ({ ok: false, status: 403, text: async () => 'quota' });
  await assert.rejects(fetchVideoDetails(['A'], { key: 'k', fetch: bad }), /403/);
});

test('fetchVideoDetails asks in batches of 50 and maps by id', async () => {
  const calls = [];
  const fake = async (url) => {
    calls.push(url);
    const ids = new URL(url).searchParams.get('id').split(',');
    return { ok: true, json: async () => ({ items: ids.map((id) => ({ id, snippet: { liveBroadcastContent: 'none', publishedAt: '2026-12-01T00:00:00Z' } })) }) };
  };
  const ids = Array.from({ length: 60 }, (_, i) => `v${i}`);
  const map = await fetchVideoDetails(ids, { key: 'k', fetch: fake });
  assert.equal(calls.length, 2);
  assert.equal(map.size, 60);
  assert.match(calls[0], /part=snippet%2CliveStreamingDetails|part=snippet,liveStreamingDetails/);
});

test('youtubeVideoStatus: available only when YouTube confirms it aired; unknown on any failure', async () => {
  const reply = (item) => async () => ({ ok: true, json: async () => ({ items: item ? [item] : [] }) });
  assert.equal(await youtubeVideoStatus('DONE', { key: 'k', fetch: reply(ended) }), 'available');
  assert.equal(await youtubeVideoStatus('UP', { key: 'k', fetch: reply(upcoming) }), 'upcoming');
  assert.equal(await youtubeVideoStatus('LIVE', { key: 'k', fetch: reply(liveNow) }), 'live');
  assert.equal(await youtubeVideoStatus('X', { key: 'k', fetch: reply(null) }), 'unknown');
  assert.equal(await youtubeVideoStatus('X', { key: 'k', fetch: async () => { throw new Error('net'); } }), 'unknown');
  assert.equal(await youtubeVideoStatus('X', { key: '', fetch: async () => { throw new Error('net'); } }), 'unknown');
});
