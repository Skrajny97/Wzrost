// Why Stripe does not take the game's orders (the author's first test
// purchase on 9.12.2026 ended with "Bramka płatności nie przyjęła
// zamówienia"). With the key the game has (the GitHub secret
// STRIPE_SECRET_KEY, as the Worker gets it) it asks Stripe, only reading:
//   - the account (GET /v1/account): whether it may take payments and pay
//     them out, what Stripe still wants to know (the names of the missing
//     fields, never their values) and the state of each way of paying;
// and then makes the orders the game makes for the smallest pack and for
// „Autorski Wgląd”, renewed and once (stripeGateway.create in
// src/server/payment-providers.js, the same fields through the same code),
// closing each Checkout Session at once if Stripe takes it, so nobody can pay
// it, and prints the ways of paying its page offers (BLIK is to be there for
// the one paid once). Then it asks for what a renewed pass needs of Stripe
// later, on a subscription that does not exist, and which of the news the
// game waits for Stripe sends. Stripe's error is printed as its
// type, code, parameter and words.
// The repository is public, so it prints neither the key nor anything of
// the account's owner (name, address, e-mail, telephone, bank): keys and
// e-mail addresses in Stripe's words are left out as well.
// Run by .github/workflows/stripe-check.yml, or by hand with the variable set.
//
//   node tools/stripe-check.mjs

import insight from '../data/insight.json' with { type: 'json' };
import payments from '../data/payments.json' with { type: 'json' };
import { STRIPE_EVENTS, stripeGateway } from '../src/server/payment-providers.js';

const key = String(process.env.STRIPE_SECRET_KEY ?? '').trim();
const [, prefix, mode] = key.match(/^(sk|rk|pk)_(live|test)_/) ?? [];
const kind = prefix ? `${{ sk: 'secret', rk: 'restricted', pk: 'PUBLISHABLE, the wrong one' }[prefix]}, ${mode}` : key ? 'unknown' : 'none';
console.log(`key: ${kind}, ${key.length} characters`);
if (!key) process.exit(1);

// Stripe's words without keys, e-mail addresses and long numbers.
const clean = (text) =>
  String(text ?? '')
    .replace(/\b(sk|rk|pk|whsec)_[A-Za-z0-9_*]+/g, '[key]')
    .replace(/[^\s@]+@[^\s@]+/g, '[e-mail]')
    .replace(/\d{6,}/g, '[number]')
    .slice(0, 1200);
const errorOf = (answer) => {
  const error = answer?.error ?? {};
  return ['type', 'code', 'decline_code', 'param'].map((field) => error[field] && `${field} ${error[field]}`).filter(Boolean).concat(`"${clean(error.message)}"`).join(', ');
};

const api = 'https://api.stripe.com/v1';
const headers = { Authorization: `Bearer ${key}` };
const account = await fetch(`${api}/account`, { headers });
const about = await account.json().catch(() => null);
console.log(`\nGET /v1/account: ${account.status}`);
if (!account.ok) {
  console.log(`  error: ${errorOf(about)}`);
} else {
  const names = (list) => (Array.isArray(list) && list.length ? list.join(', ') : 'nothing');
  const requirements = about.requirements ?? {};
  console.log(`  country ${about.country}, currency ${about.default_currency}, type ${about.business_type ?? '-'}`);
  console.log(`  details submitted: ${about.details_submitted}, payments (charges_enabled): ${about.charges_enabled}, payouts: ${about.payouts_enabled}`);
  console.log(`  disabled because: ${requirements.disabled_reason ?? 'not disabled'}`);
  console.log(`  due now: ${names(requirements.currently_due)}`);
  console.log(`  past due: ${names(requirements.past_due)}`);
  console.log(`  being checked: ${names(requirements.pending_verification)}`);
  console.log(`  errors: ${names((requirements.errors ?? []).map((error) => `${error.requirement} (${error.code})`))}`);
  console.log(`  ways of paying: ${Object.entries(about.capabilities ?? {}).map(([name, state]) => `${name} ${state}`).join(', ') || 'none listed'}`);
}

