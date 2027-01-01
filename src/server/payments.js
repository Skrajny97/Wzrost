// Payments for Punkty Systemu (data/payments.json; payments.js in the
// engine; DECISIONS.md, "Płatności za Punkty Systemu: podwaliny"), only
// where PAYMENTS names a gateway (features.js, payment-providers.js); off,
// every route here answers "not found".
//
// The server keeps the ledger (purchases): an order is written before any
// payment, and only the gateway's word turns it paid (its signed news, or
// the server's own question to the gateway, settleWaiting), which adds the
// pack's points to the character, as bought ones (system_points_paid). The
// player's phone never says it paid, and the price is the data's, never
// the request's. Each change of a purchase and of the points goes in one
// batch, the purchase moved only from the state it was read in and marked
// with the request's own token, the points changed only for that token: the
// same news twice, or two at once, changes the points once.
//
// Within the days of data/payments.json a player gives a purchase back while
// its points are unspent (the EU's principles on in-game currencies): the
// points go at once, the money through the gateway. A refund or a
// chargeback the gateway reports takes the points back, never below none;
// after a chargeback the account buys nothing until the author clears it.
// Whether the gateway took the refund is kept (refund_state); one it did
// not take waits for the author (authorPaymentAction), who asks again,
// marks it given back or restores the purchase, and who also takes back the
// points of a purchase refunded in the gateway's own panel.
//
// The game sells as the author's unregistered activity (804 A), whose
// revenue has a limit in each quarter: an order is written only while what
// the game took in the quarter (paid and kept, or waiting for its payment),
// with the order, stays within data/payments.json's quarterLimit, and while
// the account's purchases of the last limitDays, with it, stay within
// monthlyLimit; both are checked in the same statement that writes it, so
// two orders at once cannot both pass. An order unpaid after pendingHours
// closes as expired; a payment that still comes for it credits it. An
// order whose try of paying failed is shown as failed, but keeps counting
// against both limits until it expires, as the player may still pay it.
//
// The points go only to the character the order was made for, of the same
// account, made before the order: the ids of a deleted account or character
// may be given again to new ones, so a deletion makes the ids in its
// purchases negative (accounts.js, characters.js), and a payment that comes
// after it credits nobody and waits for the author. A second payment of an
// order already paid (another number of the gateway's) credits nothing
// either: it is kept (purchase_extras) for the author to give back.
//
// The game sells through Google Play Billing (867 A; google-play.js): the
// app buys the order's product in Google Play and gives the server the
// purchase's token (confirmPlayPurchase), and the server credits the order
// only after Google's own word on that purchase, then consumes it (which
// confirms it). A token credits once, whichever order it is given to. A
// purchase Google keeps pending, or whose consumption Google did not take,
// is read again by the cron (playMaintenance), which also takes back the
// points of the purchases Google voided. A licence tester's purchase
// (sandbox) gives its points but counts neither to the limits nor to the
// quarter's revenue.
//
// On the game's page in a browser the points are bought also through a
// second gateway, PAYMENTS_WEB (1589 B: Stripe, by card, BLIK, Apple Pay or
// Google Pay), never offered in the app from the Sklep Play (Google Play's
// rules). An order says which way it is paid (`via`), and its purchase keeps
// its gateway (`provider`): its news, its refund and its closing go through
// that one. The limits and the quarter count the purchases of both ways.
//
// „Autorski Wgląd” (insight-pass.js) pays into the same ledger: a purchase of
// it has a pack of its own and no points, and what it gives and what a refund
// or a chargeback takes back are that module's (passGiven, passTaken), in the
// same batch as the purchase's change. The quarter counts besides what its
// renewals are still to take in it: they pay by themselves, so whatever else
// the game sells leaves them room.
//
// Another server of the game has a ledger of its own; what the limits, the
// quarter and a purchase's one credit need of both is in money-together.js.

import insight from '../../data/insight.json' with { type: 'json' };
import rules from '../../data/payments.json' with { type: 'json' };
import { PASS_PACKS, isPassPack, orderBlock, packOf, quarterAt, quarterBlock, quarterFits, spentLately, withdrawalBlock } from '../engine/index.js';
import { APP_STORE, applePurchase, partOf } from './app-store.js';
import { isAuthor } from './author.js';
import { characterView, loadPlayer, requirePlayer } from './characters.js';
import { toHex } from './encoding.js';
import { paymentsAppOnlyForAuthors, paymentsAppProvider, paymentsOnlyForAuthors, paymentsProvider, paymentsWebOnlyForAuthors, paymentsWebProvider, thisServer } from './features.js';
import { consumePurchase, packOfProduct, productOf, productPurchase, serviceAccount, voidedPurchases, voidedStatus } from './google-play.js';
import { ApiError, json, readJson } from './http.js';
import { language, t } from './i18n.js';
import { endRenewals, passGiven, passGivenOver, passMoneyBack, passTaken, settleRenewal } from './insight-pass.js';
import { UNTAKEN, compareSums, givenOver, mayTake, newsElsewhere, stopElsewhere } from './money-together.js';
import { providerFor } from './payment-providers.js';
import { iosApp } from './platform.js';
import { requireSession } from './sessions.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const STATUS = {
  invalid_pack: 400,
  terms_required: 400,
  adult_required: 403,
  purchases_blocked: 403,
  monthly_limit: 409,
  sales_paused: 409,
  not_withdrawable: 409,
  withdrawal_expired: 409,
  points_spent: 409,
};

const notFound = () => new ApiError(404, 'not_found', 'Nie znaleziono.');
// The servers of the game could not count their money together now.
export const notNow = () => new ApiError(503, 'server_away', 'Nie udało się teraz przyjąć zamówienia. Spróbuj ponownie za chwilę.');
const refuse = (block) => new ApiError(STATUS[block.code] ?? 409, block.code, block.message);
export const newToken = () => toHex(crypto.getRandomValues(new Uint8Array(12)));
export const isPass = (row) => isPassPack(row.pack_id);
// This server in an address of the game: none in the game's own.
const serverPath = () => (thisServer() === '0' ? '' : `/s${thisServer()}`);

// A way of paying: the gateway `name` names, { name, gateway } where it is
// on and has its keys, else null. The main one (PAYMENTS: Google Play, in the
// app) and the one of the game's page in a browser (PAYMENTS_WEB: Stripe).
function wayOf(name, env) {
  const gateway = name ? providerFor(name, env) : null;
  return gateway ? { name, gateway } : null;
}
const mainWay = (env) => wayOf(paymentsProvider(), env);
const webWay = (env) => wayOf(paymentsWebProvider(), env);
// The iPhone app's (PAYMENTS_APP: Apple), the only one there.
const appWay = (env) => wayOf(paymentsAppProvider(), env);

// The gateway a purchase was paid through, for its refund or its closing:
// null where its keys are gone.
export const gatewayOf = (env, provider) => providerFor(provider, env);

// The ways of paying an account has: each but where it is kept for the
// author's accounts (PAYMENTS_FOR, PAYMENTS_WEB_FOR "authors", while the
// first real purchase through it is tried), and the web one also while its
// keys are Stripe's test ones (test cards pay there).
export function waysFor(env, user) {
  const author = isAuthor(env, user);
  if (iosApp()) {
    const app = appWay(env);
    return { main: app && (author || !paymentsAppOnlyForAuthors()) ? app : null, web: null };
  }
  const main = mainWay(env);
  const web = webWay(env);
  return {
    main: main && (author || !paymentsOnlyForAuthors()) ? main : null,
    web: web && (author || (!paymentsWebOnlyForAuthors() && !web.gateway.sandbox?.(env))) ? web : null,
  };
}

// The player and the account's ways of paying, or "not found" where there are
// no payments or the account may not buy yet; the iPhone app sells only
// through Apple (platform.js).
async function requireBuyer(context) {
  if (iosApp() ? !appWay(context.env) : !mainWay(context.env) && !webWay(context.env)) throw notFound();
  const found = await requirePlayer(context);
  const ways = waysFor(context.env, found.session.user);
  if (!ways.main && !ways.web) throw notFound();
  return { ...found, ways };
}

const purchaseOf = (row) => ({ status: row.status, price: row.price, points: row.points, createdAt: row.created_at, paidAt: row.paid_at });
// What an account paid lately by its purchases, but for a licence tester's
// (sandbox).
const spentBy = (rows, now) => spentLately(rows.filter((row) => !row.sandbox).map(purchaseOf), now, rules);
// What the player pays: Apple's own price in its store's money (`charged`,
// in thousandths), which is not the pack's in data/payments.json (6,00 zł or
// 1,49 EUR for its 6,09 zł); none while Apple has not said it. The pack's
// stays what the limits and the author's sums count.
const paidPrice = (row) =>
  row.provider !== APP_STORE
    ? { price: row.price, currency: row.currency }
    : Number.isInteger(row.charged) && /^[A-Z]{3}$/.test(row.charged_currency)
      ? { price: Math.round(row.charged / 10), currency: row.charged_currency }
      : { price: null, currency: null };
const purchaseView = (row) => ({
  id: row.public_id,
  packId: row.pack_id,
  points: row.points,
  // „Autorski Wgląd”, by its name.
  ...(isPass(row) && { name: t('Autorski Wgląd, {days} dni', { days: insight.days }) }),
  ...paidPrice(row),
  status: row.status,
  createdAt: row.created_at,
  paidAt: row.paid_at,
  closedAt: row.closed_at,
  sandbox: Boolean(row.sandbox),
  // The gateway it went through: its words on the refund (shop-points.js).
  provider: row.provider,
});

export async function accountPurchases(db, userId) {
  const { results } = await db.prepare('SELECT * FROM purchases WHERE user_id = ? ORDER BY created_at DESC LIMIT 200').bind(userId).all();
  return results;
}

