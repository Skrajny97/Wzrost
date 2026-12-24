// The gateways the payments for Punkty Systemu go through (payments.js), by
// the name PAYMENTS gives (features.js). A gateway makes a payment for an
// order (`create`), reads its own signed news of the payment (`verify`),
// answers that news as it expects (`answer`) and gives the money back
// (`refund`). `ready` says whether the deployment has what the gateway needs;
// a gateway that is not ready is as off. Keys are Worker secrets from the
// GitHub secrets, never in the code.
//
// "autopay" is Autopay (805 D, the gateway an unregistered activity can
// have; DECISIONS.md, "Płatności: odpowiedzi autora 804–808"), by its
// documentation (developers.autopay.pl, "Bramka płatnicza", 11.11.2026):
// the payment is started from the server ("przedtransakcja"), which gets the
// address of Autopay's page where the player pays by BLIK or a transfer; the
// payment's news (ITN) comes as a form field `transactions` of XML in
// Base64, signed with SHA-256 of the values and the shared key; the answer
// is a signed XML confirmation; a refund is asked for through its
// settlement API and done by Autopay within half an hour. Its settings:
// AUTOPAY_SERVICE_ID and AUTOPAY_SHARED_KEY (secrets) and AUTOPAY_HOST, the
// gateway's address (testpay on the test version, pay in the game).
//
// "stripe" is Stripe (1589 B: the Punkty Systemu bought on the game's page
// in a browser, by card, BLIK, Apple Pay or Google Pay; never in the app
// from the Sklep Play, which sells only through Google Play), by its
// documentation (docs.stripe.com, "Checkout", "Webhooks", "Refunds",
// 9.12.2026): the payment is a Checkout Session made from the server, whose
// page, Stripe's own, the player is sent to; its news are events signed
// with HMAC-SHA256 of "<time>.<body>" under the endpoint's secret (the
// Stripe-Signature header), believed only within five minutes of their
// time; a refund is asked of the API by the payment's number (its
// PaymentIntent), and Stripe does it at once or a little later. Which ways
// of paying its page offers is set in Stripe's panel. Its settings:
// STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET (secrets) and STRIPE_API,
// Stripe's address (the tests' own server in the tests). A key of Stripe's
// test mode (sk_test_…) pays with test cards only, so its payments are for
// the author's accounts alone and count as a tester's (payments.js).
//
// "test" is the tests' own gateway. It takes no money: its payment has no
// page, and its news is JSON signed with HMAC-SHA256 under
// PAYMENTS_TEST_SECRET (the X-Test-Signature header), so a test plays the
// gateway. Without that secret it believes no news at all, so PAYMENTS set
// to "test" by mistake credits nobody.

import { appStoreGateway } from './app-store.js';
import { toHex } from './encoding.js';
import { googlePlayGateway } from './google-play.js';
import { ApiError, json, readBody } from './http.js';

async function hmacHex(secret, text) {
  return hmacOfBytes(secret, new TextEncoder().encode(text));
}

async function hmacOfBytes(secret, bytes) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toHex(new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes)));
}

const sha256Hex = async (text) => toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));

// Two signatures compared in the same time whatever they hold, any case.
function sameText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  let difference = 0;
  for (let i = 0; i < left.length; i += 1) difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return difference === 0;
}

const badSignature = () => new ApiError(401, 'bad_signature', 'Powiadomienie bez ważnego podpisu.');
const unreadable = () => new ApiError(400, 'invalid_notice', 'Nieczytelne powiadomienie.');
const gatewayDown = () => new ApiError(502, 'gateway_error', 'Bramka płatności nie przyjęła zamówienia. Spróbuj za chwilę.');

const STATUSES = ['paid', 'failed', 'refunded', 'charged_back'];

// How long the server waits for the gateway's answer to a start or a
// refund: a player's tap never hangs on a gateway that does not answer (a
// refund not answered waits for the author, payments.js).
const GATEWAY_WAIT_MS = 15000;
// A payment notice is a few kilobytes: one transaction. A bigger body is
// refused before the rest of it is read (review of 12.11.2026).
const NOTICE_BYTES = 64 * 1024;

