// Weekly backup, Mondays 6:07am Arizona time: emails a CSV of every subscriber to
// info@ (which forwards to the WCR Gmail). Replaces the GitHub Actions pg_dump.
import { query, closePool, logEvent } from '../../email/lib/db.mjs';
import { sendEmail } from '../../email/lib/send.mjs';
import { CONFIG } from '../../email/lib/config.mjs';

const COLS = ['email', 'status', 'tags', 'source', 'song', 'utm_source', 'utm_medium', 'utm_campaign',
  'consent_text', 'consent_ip', 'created_at', 'confirm_sent_at', 'confirmed_at', 'unsubscribed_at', 'last_sent_at'];

export function toCsv(rows) {
  const cell = (v) => {
    if (v == null) return '';
    const s = Array.isArray(v) ? v.join(';') : v instanceof Date ? v.toISOString() : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [COLS.join(','), ...rows.map((r) => COLS.map((k) => cell(r[k])).join(','))].join('\n');
}

export default async () => {
  if (!process.env.EMAIL_DATABASE_URL || !process.env.EMAIL_API_KEY) return;
  try {
    const { rows } = await query('select * from subscribers order by created_at');
    const counts = rows.reduce((m, r) => ((m[r.status] = (m[r.status] || 0) + 1), m), {});
    const summary = Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join(', ') || 'no subscribers yet';
    const date = new Date().toISOString().slice(0, 10);
    await sendEmail({
      to: process.env.BACKUP_TO || CONFIG.replyTo,
      subject: `WCR email list backup ${date}`,
      text: `Weekly backup of the WCR email list, attached as CSV.\n\n${summary}\n\nKeep this private. It contains subscriber email addresses.`,
      html: `<p>Weekly backup of the WCR email list, attached as CSV.</p><p>${summary}</p><p>Keep this private. It contains subscriber email addresses.</p>`,
      attachments: [{ filename: `wcr-subscribers-${date}.csv`, content: Buffer.from(toCsv(rows)).toString('base64') }],
      kind: 'backup',
    });
  } catch (err) {
    console.error('email-backup failed:', err.message);
    try {
      await logEvent(null, 'backup_failed', { error: String(err.message).slice(0, 300) });
    } catch {}
  } finally {
    await closePool();
  }
};

export const config = { schedule: '7 13 * * 1' };
