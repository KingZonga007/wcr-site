import { Resend } from 'resend';
import { CONFIG } from './config.mjs';
import { logEvent } from './db.mjs';

let client;
function getClient() {
  if (!client) client = new Resend(CONFIG.emailApiKey);
  return client;
}

// One function all sending paths call, so swapping providers later (Postmark, SES)
// means rewriting this file only. Every successful send is logged as a 'sent' event,
// which is what the daily budget counts (budget.mjs).
//
// Throws on failure. err.limited is true for rate-limit and daily-quota errors: the
// caller should release its reservation and stop, so a later run retries.
export async function sendEmail({ to, subject, html, text, unsubscribeUrl, kind = 'email', attachments }) {
  const headers = {};
  if (unsubscribeUrl) {
    headers['List-Unsubscribe'] = `<${unsubscribeUrl}>`;
    headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
  }
  const { data, error } = await getClient().emails.send({
    from: `${CONFIG.fromName} <${CONFIG.fromEmail}>`,
    to,
    reply_to: CONFIG.replyTo,
    subject,
    html,
    text,
    headers,
    ...(attachments ? { attachments } : {}),
  });
  if (error) {
    const err = new Error(`sendEmail failed: ${error.message || JSON.stringify(error)}`);
    err.limited = error.statusCode === 429 || /rate_limit|quota/i.test(`${error.name} ${error.message}`);
    throw err;
  }
  await logEvent(null, 'sent', { kind, messageId: data?.id });
  return { messageId: data?.id };
}
