// Why a payment made through Stripe is not credited (the author's purchase
// of 9.12.2026: paid, the game still showing it waiting). Only reading, with
// the key the game has (the GitHub secret STRIPE_SECRET_KEY), it asks Stripe:
//   - where Stripe sends its events (GET /v1/webhook_endpoints and the newer
//     event destinations, GET /v2/core/event_destinations): the address
//     (host and path), whether it is on, which events, which payload;
//   - the latest events (GET /v1/events): their type, time and how many
//     addresses have not yet taken them (pending_webhooks);
//   - the latest Checkout Sessions (GET /v1/checkout/sessions): open,
//     complete or expired, paid or not, and whether they carry the game's
//     order number.
// The repository is public, so it prints neither the key nor anything of
// the account's owner or of a buyer (no e-mail, name, address or card):
// only types, states, times, amounts and the address the events go to.
// Run by .github/workflows/stripe-news.yml, or by hand with the variable set.
//
//   node tools/stripe-news.mjs

const key = String(process.env.STRIPE_SECRET_KEY ?? '').trim();
if (!key) {
  console.log('no key');
  process.exit(1);
}
const clean = (text) =>
  String(text ?? '')
    .replace(/\b(sk|rk|pk|whsec)_[A-Za-z0-9_*]+/g, '[key]')
    .replace(/[^\s@]+@[^\s@]+/g, '[e-mail]')
    .replace(/\d{6,}/g, '[number]')
    .slice(0, 600);
const when = (seconds) => (Number.isFinite(Number(seconds)) ? new Date(Number(seconds) * 1000).toISOString().replace('.000Z', 'Z') : '-');
const where = (url) => {
  try {
    const u = new URL(url);
    return clean(`${u.protocol}//${u.host}${u.pathname}${u.search ? ' (with a query)' : ''}`);
  } catch {
    return `not an address (${String(url ?? '').length} characters)`;
  }
};
const list = (items) => (Array.isArray(items) && items.length ? items.join(', ') : 'none');

async function ask(path, headers = {}) {
  const response = await fetch(`https://api.stripe.com${path}`, { headers: { Authorization: `Bearer ${key}`, ...headers } });
  const answer = await response.json().catch(() => null);
  return { status: response.status, answer };
}
const errorOf = (answer) => {
  const error = answer?.error ?? {};
  return [error.type, error.code].filter(Boolean).concat(`"${clean(error.message)}"`).join(', ');
};

const endpoints = await ask('/v1/webhook_endpoints?limit=20');
console.log(`GET /v1/webhook_endpoints: ${endpoints.status}`);
if (endpoints.status !== 200) console.log(`  error: ${errorOf(endpoints.answer)}`);
for (const point of endpoints.answer?.data ?? []) {
  console.log(`  - ${where(point.url)}`);
  console.log(`    status ${point.status}, livemode ${point.livemode}, api_version ${point.api_version ?? 'the account\'s'}, created ${when(point.created)}`);
  console.log(`    events: ${list(point.enabled_events)}`);
  if (point.application) console.log('    of a Connect application');
}
if (endpoints.status === 200 && !(endpoints.answer?.data ?? []).length) console.log('  none');

for (const version of [null, '2025-03-31.preview', '2024-09-30.acacia']) {
  const destinations = await ask('/v2/core/event_destinations?limit=20', version ? { 'Stripe-Version': version } : {});
  console.log(`\nGET /v2/core/event_destinations${version ? ` (Stripe-Version ${version})` : ''}: ${destinations.status}`);
  if (destinations.status !== 200) {
    console.log(`  error: ${errorOf(destinations.answer)}`);
    continue;
  }
  for (const place of destinations.answer?.data ?? []) {
    console.log(`  - type ${place.type}, status ${place.status}${place.status_details ? ` (${clean(JSON.stringify(place.status_details))})` : ''}, payload ${place.event_payload}, livemode ${place.livemode}`);
    console.log(`    events from: ${list(place.events_from)}, snapshot version ${place.snapshot_api_version ?? '-'}`);
    console.log(`    events: ${list(place.enabled_events)}`);
    if (place.webhook_endpoint) console.log(`    address: ${where(place.webhook_endpoint.url)}`);
  }
  if (!(destinations.answer?.data ?? []).length) console.log('  none');
  break;
}

const since = Math.floor(Date.now() / 1000) - 2 * 86400;
const events = await ask(`/v1/events?limit=30&created[gte]=${since}`);
console.log(`\nGET /v1/events (two days): ${events.status}`);
if (events.status !== 200) console.log(`  error: ${errorOf(events.answer)}`);
for (const event of events.answer?.data ?? []) {
  const object = event.data?.object ?? {};
  const about = object.object === 'checkout.session'
    ? `session ${object.status}/${object.payment_status}, ${object.amount_total} ${object.currency}, order number ${object.metadata?.order_id ? 'yes' : 'no'}`
    : object.object === 'payment_intent'
      ? `payment ${object.status}, ${object.amount} ${object.currency}, order number ${object.metadata?.order_id ? 'yes' : 'no'}`
      : object.object === 'charge'
        ? `charge ${object.status}, ${object.amount} ${object.currency}, paid ${object.paid}`
        : object.object ?? '-';
  console.log(`  ${when(event.created)} ${event.type}: ${about}; not yet taken by ${event.pending_webhooks} address(es), livemode ${event.livemode}`);
}

const sessions = await ask('/v1/checkout/sessions?limit=6');
console.log(`\nGET /v1/checkout/sessions: ${sessions.status}`);
if (sessions.status !== 200) console.log(`  error: ${errorOf(sessions.answer)}`);
for (const session of sessions.answer?.data ?? []) {
  console.log(`  ${when(session.created)} ${session.status}/${session.payment_status}, ${session.amount_total} ${session.currency}, order number ${session.metadata?.order_id ? 'yes' : 'no'}, payment ${session.payment_intent ? 'yes' : 'no'}, livemode ${session.livemode}`);
}
