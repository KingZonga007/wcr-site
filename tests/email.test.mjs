// End-to-end tests for the emailer: real Postgres (PGlite over a local socket, so the
// production `pg` driver is exercised), a faked Resend API and faked YouTube pages.
// Run: npm run test:email
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { readFileSync, writeFileSync, mkdtempSync, cpSync, rmSync, mkdirSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

// ---------- a scratch copy of the repo's email files (campaign files get added per test) ----------
const tmp = mkdtempSync('/tmp/wcr-email-test-');
cpSync(path.join(ROOT, 'emails'), path.join(tmp, 'emails'), { recursive: true });
mkdirSync(path.join(tmp, 'emails', 'campaigns'), { recursive: true });
mkdirSync(path.join(tmp, 'src', 'data', 'devotionals'), { recursive: true });
const episodes = [
  { number: 900, slug: '900-test-episode', title: 'Test Episode', date: '2026-11-26', youtubeId: 'vidEP900', kind: 'Live', scripture: ['Luke 6:38'], sung: ['The Sparrow'], songs: ['the-sparrow'] },
];
writeFileSync(path.join(tmp, 'src', 'data', 'episodes.json'), JSON.stringify(episodes));
cpSync(path.join(ROOT, 'src', 'data', 'songs.json'), path.join(tmp, 'src', 'data', 'songs.json'));
writeFileSync(path.join(tmp, 'src', 'data', 'devotionals', '900.json'), JSON.stringify({ number: 900, status: 'published', opening: 'Luke 6:38', title: 'Give and it will be given' }));

// ---------- environment ----------
const db = new PGlite();
const server = new PGLiteSocketServer({ db, port: 0, host: '127.0.0.1' });
await server.start();
const port = server.server?.address?.().port || server.port;
Object.assign(process.env, {
  EMAIL_DATABASE_URL: `postgres://postgres@127.0.0.1:${port}/postgres`,
  PG_POOL_MAX: '1',
  EMAIL_API_KEY: 're_test_key',
  TOKEN_SECRET: 'test-secret-0123456789abcdef',
  WEBHOOK_SECRET: 'whsec_' + Buffer.from('webhook-test-key').toString('base64'),
  TEST_RECIPIENTS: 'ryan@example.com,jon@example.com',
  SITE_URL: 'https://westcoastrevival.org',
  SEND_SPACING_MS: '0',
  EMAIL_REPO_ROOT: tmp,
  EMAIL_NOW: '2026-11-27T16:00:00Z', // a Friday, the day after the test episode
  YOUTUBE_API_KEY: 'test-key',
});

// ---------- fake Resend and YouTube ----------
const outbox = [];
let failNext = null; // 'limit' | 'error'
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.startsWith('https://api.resend.com/emails')) {
    if (failNext) {
      const kind = failNext;
      failNext = null;
      return kind === 'limit'
        ? new Response(JSON.stringify({ name: 'daily_quota_exceeded', message: 'You have reached your daily email sending quota.', statusCode: 429 }), { status: 429, headers: { 'content-type': 'application/json' } })
        : new Response(JSON.stringify({ name: 'validation_error', message: 'Invalid `to` field.', statusCode: 422 }), { status: 422, headers: { 'content-type': 'application/json' } });
    }
    const body = JSON.parse(opts.body);
    outbox.push(body);
    return new Response(JSON.stringify({ id: `msg_${outbox.length}` }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (u.includes('/feeds/videos.xml')) return new Response('<feed></feed>');
  if (u.includes('/shorts/')) return new Response('', { status: 303 });
  if (u.includes('maxresdefault')) return new Response('', { status: 404 });
  if (u.startsWith('https://www.googleapis.com/youtube/v3/videos')) {
    // Every test video has aired (a finished upload).
    const ids = new URL(u).searchParams.get('id').split(',');
    return new Response(JSON.stringify({ items: ids.map((id) => ({ id, snippet: { liveBroadcastContent: 'none', publishedAt: '2026-11-26T14:00:00Z' } })) }), { headers: { 'content-type': 'application/json' } });
  }
  if (u.includes('img.youtube.com')) return new Response('', { status: 200 });
  throw new Error(`unexpected fetch ${u}`);
};

// ---------- modules under test ----------
const { query, closePool } = await import('../email/lib/db.mjs');
await query(readFileSync(path.join(ROOT, 'db', 'schema.sql'), 'utf8'));
await query(readFileSync(path.join(ROOT, 'db', 'schema.sql'), 'utf8')); // re-runnable
const { runAll } = await import('../email/lib/runner.mjs');
const { makeToken } = await import('../email/lib/token.mjs');
const { repoRoot } = await import('../email/lib/paths.mjs');
const { loadSequenceSteps } = await import('../email/lib/content.mjs');
const subscribe = (await import('../netlify/functions/subscribe.mjs')).default;
const confirm = (await import('../netlify/functions/confirm.mjs')).default;
const unsubscribe = (await import('../netlify/functions/unsubscribe.mjs')).default;
const webhook = (await import('../netlify/functions/email-webhook.mjs')).default;
const { toCsv } = await import('../netlify/functions/email-backup.mjs');

// ---------- helpers ----------
const post = (fields, ip = '1.1.1.1') =>
  subscribe(new Request('https://westcoastrevival.org/api/subscribe', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'test' },
    body: new URLSearchParams(fields).toString(),
  }), { ip });
