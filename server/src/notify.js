// SMS via Africa's Talking (cheap + reliable in Kenya). Without credentials it just logs,
// and a failure here must never break a booking.
export function makeNotifier(cfg) {
  const { username, apiKey, senderId } = cfg.sms;
  return async function sendSms(phone, message) {
    if (!username || !apiKey) {
      console.log(`[sms:dry-run] to=+${phone} :: ${message}`);
      return { ok: true, dryRun: true };
    }
    try {
      const base = username === 'sandbox' ? 'api.sandbox.africastalking.com' : 'api.africastalking.com';
      const body = new URLSearchParams({ username, to: `+${phone}`, message });
      if (senderId) body.set('from', senderId);
      const r = await fetch(`https://${base}/version1/messaging`, {
        method: 'POST',
        headers: { apiKey, Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
        body
      });
      return { ok: r.ok };
    } catch (e) {
      console.error('[sms] failed', e.message);
      return { ok: false };
    }
  };
}
