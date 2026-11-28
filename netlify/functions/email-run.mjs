// Scheduled every 15 minutes: confirmations, welcome steps, then release, episode/video,
// digest and regular campaigns, under the daily budget (email/lib/runner.mjs).
// Netlify runs scheduled functions on the published deploy only, with a 30-second limit.
import { runAll, summarize, logRun } from '../../email/lib/runner.mjs';
import { closePool, logEvent } from '../../email/lib/db.mjs';

export default async () => {
  if (!process.env.EMAIL_DATABASE_URL || !process.env.EMAIL_API_KEY) {
    console.log('email-run: not configured yet');
    return;
  }
  try {
    const report = await runAll({ deadline: Date.now() + 23000 });
    console.log('email-run:', summarize(report));
    await logRun(report);
  } catch (err) {
    console.error('email-run failed:', err.message);
    try {
      await logEvent(null, 'run_failed', { error: String(err.message).slice(0, 300) });
    } catch {}
  } finally {
    await closePool();
  }
};

export const config = { schedule: '*/15 * * * *' };