// The game's own orders, through the game's code: the smallest pack's and the
// two of „Autorski Wgląd” (src/server/insight-pass.js).
const pack = payments.packs[0];
const pass = { amount: insight.price, currency: insight.currency, page: 'wglad' };
const orders = [
  { of: `the pack ${pack.id}`, amount: pack.price, currency: payments.currency, title: `Insight – Punkty Systemu: ${pack.points}` },
  { of: '„Autorski Wgląd” renewed', ...pass, every: insight.days, said: `Zamawiasz z obowiązkiem zapłaty. Płacisz teraz i co ${insight.days} dni, dopóki nie zrezygnujesz w grze.`, title: `Insight – Autorski Wgląd, co ${insight.days} dni` },
  { of: '„Autorski Wgląd” once', ...pass, title: `Insight – Autorski Wgląd, ${insight.days} dni` },
];
let request = null;
let reply = null;
const watched = async (url, init) => {
  request = { path: new URL(url).pathname, fields: [...new URLSearchParams(init.body).keys()] };
  const response = await fetch(url, init);
  reply = { status: response.status, answer: await response.clone().json().catch(() => null) };
  return response;
};
// The game's own log line carries Stripe's words as they are (with the
// key's last characters, when the key is refused): cleaned here too.
const log = console.error;
console.error = (...parts) => log(`  (the game's log) ${clean(parts.join(' '))}`);
for (const [index, { of, ...order }] of orders.entries()) {
  console.log(`\nthe order of ${of} (${order.amount} ${order.currency}), as the game makes it:`);
  request = null;
  reply = null;
  try {
    const made = await stripeGateway.create({ env: { STRIPE_SECRET_KEY: key }, orderId: `check-${Date.now().toString(36)}-${index}`, origin: 'https://insightrpg.com', lang: 'pl', ...order }, watched);
    console.log(`  taken (${reply?.status}): Stripe's page offers ${names2(reply?.answer?.payment_method_types)}`);
    await stripeGateway.cancel({ env: { STRIPE_SECRET_KEY: key }, ref: made.ref });
    console.log('  its Checkout Session closed at once, nobody can pay it');
  } catch (error) {
    console.log(`  ${request?.path ?? 'no call'} with ${request?.fields.join(', ') ?? '-'}`);
    console.log(`  not taken (${reply?.status ?? 'no answer'}): ${reply ? errorOf(reply.answer) : clean(error?.message ?? error)}`);
  }
}

// A key with limited rights ("restricted") must have these too; a 404 of
// something that is not there says that it has.
console.log('\nwhat the renewed „Autorski Wgląd” asks for later:');
for (const [what, method, path] of [
  ['its subscription', 'GET', '/subscriptions/sub_0check'],
  ['its payments', 'GET', '/invoices?limit=1'],
  ['its end', 'DELETE', '/subscriptions/sub_0check'],
  ['its refunds', 'GET', '/refunds?limit=1'],
]) {
  const response = await fetch(`${api}${path}`, { method, headers });
  const answer = await response.json().catch(() => null);
  const may = response.ok || response.status === 404;
  console.log(`  ${what} (${method}): ${response.status} → ${may ? 'ACCESS OK' : `NO ACCESS, ${errorOf(answer)}`}`);
}

// Where Stripe sends its news, whole or thin, and which of the game's each
// place does not get. The renewals work without theirs too, only later, as the
// game asks about each by itself (insight-pass.js).
const places = await fetch('https://api.stripe.com/v2/core/event_destinations', { headers: { ...headers, 'Stripe-Version': '2026-12-16.endive' } });
const { data: sent = [], error } = (await places.json().catch(() => null)) ?? {};
console.log(`\nwhere Stripe sends its news: ${places.status}${error ? ` ${errorOf({ error })}` : sent.length === 0 ? ', nowhere' : ''}`);
for (const { event_payload: shape, status, enabled_events: events = [] } of sent) {
  const missing = [...STRIPE_EVENTS].filter((type) => !['*', type, `v1.${type}`].some((name) => events.includes(name)));
  console.log(`  a place (${shape}, ${status}): ${missing.length > 0 ? `MISSING ${missing.join(', ')}` : 'all the news of the game'}`);
}

function names2(list) {
  return Array.isArray(list) && list.length ? list.join(', ') : 'nothing listed';
}
