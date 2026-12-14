// Safaricom Daraja — M-Pesa Express (STK push). Modes: mock | sandbox | production.
import crypto from 'node:crypto';

const BASES = { sandbox: 'https://sandbox.safaricom.co.ke', production: 'https://api.safaricom.co.ke' };

const stamp = () => {
  const d = new Date(Date.now() + 3 * 3600_000); // Daraja expects EAT
  return d.toISOString().replace(/[-:T]/g, '').slice(0, 14);
};

export function makeMpesa(cfg) {
  const m = cfg.mpesa;
  let tokenCache = { token: null, exp: 0 };

  async function getToken() {
    if (tokenCache.token && Date.now() < tokenCache.exp) return tokenCache.token;
    const auth = Buffer.from(`${m.consumerKey}:${m.consumerSecret}`).toString('base64');
    const r = await fetch(`${BASES[m.mode]}/oauth/v1/generate?grant_type=client_credentials`, {
      headers: { Authorization: `Basic ${auth}` }
    });
    if (!r.ok) throw new Error(`Daraja auth failed (${r.status})`);
    const j = await r.json();
    tokenCache = { token: j.access_token, exp: Date.now() + (Number(j.expires_in) - 60) * 1000 };
    return tokenCache.token;
  }

  const password = (ts) => Buffer.from(`${m.shortcode}${m.passkey}${ts}`).toString('base64');
  const callbackUrl = () => `${m.callbackBase}/api/mpesa/callback/${m.callbackSecret}`;

  /** Ask the customer's phone to approve a payment. Returns the IDs used to match the callback. */
  async function stkPush({ phone, amount, reference, description }) {
    if (m.mode === 'mock') {
      return {
        merchantRequestId: `mock-m-${crypto.randomBytes(4).toString('hex')}`,
        checkoutRequestId: `ws_CO_mock_${crypto.randomBytes(8).toString('hex')}`
      };
    }
    const ts = stamp();
    const r = await fetch(`${BASES[m.mode]}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await getToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        BusinessShortCode: m.shortcode,
        Password: password(ts),
        Timestamp: ts,
        TransactionType: m.transactionType,
        Amount: Math.round(amount),
        PartyA: phone,
        PartyB: m.shortcode,
        PhoneNumber: phone,
        CallBackURL: callbackUrl(),
        AccountReference: String(reference).slice(0, 12),
        TransactionDesc: String(description).slice(0, 13)
      })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ResponseCode !== '0') {
      throw new Error(j.errorMessage || j.ResponseDescription || `STK push rejected (${r.status})`);
    }
    return { merchantRequestId: j.MerchantRequestID, checkoutRequestId: j.CheckoutRequestID };
  }

  /** Reconciliation: ask Safaricom what happened if the callback never arrived. */
  async function stkQuery(checkoutRequestId) {
    if (m.mode === 'mock') return null;
    const ts = stamp();
    const r = await fetch(`${BASES[m.mode]}/mpesa/stkpushquery/v1/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await getToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        BusinessShortCode: m.shortcode,
        Password: password(ts),
        Timestamp: ts,
        CheckoutRequestID: checkoutRequestId
      })
    });
    const j = await r.json().catch(() => ({}));
    // While the customer is still deciding Daraja replies with an error body and no ResultCode.
    if (j.ResultCode === undefined) return null;
    return { checkoutRequestId, resultCode: Number(j.ResultCode), resultDesc: j.ResultDesc };
  }

  return { stkPush, stkQuery, callbackUrl, mode: m.mode };
}

/** Normalise Safaricom's callback JSON into a flat object. Returns null if malformed. */
export function parseCallback(body) {
  const cb = body?.Body?.stkCallback;
  if (!cb || typeof cb.CheckoutRequestID !== 'string') return null;
  const items = cb.CallbackMetadata?.Item || [];
  const meta = Object.fromEntries(items.map((i) => [i.Name, i.Value]));
  return {
    merchantRequestId: cb.MerchantRequestID,
    checkoutRequestId: cb.CheckoutRequestID,
    resultCode: Number(cb.ResultCode),
    resultDesc: cb.ResultDesc,
    amount: meta.Amount !== undefined ? Number(meta.Amount) : null,
    receipt: meta.MpesaReceiptNumber ?? null,
    phone: meta.PhoneNumber !== undefined ? String(meta.PhoneNumber) : null
  };
}
