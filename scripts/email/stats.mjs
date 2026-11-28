#!/usr/bin/env node
// node scripts/email/stats.mjs
import { query, closePool } from '../../email/lib/db.mjs';
import { CONFIG } from '../../email/lib/config.mjs';
import { sentLast24h } from '../../email/lib/budget.mjs';

async function main() {
  const byStatus = await query(`select status, count(*)::int as n from subscribers group by status order by status`);
  console.log('By status:');
  for (const row of byStatus.rows) console.log(`  ${row.status}: ${row.n}`);

  const byTag = await query(`select unnest(tags) as tag, count(*)::int as n from subscribers where status = 'active' group by tag order by n desc`);
  console.log('\nActive subscribers by tag:');
  for (const row of byTag.rows) console.log(`  ${row.tag}: ${row.n}`);

  const newThisWeek = await query(`select count(*)::int as n from subscribers where created_at > now() - interval '7 days'`);
  console.log(`\nNew subscribers this week: ${newThisWeek.rows[0].n}`);

  const sent = await sentLast24h();
  const active = await query(`select count(*)::int as n from subscribers where status = 'active'`);
  const waiting = await query(`select count(*)::int as n from subscribers where status = 'pending' and confirm_sent_at is null`);
  console.log(`\nSent in the last 24 hours: ${sent} of ${CONFIG.dailySendLimit}`);
  console.log(`Active subscribers: ${active.rows[0].n}`);
  console.log(`Confirmations waiting for budget: ${waiting.rows[0].n}`);
  const perDay = CONFIG.dailySendLimit - CONFIG.priorityReserve;
  const days = Math.ceil(active.rows[0].n / perDay);
  if (days > 3) console.log(`UPGRADE: a full-list campaign now takes about ${days} days. Resend Pro is $20/month; then raise DAILY_SEND_LIMIT.`);

  const lastCampaign = await query(
    `select id, subject, segment, status, sent_count, sent_at from campaigns where status = 'sent' order by sent_at desc limit 1`
  );
  if (lastCampaign.rows[0]) {
    const c = lastCampaign.rows[0];
    console.log(`\nLast campaign: ${c.id} ("${c.subject}") sent to ${c.sent_count} (${c.segment}) at ${c.sent_at.toISOString()}`);
  } else {
    console.log('\nNo campaigns sent yet.');
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closePool);
