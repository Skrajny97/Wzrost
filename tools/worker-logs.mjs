// What the live game's Worker wrote about Stripe's news in the last hours
// (Workers Logs, `observability` in wrangler.jsonc): whether Stripe's
// events reached /api/payments/notify/stripe and what the game answered
// (a wrong signature, an event it could not read, an order credited).
// Read with the deploy's token through Cloudflare's query API; the
// repository is public, so only the game's own lines about payments and
// the answers to Stripe's requests are printed, with numbers, keys and
// e-mail addresses left out.
// Run by .github/workflows/worker-logs.yml.
//
//   node tools/worker-logs.mjs [hours]

const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
if (!token || !account) {
  console.log('no token or account');
  process.exit(1);
}
const hours = Number(process.argv[2] ?? 6) || 6;
const clean = (text) =>
  String(text ?? '')
    .replace(/\b(sk|rk|pk|whsec)_[A-Za-z0-9_*]+/g, '[key]')
    .replace(/\b(cs|pi|ch|evt|dp|re)_[A-Za-z0-9_]+/g, '$1_…')
    .replace(/[^\s@"]+@[^\s@"]+/g, '[e-mail]')
    .replace(/\b[0-9a-f]{20,}\b/gi, '[number]')
    .replace(/\d{6,}/g, '[number]')
    .slice(0, 400);

async function query(needle) {
  const now = Date.now();
  const body = {
    queryId: `payments-${needle.replace(/\W+/g, '-')}`,
    timeframe: { from: now - hours * 3600 * 1000, to: now },
    view: 'events',
    limit: 100,
    parameters: {
      datasets: ['cloudflare-workers'],
      filters: [{ key: '$metadata.service', operation: 'eq', type: 'string', value: 'wzrost' }],
      needle: { value: needle, isRegex: false, matchCase: false },
    },
  };
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/workers/observability/telemetry/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const answer = await response.json().catch(() => null);
  console.log(`\n"${needle}" (${hours} h): ${response.status}`);
  if (!response.ok || answer?.success === false) {
    console.log(`  errors: ${clean(JSON.stringify(answer?.errors ?? answer).slice(0, 600))}`);
    return;
  }
  const events = answer?.result?.events?.events ?? answer?.result?.events ?? [];
  if (!Array.isArray(events) || events.length === 0) {
    console.log(`  nothing (result keys: ${Object.keys(answer?.result ?? {}).join(', ') || '-'})`);
    return;
  }
  for (const event of events.slice(0, 60)) {
    const meta = event.$metadata ?? {};
    const request = event.$workers?.event?.request ?? {};
    const status = event.$workers?.event?.response?.status ?? '';
    let path = '';
    try {
      path = request.url ? new URL(request.url).pathname : '';
    } catch {}
    const time = new Date(Number(event.timestamp ?? meta.timestamp ?? 0)).toISOString();
    const message = meta.message ?? event.source?.message ?? (typeof event.source === 'string' ? event.source : '');
    console.log(`  ${time} ${meta.level ?? meta.type ?? '-'} ${request.method ?? ''} ${clean(path)} ${status} ${clean(message)}`.replace(/\s+/g, ' '));
  }
}

await query('payment news');
await query('notify/stripe');
await query('stripe:');
