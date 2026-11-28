// One scheduled pass, every 15 minutes (netlify/functions/email-run.mjs). Order is the
// priority order when the daily budget is short:
//   1. confirmations that waited for budget (and imported signups)
//   2. welcome sequence steps that are due
//   3. release campaigns
//   4. episode emails and new-video alerts
//   5. the Saturday digest
//   6. regular campaigns
// Lower-priority email also stops while budget.mjs keeps a reserve for 1 and 2.
// Everything is safe to re-run: each send is reserved in the database first.
import { query, logEvent } from './db.mjs';
import { sendPendingConfirmations } from './confirmation.mjs';
import { sendDueSequenceSteps } from './sequenceRunner.mjs';
import { claimCampaign, deliverCampaign } from './campaignSender.mjs';
import { hasUnfilledMarkers } from './fill.mjs';
import { budgetLeft, outOfTime, setDeadline } from './budget.mjs';
import { CONFIG } from './config.mjs';
import { upsertCampaigns } from '../../scripts/email/send-due.mjs';
import { detectTriggered } from '../../scripts/email/send-triggered.mjs';

const PRIORITY = [['release'], ['wiw_episode', 'video'], ['wiw_digest'], ['campaign']];

async function sendDueKinds(kinds, filesById, report) {
  const { rows } = await query(
    `select * from campaigns where kind = any($1) and status in ('scheduled', 'sending') and send_at <= now() order by send_at`,
    [kinds]
  );
  for (const c of rows) {
    if (outOfTime()) return;
    let content = c.content;
    if (c.kind === 'campaign' || c.kind === 'release') {
      const file = filesById.get(c.id);
      if (!file) {
        report.errors.push(`${c.id}: due but its file is missing`);
        continue;
      }
      if (hasUnfilledMarkers(`${file.subject}\n${file.body}`)) {
        report.errors.push(`${c.id}: still has [WRITE: ...] or {{...}} placeholders, not sending`);
        continue;
      }
      content = { body: file.body, meta: file.meta };
    }
    if (!(await claimCampaign(c))) continue;
    const r = await deliverCampaign(c, content || {});
    report.campaigns += r.sent;
    if (!r.finished) report.paused.push(`${c.id} (${r.stoppedFor || 'waiting'})`);
  }
}

export async function runAll({ deadline = Infinity } = {}) {
  setDeadline(deadline);
  const report = { budget: await budgetLeft(), confirmations: 0, welcome: 0, campaigns: 0, paused: [], errors: [] };

  const conf = await sendPendingConfirmations();
  report.confirmations = conf.sent;

  const { rows: subs } = await query(
    `select id from subscribers where status = 'active' and confirmed_at > now() - interval '30 days' order by confirmed_at`
  );
  for (const s of subs) {
    if (outOfTime()) break;
    const r = await sendDueSequenceSteps(s.id);
    report.welcome += r.sent.length;
    if (r.stoppedFor) break;
  }

  let files = [];
  try {
    files = await upsertCampaigns();
  } catch (err) {
    report.errors.push(`campaign files: ${err.message}`);
  }
  try {
    await detectTriggered();
  } catch (err) {
    report.errors.push(`automatic emails: ${err.message}`);
  }
  const byId = new Map(files.map((f) => [f.id, f]));
  for (const kinds of PRIORITY) {
    if (outOfTime()) break;
    await sendDueKinds(kinds, byId, report);
  }

  // Upgrade trigger: a full-list campaign would take more than 3 days on the free plan.
  const { rows } = await query(`select count(*)::int as n from subscribers where status = 'active'`);
  report.active = rows[0].n;
  if (report.active > (CONFIG.dailySendLimit - CONFIG.priorityReserve) * 3) {
    report.errors.push(`${report.active} active subscribers: a campaign now takes more than 3 days. Time to upgrade Resend (Pro, $20/month) and raise DAILY_SEND_LIMIT.`);
  }
  report.budgetLeft = await budgetLeft();
  if (outOfTime()) report.paused.push('time limit reached, continuing next run');
  return report;
}

export function summarize(r) {
  return (
    `sent ${r.confirmations} confirmation, ${r.welcome} welcome, ${r.campaigns} campaign/automatic; ` +
    `budget ${r.budget} -> ${r.budgetLeft}; active ${r.active}` +
    (r.paused.length ? ` | paused: ${r.paused.join(', ')}` : '') +
    (r.errors.length ? ` | ${r.errors.join(' | ')}` : '')
  );
}

export async function logRun(r) {
  if (r.confirmations + r.welcome + r.campaigns > 0 || r.errors.length || r.paused.length) {
    await logEvent(null, 'run', { summary: summarize(r) });
  }
}