// The account's orders left unpaid longer than an order waits, closed as
// unpaid.
export const expireOrders = (db, userId, now) =>
  db
    .prepare("UPDATE purchases SET status = 'expired', closed_at = ? WHERE user_id = ? AND status = 'pending' AND created_at <= ?")
    .bind(now, userId, now - rules.pendingHours * HOUR)
    .run();

// What the game took in the quarter and is still to take, as SQL, each part
// with its values: the purchases paid in it and kept or being given back (of
// one given back in part, what was kept); the orders made in it that can
// still be paid (waiting, or a try failed), one of a renewed pass with its
// renewals to the quarter's end; and the renewals of the passes under way,
// from the next one to the quarter's end.
const RENEWING = "sandbox = 0 AND status IN ('active', 'late', 'held') AND stop IS NULL";
const PERIOD = insight.days * DAY;
// How many payments fall before a moment (bound twice), the first at the
// column `at` (chargesBetween in the engine). The numbers bound are reals.
const chargesBefore = (at) => `(CASE WHEN ${at} < ? THEN 1 + CAST((? - 1 - ${at}) / ${PERIOD} AS INTEGER) ELSE 0 END)`;
const twice = (value) => [value, value];
// What the game's other server took, by what it last said (money-together.js),
// as SQL with the place of a sum in its words: a quarter's, or an account's.
const ELSEWHERE = "(SELECT COALESCE(SUM(json_extract(value, ?)), 0) FROM server_settings WHERE key GLOB 'taken_s[0-9]')";
const inQuarter = (quarter) => `$.quarters."${quarter.startsAt}"`;
const ofAccount = (userId) => `$.accounts."${userId}"`;
const PAID = "SELECT COALESCE(SUM(price - CASE status WHEN 'refunded' THEN COALESCE(refund_amount, price) ELSE 0 END), 0) FROM purchases WHERE sandbox = 0 AND status IN ('paid', 'refunding', 'refunded') AND paid_at >= ?";
const paidValues = (quarter) => [quarter.startsAt];
const WAITING = `SELECT COALESCE(SUM(price * CASE pack_id WHEN '${PASS_PACKS.monthly}' THEN ${chargesBefore('created_at')} ELSE 1 END), 0) FROM purchases
  WHERE sandbox = 0 AND status IN ('pending', 'failed') AND created_at >= ? AND created_at > ?`;
const waitingValues = (quarter, now) => [...twice(quarter.endsAt), quarter.startsAt, now - rules.pendingHours * HOUR];
const RENEWALS = `SELECT COALESCE(SUM(price * ${chargesBefore('next_at')}), 0) FROM insight_renewals WHERE ${RENEWING}`;
const renewalsValues = (quarter) => twice(quarter.endsAt);
const TAKEN_HERE = `(${PAID}) + (${WAITING}) + (${RENEWALS})`;
const takenHereValues = (quarter, now) => [...paidValues(quarter), ...waitingValues(quarter, now), ...renewalsValues(quarter)];
const TAKEN = `${TAKEN_HERE} + ${ELSEWHERE}`;
const takenValues = (quarter, now) => [...takenHereValues(quarter, now), inQuarter(quarter)];
// What the renewals are to take in a quarter to come, with those of the
// passes ordered and not paid yet.
const COMING_HERE = `SELECT COALESCE(SUM(price * (${chargesBefore('at')} - ${chargesBefore('at')})), 0) FROM (
  SELECT price, next_at AS at FROM insight_renewals WHERE ${RENEWING}
  UNION ALL SELECT price, created_at FROM purchases WHERE sandbox = 0 AND pack_id = '${PASS_PACKS.monthly}' AND status IN ('pending', 'failed') AND created_at > ?)`;
const comingHereValues = (quarter, now) => [...twice(quarter.endsAt), ...twice(quarter.startsAt), now - rules.pendingHours * HOUR];
const COMING = `(${COMING_HERE}) + ${ELSEWHERE}`;
const comingValues = (quarter, now) => [...comingHereValues(quarter, now), inQuarter(quarter)];

// What an account paid lately, as SQL with its values: its paid purchases and
// its orders that can still be paid (LATELY: made after the start of the last
// limitDays, and those not paid after the moment from which an order still
// waits), as the engine's spentLately counts them.
const LATELY = "sandbox = 0 AND created_at > ? AND (status = 'paid' OR (status IN ('pending', 'failed') AND created_at > ?))";
const latelyValues = (now) => [now - rules.limitDays * DAY, now - rules.pendingHours * HOUR];
const SPENT = `(SELECT COALESCE(SUM(price), 0) FROM purchases WHERE user_id = ? AND ${LATELY}) + ${ELSEWHERE}`;
const spentValues = (userId, now) => [userId, ...latelyValues(now), ofAccount(userId)];

// What this server alone has taken, for the other one (money-together.js): the
// statements, and what their results say of this quarter, of the next one and
// of every account's last days.
export function sumsHere(db, now) {
  const quarter = quarterAt(now, rules);
  const next = quarterAt(quarter.endsAt, rules);
  return {
    statements: [
      db.prepare(`SELECT ${TAKEN_HERE} AS taken, (${COMING_HERE}) AS coming`).bind(...takenHereValues(quarter, now), ...comingHereValues(next, now)),
      db.prepare(`SELECT user_id, SUM(price) AS spent FROM purchases WHERE user_id > 0 AND ${LATELY} GROUP BY user_id`).bind(...latelyValues(now)),
    ],
    read: ([sums, accounts]) => ({
      quarters: { [quarter.startsAt]: sums.results[0].taken, [next.startsAt]: sums.results[0].coming },
      accounts: Object.fromEntries(accounts.results.map(({ user_id: id, spent }) => [id, spent])),
    }),
  };
}

// The character a purchase's points go to, as SQL with the purchase's id
// three times: the purchase's own, of the same account, made before the
// order (the ids of deleted ones are given again).
const BUYER = `id = (SELECT character_id FROM purchases WHERE id = ?)
  AND user_id = (SELECT user_id FROM purchases WHERE id = ?) AND created_at <= (SELECT created_at FROM purchases WHERE id = ?)`;

// The gateway's word on a refund, as the ledger keeps it.
const refundState = (refund) => (refund.ok ? (refund.done ? 'done' : 'asked') : 'refused');

// The quarter's sums: `paid`, `waiting` and `renewals`, and what the other
// server took of it (`elsewhere`), together `taken`.
export async function quarterSums(db, quarter, now) {
  const row = await db
    .prepare(`SELECT (${PAID}) AS paid, (${WAITING}) AS waiting, (${RENEWALS}) AS renewals, ${ELSEWHERE} AS elsewhere`)
    .bind(...takenValues(quarter, now))
    .first();
  return { ...row, taken: row.paid + row.waiting + row.renewals + row.elsewhere };
}
export const renewalsComing = async (db, quarter, now) => (await db.prepare(`SELECT ${COMING} AS coming`).bind(...comingValues(quarter, now)).first()).coming;

// How an account and the quarter stand: the account's purchases here (`rows`),
// what it `spent` lately and what the game took (`taken`), both on every
// server, and whether it may buy nothing (`blocked`).
export async function moneyOf(db, userId, quarter, now) {
  const [rows, user, { taken }] = await Promise.all([
    accountPurchases(db, userId),
    db.prepare(`SELECT purchases_blocked, email, ${ELSEWHERE} AS elsewhere FROM users WHERE id = ?`).bind(ofAccount(userId), userId).first(),
    quarterSums(db, quarter, now),
  ]);
  return { rows, email: user?.email ?? null, blocked: Boolean(user?.purchases_blocked), spent: spentBy(rows, now) + (user?.elsewhere ?? 0), taken };
}

// GET /api/payments: the packs and their prices, what the account may still
// spend, and its purchases, newest first.
// A pack the quarter has no room for is not `available`, and `resumesAt` is
// when the next quarter sells it again. `provider` is the main way of paying
// and `web` the one of the game's page in a browser, each null where the
// account has none.
export async function getPayments(context) {
  const { session, ways } = await requireBuyer(context);
  const db = context.env.DB;
  await expireOrders(db, session.userId, context.now);
  await settleWaiting(context.env, db, session.userId, context.now);
  // Not answered, the page shows what was heard before; an order asks again.
  await compareSums(context.env, context.now).catch((error) => console.error(error));
  const quarter = quarterAt(context.now, rules);
  const { rows, spent, blocked, taken } = await moneyOf(db, session.userId, quarter, context.now);
  const packs = rules.packs.map(({ id, points, price, playId }) => ({ id, points, price, playId, available: quarterFits(rules, taken, { price }) }));
  return json({
    provider: ways.main?.name ?? null,
    web: ways.web?.name ?? null,
    currency: rules.currency,
    packs,
    resumesAt: packs.every((pack) => pack.available) ? null : quarter.endsAt,
    monthlyLimit: rules.monthlyLimit,
    limitDays: rules.limitDays,
    spent,
    withdrawalDays: rules.withdrawalDays,
    adultOnly: rules.adultOnly,
    termsVersion: rules.termsVersion,
    blocked,
    // The iPhone app names no other way of paying, not even one of before.
    // An unpaid „Autorski Wgląd” waits on its own page (insight-pass.js).
    purchases: rows
      .filter((row) => (!iosApp() || row.provider === APP_STORE) && (!isPass(row) || row.paid_at))
      .slice(0, 20)
      .map((row) => ({ ...purchaseView(row), ...(iosApp() && row.provider_token && { transaction: row.provider_token.split(':')[1] }) })),
  });
}