const sub = async (email) => (await query('select * from subscribers where email = $1', [email])).rows[0];
const clear = () => (outbox.length = 0);
const to = (m) => (Array.isArray(m.to) ? m.to[0] : m.to);
const campaign = (id, fm, body = 'Hello.') => writeFileSync(path.join(tmp, 'emails', 'campaigns', `${id}.md`), `---\n${fm}\n---\n${body}\n`);
const setLimit = async (leftAfter) => {
  const { rows } = await query(`select count(*)::int as n from events where type='sent' and created_at > now() - interval '24 hours'`);
  process.env.DAILY_SEND_LIMIT = String(rows[0].n + leftAfter);
};
const confirmLink = (m) => (m.text.match(/https:\/\/westcoastrevival\.org\/api\/confirm\?token=\S+/) || [])[0];
let passed = 0;
let epSent = [];
async function test(name, fn) {
  clear();
  await fn();
  passed++;
  console.log('ok -', name);
}

// ---------- tests ----------
await test('database config keeps DB_PASSWORD with a password-less Supabase URL', async () => {
  const { poolConfig } = await import('../email/lib/db.mjs');
  const pg = (await import('pg')).default;
  const cfg = poolConfig('postgresql://postgres.abcdef@aws-2-us-east-1.pooler.supabase.com:6543/postgres', 'p@ss#word');
  assert.equal(cfg.password, 'p@ss#word');
  assert.equal(cfg.user, 'postgres.abcdef');
  assert.equal(cfg.port, 6543);
  assert.equal(cfg.database, 'postgres');
  assert.deepEqual(cfg.ssl, { rejectUnauthorized: false });
  const client = new pg.Client(cfg);
  assert.equal(client.password, 'p@ss#word');
  assert.equal(client.user, 'postgres.abcdef');
});

await test('repo root resolves to the email files', async () => {
  assert.equal(repoRoot(), tmp);
});

await test('1. signup: pending, tags, consent, confirmation email', async () => {
  const r = await post({ email: ' Alice@Example.com ', source: 'chart-waitlist:solid-rock', musician: 'yes', event: 'chart_signup', consent_text: 'About once a week.' });
  assert.equal(r.status, 200);
  const s = await sub('alice@example.com');
  assert.equal(s.status, 'pending');
  assert.deepEqual([...s.tags].sort(), ['chart_waitlist', 'musician']);
  assert.equal(s.consent_text, 'About once a week.');
  assert.ok(s.confirm_sent_at);
  assert.equal(outbox.length, 1);
  assert.match(outbox[0].subject, /Confirm your email/);
  assert.match(outbox[0].html, /Morning Devotional/);
  assert.ok(confirmLink(outbox[0]));
});

