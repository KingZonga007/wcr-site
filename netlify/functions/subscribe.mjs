import { normalizeEmail, isValidEmail, tagsFor, rateLimited, upsertSubscriber, skipsConfirmation, activateWithoutConfirmation } from '../../email/lib/subscribers.mjs';
import { sendDueSequenceSteps } from '../../email/lib/sequenceRunner.mjs';
import { sendConfirmationEmail } from '../../email/lib/confirmation.mjs';

// Always the same 200 answer (except a wrong method), so the endpoint can't reveal who is
// on the list or whether a request was rate limited.
const OK = () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export default async (req, context) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const params = new URLSearchParams(await req.text().catch(() => ''));
  const clip = (k, n = 200) => (params.get(k) || '').slice(0, n);

  // Honeypot: silently succeed without doing anything, so a bot can't tell it failed.
  if (clip('company')) return OK();
  const email = normalizeEmail(params.get('email'));
  if (!email || email.length > 254 || !isValidEmail(email)) return OK();

  const ip = context?.ip || req.headers.get('x-nf-client-connection-ip') || '';
  const userAgent = (req.headers.get('user-agent') || '').slice(0, 300);
  const source = clip('source') || 'unknown';
  const event = clip('event') || 'sign_up';

  try {
    if (await rateLimited({ ip, email })) return OK();
    const tags = tagsFor({ musician: params.get('musician') === 'yes', source, event });
    const { subscriber, isNew } = await upsertSubscriber({
      email,
      source,
      song: clip('song'),
      utmSource: clip('utm_source'),
      utmMedium: clip('utm_medium'),
      utmCampaign: clip('utm_campaign'),
      tags,
      consentText: clip('consent_text', 500),
      consentIp: ip,
      consentUserAgent: userAgent,
    });
    if (subscriber.status === 'pending' && skipsConfirmation(source)) {
      // Chart gate: active at once, and the welcome email goes out in place of a confirmation.
      if (await activateWithoutConfirmation(subscriber.id, source)) await sendDueSequenceSteps(subscriber.id);
    } else if (subscriber.status === 'pending') {
      // Pending (new, or re-subscribing after unsubscribing) gets a confirmation email now if
      // the daily budget allows; otherwise the scheduled job sends it later.
      await sendConfirmationEmail(subscriber, { resend: !isNew });
    }
  } catch (err) {
    console.error('subscribe failed:', err.message);
  }
  return OK();
};

export const config = { path: '/api/subscribe' };