// POST /api/payments/order { packId, terms, adult, via }: the order of a
// pack for the player's character, written before the payment, and the
// gateway's payment for it (`url`: where the player pays, where the
// gateway has a page). `terms` and `adult` are the player's own ticks;
// `via` "web" pays it the way of the game's page in a browser (1589 B),
// else the main way.
export async function orderPoints(context) {
  const { session, player, ways } = await requireBuyer(context);
  const body = await readJson(context.request);
  const way = body.via === 'web' ? ways.web : ways.main;
  if (!way) throw notFound();
  const { gateway } = way;
  // Stripe's test mode pays with test cards: its purchases are a tester's,
  // as a licence tester's in Google Play (counted by no limit).
  const sandbox = gateway.sandbox?.(context.env) ? 1 : 0;
  const db = context.env.DB;
  await expireOrders(db, session.userId, context.now);
  const quarter = quarterAt(context.now, rules);
  const { email, spent, blocked, taken } = await moneyOf(db, session.userId, quarter, context.now);
  const pack = packOf(rules, body.packId);
  const block = orderBlock({ rules, pack, consents: { terms: body.terms, adult: body.adult }, spent, blocked, taken, quarter });
  if (block) throw refuse(block);
  const orderId = newToken();
  const consents = { terms: way.name === APP_STORE ? rules.appTermsVersion : rules.termsVersion, adult: body.adult === true };
  if (!(await writeOrder(context, { orderId, userId: session.userId, characterId: player.row.id, pack, provider: way.name, consents, sandbox }, quarter))) {
    // Another order took the room meanwhile: the account's limit or the
    // quarter's, whichever it now is.
    const after = await moneyOf(db, session.userId, quarter, context.now);
    throw refuse(orderBlock({ rules, pack, consents: { terms: true, adult: true }, spent: after.spent, blocked: after.blocked, taken: after.taken, quarter }) ?? quarterBlock(rules, quarter));
  }
  const payment = await startPayment(context, gateway, {
    orderId,
    packId: pack.id,
    amount: pack.price,
    currency: rules.currency,
    points: pack.points,
    email,
    // The pack's line on the gateway's page.
    title: t('Insight – Punkty Systemu: {points}', { points: pack.points }),
  });
  // `sku`: the product the app buys in Google Play for it (google-play.js),
  // or in the App Store, with the order's `mark` on it (app-store.js).
  return json({ orderId, url: payment.url ?? null, sku: payment.sku ?? null, ...(payment.mark && { mark: payment.mark }) }, 201);
}

// Whether the quarter and the account's limit have room for a payment of
// `price`, taken `charges` times in the quarter, as SQL with its values; for a
// renewed pass the quarter to come (`next`) too, for its payments there with
// those of all the others renewed.
function roomFor({ userId, quarter, next, now }, price, charges) {
  const { quarterLimit, monthlyLimit } = rules;
  return {
    sql: `(? IS NULL OR ${TAKEN} + ? <= ?) AND (? IS NULL OR ${SPENT} + ? <= ?)${next ? ` AND (? IS NULL OR ${COMING} + ? <= ?)` : ''}`,
    values: [
      quarterLimit,
      ...takenValues(quarter, now),
      price * charges,
      quarterLimit,
      monthlyLimit,
      ...spentValues(userId, now),
      price,
      monthlyLimit,
      ...(next ? [quarterLimit, ...comingValues(next.quarter, now), price * next.charges, quarterLimit] : []),
    ],
  };
}

// An order written before its payment, only if the quarter and the account's
// limit still have room for it, counted in the same statement: two orders at
// once never both pass. `charges`: how many payments of it the quarter is to
// take (one of a pack, a renewed pass's all), and `next` those of the quarter
// to come ({ quarter, charges }), of a renewed pass. `also`: more it waits for
// (SQL with its values). Whether it was written.
export async function writeOrder(context, { orderId, userId, characterId, pack, provider, consents, sandbox }, quarter, { charges = 1, next = null, also = null } = {}) {
  // The country of the connection (Cloudflare's), one piece of the buyer's
  // place for the VAT across the EU (OSS).
  const country = typeof context.request.cf?.country === 'string' ? context.request.cf.country : null;
  const { now } = context;
  const asked = { userId, quarter, next, now };
  const room = roomFor(asked, pack.price, charges);
  const { meta } = await context.env.DB.prepare(
    `INSERT INTO purchases (public_id, user_id, character_id, pack_id, points, price, currency, country, provider, status, consents, created_at, sandbox)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?
     WHERE ${room.sql}${also ? ` AND ${also.sql}` : ''}`,
  )
    .bind(
      orderId,
      userId,
      characterId,
      pack.id,
      pack.points,
      pack.price,
      rules.currency,
      country,
      provider,
      JSON.stringify({ ...consents, at: now }),
      now,
      sandbox,
      ...room.values,
      ...(also?.values ?? []),
    )
    .run();
  if (meta.changes !== 1) return false;
  return thisServer() === '0' || stillFits(context, orderId, asked);
}

// On another server than the game's own, an order just written is compared with
// what that one took, and everything counted once more (money-together.js).
// Until then it cannot be paid, so one too many is gone as if it had never been
// written, and so is one the game's own server did not answer about. Whether it
// stays.
async function stillFits({ env, now }, orderId, asked) {
  const db = env.DB;
  let fits = false;
  try {
    await compareSums(env, now);
    const room = roomFor(asked, 0, 0);
    fits = (await db.prepare(`SELECT ${room.sql} AS fits`).bind(...room.values).first('fits')) === 1;
  } catch (error) {
    console.error(`payment ${orderId}: not counted with the game's own server: ${error?.message ?? error}`);
    throw notNow();
  } finally {
    if (!fits) await db.prepare("DELETE FROM purchases WHERE public_id = ? AND status = 'pending' AND provider_ref IS NULL AND provider_token IS NULL").bind(orderId).run();
  }
  return fits;
}

// The gateway's payment of an order, valid as long as the order waits; one
// the gateway does not take closes the order at once, so it holds no limit.
export async function startPayment(context, gateway, order) {
  const db = context.env.DB;
  let payment;
  try {
    payment = await gateway.create({
      ...order,
      env: context.env,
      ip: context.request.headers.get('CF-Connecting-IP'),
      validUntil: context.now + rules.pendingHours * HOUR,
      // Where the gateway's page sends the player back, and its language.
      origin: new URL(context.request.url).origin,
      server: serverPath(),
      lang: language(),
    });
  } catch (error) {
    // Never payable, it is closed as unpaid at once ('expired'), so it
    // holds no limit.
    await db.prepare("UPDATE purchases SET status = 'expired', closed_at = ? WHERE public_id = ? AND status = 'pending'").bind(context.now, order.orderId).run();
    throw error;
  }
  if (payment.ref) await db.prepare('UPDATE purchases SET provider_ref = ? WHERE public_id = ?').bind(payment.ref, order.orderId).run();
  return payment;
}

