// Daily send budget (Resend free plan: 100 a day) and the scheduled run's time limit.
// Every successful send is logged as an event of type 'sent' by send.mjs, and the budget
// is the configured limit minus those in the last 24 hours, across every send path.
//
// Priority when the budget is short:
//   'high'   confirmations and welcome emails: may use the budget down to zero.
//   'normal' release, episode, video, digest and regular campaigns: stop while
//            CONFIG.priorityReserve sends are left, so signups are never starved.
// Within a scheduled run the order is confirmations, welcome, release, episode/video,
// digest, regular campaigns (see netlify/functions/email-run.mjs).
import { query } from './db.mjs';
import { CONFIG } from './config.mjs';

let deadline = Infinity;

// Scheduled Netlify functions stop at 30 seconds; the runner sets a deadline a little earlier.
export function setDeadline(ts) {
  deadline = ts;
}

export function outOfTime() {
  return Date.now() > deadline;
}

export async function sentLast24h() {
  const { rows } = await query(`select count(*)::int as n from events where type = 'sent' and created_at > now() - interval '24 hours'`);
  return rows[0].n;
}

export async function budgetLeft() {
  return Math.max(0, CONFIG.dailySendLimit - (await sentLast24h()));
}

// Returns null when a send may go ahead, else the reason it may not ('time limit' | 'daily limit').
export async function blockedReason(priority = 'normal') {
  if (outOfTime()) return 'time limit';
  const left = await budgetLeft();
  const floor = priority === 'high' ? 0 : CONFIG.priorityReserve;
  return left > floor ? null : 'daily limit';
}
