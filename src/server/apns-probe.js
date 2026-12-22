// One question to answer before the iPhone app's notifications are built:
// can a deployed Worker reach Apple's push service, which speaks only
// HTTP/2? The test version alone (APNS_PROBE, wrangler.jsonc env.test) sends
// it a made-up token for a made-up phone and answers with nothing but
// Apple's own error: {"status":403,"reason":"InvalidProviderToken"} means
// yes. Asks Apple at most once a minute. To be removed once answered.

import { ApiError, json } from './http.js';

let last = null;

async function ask() {
  try {
    const response = await fetch(`https://api.sandbox.push.apple.com/3/device/${'0'.repeat(64)}`, {
      method: 'POST',
      headers: { authorization: 'bearer made.up.token', 'apns-topic': 'com.insightrpg.app', 'apns-push-type': 'alert' },
      body: '{"aps":{}}',
      signal: AbortSignal.timeout(8000),
    });
    const answer = await response.json().catch(() => null);
    return { status: response.status, reason: String(answer?.reason ?? '').slice(0, 60) || null };
  } catch (error) {
    return { status: null, reason: null, error: String(error?.message).slice(0, 120) };
  }
}

export async function apnsProbe({ env, now }) {
  if (env.APNS_PROBE !== 'on') throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  if (!last || now - last.at > 60000) last = { at: now, ...(await ask()) };
  return json(last);
}