// A payment the gateway confirmed: the purchase paid (also one closed as
// failed or expired, as the money came after all) and its points added,
// once, to the character it was made for (BUYER). The amount and currency
// must be the purchase's own. The gateway's number of the payment that
// succeeded is kept (a player can try another way of paying within one
// order, each with its own number), as a refund needs it. A payment of an
// order already paid under another number is the player's second one: it
// is kept for the author to give back ('extra'). „Autorski Wgląd” gets its
// days in the points' place (passGiven), with what the notice says of them.
// `paidAt` of the notice: when the money came, where the gateway says it (a
// renewal's news may come in the next quarter). Returned: 'credited',
// 'already' (the same news again), 'extra' or 'mismatch'.
export async function markPaid(db, row, notice, now) {
  if (notice.amount !== row.price || notice.currency !== row.currency) {
    console.error(`payment ${row.public_id}: the amount or the currency differs from the order`);
    return 'mismatch';
  }
  const token = newToken();
  const [moved, added] = await db.batch([
    db
      .prepare("UPDATE purchases SET status = 'paid', paid_at = ?, closed_at = NULL, provider_ref = COALESCE(?, provider_ref), credit_token = ? WHERE id = ? AND status IN ('pending', 'failed', 'expired')")
      .bind(notice.paidAt ?? now, notice.ref || null, token, row.id),
    ...(isPass(row)
      ? passGiven(db, row, notice, token, now)
      : [
          db
            .prepare(
              `UPDATE characters SET system_points = system_points + ?, system_points_paid = system_points_paid + ?, version = version + 1
               WHERE ${BUYER} AND (SELECT credit_token FROM purchases WHERE id = ?) = ?`,
            )
            .bind(row.points, row.points, row.id, row.id, row.id, row.id, token),
        ]),
  ]);
  if (moved.meta.changes !== 1) {
    const current = await db.prepare('SELECT provider_ref FROM purchases WHERE id = ?').bind(row.id).first();
    if (!notice.ref || notice.ref === current?.provider_ref) return 'already';
    const kept = await db
      .prepare('INSERT OR IGNORE INTO purchase_extras (purchase_id, provider, provider_ref, amount, currency, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(row.id, row.provider, notice.ref, notice.amount, notice.currency, now)
      .run();
    if (kept.meta.changes === 1) console.error(`payment ${row.public_id}: a second payment (${notice.ref}) of an order already paid; it waits for the author to give it back`);
    return 'extra';
  }
  if (added.meta.changes !== 1) {
    console.error(`payment ${row.public_id}: paid, but its ${isPass(row) ? 'account' : 'character'} is gone`);
    // Nobody is there to have the pass: its money goes back (the cron,
    // insight-pass.js), as the renewals end with the account.
    if (isPass(row)) await db.prepare("UPDATE purchases SET status = 'refunding' WHERE id = ? AND status = 'paid'").bind(row.id).run();
  }
  return 'credited';
}

// The money given back outside the game (a refund in the gateway's panel)
// or taken back by the bank (a chargeback): a paid purchase's points taken
// back, never below none; a chargeback stops the account's purchases. A
// purchase given back from the game (refunding) had its points taken when
// it was asked for, so the gateway's word only closes it. Of „Autorski Wgląd”
// go the days, what they gave and its renewals (passTaken).
async function takeBack(db, row, status, now) {
  const token = newToken();
  const statements = [
    db.prepare("UPDATE purchases SET status = ?, closed_at = ?, credit_token = ? WHERE id = ? AND status = 'paid'").bind(status, now, token, row.id),
    ...(isPass(row)
      ? await passTaken(db, row, token, now)
      : [
          db
            .prepare(
              `UPDATE characters SET system_points = MAX(system_points - ?, 0), system_points_paid = MAX(system_points_paid - ?, 0), version = version + 1
               WHERE ${BUYER} AND (SELECT credit_token FROM purchases WHERE id = ?) = ?`,
            )
            .bind(row.points, row.points, row.id, row.id, row.id, row.id, token),
        ]),
    db.prepare("UPDATE purchases SET status = ?, closed_at = ? WHERE id = ? AND status = 'refunding'").bind(status, now, row.id),
  ];
  // An account that may buy nothing renews nothing either.
  if (status === 'charged_back') {
    statements.push(
      db.prepare('UPDATE users SET purchases_blocked = 1 WHERE id = (SELECT user_id FROM purchases WHERE id = ? AND status = ?)').bind(row.id, status),
      endRenewals(db, 'blocked', now, 'user_id = (SELECT user_id FROM purchases WHERE id = ? AND status = ?)', row.id, status),
    );
  }
  const [moved] = await db.batch(statements);
  return moved.meta.changes === 1;
}

// The same by the gateway's word, which after a chargeback stops the account on
// the game's other server too.
async function takenBack(env, row, status, now) {
  await takeBack(env.DB, row, status, now);
  if (status === 'charged_back') await stopElsewhere(env, row.user_id);
}

// What the other server says of such an account (behind-door.js).
export async function stopHere({ DB: db }, { id }, now) {
  await db.batch([db.prepare('UPDATE users SET purchases_blocked = 1 WHERE id = ?').bind(id), endRenewals(db, 'blocked', now, 'user_id = ?', id)]);
}

// An order waiting for its payment asked about at its gateway by the game
// itself, where the gateway can be asked (Stripe's check): paid there, it is
// credited (markPaid, once, whatever news of it comes later); its gateway
// page closed unpaid, it closes too. Not answered, it stays as it is. The
// first payment of a renewed pass is settled with its subscription.
async function settleOrder(env, db, row, now) {
  const gateway = gatewayOf(env, row.provider);
  if (!gateway?.check) return;
  const notice = await gateway.check({ env, ref: row.provider_ref });
  if (!notice || (notice.orderId && notice.orderId !== row.public_id)) return;
  if (notice.subscription) await settleRenewal(env, row.provider, notice.subscription, now).catch((error) => console.error(`payment ${row.public_id} not settled: ${error?.message ?? error}`));
  else if (notice.status === 'paid') await markPaid(db, row, notice, now);
  else if (notice.status === 'expired') {
    await db.prepare("UPDATE purchases SET status = 'expired', closed_at = ? WHERE id = ? AND status IN ('pending', 'failed')").bind(now, row.id).run();
  }
}

// The account's orders waiting for their payment settled (settleOrder) each
// time the shop is read, as the shop asks while an order waits: a payment is
// credited the moment the player is back, even when the gateway's news of it
// is late or lost (the author's first purchase through Stripe, 9.12.2026,
// waited, as its news came in a form the game did not read yet). The three
// newest, made within the hours an order waits.
export async function settleWaiting(env, db, userId, now) {
  const { results } = await db
    .prepare("SELECT * FROM purchases WHERE user_id = ? AND status IN ('pending', 'failed') AND provider_ref IS NOT NULL AND created_at > ? ORDER BY created_at DESC LIMIT 3")
    .bind(userId, now - rules.pendingHours * HOUR)
    .all();
  for (const row of results) await settleOrder(env, db, row, now);
}

// The cron (index.js) every ten minutes: the orders of the game's page made
// in the last day and not settled (waiting, a try failed, or closed in the
// last twenty minutes, by the player or by the hours an order waits) asked
// about at their gateway (settleOrder), so a payment is credited even when
// its news never comes and the player is not back in the shop. A gateway
// page is open at most a day, so an older order is not asked about again.
export async function webMaintenance(env, now) {
  if (!webWay(env)?.gateway.check) return;
  if (Math.floor(now / 60000) % 10 !== 5) return;
  const db = env.DB;
  const { results } = await db
    .prepare(
      `SELECT * FROM purchases WHERE provider_ref IS NOT NULL AND provider_token IS NULL AND created_at > ?
         AND (status IN ('pending', 'failed') OR (status = 'expired' AND closed_at > ?))
       ORDER BY created_at DESC LIMIT 30`,
    )
    .bind(now - (rules.pendingHours + 2) * HOUR, now - 20 * 60000)
    .all();
  for (const row of results) {
    try {
      await settleOrder(env, db, row, now);
    } catch (error) {
      console.error(`payment ${row.public_id} not settled: ${error?.message ?? error}`);
    }
  }
}

// The gateway's last news taken and the last refused, each with its moment
// and what it was (its status, or why it was refused), kept in
// server_settings: whether the gateway's news reaches the game is read
// there (tools/stripe-news.mjs), as Workers Logs are not open to the
// deploy's token. Never in the way of the news itself.
async function noteNews(db, name, how, what, now) {
  try {
    await db
      .prepare('INSERT INTO server_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
      .bind(`payment_news_${name}_${how}`, `${now} ${what}`)
      .run();
  } catch (error) {
    console.error(`payment news not noted: ${error?.message ?? error}`);
  }
}

// POST /api/payments/notify/:provider: the gateway's signed news of a
// payment, answered as the gateway expects: confirmed, or, for news of an
// order the ledger does not know or of another amount, not confirmed (the
// gateway sends it again later, and the log tells of it). News that a way of
// paying was chosen (pending) changes nothing. News that a try of paying
// failed shows the order as failed, but it still counts against the limits
// until it expires, as the player may still pay it another way from the
// same page (and it is credited then). News that the gateway's page of the
// order closed unpaid (expired) closes the order, so it holds no limit. News
// the server cannot read or whose signature is wrong is refused and written
// in the log; signed news the game has nothing to do with is taken. The
// last news taken and the last refused are noted (noteNews). The
// gateway is the one the address names, the main way's or the web one's
// (1589 B), and the news finds its order by the order's number, else by the
// gateway's number of the payment (Stripe's refunds and disputes). News of a
// renewed pass only says which subscription to ask the gateway about
// (settleRenewal); the gateway not answering, it sends the news again. News
// this ledger does not know goes to the game's other server (newsElsewhere), as
// the gateway has one address for both.
export async function paymentNotice(context) {
  if (context.params.provider === APP_STORE) return appStoreNotice(context);
  const way = [mainWay(context.env), webWay(context.env)].find((each) => each && each.name === context.params.provider);
  if (!way) throw notFound();
  const { name, gateway } = way;
  const db = context.env.DB;
  let notice;
  try {
    notice = await gateway.verify(context.request, context.env, context.now);
  } catch (error) {
    console.error(`payment news refused: ${error?.code ?? error?.message ?? error}`);
    await noteNews(db, name, 'refused', `${error?.code ?? 'error'}`, context.now);
    throw error;
  }
  await noteNews(db, name, 'taken', notice ? notice.status : 'none', context.now);
  if (!notice) return gateway.answer({ orderId: '' }, context.env, true);
  const confirmed = (await newsTaken(context.env, name, notice, context.now)) ?? (await newsElsewhere(context.env, name, notice));
  if (confirmed === null) console.error(`payment news (${notice.status}) of an unknown ${notice.subscription ? 'subscription' : 'order'}`);
  return gateway.answer(notice, context.env, confirmed === true);
}

// News as this ledger takes it: whether it is confirmed, null of an order or a
// subscription the ledger does not have.
async function newsTaken(env, name, notice, now) {
  const db = env.DB;
  if (notice.subscription) return (await settleRenewal(env, name, notice.subscription, now)) || null;
  const row = notice.orderId
    ? await db.prepare('SELECT * FROM purchases WHERE public_id = ? AND provider = ?').bind(notice.orderId, name).first()
    : notice.ref
      ? await db.prepare('SELECT * FROM purchases WHERE provider_ref = ? AND provider = ?').bind(notice.ref, name).first()
      : null;
  if (!row) return null;
  if (notice.status === 'paid') return (await markPaid(db, row, notice, now)) !== 'mismatch';
  if (notice.status === 'failed') {
    await db.prepare("UPDATE purchases SET status = 'failed', closed_at = ? WHERE id = ? AND status = 'pending'").bind(now, row.id).run();
  } else if (notice.status === 'expired') {
    await db.prepare("UPDATE purchases SET status = 'expired', closed_at = ? WHERE id = ? AND status IN ('pending', 'failed')").bind(now, row.id).run();
  } else if (notice.status === 'refunded' || notice.status === 'charged_back') await takenBack(env, row, notice.status, now);
  else if (notice.status === 'part_refunded' && isPass(row)) await settleRefund(env, db, row, now);
  return true;
}

// News the game's own server got, checked and did not know (behind-door.js).
export const newsGiven = async (env, { provider, notice }, now) => ({ taken: await (provider === APP_STORE ? appStoreNews : newsTaken)(env, provider, notice, now) });

// A refund the gateway took before, asked about where it can be (Stripe's
// refunded): done, the purchase closes; not taken after all, it is asked
// again (insight-pass.js) and waits for the author.
export async function settleRefund(env, db, row, now) {
  if (row.status !== 'refunding') return;
  const state = await gatewayOf(env, row.provider)?.refunded?.({ env, ref: row.provider_ref, amount: backOf(row) });
  if (state) await keepRefund(db, row, state, now);
}

// GET /api/payments/return: the player back from the gateway's page, sent on
// to the shop's page of the points, which shows the order waiting until the
// gateway's news comes (what the gateway adds to this address says nothing
// of the payment, so nothing of it is read). A page that answers 200 and
// moves on by itself, so a check of the address in the gateway's panel finds
// it working whether or not it follows a redirect. No script and the page's
// own guards, as the game's pages have (src/client/_headers; review of
// 12.11.2026): the refresh and the link move it on. `przerwana`, the game's
// own mark on Stripe's way back without paying (payment-providers.js), sends
// the player on with "platnosc=przerwana", so the page closes the order the
// player left (screens/shop-points.js). `strona` "wglad": the order is of
// „Autorski Wgląd”, whose own page waits for it.
const returnPage = (address) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="0;url=${address}"><title>Insight</title></head>
<body><p><a href="${address}">Insight</a></p></body></html>`;

export function paymentReturn(context) {
  const marks = new URL(context.request.url).searchParams;
  const page = `#${serverPath()}/sklep/${marks.get('strona') === 'wglad' ? 'wglad' : 'punkty'}`;
  return new Response(returnPage(marks.get('przerwana') === '1' ? `/?platnosc=przerwana${page}` : `/${page}`), {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
    },
  });
}

