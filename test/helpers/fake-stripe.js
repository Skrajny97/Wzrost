// Stripe played by a local server, for the tests of „Autorski Wgląd”
// (insight-pass.test.js) and its page: Checkout Sessions of one payment and of
// a subscription, the subscription's invoices, its changes and its end, and
// refunds, whole and in part, as Stripe's API answers them by its
// documentation of 26.12.2026 (the version 2026-12-16: the period on the
// subscription's item, an invoice's payments only when asked for). It keeps
// what the game asked of it. The keys are put together at run time, so no
// text in the code looks like a real one.

import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';

export const KEY = ['sk', 'live', 'insight'].join('_');
export const TEST_KEY = ['sk', 'test', 'insight'].join('_');
export const WEBHOOK = ['whsec', 'insight'].join('_');

const DAY = 24 * 60 * 60 * 1000;
const inSeconds = (ms) => Math.floor(ms / 1000);

export async function fakeStripe() {
  // `down`: it answers nothing (500). `refundStatus`: what a new refund is
  // ('succeeded', 'pending' or 'failed').
  const stripe = { sessions: new Map(), subscriptions: new Map(), invoices: [], refunds: [], asked: [], expired: [], down: false, refundStatus: 'succeeded' };
  const byKey = new Map();
  let made = 0;
  const id = (kind) => `${kind}_${(made += 1)}`;

  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => {
      body += chunk;
    });
    request.on('end', () => {
      const send = (status, value) => {
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(value));
      };
      const refuse = (status, message) => send(status, { error: { type: 'invalid_request_error', message } });
      if (stripe.down) return refuse(500, 'An error occurred');
      if (![`Bearer ${KEY}`, `Bearer ${TEST_KEY}`].includes(request.headers.authorization)) return refuse(401, 'Invalid API Key provided');
      const url = new URL(request.url, 'http://local');
      const form = Object.fromEntries(new URLSearchParams(body));
      const path = url.pathname.replace(/^\/v1/, '');
      const query = Object.fromEntries(url.searchParams);
      stripe.asked.push({ method: request.method, path, form, query });
      const key = request.headers['idempotency-key'];
      const once = (make) => {
        if (key && !byKey.has(key)) byKey.set(key, make());
        return key ? byKey.get(key) : make();
      };

      if (request.method === 'POST' && path === '/checkout/sessions') {
        // As the real one, asked by tools/stripe-check.mjs on 26.12.2026.
        if (form.mode === 'subscription' && form.submit_type === 'pay') return send(400, { error: { type: 'invalid_request_error', message: "You can not pass `submit_type: 'pay'` in `subscription` mode." } });
        return send(
          200,
          once(() => {
            const session = {
              id: id('cs'),
              object: 'checkout.session',
              status: 'open',
              mode: form.mode,
              payment_status: 'unpaid',
              amount_total: Number(form['line_items[0][price_data][unit_amount]']),
              currency: form['line_items[0][price_data][currency]'],
              client_reference_id: form.client_reference_id,
              metadata: { order_id: form['metadata[order_id]'] },
              payment_intent: null,
              subscription: null,
            };
            session.url = `https://checkout.stripe.com/c/pay/${session.id}`;
            stripe.sessions.set(session.id, { session, form });
            return session;
          }),
        );
      }
      let match = /^\/checkout\/sessions\/([^/]+)(\/expire)?$/.exec(path);
      if (match) {
        const kept = stripe.sessions.get(match[1])?.session;
        if (!kept) return refuse(404, 'No such checkout session');
        if (!match[2]) return send(200, kept);
        if (kept.status !== 'open') return refuse(400, `Only Checkout Sessions with a status in ["open"] can be expired. This Checkout Session has a status of \`${kept.status}\`.`);
        kept.status = 'expired';
        stripe.expired.push(kept.id);
        return send(200, kept);
      }
      match = /^\/subscriptions\/([^/]+)$/.exec(path);
      if (match) {
        const kept = stripe.subscriptions.get(match[1]);
        if (!kept) return refuse(404, `No such subscription: '${match[1]}'`);
        if (request.method === 'GET') return send(200, kept);
        // One canceled takes no change and is not there to cancel.
        if (kept.status === 'canceled') return request.method === 'DELETE' ? refuse(404, `No such subscription: '${kept.id}'`) : refuse(400, 'A canceled subscription can only update its cancellation_details and metadata.');
        if (request.method === 'DELETE') Object.assign(kept, { status: 'canceled', ended_at: kept.items.data[0].current_period_end });
        else if (form.cancel_at_period_end) kept.cancel_at_period_end = form.cancel_at_period_end === 'true';
        return send(200, kept);
      }
      if (request.method === 'GET' && path === '/invoices') {
        const found = stripe.invoices.filter((invoice) => invoice.parent.subscription_details.subscription === query.subscription && (!query.status || invoice.status === query.status));
        const data = [...found].reverse().slice(0, Number(query.limit ?? 10));
        const whole = url.searchParams.getAll('expand[]').includes('data.payments');
        return send(200, { object: 'list', data: whole ? data : data.map(({ payments, ...invoice }) => invoice) });
      }
      if (request.method === 'POST' && path === '/refunds') {
        return send(
          200,
          once(() => {
            const paid = stripe.invoices.find((invoice) => invoice.payments.data[0]?.payment.payment_intent === form.payment_intent)?.amount_paid ?? [...stripe.sessions.values()].find(({ session }) => session.payment_intent === form.payment_intent)?.session.amount_total;
            const refund = { id: id('re'), object: 'refund', status: stripe.refundStatus, payment_intent: form.payment_intent, amount: Number(form.amount ?? paid), metadata: { order_id: form['metadata[order_id]'] } };
            stripe.refunds.push(refund);
            return refund;
          }),
        );
      }
      if (request.method === 'GET' && path === '/refunds') return send(200, { object: 'list', data: stripe.refunds.filter((refund) => refund.payment_intent === query.payment_intent) });
      return refuse(404, 'Unrecognized request URL');
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  // The subscription's days from `from` on, and the invoice of them: paid, or
  // open while its payment does not pass.
  function period(subscription, amount, from, { paid = true, at = from } = {}) {
    const to = from + stripe.length;
    subscription.items.data[0] = { current_period_start: inSeconds(from), current_period_end: inSeconds(to) };
    subscription.status = paid ? 'active' : 'past_due';
    const invoice = {
      id: id('in'),
      object: 'invoice',
      status: 'open',
      amount_paid: 0,
      amount_due: amount,
      currency: 'pln',
      created: inSeconds(from),
      hosted_invoice_url: `https://invoice.stripe.com/i/${subscription.id}`,
      status_transitions: { paid_at: null },
      lines: { data: [{ period: { start: inSeconds(from), end: inSeconds(to) } }] },
      payments: { data: [] },
      parent: { type: 'subscription_details', subscription_details: { subscription: subscription.id } },
    };
    stripe.invoices.push(invoice);
    return paid ? stripe.payInvoice(invoice, at) : invoice;
  }

  return Object.assign(stripe, {
    url: `http://127.0.0.1:${server.address().port}/v1`,
    close: () => server.close(),
    length: 30 * DAY,
    // The player pays on the page of the order's last session at `at`; the
    // session as its event tells of it.
    pay(orderId, at) {
      const { session } = [...stripe.sessions.values()].filter(({ session: one }) => one.client_reference_id === orderId).at(-1);
      Object.assign(session, { status: 'complete', payment_status: 'paid' });
      if (session.mode === 'subscription') {
        const subscription = { id: id('sub'), object: 'subscription', status: 'active', cancel_at_period_end: false, cancel_at: null, metadata: { order_id: orderId }, items: { data: [] } };
        stripe.subscriptions.set(subscription.id, subscription);
        session.subscription = subscription.id;
        period(subscription, session.amount_total, at);
      } else session.payment_intent = id('pi');
      return session;
    },
    // An open invoice paid at `at`.
    payInvoice(invoice, at) {
      Object.assign(invoice, { status: 'paid', amount_paid: invoice.amount_due, status_transitions: { paid_at: inSeconds(at) }, payments: { data: [{ status: 'paid', payment: { type: 'payment_intent', payment_intent: id('pi') } }] } });
      stripe.subscriptions.get(invoice.parent.subscription_details.subscription).status = 'active';
      return invoice;
    },
    // The next days of a subscription begin at the end of those before; one
    // told not to renew, or canceled, is over instead (null).
    renew(subscriptionId, { paid = true, after = 0 } = {}) {
      const subscription = stripe.subscriptions.get(subscriptionId);
      if (subscription.status === 'canceled') return null;
      if (subscription.cancel_at_period_end) {
        subscription.status = 'canceled';
        return null;
      }
      const from = subscription.items.data[0].current_period_end * 1000;
      const amount = stripe.invoices.find((invoice) => invoice.parent.subscription_details.subscription === subscriptionId).amount_due;
      return period(subscription, amount, from, { paid, at: from + after });
    },
    intentOf: (invoice) => invoice.payments.data[0].payment.payment_intent,
    // An event as Stripe sends it, signed.
    event: (type, object) => ({ id: id('evt'), object: 'event', type, livemode: true, data: { object } }),
    thin: (type, objectType, objectId) => ({ id: id('evt'), object: 'v2.core.event', type: `v1.${type}`, livemode: true, created: new Date().toISOString(), related_object: { id: objectId, type: objectType, url: `/v1/${objectId}` } }),
    signature: (body, secret = WEBHOOK, time = inSeconds(Date.now())) => `t=${time},v1=${createHmac('sha256', secret).update(`${time}.${body}`).digest('hex')}`,
  });
}