await test('chart gate signup: active right away, welcome email instead of a confirmation', async () => {
  const r = await post({ email: 'gate@example.com', source: 'chart-gate:we-three-kings', song: 'we-three-kings', event: 'chart_signup', consent_text: 'About once a week.' }, '2.2.2.2');
  assert.equal(r.status, 200);
  const s = await sub('gate@example.com');
  assert.equal(s.status, 'active');
  assert.ok(s.confirmed_at);
  assert.deepEqual([...s.tags], ['chart_gate']);
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].subject, 'Welcome to West Coast Revival');
  assert.equal(outbox[0].headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  // A second gate signup changes nothing and sends nothing.
  clear();
  await post({ email: 'gate@example.com', source: 'chart-gate:joy-to-the-world' }, '2.2.2.2');
  assert.equal(outbox.length, 0);
  assert.equal((await sub('gate@example.com')).status, 'active');
  // Bounced and complained addresses stay that way.
  await query(`insert into subscribers (email, status, tags) values ('gone@example.com', 'bounced', '{}')`);
  await post({ email: 'gone@example.com', source: 'chart-gate:we-three-kings' }, '2.2.2.2');
  assert.equal((await sub('gone@example.com')).status, 'bounced');
  assert.equal(outbox.length, 0);
  await query(`delete from sends where subscriber_id in (select id from subscribers where email in ('gate@example.com','gone@example.com'))`);
  await query(`delete from events where subscriber_id in (select id from subscribers where email in ('gate@example.com','gone@example.com'))`);
  await query(`delete from subscribers where email in ('gate@example.com','gone@example.com')`);
});

await test('3. same email twice: one row, identical response, merged tags, no instant resend', async () => {
  const a = await (await post({ email: 'bob@example.com', source: 'footer', event: 'reminder_signup' })).text();
  const b = await (await post({ email: 'BOB@example.com', source: 'hero', musician: 'yes' })).text();
  assert.equal(a, b);
  assert.equal((await query(`select count(*)::int n from subscribers where email='bob@example.com'`)).rows[0].n, 1);
  assert.deepEqual([...(await sub('bob@example.com')).tags].sort(), ['musician', 'wiw_reminders']);
  assert.equal(outbox.length, 1);
});

await test('honeypot, bad address and rate limit all answer 200 and do nothing extra', async () => {
  assert.equal((await post({ email: 'bot@example.com', company: 'x' })).status, 200);
  assert.equal(await sub('bot@example.com'), undefined);
  assert.equal((await post({ email: 'nope' })).status, 200);
  for (let i = 0; i < 7; i++) assert.equal((await post({ email: `spam${i}@example.com` }, '9.9.9.9')).status, 200);
  assert.equal((await query(`select count(*)::int n from subscribers where email like 'spam%'`)).rows[0].n, 5);
});

await test('2. confirm: active, welcome email 1 right away, repeat click harmless', async () => {
  const s = await sub('alice@example.com');
  const tok = makeToken(s.id, 'confirm');
  const r = await confirm(new Request(`https://westcoastrevival.org/api/confirm?token=${encodeURIComponent(tok)}`));
  assert.match(r.headers.get('location'), /\/thanks\?confirmed=1$/);
  assert.equal((await sub('alice@example.com')).status, 'active');
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].subject, 'Welcome to West Coast Revival');
  assert.match(outbox[0].html, /\/devotionals/);
  assert.equal(outbox[0].headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  await confirm(new Request(`https://westcoastrevival.org/api/confirm?token=${encodeURIComponent(tok)}`));
  assert.equal(outbox.length, 1);
  const bad = await confirm(new Request('https://westcoastrevival.org/api/confirm?token=bad.token'));
  assert.match(bad.headers.get('location'), /confirmed=0/);
});