// GET /api/payments/notify/:provider: the address of the gateway's news
// answers that it is there (a panel may check it when it is set); the news
// itself comes by POST.
export const paymentNoticeAddress = () =>
  new Response('OK', { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

// --- Google Play (867 A) -----------------------------------------------------

// The gateway where the game sells through Google Play, or "not found".
function requirePlay(env) {
  const way = mainWay(env);
  if (paymentsProvider() !== 'google-play' || !way) throw notFound();
  return way.gateway;
}

// `detail`: Google's own words on what failed, for the author's accounts
// only (the first test purchase, 1.12.2026, failed with no word on why).
export const playDown = (detail = null) => {
  const error = new ApiError(502, 'gateway_error', 'Google Play nie odpowiada. Spróbuj za chwilę.');
  if (detail) error.message += ` (${detail})`;
  return error;
};

// A purchase with Google's token settled by Google's word on it: bought
// (purchaseState 0), the order paid and its points credited once (markPaid),
// then the purchase consumed, which confirms it, once Google takes it;
// pending (2), left waiting; canceled (1), the order closed unpaid. Returns
// the state: 'paid', 'pending', 'canceled' or 'unknown' (Google does not
// know the token). `bought`: Google's purchase when already read.
async function settlePlay(env, db, row, now, bought = null) {
  if (row.status === 'paid' && row.consumed_at) return 'paid';
  const productId = productOf(row.pack_id);
  const purchase = bought ?? (await productPurchase(env, productId, row.provider_token));
  if (!purchase) return 'unknown';
  if (purchase.purchaseState === 1) {
    await db.prepare("UPDATE purchases SET status = 'expired', closed_at = ? WHERE id = ? AND status IN ('pending', 'failed')").bind(now, row.id).run();
    return 'canceled';
  }
  if (purchase.purchaseState !== 0) return 'pending';
  if (Number(purchase.quantity ?? 1) > 1) console.error(`google play: the purchase of ${row.public_id} is of ${purchase.quantity} pieces; one is credited`);
  if (['pending', 'failed', 'expired'].includes(row.status)) {
    const result = await markPaid(db, row, { ref: purchase.orderId || null, amount: row.price, currency: row.currency }, now);
    if (result === 'mismatch') return 'unknown';
  }
  if (purchase.consumptionState === 1) {
    await db.prepare('UPDATE purchases SET consumed_at = COALESCE(consumed_at, ?) WHERE id = ?').bind(now, row.id).run();
  } else if (await consumePurchase(env, productId, row.provider_token)) {
    await db.prepare('UPDATE purchases SET consumed_at = ? WHERE id = ?').bind(now, row.id).run();
  } else console.error(`google play: the purchase of ${row.public_id} was not consumed; the cron tries again`);
  return 'paid';
}

// A purchase's token kept on its order while Google cannot be read (an
// error or no answer in time; the first test purchase, 1.12.2026, met
// Google's 401 while the service account's access did not work yet): the
// order the app names, else the account's latest open order of the
// product without a token. The cron reads it again every ten minutes and
// credits it once Google answers (playMaintenance), not waiting for the
// app to give the token again. A token already in the ledger stays where
// it is.
async function keepToken(env, userId, body, token) {
  const db = env.DB;
  if (await db.prepare('SELECT 1 FROM purchases WHERE provider_token = ?').bind(token).first()) return;
  const named = typeof body.orderId === 'string' && body.orderId ? body.orderId : null;
  const pack = packOfProduct(String(body.sku ?? ''));
  const open = "provider = 'google-play' AND provider_token IS NULL AND status IN ('pending', 'failed', 'expired')";
  const row = named
    ? await db.prepare(`SELECT id FROM purchases WHERE public_id = ? AND user_id = ? AND ${open}`).bind(named, userId).first()
    : pack
      ? await db.prepare(`SELECT id FROM purchases WHERE user_id = ? AND pack_id = ? AND ${open} ORDER BY created_at DESC LIMIT 1`).bind(userId, pack.id).first()
      : null;
  if (row && (await mayTake(env, token))) await db.prepare(`UPDATE purchases SET provider_token = ? WHERE id = ? AND provider_token IS NULL AND ${UNTAKEN}`).bind(token, row.id, token).run();
}

// Google's purchase put on its order, for the one request that comes first:
// the order's row with it, null where it was not put.
async function withToken(db, id, token, purchase) {
  const { meta } = await db
    .prepare(`UPDATE purchases SET provider_token = ?, sandbox = ?, country = COALESCE(?, country) WHERE id = ? AND provider_token IS NULL AND ${UNTAKEN}`)
    .bind(token, purchase.purchaseType === 0 ? 1 : 0, typeof purchase.regionCode === 'string' ? purchase.regionCode : null, id, token)
    .run();
  return meta.changes === 1 ? db.prepare('SELECT * FROM purchases WHERE id = ?').bind(id).first() : null;
}

// Whether the phone names an order this ledger does not have, so the game's
// other server's: none is ever deleted once the phone was told its number.
export const notHere = async (db, orderId) => typeof orderId === 'string' && orderId !== '' && !(await db.prepare('SELECT 1 FROM purchases WHERE public_id = ?').bind(orderId).first());
// Whether the purchase was of such an order, and that server has taken it.
export const takenElsewhere = async (env, provider, token, orderId) => (await notHere(env.DB, orderId)) && givenOver(env, { provider, token, orderId });

// The other server's word of such a purchase (givenOver): taken here as if the
// phone had given it to this server, when its order is in this ledger. The
// store not answering, or the game's own server, the other one tells the phone
// to try again. Whether it is this server's (`ours`).
export async function purchaseGiven(env, { provider, token, orderId }, now) {
  const db = env.DB;
  const row = await db.prepare('SELECT * FROM purchases WHERE public_id = ? AND provider = ?').bind(orderId, provider).first();
  if (!row) return { ours: false };
  if (provider === APP_STORE) return { ours: await appleGiven(env, row, token, now) };
  if (isPass(row)) return { ours: await passGivenOver(env, row, token, now) };
  const purchase = await productPurchase(env, productOf(row.pack_id), token);
  const order = row.provider_token === token ? row : purchase && (await mayTake(env, token)) ? await withToken(db, row.id, token, purchase) : null;
  if (order) await settlePlay(env, db, order, now, purchase);
  return { ours: order !== null };
}

// POST /api/payments/play { orderId, token, sku }: a purchase the app made in
// Google Play, credited once Google says it is bought. Its order is the one
// the app names, of this account and not yet given a token; else (the app
// lost it, closed in the middle of paying) the account's latest order of the
// same product without one; else, as Google has the money already, a new
// order for the character, outside the limits. A token already in the
// ledger answers with its own purchase, so it credits once. Answers the
// state, the purchase, whether this ask credited it (`credited`: the game
// asks again for a purchase still in Google's list, and says only the
// points that came) and the character; 'pending' while Google waits for the
// money (the cron credits it then). A purchase that is the game's other server's
// is settled there, and here the phone is done with it (`elsewhere`).
const PLAY_TOKEN = /^[\w.:-]{8,1024}$/;
export async function confirmPlayPurchase(context) {
  const env = context.env;
  requirePlay(env);
  const { session, player, ways } = await requireBuyer(context);
  if (!ways.main) throw notFound();
  const body = await readJson(context.request);
  const token = typeof body.token === 'string' ? body.token : '';
  if (!PLAY_TOKEN.test(token)) throw new ApiError(400, 'invalid_token', 'Nie ma takiego zakupu.');
  const db = env.DB;
  const now = context.now;
  const answer = async (row, state) => {
    if (state === 'unknown') throw new ApiError(400, 'invalid_purchase', 'Google Play nie zna tego zakupu.');
    if (state === 'canceled') throw new ApiError(409, 'canceled', 'Ten zakup anulowano w Google Play.');
    const after = await db.prepare('SELECT * FROM purchases WHERE id = ?').bind(row.id).first();
    const credited = row.status !== 'paid' && after.status === 'paid';
    return json({ state, credited, purchase: purchaseView(after), character: characterView(await loadPlayer(db, session.userId), now) });
  };
  const onOther = () => json({ state: 'paid', credited: false, elsewhere: true, purchase: null, character: characterView(player, now) });
  const ownToken = async () => {
    const known = await db.prepare('SELECT * FROM purchases WHERE provider_token = ?').bind(token).first();
    if (known && known.user_id !== session.userId) throw new ApiError(409, 'not_yours', 'Ten zakup jest na innym koncie.');
    return known;
  };
  try {
    const known = await ownToken();
    if (known) return await answer(known, await settlePlay(env, db, known, now));
    let row =
      typeof body.orderId === 'string' && body.orderId
        ? await db.prepare("SELECT * FROM purchases WHERE public_id = ? AND user_id = ? AND provider = 'google-play' AND provider_token IS NULL").bind(body.orderId, session.userId).first()
        : null;
    if (!row && (await takenElsewhere(env, 'google-play', token, body.orderId))) return onOther();
    const pack = row ? packOf(rules, row.pack_id) : packOfProduct(String(body.sku ?? ''));
    if (!pack) throw new ApiError(400, 'invalid_pack', 'Nie ma takiego pakietu.');
    const purchase = await productPurchase(env, pack.playId, token);
    if (!purchase) throw new ApiError(400, 'invalid_purchase', 'Google Play nie zna tego zakupu.');
    if (!(await mayTake(env, token))) return onOther();
    row ??= await db
      .prepare(
        "SELECT * FROM purchases WHERE user_id = ? AND provider = 'google-play' AND provider_token IS NULL AND pack_id = ? AND status IN ('pending', 'failed', 'expired') ORDER BY created_at DESC LIMIT 1",
      )
      .bind(session.userId, pack.id)
      .first();
    if (!row && purchase.purchaseState !== 1) {
      const orderId = newToken();
      const consents = JSON.stringify({ terms: rules.termsVersion, adult: true, at: now, recovered: true });
      await db
        .prepare(
          `INSERT INTO purchases (public_id, user_id, character_id, pack_id, points, price, currency, provider, status, consents, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'google-play', 'pending', ?, ?)`,
        )
        .bind(orderId, session.userId, player.row.id, pack.id, pack.points, pack.price, rules.currency, consents, now)
        .run();
      row = await db.prepare('SELECT * FROM purchases WHERE public_id = ?').bind(orderId).first();
      console.error(`google play: a purchase of ${pack.id} without its order; a new order ${orderId} for it`);
    }
    if (!row) throw new ApiError(409, 'canceled', 'Ten zakup anulowano w Google Play.');
    // The token claimed for the order: the unique index lets one request
    // have it, and the other finds it in the ledger.
    const claimed = await withToken(db, row.id, token, purchase).catch(() => null);
    if (!claimed) {
      const known = await ownToken();
      if (known) return await answer(known, await settlePlay(env, db, known, now));
      throw new ApiError(409, 'busy', 'Ten zakup jest już sprawdzany. Spróbuj za chwilę.');
    }
    return await answer(claimed, await settlePlay(env, db, claimed, now, purchase));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error(`google play: ${error?.message ?? error}`);
    await keepToken(env, session.userId, body, token).catch((kept) => console.error(`google play: the token not kept: ${kept?.message ?? kept}`));
    // For the author also the service account the server signs in as, to
    // compare with the one in Play Console's „Użytkownicy i uprawnienia”
    // (1.12.2026: Google's 401 „insufficient permissions” with the
    // permissions there looking right).
    const account = serviceAccount(env)?.client_email;
    throw playDown(isAuthor(env, session.user) ? `${String(error?.message ?? error).slice(0, 200)}${account ? ` · konto: ${account}` : ''}` : null);
  }
}

// --- Apple, in the iPhone app (stage 3; app-store.js) ------------------------

// Apple's number of a purchase as the ledger keeps it; the sandbox counts
// its own, so a free purchase never stands for a paid one.
const appleToken = (number, sandbox) => `${sandbox ? 'apple-sandbox' : 'apple'}:${number}`;
const appleDown = () => new ApiError(502, 'gateway_error', 'Apple nie odpowiada. Spróbuj za chwilę.');
// How many free purchases an account may make in Apple's sandbox, where
// TestFlight's testers and Apple's own review buy: enough to try every pack,
// and no way to points without end. One given back still counts: its points
// may be spent by then, and a refund takes only what is left.
const SANDBOX_MOST = 6;

// A purchase settled by Apple's word on it (`bought`, applePurchase): given
// back, its points go or its order closes; else credited, once (markPaid).
// Returns 'paid', 'canceled' or 'limit' (one free purchase too many).
async function settleApple(db, row, bought, now) {
  if (bought.revoked) {
    if (['paid', 'refunding'].includes(row.status)) await takeBack(db, row, 'refunded', now);
    else await db.prepare("UPDATE purchases SET status = 'expired', closed_at = ? WHERE id = ? AND status IN ('pending', 'failed')").bind(now, row.id).run();
    return 'canceled';
  }
  if (!['pending', 'failed', 'expired'].includes(row.status)) return row.status === 'paid' ? 'paid' : 'canceled';
  if (bought.sandbox) {
    const { count } = await db.prepare("SELECT COUNT(*) AS count FROM purchases WHERE user_id = ? AND provider = ? AND sandbox = 1 AND paid_at IS NOT NULL").bind(row.user_id, APP_STORE).first();
    if (count >= SANDBOX_MOST) return 'limit';
  }
  // Apple checked the money: the order's own amount, as for Google Play.
  return (await markPaid(db, row, { ref: bought.number, amount: row.price, currency: row.currency }, now)) === 'mismatch' ? 'canceled' : 'paid';
}

// POST /api/payments/app-store { transaction }: a purchase the app made,
// credited once Apple says it is one. It goes to the order whose mark it
// carries, whoever is signed in on the phone now, so a purchase finished
// after changing the account is never lost and never someone else's. One
// without a mark of ours (Apple can sell a pack from its store's page) gets
// an order of its own for the character in play, as the money is Apple's
// already. A number already in the ledger answers with its own purchase, and
// one that is the game's other server's is settled there (`elsewhere`).
// The app finishes the purchase only at a `state` of this answer.
export async function confirmApplePurchase(context) {
  if (!iosApp() || !appWay(context.env)) throw notFound();
  const { session, player } = await requirePlayer(context);
  const { transaction } = await readJson(context.request);
  if (!/^\d{1,25}$/.test(String(transaction ?? ''))) throw new ApiError(400, 'invalid_token', 'Nie ma takiego zakupu.');
  const { env, now } = context;
  const db = env.DB;
  let bought;
  try {
    bought = await applePurchase(env, transaction, now);
  } catch (error) {
    console.error(`app store: ${error?.message ?? error}`);
    throw appleDown();
  }
  if (!bought) throw new ApiError(400, 'invalid_purchase', 'Apple nie zna tego zakupu.');
  const token = appleToken(transaction, bought.sandbox);
  const known = () => db.prepare('SELECT * FROM purchases WHERE provider_token = ?').bind(token).first();
  let row = await known();
  if (!row) {
    const { pack } = bought;
    const order = bought.orderId
      ? await db.prepare('SELECT * FROM purchases WHERE public_id = ? AND provider = ? AND provider_token IS NULL AND pack_id = ?').bind(bought.orderId, APP_STORE, pack.id).first()
      : null;
    // Its order is the other server's, or that one has it already.
    let elsewhere;
    try {
      elsewhere = (!order && (await takenElsewhere(env, APP_STORE, transaction, bought.orderId))) || !(await mayTake(env, token));
    } catch (error) {
      console.error(error);
      throw notNow();
    }
    if (elsewhere) return json({ state: 'paid', credited: false, elsewhere: true, purchase: null });
    let orderId = order?.public_id;
    if (!orderId) {
      if (bought.revoked) return json({ state: 'canceled', credited: false, purchase: null });
      orderId = newToken();
      const consents = JSON.stringify({ terms: rules.appTermsVersion, adult: true, at: now, recovered: true });
      await db
        .prepare(
          `INSERT INTO purchases (public_id, user_id, character_id, pack_id, points, price, currency, provider, status, consents, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
        )
        .bind(orderId, session.userId, player.row.id, pack.id, pack.points, pack.price, rules.currency, APP_STORE, consents, now)
        .run();
      console.error(`app store: a purchase of ${pack.id} without its order; a new order ${orderId} for it`);
    }
    // The number claimed for the order: the unique index lets one request
    // have it, and the other finds it in the ledger.
    if (!(await withNumber(db, orderId, token, bought).catch(() => false))) {
      if (!order) await db.prepare("DELETE FROM purchases WHERE public_id = ? AND provider_token IS NULL AND status = 'pending'").bind(orderId).run();
      if (!(await known())) throw new ApiError(409, 'busy', 'Ten zakup jest już sprawdzany. Spróbuj za chwilę.');
    }
    row = await known();
  }
  const state = await settleApple(db, row, bought, now);
  const after = await db.prepare('SELECT * FROM purchases WHERE id = ?').bind(row.id).first();
  const mine = after.user_id === session.userId;
  return json({
    state,
    credited: mine && row.status !== 'paid' && after.status === 'paid',
    // Another account's purchase says nothing more of itself.
    purchase: mine ? purchaseView(after) : null,
    ...(mine && { character: characterView(await loadPlayer(db, session.userId), now) }),
  });
}

// Apple's purchase put on its order, for the one request that comes first.
// Whether it was.
const withNumber = async (db, orderId, token, bought) =>
  (
    await db
      .prepare(`UPDATE purchases SET provider_token = ?, sandbox = ?, charged = ?, charged_currency = ?, storefront = ? WHERE public_id = ? AND provider_token IS NULL AND ${UNTAKEN}`)
      .bind(token, bought.sandbox ? 1 : 0, bought.charged, bought.currency, bought.storefront, orderId, token)
      .run()
  ).meta.changes === 1;

// A purchase the other server was given, for its order `row` here
// (purchaseGiven). Whether it is that order's.
async function appleGiven(env, row, transaction, now) {
  const db = env.DB;
  const bought = await applePurchase(env, transaction, now);
  if (bought?.orderId !== row.public_id || bought.pack.id !== row.pack_id) return false;
  const token = appleToken(transaction, bought.sandbox);
  if (row.provider_token !== token && !((await mayTake(env, token)) && (await withNumber(db, row.public_id, token, bought)))) return false;
  await settleApple(db, await db.prepare('SELECT * FROM purchases WHERE id = ?').bind(row.id).first(), bought, now);
  return true;
}

// One purchase of the ledger read again at Apple and settled.
async function lookAgain(env, row, now) {
  const bought = await applePurchase(env, String(row.provider_token).split(':')[1], now);
  if (bought && bought.sandbox === Boolean(row.sandbox)) await settleApple(env.DB, row, bought, now);
}

// Apple's news of a purchase (App Store Server Notifications V2). Anyone can
// send here, so it is only a hint of which purchase to ask Apple about, and
// only of one the ledger has, this one or the other server's: nothing in it is
// believed. Apple sends again what is not taken with a 200.
async function appStoreNotice(context) {
  if (!appWay(context.env)) throw notFound();
  const { env, now } = context;
  const body = await readJson(context.request).catch(() => null);
  const notice = partOf(body?.signedPayload);
  const number = partOf(notice?.data?.signedTransactionInfo)?.transactionId;
  if (!/^\d{1,25}$/.test(String(number ?? ''))) return json({ ok: true });
  const type = String(notice.notificationType ?? 'none').slice(0, 40);
  const about = { token: appleToken(number, notice.data.environment === 'Sandbox'), type };
  try {
    if (!((await appStoreNews(env, APP_STORE, about, now)) ?? (await newsElsewhere(env, APP_STORE, about)))) return json({ ok: true });
  } catch (error) {
    console.error(`app store: ${error?.message ?? error}`);
    throw appleDown();
  }
  await noteNews(env.DB, APP_STORE, 'taken', type, now);
  return json({ ok: true });
}

// The same as this ledger takes it: true, or null of a purchase it does not
// have.
async function appStoreNews(env, provider, { token, type }, now) {
  const row = await env.DB.prepare('SELECT * FROM purchases WHERE provider_token = ?').bind(token).first();
  if (!row) return null;
  await lookAgain(env, row, now);
  // Money taken from the player again after Apple gave it back: rare, and
  // the points come back by the author's hand.
  if (type === 'REFUND_REVERSED') console.error(`app store: the refund of ${row.public_id} was reversed; its points wait for the author`);
  return true;
}

// The cron (index.js) where the iPhone app sells: every hour a part of the
// month's purchases read again at Apple, each once a day, so a refund whose
// news never came takes its points back too.
export async function appStoreMaintenance(env, now) {
  if (!appWay(env) || Math.floor(now / 60000) % 60 !== 25) return;
  const hour = Math.floor(now / HOUR) % 24;
  const { results } = await env.DB.prepare("SELECT * FROM purchases WHERE provider = ? AND status = 'paid' AND provider_token IS NOT NULL AND paid_at > ? AND id % 24 = ? ORDER BY paid_at DESC LIMIT 50")
    .bind(APP_STORE, now - 60 * DAY, hour)
    .all();
  for (const row of results) {
    try {
      await lookAgain(env, row, now);
    } catch (error) {
      console.error(`app store: ${row.public_id} not read again: ${error?.message ?? error}`);
    }
  }
}

// POST /api/payments/cancel { orderId }: an order the player left without
// paying (Google Play's window closed, Stripe's page left, or given up on
// the page), closed at once, so it holds no limit; where the gateway has a
// page of it (Stripe's), that page is closed too. A payment that comes for
// it after all still credits it (markPaid).
export async function cancelOrder(context) {
  const { session } = await requireBuyer(context);
  const body = await readJson(context.request);
  const db = context.env.DB;
  const open = "public_id = ? AND user_id = ? AND status = 'pending' AND provider_token IS NULL";
  const row = await db.prepare(`SELECT * FROM purchases WHERE ${open}`).bind(String(body.orderId ?? ''), session.userId).first();
  if (row) {
    const closed = await db.prepare(`UPDATE purchases SET status = 'expired', closed_at = ? WHERE ${open}`).bind(context.now, row.public_id, session.userId).run();
    if (closed.meta.changes === 1) await gatewayOf(context.env, row.provider)?.cancel?.({ env: context.env, ref: row.provider_ref });
  }
  return json({ ok: true });
}

// The cron (index.js) where the game sells through Google Play, every ten
// minutes: the purchases with a token not yet settled (Google kept them
// pending, or did not take their consumption) read again and settled, and
// the points of the purchases Google voided since the last look taken back
// (a refund or a chargeback; Google keeps them 30 days).
export async function playMaintenance(env, now) {
  if (paymentsProvider() !== 'google-play' || !providerFor('google-play', env)) return;
  if (Math.floor(now / 60000) % 10 !== 0) return;
  const db = env.DB;
  const { results } = await db
    .prepare(
      `SELECT * FROM purchases WHERE provider = 'google-play' AND provider_token IS NOT NULL
         AND ((status IN ('pending', 'failed', 'expired') AND created_at > ?) OR (status = 'paid' AND consumed_at IS NULL))
       ORDER BY created_at LIMIT 50`,
    )
    .bind(now - 7 * DAY)
    .all();
  for (const row of results) {
    try {
      await settlePlay(env, db, row, now);
    } catch (error) {
      console.error(`google play: ${row.public_id} not settled: ${error?.message ?? error}`);
    }
  }
  const last = Number(await db.prepare("SELECT value FROM server_settings WHERE key = 'play_voided_at'").first('value')) || 0;
  const start = Math.max(last - HOUR, now - 30 * DAY);
  let page = null;
  let pages = 0;
  do {
    const { voided, next } = await voidedPurchases(env, start, page);
    for (const one of voided) {
      // A pack by its token; a payment of a renewed pass by its order's
      // number, as they all have one token (insight_renewals).
      const row = await db
        .prepare("SELECT * FROM purchases WHERE provider = 'google-play' AND (provider_token = ? OR provider_ref = ?)")
        .bind(String(one.purchaseToken ?? ''), String(one.orderId ?? ''))
        .first();
      if (row) await takenBack(env, row, voidedStatus(one.voidedReason), now);
    }
    page = next;
    pages += 1;
  } while (page && pages < 10);
  await db.prepare("INSERT INTO server_settings (key, value) VALUES ('play_voided_at', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(String(now)).run();
}

// POST /api/payments/withdraw { orderId }: one of the account's purchases
// given back within the days, its points still unspent: they go at once,
// the money back through the gateway it was paid through.
export async function withdrawPurchase(context) {
  const { session } = await requireBuyer(context);
  const body = await readJson(context.request);
  const db = context.env.DB;
  const row = await db.prepare('SELECT * FROM purchases WHERE public_id = ? AND user_id = ?').bind(String(body.orderId ?? ''), session.userId).first();
  // „Autorski Wgląd” goes back on its own page, paid for the days it worked.
  if (row && isPass(row)) throw refuse({ code: 'not_withdrawable', message: 'Tego zakupu nie można już zwrócić.' });
  if (row?.provider === APP_STORE) throw new ApiError(409, 'apple_refund', 'Ten zakup sprzedało Apple, więc o zwrot poprosisz Apple: w aplikacji na iPhonie, przy tym zakupie, albo na stronie reportaproblem.apple.com.');
  const gateway = row && gatewayOf(context.env, row.provider);
  if (row && !gateway) throw notFound();
  const character = row && (await db.prepare('SELECT system_points, system_points_paid FROM characters WHERE id = ? AND user_id = ?').bind(row.character_id, session.userId).first());
  const block = withdrawalBlock({
    rules,
    purchase: row && character ? purchaseOf(row) : null,
    balance: character ? { systemPoints: character.system_points, systemPointsPaid: character.system_points_paid } : null,
    now: context.now,
  });
  if (block) throw refuse(block);
  const token = newToken();
  const [moved] = await db.batch([
    db
      .prepare("UPDATE purchases SET status = 'refunding', credit_token = ? WHERE id = ? AND status = 'paid' AND (SELECT system_points_paid FROM characters WHERE id = ?) >= points")
      .bind(token, row.id, row.character_id),
    db
      .prepare(
        `UPDATE characters SET system_points = system_points - ?, system_points_paid = system_points_paid - ?, version = version + 1
         WHERE ${BUYER} AND (SELECT credit_token FROM purchases WHERE id = ?) = ?`,
      )
      .bind(row.points, row.points, row.id, row.id, row.id, row.id, token),
  ]);
  if (moved.meta.changes !== 1) throw refuse({ code: 'not_withdrawable', message: 'Tego zakupu nie można już zwrócić.' });
  await askRefund(db, gateway, context.env, row, context.now);
  const after = await db.prepare('SELECT * FROM purchases WHERE id = ?').bind(row.id).first();
  return json({ purchase: purchaseView(after), character: characterView(await loadPlayer(db, session.userId), context.now) });
}

// The money of a purchase being given back ('refunding') asked of the
// gateway, and its word kept: done at once closes it as refunded; taken
// ('asked') or not taken ('refused', also no answer, or no gateway with its
// keys) leaves it refunding, the latter for the author to ask again. A pass's
// goes back for the days left, and its renewals end with it (passMoneyBack).
export async function askRefund(db, gateway, env, row, now) {
  const refund = !gateway
    ? { ok: false, done: false }
    : isPass(row)
      ? await passMoneyBack(env, gateway, row)
      : await gateway.refund({ env, ref: row.provider_ref, orderId: row.public_id, amount: row.price, currency: row.currency });
  const state = refundState(refund);
  if (!refund.ok) console.error(`refund of ${row.public_id} not taken by the gateway; it waits for the author`);
  await keepRefund(db, row, state, now);
  return state;
}

async function keepRefund(db, row, state, now) {
  await db
    .prepare(
      `UPDATE purchases SET refund_state = ?, refund_at = ?, status = CASE WHEN ? = 'done' THEN 'refunded' ELSE status END,
         closed_at = CASE WHEN ? = 'done' THEN ? ELSE closed_at END
       WHERE id = ? AND status = 'refunding'`,
    )
    .bind(state, now, state, state, now, row.id)
    .run();
}

// What of a purchase goes back: all of it, or of a pass what is left.
const backOf = (row) => row.refund_amount ?? row.price;

// The day in Poland a time falls on, as YYYY-MM-DD.
const polishDay = (ms) => new Intl.DateTimeFormat('sv-SE', { timeZone: rules.timeZone }).format(new Date(ms));

// What was paid and kept (of one given back in part, what was kept): `whole`,
// all of it since the first sale (the author, 1.01.2027: „Brakuje mi w zakładce
// sprzedaży sumarycznej sprzedaży w całości ze wszystkich kwartałów łącznie ile
// gra zarobiła”), and `quarters`, the newest first back to the first sale and at
// least the two last, by the Polish month of the payment. Each with its gateways:
// what the author counts his revenue by, who keeps its limit himself
// (29.12.2026: „łączne przeprowadzone do skutku transakcje w danym kwartale,
// łącznie i w miesiącu”).
async function salesOf(db, quarter) {
  const { results } = await db
    .prepare(
      `SELECT provider, paid_at, price - CASE status WHEN 'refunded' THEN COALESCE(refund_amount, price) ELSE 0 END AS kept
       FROM purchases WHERE sandbox = 0 AND status IN ('paid', 'refunding', 'refunded') AND paid_at IS NOT NULL`,
    )
    .all();
  const kept = results.filter((row) => row.kept > 0);
  const first = kept.reduce((least, row) => Math.min(least, row.paid_at), Infinity);
  const quarters = [quarter];
  while (quarters.at(-1).startsAt > Math.min(first, quarter.startsAt - 1)) quarters.push(quarterAt(quarters.at(-1).startsAt - 1, rules));
  const summed = (rows) => {
    const by = {};
    for (const row of rows) by[row.provider] = (by[row.provider] ?? 0) + row.kept;
    return { count: rows.length, sum: rows.reduce((sum, row) => sum + row.kept, 0), by };
  };
  return {
    whole: { ...summed(kept), since: kept.length > 0 ? first : null },
    quarters: quarters.map(({ startsAt, endsAt }) => {
      const rows = kept.filter((row) => row.paid_at >= startsAt && row.paid_at < endsAt);
      const months = Map.groupBy(rows, (row) => polishDay(row.paid_at).slice(0, 7));
      return { startsAt, endsAt, ...summed(rows), months: [...months].sort(([one], [other]) => one.localeCompare(other)).map(([month, all]) => ({ month, ...summed(all) })) };
    }),
  };
}

// GET /api/author/payments: for the author only, the sales of the last 30
// days by Polish day (the record the bookkeeping needs: number, gross
// amount, country, gateway, refunds), the sums of it all, of the quarters and of
// their months (salesOf),
// the quarter as an order counts it (paid and kept, waiting for the payment, the
// renewals of „Autorski Wgląd” still to come in it, what the game's other
// server took of it, the limit, if any), and the purchases that wait for a hand:
// refunds the gateway has not confirmed, paid ones whose character is gone.
export async function authorPayments(context) {
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw notFound();
  const db = context.env.DB;
  const since = context.now - 30 * DAY;
  const quarter = quarterAt(context.now, rules);
  const [{ paid, waiting, renewals, elsewhere }, sales] = await Promise.all([quarterSums(db, quarter, context.now), salesOf(db, quarter)]);
  const { results } = await db
    .prepare(
      `SELECT p.public_id, p.pack_id, p.points, p.price, p.currency, p.country, p.provider, p.status, p.refund_state, p.refund_amount, p.sandbox, p.created_at, p.paid_at, p.closed_at,
              (SELECT COUNT(*) FROM characters c WHERE c.id = p.character_id) AS character_kept
       FROM purchases p WHERE p.created_at >= ? OR p.status = 'refunding' ORDER BY p.created_at DESC LIMIT 1000`,
    )
    .bind(since)
    .all();
  const days = new Map();
  const day = (key) => days.get(key) ?? days.set(key, { date: key, sales: 0, gross: 0, refunds: 0, refunded: 0 }).get(key);
  for (const row of results) {
    // A licence tester's purchase is no sale (sandbox).
    if (row.sandbox) continue;
    if (row.paid_at) {
      const one = day(polishDay(row.paid_at));
      one.sales += 1;
      one.gross += row.price;
    }
    if ((row.status === 'refunded' || row.status === 'charged_back') && row.closed_at) {
      const one = day(polishDay(row.closed_at));
      one.refunds += 1;
      one.refunded += backOf(row);
    }
  }
  const extras = await db
    .prepare(
      `SELECT e.id, e.provider_ref, e.amount, e.currency, e.status, e.refund_state, e.created_at, e.closed_at, p.public_id
       FROM purchase_extras e JOIN purchases p ON p.id = e.purchase_id
       WHERE e.status != 'refunded' OR e.created_at >= ? ORDER BY e.created_at DESC LIMIT 200`,
    )
    .bind(since)
    .all();
  const authorView = (row) => ({ ...purchaseView(row), price: row.price, currency: row.currency, country: row.country, provider: row.provider, refundState: row.refund_state ?? null, ...(isPass(row) && { back: row.refund_amount }) });
  return json({
    currency: rules.currency,
    quarter: { startsAt: quarter.startsAt, endsAt: quarter.endsAt, limit: rules.quarterLimit, paid, waiting, renewals, elsewhere },
    sales: sales.quarters,
    salesWhole: sales.whole,
    days: [...days.values()].sort((a, b) => b.date.localeCompare(a.date)),
    // „Autorski Wgląd” is the account's, not a character's.
    waiting: results.filter((row) => row.status === 'refunding' || (row.status === 'paid' && !isPass(row) && !row.character_kept)).map(authorView),
    // Second payments of orders already paid, to give back (markPaid).
    extras: extras.results.map((row) => ({
      id: row.id,
      orderId: row.public_id,
      ref: row.provider_ref,
      amount: row.amount,
      currency: row.currency,
      status: row.status,
      refundState: row.refund_state ?? null,
      createdAt: row.created_at,
      closedAt: row.closed_at,
    })),
    purchases: results.map(authorView),
  });
}

// POST /api/author/payments/action { orderId, action, extraId }: for the
// author only, what a purchase waiting for a hand needs:
// - 'refund_again': a purchase being given back whose refund the gateway did
//   not take (or that waits too long) is asked of the gateway again; the
//   same purchase's refund is the same message, so it is never done twice;
// - 'refund_done': the author saw the money go back in the gateway's panel,
//   and the purchase closes as refunded;
// - 'restore': a purchase being given back stays after all (the refund
//   cannot be made, or the player asked to keep it): paid again, with its
//   points back to its character („Autorski Wgląd”, whose renewals ended with
//   it, is not restored: the author gives its days anew, insight-pass.js);
// - 'take_back': the money of a paid purchase was given back in the
//   gateway's own panel, so its points go back, as a refund the gateway
//   reports takes them;
// - 'extra_refund' and 'extra_done' (with `extraId`): a second payment of
//   the order asked back of the gateway, or marked given back.
// Answers with the record, as GET /api/author/payments does.
export async function authorPaymentAction(context) {
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw notFound();
  const body = await readJson(context.request);
  const db = context.env.DB;
  const row = await db.prepare('SELECT * FROM purchases WHERE public_id = ?').bind(String(body.orderId ?? '')).first();
  if (!row) throw new ApiError(404, 'no_purchase', 'Nie ma takiego zakupu.');
  const wrong = () => new ApiError(409, 'wrong_state', 'Ten zakup jest już w innym stanie. Odśwież listę.');
  const now = context.now;
  switch (body.action) {
    case 'refund_again': {
      if (row.status !== 'refunding') throw wrong();
      await askRefund(db, gatewayOf(context.env, row.provider), context.env, row, now);
      break;
    }
    case 'refund_done': {
      const done = await db.prepare("UPDATE purchases SET status = 'refunded', closed_at = ? WHERE id = ? AND status = 'refunding'").bind(now, row.id).run();
      if (done.meta.changes !== 1) throw wrong();
      break;
    }
    case 'restore': {
      if (isPass(row)) throw wrong();
      const token = newToken();
      const [moved] = await db.batch([
        db
          .prepare("UPDATE purchases SET status = 'paid', closed_at = NULL, refund_state = NULL, refund_at = NULL, credit_token = ? WHERE id = ? AND status = 'refunding'")
          .bind(token, row.id),
        db
          .prepare(
            `UPDATE characters SET system_points = system_points + ?, system_points_paid = system_points_paid + ?, version = version + 1
             WHERE ${BUYER} AND (SELECT credit_token FROM purchases WHERE id = ?) = ?`,
          )
          .bind(row.points, row.points, row.id, row.id, row.id, row.id, token),
      ]);
      if (moved.meta.changes !== 1) throw wrong();
      break;
    }
    case 'take_back': {
      if (row.status !== 'paid' || !(await takeBack(db, row, 'refunded', now))) throw wrong();
      break;
    }
    case 'extra_refund':
    case 'extra_done': {
      const extra = await db.prepare('SELECT * FROM purchase_extras WHERE id = ? AND purchase_id = ?').bind(Number(body.extraId), row.id).first();
      if (!extra || extra.status === 'refunded') throw wrong();
      if (body.action === 'extra_done') {
        await db.prepare("UPDATE purchase_extras SET status = 'refunded', closed_at = ? WHERE id = ? AND status != 'refunded'").bind(now, extra.id).run();
        break;
      }
      // Its own message, apart from the purchase's refund, through the
      // gateway it came through.
      const gateway = gatewayOf(context.env, extra.provider);
      const refund = gateway
        ? await gateway.refund({ env: context.env, ref: extra.provider_ref, orderId: `${row.public_id}:${extra.provider_ref}`, amount: extra.amount, currency: extra.currency })
        : { ok: false, done: false };
      const state = refundState(refund);
      if (!refund.ok) console.error(`refund of the second payment ${extra.provider_ref} of ${row.public_id} not taken by the gateway`);
      await db
        .prepare(
          `UPDATE purchase_extras SET refund_state = ?, refund_at = ?, status = CASE WHEN ? = 'done' THEN 'refunded' ELSE 'refunding' END,
             closed_at = CASE WHEN ? = 'done' THEN ? ELSE closed_at END
           WHERE id = ? AND status != 'refunded'`,
        )
        .bind(state, now, state, state, now, extra.id)
        .run();
      break;
    }
    default:
      throw new ApiError(400, 'invalid_action', 'Nie ma takiego działania.');
  }
  return authorPayments(context);
}