const testGateway = {
  ready: () => true,
  async create({ orderId }) {
    return { ref: `test-${orderId}`, url: null };
  },
  async verify(request, env) {
    const secret = env.PAYMENTS_TEST_SECRET;
    const body = new TextDecoder().decode(await readBody(request, NOTICE_BYTES));
    const signature = request.headers.get('X-Test-Signature') ?? '';
    if (!secret || !sameText(signature, await hmacHex(secret, body))) throw badSignature();
    let notice;
    try {
      notice = JSON.parse(body);
    } catch {
      throw unreadable();
    }
    if (!STATUSES.includes(notice?.status)) throw unreadable();
    return {
      orderId: String(notice.orderId ?? ''),
      ref: String(notice.ref ?? ''),
      status: notice.status,
      amount: Number(notice.amount),
      currency: String(notice.currency ?? ''),
    };
  },
  // A refund is done at once, but for a payment whose number begins with
  // "refuse-" (not taken) or "later-" (taken, done later), so a test plays
  // a gateway that refunds later or not at all.
  async refund({ ref } = {}) {
    if (String(ref ?? '').startsWith('refuse-')) return { ok: false, done: false };
    if (String(ref ?? '').startsWith('later-')) return { ok: true, done: false };
    return { ok: true, done: true };
  },
  answer: (notice, env, confirmed) => json({ ok: confirmed }),
};

// --- Autopay ---------------------------------------------------------------

// Autopay's signature: SHA-256 of the values that are not empty, joined by
// "|", then "|" and the shared key, as lowercase hex.
export const autopayHash = (values, key) =>
  sha256Hex(`${values.filter((value) => value !== null && value !== undefined && String(value) !== '').join('|')}|${key}`);

const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const unescapeXml = (text) =>
  text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-z]+);/g, (whole, name) => {
    if (name[0] !== '#') return ENTITIES[name] ?? whole;
    return String.fromCodePoint(name[1] === 'x' ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10));
  });