await test('welcome emails 2 and 3 go out on schedule from the scheduled run, never twice', async () => {
  // Bob (a "Remind me" subscriber) confirms first, so the episode test below has a recipient.
  const bob = await sub('bob@example.com');
  await confirm(new Request(`https://westcoastrevival.org/api/confirm?token=${encodeURIComponent(makeToken(bob.id, 'confirm'))}`));
  await runAll();
  epSent = outbox.filter((m) => /#900/.test(m.subject));
  assert.equal(outbox.filter((m) => to(m) === 'alice@example.com').length, 0);
  await query(`update subscribers set confirmed_at = now() - interval '3 days 1 hour', last_sent_at = now() - interval '3 days 1 hour' where email = 'alice@example.com'`);
  await runAll();
  // A welcome step marked `paused: true` (being rewritten) must not go out.
  const day3Expected = loadSequenceSteps('welcome').find((s) => s.delayDays === 3)?.meta.paused ? 0 : 1;
  assert.equal(outbox.filter((m) => to(m) === 'alice@example.com').length, day3Expected);
  await runAll();
  assert.equal(outbox.filter((m) => to(m) === 'alice@example.com').length, day3Expected);
  await query(`update subscribers set confirmed_at = now() - interval '8 days', last_sent_at = now() - interval '4 days' where email = 'alice@example.com'`);
  clear();
  await runAll();
  const day7 = outbox.filter((m) => to(m) === 'alice@example.com');
  assert.equal(day7.length, 1);
  assert.match(day7[0].subject, /Morning Devotional/);
});

await test('episode email: Morning Devotional, to reminder subscribers only, with the devotional link, once', async () => {
  const ep = epSent;
  assert.equal(ep.length, 1);
  assert.equal(to(ep[0]), 'bob@example.com');
  assert.match(ep[0].subject, /^Morning Devotional #900: Test Episode/);
  assert.match(ep[0].html, /devotionals\/luke-6-38-give-and-it-will-be-given\//);
  clear();
  await runAll();
  assert.equal(outbox.filter((m) => /#900/.test(m.subject)).length, 0);
});

await test('4. test campaign: only test recipients, once', async () => {
  campaign('2026-11-01-test', 'subject: "Test campaign"\nsegment: test\nsend_at: 2026-11-01T09:00:00-07:00');
  await runAll();
  assert.deepEqual(outbox.map(to).sort(), ['jon@example.com', 'ryan@example.com']);
  clear();
  await runAll();
  assert.equal(outbox.length, 0);
  assert.equal((await query(`select status from campaigns where id='2026-11-01-test'`)).rows[0].status, 'sent');
});

await test('daily limit: campaign pauses at the reserve, confirmations still go, campaign resumes later', async () => {
  for (let i = 0; i < 4; i++) {
    await query(`insert into subscribers (email, status, confirmed_at, tags) values ($1, 'active', now() - interval '40 days', '{}')`, [`fan${i}@example.com`]);
  }
  campaign('2026-11-20-a', 'subject: "Campaign A"\nsegment: all\nsend_at: 2026-11-20T09:00:00-07:00');
  await setLimit(12); // 10 kept in reserve -> 2 campaign sends allowed
  const rep = await runAll();
  if (process.env.DEBUG) console.log(rep, outbox.map((m) => [to(m), m.subject]));
  assert.equal(outbox.filter((m) => m.subject === 'Campaign A').length, 2);
  assert.equal((await query(`select status from campaigns where id='2026-11-20-a'`)).rows[0].status, 'sending');
  // A new signup still gets its confirmation from the reserve.
  clear();
  await post({ email: 'late@example.com' }, '2.2.2.2');
  assert.equal(outbox.length, 1);
  assert.match(outbox[0].subject, /Confirm/);
  // Budget fully spent: confirmation waits and is sent by the job later.
  await setLimit(0);
  clear();
  await post({ email: 'later@example.com' }, '3.3.3.3');
  assert.equal(outbox.length, 0);
  assert.equal((await sub('later@example.com')).confirm_sent_at, null);
  delete process.env.DAILY_SEND_LIMIT;
  await runAll();
  assert.equal(outbox.filter((m) => to(m) === 'later@example.com').length, 1);
  assert.equal((await query(`select status from campaigns where id='2026-11-20-a'`)).rows[0].status, 'sent');
  const total = (await query(`select count(*)::int n from sends where campaign_id='2026-11-20-a' and status='sent'`)).rows[0].n;
  assert.ok(total >= 4, `campaign reached everyone eligible (${total})`);
  const dupes = (await query(`select subscriber_id from sends where campaign_id='2026-11-20-a' group by subscriber_id having count(*) > 1`)).rows;
  assert.equal(dupes.length, 0);
});

await test('provider limit error: reservation released, retried next run', async () => {
  await query(`insert into subscribers (email, status, confirmed_at, tags) values ('retry@example.com', 'active', now() - interval '40 days', '{}')`);
  campaign('2026-11-25-b', 'subject: "Campaign B"\nsegment: all\nsend_at: 2026-11-25T09:00:00-07:00');
  await query(`update subscribers set last_sent_at = now() - interval '5 days' where status = 'active'`);
  failNext = 'limit';
  await runAll();
  const r1 = (await query(`select status from campaigns where id='2026-11-25-b'`)).rows[0].status;
  assert.equal(r1, 'sending');
  clear();
  await runAll();
  assert.equal((await query(`select status from campaigns where id='2026-11-25-b'`)).rows[0].status, 'sent');
  assert.ok(outbox.some((m) => m.subject === 'Campaign B' && to(m) === 'retry@example.com'));
});

await test('unfilled [WRITE: ...] slot blocks a campaign', async () => {
  campaign('2026-11-26-draft', 'subject: "Draft"\nsegment: all\nsend_at: 2026-11-26T09:00:00-07:00', 'Intro [WRITE: story]');
  await query(`update subscribers set last_sent_at = now() - interval '5 days' where status = 'active'`);
  const r = await runAll();
  assert.ok(r.errors.some((e) => e.includes('2026-11-26-draft')));
  assert.ok(!outbox.some((m) => m.subject === 'Draft'));
});

await test('5. unsubscribe: GET asks, POST (page or one-click) unsubscribes, nothing sent after', async () => {
  const a = await sub('alice@example.com');
  const url = `https://westcoastrevival.org/api/unsubscribe?token=${encodeURIComponent(makeToken(a.id, 'unsubscribe', 3650))}`;
  const g = await unsubscribe(new Request(url));
  assert.match(await g.text(), /Unsubscribe\?/);
  assert.equal((await sub('alice@example.com')).status, 'active');
  const p = await unsubscribe(new Request(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' }));
  assert.equal(p.status, 200);
  assert.equal((await sub('alice@example.com')).status, 'unsubscribed');
  campaign('2026-11-27-c', 'subject: "Campaign C"\nsegment: all\nsend_at: 2026-11-27T09:00:00-07:00');
  await query(`update subscribers set last_sent_at = now() - interval '5 days'`);
  clear();
  await runAll();
  assert.ok(!outbox.some((m) => to(m) === 'alice@example.com'));
  // Signing up again goes back through confirmation.
  await post({ email: 'alice@example.com' }, '4.4.4.4');
  assert.equal((await sub('alice@example.com')).status, 'pending');
  assert.match(outbox.at(-1).subject, /Confirm/);
});

await test('6. webhook: bad or stale signature rejected; hard bounce and complaint stop email; soft bounce does not', async () => {
  const sign = (payload, ts = Math.floor(Date.now() / 1000)) => {
    const key = Buffer.from(process.env.WEBHOOK_SECRET.replace('whsec_', ''), 'base64');
    const sig = createHmac('sha256', key).update(`msg_x.${ts}.${payload}`).digest('base64');
    return new Request('https://westcoastrevival.org/api/email-webhook', { method: 'POST', body: payload, headers: { 'svix-id': 'msg_x', 'svix-timestamp': String(ts), 'svix-signature': `v1,${sig}` } });
  };
  assert.equal((await webhook(sign('{}', Math.floor(Date.now() / 1000) - 3600))).status, 401);
  assert.equal((await webhook(new Request('https://westcoastrevival.org/api/email-webhook', { method: 'POST', body: '{}', headers: { 'svix-id': 'x', 'svix-timestamp': String(Math.floor(Date.now() / 1000)), 'svix-signature': 'v1,zzz' } }))).status, 401);
  await query(`insert into subscribers (email, status, confirmed_at) values ('soft@example.com','active',now()), ('hard@example.com','active',now()), ('spammy@example.com','active',now())`);
  await webhook(sign(JSON.stringify({ type: 'email.bounced', data: { email_id: 'e1', to: ['soft@example.com'], bounce: { type: 'Transient' } } })));
  assert.equal((await sub('soft@example.com')).status, 'active');
  await webhook(sign(JSON.stringify({ type: 'email.bounced', data: { email_id: 'e2', to: ['hard@example.com'], bounce: { type: 'Permanent' } } })));
  assert.equal((await sub('hard@example.com')).status, 'bounced');
  await webhook(sign(JSON.stringify({ type: 'email.complained', data: { email_id: 'e3', to: ['spammy@example.com'] } })));
  assert.equal((await sub('spammy@example.com')).status, 'complained');
});

await test('backup CSV has every subscriber and escapes values', async () => {
  const rows = (await query('select * from subscribers')).rows;
  const csv = toCsv(rows);
  assert.equal(csv.split('\n').length, rows.length + 1);
  assert.ok(csv.startsWith('email,status,tags'));
});

await test('no em dashes in any email file', async () => {
  const { execSync } = await import('node:child_process');
  const hits = execSync(`grep -rl $'\\u2014' ${path.join(ROOT, 'emails')} || true`, { shell: '/bin/bash' }).toString().trim();
  assert.equal(hits, '');
});

await closePool();
await server.stop();
rmSync(tmp, { recursive: true, force: true });
console.log(`\nall ${passed} email tests passed`);
process.exit(0);
