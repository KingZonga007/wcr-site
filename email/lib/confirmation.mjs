import { CONFIG } from './config.mjs';
import { makeToken } from './token.mjs';
import { renderEmail } from './template.mjs';
import { sendEmail } from './send.mjs';
import { query, logEvent } from './db.mjs';
import { blockedReason } from './budget.mjs';

export const CONFIRM_SUBJECT = 'Confirm your email for West Coast Revival';

export function confirmationMarkdown(confirmUrl) {
  return `## Confirm your email\n\nYou're almost done. Tap the button below to confirm, and you'll start getting new songs, free charts and the Morning Devotional.\n\n[Confirm my email](${confirmUrl}){button}\n\nIf you didn't sign up for this, you can ignore this email.`;
}

// Sends the confirmation email to a pending subscriber, under the daily budget.
// The send is claimed in the database first (confirm_sent_at), so the signup endpoint and
// the scheduled job can never both send it. A pending subscriber who signs up again gets a
// fresh one if the last was over an hour ago (resend: true).
// Returns 'sent' | 'deferred' (budget or time; the scheduled job sends it later) | 'skipped' | 'failed' | 'limited'.
export async function sendConfirmationEmail(subscriber, { resend = false } = {}) {
  if (await blockedReason('high')) return 'deferred';
  const { rows } = await query(
    `update subscribers set confirm_sent_at = now()
     where id = $1 and status = 'pending'
       and (confirm_sent_at is null or ($2 and confirm_sent_at < now() - interval '1 hour'))
     returning id, email, confirm_sent_at`,
    [subscriber.id, resend]
  );
  if (!rows[0]) return 'skipped';
  const token = makeToken(subscriber.id, 'confirm');
  const confirmUrl = `${CONFIG.siteUrl}/api/confirm?token=${encodeURIComponent(token)}`;
  const { html, text } = renderEmail({ campaignId: 'confirm', bodyMarkdown: confirmationMarkdown(confirmUrl) });
  try {
    const { messageId } = await sendEmail({ to: rows[0].email, subject: CONFIRM_SUBJECT, html, text, kind: 'confirm' });
    await logEvent(subscriber.id, 'confirmation_sent', { messageId });
    return 'sent';
  } catch (err) {
    await logEvent(subscriber.id, 'confirmation_send_failed', { error: String(err) });
    // Hit a provider limit: release the claim so the scheduled job retries. Other errors
    // (a rejected address) are not retried.
    if (err.limited) {
      await query(`update subscribers set confirm_sent_at = null where id = $1`, [subscriber.id]);
      return 'limited';
    }
    return 'failed';
  }
}

// Scheduled job: confirmations that waited for budget (or came from the Netlify Forms
// import), oldest signups first.
export async function sendPendingConfirmations() {
  const { rows } = await query(
    `select id from subscribers where status = 'pending' and confirm_sent_at is null order by created_at limit 200`
  );
  let sent = 0;
  for (const s of rows) {
    const r = await sendConfirmationEmail(s);
    if (r === 'sent') sent++;
    if (r === 'deferred' || r === 'limited') break;
  }
  return { sent, waiting: rows.length - sent };
}