const escapeXml = (text) => String(text).replace(/[<>&"']/g, (char) => `&${Object.keys(ENTITIES).find((name) => ENTITIES[name] === char)};`);

// The leaf elements of Autopay's flat XML, in the document's order:
// [name, text] (workers have no DOMParser; Autopay's messages are plain
// elements, their values text only).
export function xmlLeaves(xml) {
  const leaves = [];
  for (const [, name, text] of String(xml).matchAll(/<([A-Za-z_][\w.-]*)(?:\s[^>]*)?>([^<]*)<\/\1\s*>/g)) leaves.push([name, unescapeXml(text)]);
  return leaves;
}
const leaf = (leaves, name) => leaves.find(([each]) => each === name)?.[1] ?? null;

// An amount Autopay writes ("4.99") in grosze, or NaN.
function grosze(text) {
  const match = /^(\d{1,14})\.(\d{2})$/.exec(String(text ?? '').trim());
  return match ? Number(match[1]) * 100 + Number(match[2]) : Number.NaN;
}

// The moment as Autopay takes a time ("2026-11-12 07:30:00", Polish time).
const autopayTime = (ms) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .format(new Date(ms))
    .replace('T', ' ');

const autopaySettings = (env) => ({ serviceId: String(env.AUTOPAY_SERVICE_ID ?? '').trim(), key: String(env.AUTOPAY_SHARED_KEY ?? ''), host: String(env.AUTOPAY_HOST ?? '').replace(/\/+$/, '') });

// The ITN's statuses, as the ledger has them; PENDING (a way of paying
// chosen) changes nothing.
const AUTOPAY_STATUS = { SUCCESS: 'paid', FAILURE: 'failed', PENDING: 'pending' };

export const autopayGateway = {
  ready(env) {
    const { serviceId, key, host } = autopaySettings(env);
    return /^\d{1,10}$/.test(serviceId) && key !== '' && /^https:\/\//.test(host);
  },

  // The payment started from the server: the fields in the order of the
  // documentation's hash, GatewayID 0 for Autopay's page with BLIK and the
  // banks, and the link valid until `validUntil`, after which a late
  // payment goes back to the payer. The answer gives the page to send the
  // player to and Autopay's number of the payment (remoteID).
  async create({ env, orderId, amount, currency, points, email, ip, validUntil }, fetcher = fetch) {
    const { serviceId, key, host } = autopaySettings(env);
    const fields = [
      ['ServiceID', serviceId],
      ['OrderID', orderId],
      ['Amount', (amount / 100).toFixed(2)],
      ['Description', `Insight - ${points} Punktow Systemu`],
      ['GatewayID', '0'],
      ['Currency', currency],
      ['CustomerEmail', email ?? ''],
      ['CustomerIP', ip ?? ''],
      ['ValidityTime', validUntil ? autopayTime(validUntil) : ''],
    ].filter(([, value]) => value !== '');
    fields.push(['Hash', await autopayHash(fields.map(([, value]) => value), key)]);
    let text;
    try {
      const response = await fetcher(`${host}/payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', BmHeader: 'pay-bm-continue-transaction-url' },
        body: new URLSearchParams(fields).toString(),
        signal: AbortSignal.timeout(GATEWAY_WAIT_MS),
      });
      text = await response.text();
    } catch (error) {
      console.error(`autopay: no answer to the order ${orderId}: ${error?.message ?? error}`);
      throw gatewayDown();
    }
    const leaves = xmlLeaves(text);
    const status = leaf(leaves, 'status');
    const url = leaf(leaves, 'redirecturl');
    const remoteId = leaf(leaves, 'remoteID');
    const signed = await autopayHash([status, url, leaf(leaves, 'orderID'), remoteId], key);
    if (status !== 'PENDING' || !url || leaf(leaves, 'orderID') !== orderId || !sameText(leaf(leaves, 'hash') ?? '', signed) || !/^https:\/\//.test(url)) {
      console.error(`autopay: the order ${orderId} was not taken: ${leaf(leaves, 'description') ?? leaf(leaves, 'reason') ?? 'an answer without a page'}`);
      throw gatewayDown();
    }
    return { ref: remoteId, url };
  },

  // The ITN: one transaction, signed over every value in the document's
  // order but the hash's (customerData included, when it comes).
  async verify(request, env) {
    const { serviceId, key } = autopaySettings(env);
    let xml;
    try {
      // Read to at most NOTICE_BYTES, as every body (http.js readBody).
      const body = await readBody(request, NOTICE_BYTES);
      const form = await new Response(body, { headers: { 'Content-Type': request.headers.get('Content-Type') ?? '' } }).formData();
      const bytes = Uint8Array.from(atob(String(form.get('transactions') ?? '')), (char) => char.charCodeAt(0));
      xml = new TextDecoder('utf-8').decode(bytes);
    } catch {
      throw unreadable();
    }
    const leaves = xmlLeaves(xml);
    const hash = leaf(leaves, 'hash');
    const signed = await autopayHash(leaves.filter(([name]) => name !== 'hash').map(([, value]) => value), key);
    if (!hash || !sameText(hash, signed) || leaf(leaves, 'serviceID') !== serviceId) throw badSignature();
    const status = AUTOPAY_STATUS[leaf(leaves, 'paymentStatus')];
    if (!status) throw unreadable();
    return {
      orderId: leaf(leaves, 'orderID') ?? '',
      ref: leaf(leaves, 'remoteID') ?? '',
      status,
      amount: grosze(leaf(leaves, 'amount')),
      currency: leaf(leaves, 'currency') ?? '',
    };
  },

  // A whole payment given back: its remoteID, a message id the same for the
  // same purchase (so asking again does not refund twice), no amount. Autopay
  // takes it and does it later, so the purchase waits as refunding.
  async refund({ env, ref, orderId }, fetcher = fetch) {
    const { serviceId, key, host } = autopaySettings(env);
    if (!ref) return { ok: false, done: false };
    const messageId = (await sha256Hex(`refund:${orderId}`)).slice(0, 32);
    const fields = [
      ['ServiceID', serviceId],
      ['MessageID', messageId],
      ['RemoteID', ref],
    ];
    fields.push(['Hash', await autopayHash(fields.map(([, value]) => value), key)]);
    let text;
    try {
      const response = await fetcher(`${host}/settlementapi/transactionRefund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(fields).toString(),
        signal: AbortSignal.timeout(GATEWAY_WAIT_MS),
      });
      text = await response.text();
    } catch (error) {
      console.error(`autopay: no answer to the refund of ${orderId}: ${error?.message ?? error}`);
      return { ok: false, done: false };
    }
    const leaves = xmlLeaves(text);
    const signed = await autopayHash([leaf(leaves, 'serviceID'), leaf(leaves, 'messageID')], key);
    const ok = leaf(leaves, 'messageID') === messageId && sameText(leaf(leaves, 'hash') ?? '', signed);
    if (!ok) console.error(`autopay: the refund of ${orderId} was not taken: ${leaf(leaves, 'description') ?? 'an answer without its signature'}`);
    return { ok, done: false };
  },

  // The answer to an ITN: CONFIRMED when the news is the order's own,
  // NOTCONFIRMED otherwise (Autopay sends it again later), signed.
  async answer(notice, env, confirmed) {
    const { serviceId, key } = autopaySettings(env);
    const confirmation = confirmed ? 'CONFIRMED' : 'NOTCONFIRMED';
    const hash = await autopayHash([serviceId, notice.orderId, confirmation], key);
    const xml =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      `<confirmationList><serviceID>${escapeXml(serviceId)}</serviceID><transactionsConfirmations><transactionConfirmed>` +
      `<orderID>${escapeXml(notice.orderId)}</orderID><confirmation>${confirmation}</confirmation>` +
      `</transactionConfirmed></transactionsConfirmations><hash>${hash}</hash></confirmationList>`;
    return new Response(xml, { status: 200, headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-store' } });
  },
};

// --- Stripe (1589 B) ---------------------------------------------------------

const stripeSettings = (env) => ({
  key: String(env.STRIPE_SECRET_KEY ?? '').trim(),
  secret: String(env.STRIPE_WEBHOOK_SECRET ?? '').trim(),
  api: String(env.STRIPE_API ?? 'https://api.stripe.com/v1').replace(/\/+$/, ''),
});

// How far an event's time may be from the server's: Stripe's own five
// minutes, so news caught and sent again later is not believed.
const STRIPE_TOLERANCE_MS = 5 * 60 * 1000;

// A call of Stripe's API: its answer's JSON (null when it has none) and
// whether it succeeded. Fields go as a form, the way the API takes them; an
// idempotency key makes the same call twice do one thing.
async function stripeCall(env, path, fields, idempotency, fetcher) {
  const { key, api } = stripeSettings(env);
  const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' };
  if (idempotency) headers['Idempotency-Key'] = idempotency;
  const response = await fetcher(`${api}${path}`, {
    method: 'POST',
    headers,
    body: new URLSearchParams(fields).toString(),
    signal: AbortSignal.timeout(GATEWAY_WAIT_MS),
  });
  const answer = await response.json().catch(() => null);
  return { ok: response.ok, answer };
}

// An object read from Stripe's API (a Checkout Session, a charge, a
// dispute), or "the gateway does not answer" when Stripe gives none.
async function stripeRead(env, path, fetcher) {
  const { key, api } = stripeSettings(env);
  let response;
  try {
    response = await fetcher(`${api}${path}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(GATEWAY_WAIT_MS) });
  } catch (error) {
    console.error(`stripe: no answer reading ${path.split('/').slice(0, 3).join('/')}: ${error?.message ?? error}`);
    throw gatewayDown();
  }
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer || typeof answer !== 'object') {
    console.error(`stripe: ${path.split('/').slice(0, 3).join('/')} not read (${response.status}): ${stripeError(answer)}`);
    throw gatewayDown();
  }
  return answer;
}

// The words of Stripe's error, for the log.
const stripeError = (answer) => String(answer?.error?.message ?? answer?.error?.code ?? 'an answer without its page').slice(0, 200);

// An event as the ledger takes it, or null for one that changes nothing: a
// Checkout Session paid (also later, as a transfer comes), its later payment
// failed, or the session expired unpaid, by the order's number (its
// metadata); a payment refunded whole, or a bank's dispute of it, by the
// payment's number (the PaymentIntent, the purchase's provider_ref once paid).
// A part of a payment given back is the author's own doing, in Stripe's
// panel: the purchase keeps its points.
const STRIPE_EVENTS = new Set([
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'checkout.session.expired',
  'charge.refunded',
  'charge.dispute.created',
]);

function stripeNotice(event) {
  const object = event?.data?.object;
  if (typeof event?.type !== 'string' || !object || typeof object !== 'object') throw unreadable();
  const orderId = String(object.metadata?.order_id ?? object.client_reference_id ?? '');
  const money = (amount) => ({ amount: Number(amount), currency: String(object.currency ?? '').toUpperCase() });
  const payment = String(object.payment_intent ?? '');
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      // Unpaid yet: a way of paying whose money comes later.
      if (object.payment_status !== 'paid') return null;
      return { orderId, ref: payment, status: 'paid', ...money(object.amount_total) };
    case 'checkout.session.async_payment_failed':
      return { orderId, ref: '', status: 'failed', ...money(object.amount_total) };
    case 'checkout.session.expired':
      return { orderId, ref: '', status: 'expired', ...money(object.amount_total) };
    case 'charge.refunded':
      if (object.refunded !== true) return null;
      return { orderId, ref: payment, status: 'refunded', ...money(object.amount) };
    case 'charge.dispute.created':
      return { orderId, ref: payment, status: 'charged_back', ...money(object.amount) };
    default:
      return null;
  }
}

// A thin event: what an event destination sends when its payload is "thin"
// (the author's sends them so since 9.12.2026; Stripe's "Event
// destinations"): the event's type, the v1 one with "v1." before it, and
// the number of the object it is about, without the object. Signed as any
// other. The object is read from Stripe at once, and the event taken as the
// same one with the whole object, as it is now. Any other (Stripe's ping of
// the address, v2's own events) changes nothing.
const THIN_OBJECTS = { 'checkout.session': '/checkout/sessions', charge: '/charges', dispute: '/disputes' };

async function thinNotice(env, event, fetcher) {
  const type = typeof event.type === 'string' && event.type.startsWith('v1.') ? event.type.slice(3) : '';
  if (!STRIPE_EVENTS.has(type)) return null;
  const related = event.related_object;
  const path = THIN_OBJECTS[related?.type];
  const id = String(related?.id ?? '');
  if (!path || !/^[A-Za-z0-9_]{1,255}$/.test(id)) throw unreadable();
  const object = await stripeRead(env, `${path}/${id}`, fetcher);
  return stripeNotice({ type, data: { object } });
}

export const stripeGateway = {
  ready(env) {
    const { key, secret, api } = stripeSettings(env);
    return /^(sk|rk)_(live|test)_\w+$/.test(key) && /^whsec_\w+$/.test(secret) && /^https?:\/\//.test(api);
  },

  // Stripe's test mode: test cards only, no money (payments.js keeps it for
  // the author's accounts and counts its payments as a tester's).
  sandbox: (env) => /^(sk|rk)_test_/.test(stripeSettings(env).key),

  // The Checkout Session of an order: the pack as its one line (`title`, in
  // the player's language), in the order's currency and amount; the order's number in its metadata and
  // its payment's, so every event of it names the order; the way back to
  // the game's address (`origin`), paid or not (`przerwana`: the player
  // left Stripe's page without paying). The address for the receipt the
  // player gives on Stripe's page: the game sends Stripe none of its own.
  // Valid as long as Stripe keeps a session open (a day), as an order waits.
  // The same order asked twice (the key) makes one session. Managed Payments
  // off: Stripe turns it on by default for new accounts, and with it Stripe
  // itself would sell (its "merchant of record") and refuses a line without
  // a product tax code, which ended the author's first test purchase on
  // 9.12.2026 with "Bramka płatności nie przyjęła zamówienia"; the seller is
  // the author, as the Regulamin zakupu says (/zakupy).
  async create({ env, orderId, amount, currency, title, origin, lang }, fetcher = fetch) {
    const fields = [
      ['mode', 'payment'],
      ['line_items[0][quantity]', '1'],
      ['line_items[0][price_data][currency]', String(currency).toLowerCase()],
      ['line_items[0][price_data][unit_amount]', String(amount)],
      ['line_items[0][price_data][product_data][name]', String(title)],
      ['client_reference_id', orderId],
      ['metadata[order_id]', orderId],
      ['payment_intent_data[metadata][order_id]', orderId],
      ['success_url', `${origin}/api/payments/return`],
      ['cancel_url', `${origin}/api/payments/return?przerwana=1`],
      ['locale', lang === 'en' ? 'en' : 'pl'],
      ['submit_type', 'pay'],
      ['managed_payments[enabled]', 'false'],
    ];
    let reply;
    try {
      reply = await stripeCall(env, '/checkout/sessions', fields, `checkout-${orderId}`, fetcher);
    } catch (error) {
      console.error(`stripe: no answer to the order ${orderId}: ${error?.message ?? error}`);
      throw gatewayDown();
    }
    const { ok, answer } = reply;
    if (!ok || typeof answer?.id !== 'string' || typeof answer?.url !== 'string' || !/^https:\/\//.test(answer.url)) {
      console.error(`stripe: the order ${orderId} was not taken: ${stripeError(answer)}`);
      throw gatewayDown();
    }
    return { ref: answer.id, url: answer.url };
  },

  // An event: its signature (any of the v1 ones, as Stripe signs with the
  // old secret too while it is changed) over its time and its body as they
  // came, and its time within the tolerance of the server's (`now`); a
  // snapshot event (the whole object in it) or a thin one (its object read
  // from Stripe, thinNotice), whichever the address in Stripe's panel gets.
  async verify(request, env, now, fetcher = fetch) {
    const { secret } = stripeSettings(env);
    const body = await readBody(request, NOTICE_BYTES);
    const parts = (request.headers.get('Stripe-Signature') ?? '').split(',').map((part) => {
      const at = part.indexOf('=');
      return at > 0 ? [part.slice(0, at).trim(), part.slice(at + 1).trim()] : ['', ''];
    });
    const time = parts.find(([name]) => name === 't')?.[1] ?? '';
    const signatures = parts.filter(([name]) => name === 'v1').map(([, value]) => value);
    if (!/^\d{1,12}$/.test(time) || signatures.length === 0) throw badSignature();
    const signed = new Uint8Array([...new TextEncoder().encode(`${time}.`), ...body]);
    const expected = await hmacOfBytes(secret, signed);
    if (!signatures.some((signature) => sameText(signature, expected))) throw badSignature();
    if (!Number.isFinite(now) || Math.abs(now - Number(time) * 1000) > STRIPE_TOLERANCE_MS) throw badSignature();
    let event;
    try {
      event = JSON.parse(new TextDecoder().decode(body));
    } catch {
      throw unreadable();
    }
    if (event?.object === 'v2.core.event') return thinNotice(env, event, fetcher);
    return stripeNotice(event);
  },

  // An order's Checkout Session read from Stripe by the game itself, while
  // the shop shows the order waiting (payments.js settleWaiting): its payment
  // is credited even when Stripe's news of it is late or lost. Paid, or
  // closed unpaid (expired), as the news would say; null while it is still
  // open, or when Stripe does not answer.
  async check({ env, ref }, fetcher = fetch) {
    if (!/^cs_\w+$/.test(String(ref ?? ''))) return null;
    let session;
    try {
      session = await stripeRead(env, `/checkout/sessions/${ref}`, fetcher);
    } catch {
      return null;
    }
    if (session.status === 'complete' && session.payment_status === 'paid') return stripeNotice({ type: 'checkout.session.completed', data: { object: session } });
    if (session.status === 'expired') return stripeNotice({ type: 'checkout.session.expired', data: { object: session } });
    return null;
  },

  // A whole payment given back, by its PaymentIntent; the same purchase's
  // refund asked again is the same one (the key). Done when Stripe says so
  // at once; else it waits for the event of it (charge.refunded).
  async refund({ env, ref, orderId }, fetcher = fetch) {
    if (!/^pi_\w+$/.test(String(ref ?? ''))) return { ok: false, done: false };
    try {
      const { ok, answer } = await stripeCall(env, '/refunds', [['payment_intent', ref], ['metadata[order_id]', String(orderId)]], `refund-${orderId}`, fetcher);
      const taken = ok && ['succeeded', 'pending', 'requires_action'].includes(answer?.status);
      if (!taken) console.error(`stripe: the refund of ${orderId} was not taken: ${stripeError(answer)}`);
      return { ok: taken, done: taken && answer.status === 'succeeded' };
    } catch (error) {
      console.error(`stripe: no answer to the refund of ${orderId}: ${error?.message ?? error}`);
      return { ok: false, done: false };
    }
  },

  // An order the player gave up: its Checkout Session closed, so it is paid
  // no more. Whatever Stripe answers (a session already paid or closed), the
  // order is closed by the game; a payment that comes after all credits it.
  async cancel({ env, ref }, fetcher = fetch) {
    if (!/^cs_\w+$/.test(String(ref ?? ''))) return;
    try {
      const { ok, answer } = await stripeCall(env, `/checkout/sessions/${encodeURIComponent(ref)}/expire`, [], null, fetcher);
      if (!ok) console.error(`stripe: the session of a given-up order stays open: ${stripeError(answer)}`);
    } catch (error) {
      console.error(`stripe: no answer to closing a session: ${error?.message ?? error}`);
    }
  },

  // Every event it signed is taken (200): one the game has nothing to do
  // with, or of an order it does not know, is written in the log, as Stripe
  // would only send it again for three days.
  answer: () => json({ received: true }),
};

// "google-play": Google Play Billing in the app from the Sklep Play (867 A;
// google-play.js), the one the game sells through in the app.
// "app-store": Apple, in the iPhone app only (app-store.js).
const GATEWAYS = { test: testGateway, autopay: autopayGateway, 'google-play': googlePlayGateway, stripe: stripeGateway, 'app-store': appStoreGateway };

// The gateway of `name` where this deployment has what it needs, or null.
export const providerFor = (name, env = {}) => {
  const gateway = GATEWAYS[name] ?? null;
  return gateway && gateway.ready(env) ? gateway : null;
};

// For the tests: the signature the test gateway's news carries.
export const testSignature = hmacHex;
