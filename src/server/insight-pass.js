// The payments of „Autorski Wgląd” and what they give (data/insight.json; the
// rules of its days in insight.js of the engine; DECISIONS.md, „Autorski
// Wgląd”; the author, 26.12.2026), where INSIGHT is "on" (features.js).
//
// The ledger is the one of the Punkty Systemu (payments.js): each payment is
// a purchase there, made paid only by its gateway's word, and what it gives, a
// pass (insight_passes: a time in which „Autorski Wgląd” works, with a portion
// of Punkty Systemu for each day of it), is written in the same batch. Whether
// an account has it (insight_members, read by insight.js) is counted anew from
// its passes with every change of them. Passes never run side by side: one
// that comes while another works begins where that one ends.
//
// Paid every 30 days, it renews by itself at the gateway (insight_renewals).
// Whatever happens to it there, and in whatever order the news of it comes, is
// settled one way (settleRenewal): the gateway is asked how it is now, every
// payment the ledger does not have yet is written and gives its pass, and the
// renewal's row says what the gateway said. A payment's number is in the ledger
// once, so the same news twice, or two at once, changes things once. The cron
// asks as well (insightMaintenance): when a payment is due, and once a day
// besides, as Google Play sends the game no news.
//
// The renewals end by a wish written first (`stop`) and then asked of the
// gateway, again until it is taken: the player's („Zrezygnuj z odnawiania”, one
// tap), with a payment given back, with the account deleted or its purchases
// blocked, and the game's own: when the quarter has no room for the payment
// (guardQuarter), or when one has not come in the days of grace, so nobody is
// charged weeks later for days the pass did not work. A payment that passed
// after the wish goes back whole and gives nothing.
//
// The iPhone app has nothing of it (platform.js).

import insight from '../../data/insight.json' with { type: 'json' };
import limits from '../../data/payments.json' with { type: 'json' };
import {
  PASS_PACKS,
  afterWearing,
  chargesBetween,
  insightBlock,
  isPassPack,
  currentThing,
  passDaysOpen,
  passPoints,
  passRefund,
  passRefundEnds,
  passThings,
  quarterAt,
  quarterFits,
  renewalsFit,
} from '../engine/index.js';
import { assertion, atomically } from './atomic.js';
import { isAuthor } from './author.js';
import { characterView, loadPlayer, requirePlayer } from './characters.js';
import { content } from './content.js';
import { cosmeticsOfRow, save as saveCosmetics } from './cosmetics.js';
import { insightOnlyForAuthors } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { t } from './i18n.js';
import { insightOf, requireInsight } from './insight.js';
import { squaresNews } from './insight-news.js';
import { UNTAKEN, compareSums, mayTake } from './money-together.js';
import { nameKey } from './names.js';
import {
  accountPurchases,
  askRefund,
  expireOrders,
  gatewayOf,
  markPaid,
  moneyOf,
  newToken,
  notHere,
  notNow,
  playDown,
  quarterSums,
  renewalsComing,
  settleRefund,
  settleWaiting,
  startPayment,
  takenElsewhere,
  waysFor,
  writeOrder,
} from './payments.js';
import { iosApp } from './platform.js';
import { OWN_CHARACTERS } from './roles.js';
import { requireSession } from './sessions.js';
import { tutorialTestsFor } from './test-mode.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const TIME_ZONE = limits.timeZone;
const LENGTH = insight.days * DAY;
const GOOGLE_PLAY = 'google-play';
// How long before a renewal the quarter's room for it is looked at.
const GUARD_DAYS = 7;

const STATUS = { invalid_pack: 400, terms_required: 400, start_required: 400, adult_required: 403, purchases_blocked: 403 };
const refuse = (block) => new ApiError(STATUS[block.code] ?? 409, block.code, block.message);
const notFound = () => new ApiError(404, 'not_found', 'Nie znaleziono.');
// An order that can still be paid, or whose payment may come after all.
const OPEN = ['pending', 'failed', 'expired'];
const PASS_ROWS = `pack_id IN ('${PASS_PACKS.monthly}', '${PASS_PACKS.once}')`;
const GOOGLE_ORDERS = `provider = '${GOOGLE_PLAY}' AND pack_id = '${PASS_PACKS.monthly}' AND renewal_id IS NULL AND status IN ('pending', 'failed', 'expired')`;

// The player of a page of the pass, or "not found": never in the iPhone app,
// and while INSIGHT_FOR keeps it for the author's accounts, only for them and
// for those that have it.
async function requirePassPage(context) {
  requireInsight();
  if (iosApp()) throw notFound();
  const found = await requirePlayer(context);
  const { session } = found;
  if (insightOnlyForAuthors() && !isAuthor(context.env, session.user) && !(await insightOf(context.env.DB, session.userId, context.now)).member) throw notFound();
  return found;
}

// --- The passes and what they give ------------------------------------------

// The account's passes, the earliest first, each with the payment it came of.
const passesOf = async (db, userId) =>
  (
    await db
      .prepare(
        `SELECT p.*, b.price, b.provider, b.paid_at, b.status AS payment, b.renewal_id
         FROM insight_passes p LEFT JOIN purchases b ON b.id = p.purchase_id WHERE p.user_id = ? ORDER BY p.starts_at, p.id`,
      )
      .bind(userId)
      .all()
  ).results;
const asPass = (row) => ({ startsAt: row.starts_at, endsAt: row.ends_at, days: row.days, claimed: row.claimed, kept: row.kept === 1 });

// The account's row in insight_members counted anew: since its first pass,
// until the end of the last one, or longer while the payment of the next is
// late and the gateway still tries.
const membership = (db, userId) => [
  db
    .prepare(
      `INSERT INTO insight_members (user_id, since, paid_until)
       SELECT p.user_id, MIN(p.starts_at), MAX(MAX(p.ends_at), COALESCE((SELECT MAX(works_until) FROM insight_renewals WHERE user_id = p.user_id AND status IN ('active', 'late')), 0))
       FROM insight_passes p WHERE p.user_id = ? GROUP BY p.user_id
       ON CONFLICT (user_id) DO UPDATE SET since = excluded.since, paid_until = excluded.paid_until`,
    )
    .bind(userId),
  db.prepare('DELETE FROM insight_members WHERE user_id = ? AND NOT EXISTS (SELECT 1 FROM insight_passes WHERE user_id = ?)').bind(userId, userId),
];

// What a payment gives, for markPaid's batch: its pass, only with the
// request's own token on the purchase and only to the account it is of (the
// first statement tells whether it was there). It lasts as long as the
// gateway's days (`from` and `to` of the notice), else `days` from now. A
// licence tester's in Google Play renews every few minutes, so it gives
// portions only for the days it really has.
export function passGiven(db, row, notice, token, now) {
  const from = notice.from ?? now;
  const length = (notice.to ?? from + LENGTH) - from;
  const days = row.sandbox ? Math.min(insight.days, Math.max(1, Math.round(length / DAY))) : insight.days;
  return [
    db
      .prepare(
        `INSERT INTO insight_passes (user_id, purchase_id, starts_at, ends_at, days, created_at)
         SELECT user_id, id, starts_at, starts_at + ?, ?, ? FROM (
           SELECT b.id, b.user_id, MAX(?, COALESCE((SELECT MAX(ends_at) FROM insight_passes WHERE user_id = b.user_id), 0)) AS starts_at
           FROM purchases b JOIN users u ON u.id = b.user_id AND u.created_at <= b.created_at WHERE b.id = ? AND b.credit_token = ?)`,
      )
      .bind(length, days, now, from, row.id, token),
    ...membership(db, row.user_id),
  ];
}

// The months' things that `passes` (the account's rows) gave by now.
const thingsOf = (passes, now) => passThings(passes.map(asPass), now, insight, TIME_ZONE);

// A payment that went back whole, or that the bank took back, for takeBack's
// batch: the pass goes with what it gave, the points from the characters that
// claimed them (never below none) and the months' things no other pass gives,
// and its renewals end. All of it only with the request's own token on the
// purchase.
export async function passTaken(db, row, token, now) {
  const { results } = await db.prepare('SELECT * FROM insight_passes WHERE user_id = ?').bind(row.user_id).all();
  const left = thingsOf(results.filter((pass) => pass.purchase_id !== row.id), now).map(({ item }) => item);
  const gone = thingsOf(results, now)
    .map(({ item }) => item)
    .filter((item) => !left.includes(item));
  const mine = '(SELECT credit_token FROM purchases WHERE id = ?) = ?';
  const claims = 'FROM insight_claims c JOIN insight_passes p ON p.id = c.pass_id WHERE p.purchase_id = ?';
  const took = `MAX(system_points - (SELECT c.points ${claims} AND c.character_id = characters.id), 0)`;
  return [
    db
      .prepare(`UPDATE characters SET system_points = ${took}, system_points_paid = MIN(system_points_paid, ${took}), version = version + 1 WHERE id IN (SELECT c.character_id ${claims}) AND ${mine}`)
      .bind(row.id, row.id, row.id, row.id, token),
    ...withoutThings(db, row.user_id, gone, mine, [row.id, token]),
    db.prepare(`DELETE FROM insight_passes WHERE purchase_id = ? AND ${mine}`).bind(row.id, row.id, token),
    endRenewals(db, 'refund', now, `id = ? AND ${mine}`, row.renewal_id, row.id, token),
    ...membership(db, row.user_id),
  ];
}

// The things `items` off the account's characters, where `condition` holds.
// What one of them wears it wears no more, as it must own it (cosmeticsOf).
const withoutThings = (db, userId, items, condition, binds) =>
  items.length === 0
    ? []
    : [
        db
          .prepare(
            `UPDATE characters SET version = version + 1,
               cosmetics = json_set(cosmetics, '$.owned', json((SELECT json_group_array(value) FROM json_each(characters.cosmetics, '$.owned') WHERE value NOT IN (SELECT value FROM json_each(?)))))
             WHERE user_id = ? AND EXISTS (SELECT 1 FROM json_each(characters.cosmetics, '$.owned') WHERE value IN (SELECT value FROM json_each(?))) AND ${condition}`,
          )
          .bind(JSON.stringify(items), userId, JSON.stringify(items), ...binds),
      ];

// The money of a pass being given back asked of its gateway, for askRefund:
// what is left of it (refund_amount), or the whole. Google Play gives back the
// days left by its own count and ends the subscription at once.
export async function passMoneyBack(env, gateway, row) {
  const renewal = row.renewal_id && gateway.renewals?.giveBack ? await env.DB.prepare('SELECT provider_ref FROM insight_renewals WHERE id = ?').bind(row.renewal_id).first() : null;
  if (renewal) {
    const done = await gateway.renewals.giveBack({ env, ref: renewal.provider_ref, whole: row.refund_amount === null });
    return { ok: done, done };
  }
  return gateway.refund({ env, ref: row.provider_ref, orderId: row.public_id, amount: row.price, currency: row.currency, part: row.refund_amount });
}

// --- The renewals ------------------------------------------------------------

// The wish that the renewals `where` names (SQL with its values) end, and why;
// the gateway hears of it from settleRenewal, at the latest from the cron in a
// minute. The first wish's moment stays: a payment that passes after it goes
// back. With the money of its days given back they are over at once, else it
// works to the end of them.
export function endRenewals(db, why, now, where, ...binds) {
  const over = why === 'refund' || why === 'withdrawn';
  return db
    .prepare(`UPDATE insight_renewals SET stop = ?, stop_at = COALESCE(stop_at, ?), stopped_at = NULL, works_until = 0, look_at = ?, next_at = MIN(next_at, ?) WHERE status != 'ended' AND ${where}`)
    .bind(why, now, now, over ? now : Number.MAX_SAFE_INTEGER, ...binds);
}

const renewalOf = (db, provider, ref) => db.prepare('SELECT * FROM insight_renewals WHERE provider = ? AND provider_ref = ?').bind(provider, ref).first();
const purchaseOf = (db, provider, ref) => db.prepare('SELECT * FROM purchases WHERE provider = ? AND provider_ref = ?').bind(provider, ref).first();

// The row of a renewed pass the gateway has under the number `ref`, bought
// with `order`, before the gateway has said anything of it ('pending').
// Whoever comes first makes it. Null for one the game's other server has taken
// (money-together.js).
async function openRenewal(db, order, ref, now) {
  const gone = order.user_id < 0;
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO insight_renewals (user_id, purchase_id, provider, provider_ref, status, price, next_at, acknowledged, stop, stop_at, look_at, created_at)
         SELECT ?, ?, ?, ?, 'pending', ?, ?, 0, ?, ?, ?, ? WHERE ${UNTAKEN}`,
      )
      .bind(order.user_id, order.id, order.provider, ref, order.price, now + LENGTH, gone ? 'account' : null, gone ? now : null, now, now, ref),
    db
      .prepare('UPDATE purchases SET renewal_id = r.id FROM insight_renewals r WHERE r.purchase_id = purchases.id AND purchases.id = ? AND purchases.renewal_id IS NULL')
      .bind(order.id),
  ]);
  return renewalOf(db, order.provider, ref);
}

// The ledger's row of the renewal's next payment, on the terms of its order,
// written once whoever asks (the payment's number is unique).
async function nextPayment(db, row, order, payment, at) {
  await db
    .prepare(
      `INSERT OR IGNORE INTO purchases (public_id, user_id, character_id, pack_id, points, price, currency, country, provider, provider_ref, status, consents, created_at, sandbox, renewal_id)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
    )
    .bind(
      newToken(),
      row.user_id,
      order.character_id,
      order.pack_id,
      payment.amount ?? order.price,
      payment.currency ?? order.currency,
      order.country,
      row.provider,
      payment.ref,
      JSON.stringify({ ...JSON.parse(order.consents), renewal: true }),
      at,
      row.sandbox,
      row.id,
    )
    .run();
  return purchaseOf(db, row.provider, payment.ref);
}

// The payments of the renewal the ledger does not have yet, the oldest first:
// the first one pays its order, each next one is a purchase of its own. Where
// the gateway does not say a payment's days (Google Play), they begin where
// the paid ones ended, or now after a time it was held. One that passed after
// the wish to end the renewals, or of an account deleted, goes back at once,
// whole. Returned: the end of the days paid, when the next payment is due, or
// null where nothing says it anew.
async function settlePayments(env, gateway, row, found, now) {
  const db = env.DB;
  // What the gateway alone knows of the order, before it is paid: a tester's
  // purchase counts to no limit.
  if (row.status === 'pending') await db.prepare('UPDATE purchases SET sandbox = ?, country = COALESCE(?, country) WHERE id = ? AND paid_at IS NULL').bind(Number(found.sandbox), found.country ?? null, row.purchase_id).run();
  let nextAt = null;
  for (const payment of found.payments) {
    const known = await purchaseOf(db, row.provider, payment.ref);
    if (known && !OPEN.includes(known.status)) {
      // Google Play's end of the days paid moves with every day it waits for a
      // late payment, so there only a new one says it.
      if (known.status === 'paid' && (payment.from !== null || row.status === 'pending')) nextAt = payment.to;
      continue;
    }
    const order = await db.prepare('SELECT * FROM purchases WHERE id = ?').bind(row.purchase_id).first();
    const first = known ? known.id === order.id : OPEN.includes(order.status);
    const anew = first || row.status === 'held';
    const at = payment.paidAt ?? (anew ? now : Math.min(now, row.next_at));
    const purchase = known ?? (first ? order : await nextPayment(db, row, order, payment, at));
    if (row.user_id < 0 || (!first && row.stop && at > row.stop_at)) {
      const { meta } = await db
        .prepare("UPDATE purchases SET status = 'refunding', paid_at = ?, closed_at = NULL, provider_ref = ? WHERE id = ? AND status IN ('pending', 'failed', 'expired')")
        .bind(at, payment.ref, purchase.id)
        .run();
      if (meta.changes === 1) await askRefund(db, gateway, env, { ...purchase, status: 'refunding', provider_ref: payment.ref }, now);
      continue;
    }
    nextAt = payment.to;
    const days = { from: payment.from ?? (anew ? now : row.next_at), to: payment.to };
    await markPaid(db, purchase, { ref: payment.ref, amount: payment.amount ?? purchase.price, currency: payment.currency ?? purchase.currency, paidAt: at, ...days }, now);
  }
  return nextAt;
}

// When to ask the gateway about a renewal again: a little after its next
// payment is due, and once a day besides; while something is waited for
// (`since` when), after as long as it has been waited, so soon at first and
// then ever more rarely.
const askedAgain = (now, since, nextAt) => (since === null ? Math.min(nextAt + 2 * MINUTE, now + DAY) : now + Math.min(6 * HOUR, Math.max(2 * MINUTE, now - since)));

// How a renewal stands by the gateway's word `found` (null: it knows none),
// with its next payment due at `nextAt`: its status, the wish to end it, and
// until when the pass works without that payment.
function standing(row, found, nextAt, now) {
  const status = !found ? 'ended' : found.state === 'active' && !found.renews ? 'ending' : found.state;
  const given = found?.worksUntil ?? nextAt + insight.graceDays * DAY;
  const wish = { stop: row.stop, stopAt: row.stop_at, stoppedAt: row.stopped_at };
  // The player renewed it again at the gateway itself (in Google Play), after
  // the wish to end it had been taken there.
  if (row.stop && row.stopped_at && now - row.stopped_at > 5 * MINUTE && status === 'active') Object.assign(wish, { stop: null, stopAt: null, stoppedAt: null });
  // Google Play says itself how long it tries, and ends it then.
  if (!row.stop && status === 'late' && found.worksUntil === null && now >= given) Object.assign(wish, { stop: 'unpaid', stopAt: now });
  return { status, ...wish, worksUntil: !wish.stop && (status === 'active' || status === 'late') ? given : 0 };
}

// A renewed pass as its gateway has it now, taken into the ledger; `seen`:
// what the gateway said just now, where it was asked already. Whether the game
// knows it. Fails when the gateway does not answer, and then nothing changed.
export async function settleRenewal(env, provider, ref, now, seen = null) {
  const gateway = gatewayOf(env, provider);
  if (!gateway?.renewals) return false;
  const db = env.DB;
  const found = seen ?? (await gateway.renewals.look({ env, ref }));
  let row = await renewalOf(db, provider, ref);
  if (!row) {
    const order = found?.orderId ? await db.prepare(`SELECT * FROM purchases WHERE public_id = ? AND provider = ? AND pack_id = '${PASS_PACKS.monthly}'`).bind(found.orderId, provider).first() : null;
    if (!order) return false;
    row = await openRenewal(db, order, ref, now);
  }
  const paidTo = found ? await settlePayments(env, gateway, row, found, now) : null;
  const nextAt = paidTo ?? row.next_at;
  const { status, stop, stopAt, stoppedAt, worksUntil } = standing(row, found, nextAt, now);
  // Google Play gives back a purchase the game has not confirmed in three days.
  let confirmed = row.acknowledged === 1 || Boolean(found?.acknowledged);
  if (!confirmed && found?.payments.length > 0 && row.user_id > 0) confirmed = await gateway.renewals.confirm({ env, ref }).catch(() => false);
  const since = stop && !stoppedAt ? stopAt : status === 'pending' || !confirmed ? row.created_at : nextAt <= now ? nextAt : null;
  const [{ meta }] = await db.batch([
    // Not over a later look, nor over a wish written meanwhile: that one's
    // moment to be asked stays.
    db
      .prepare(
        `UPDATE insight_renewals SET status = ?, sandbox = ?, next_at = COALESCE(?, next_at), works_until = ?, pay_url = ?, acknowledged = ?, stop = ?, stop_at = ?, stopped_at = ?,
           looked_at = ?, look_at = ?, ended_at = CASE WHEN ? = 'ended' THEN COALESCE(ended_at, ?) ELSE NULL END
         WHERE id = ? AND looked_at <= ? AND stop IS ?`,
      )
      .bind(
        status,
        found ? Number(found.sandbox) : row.sandbox,
        paidTo,
        worksUntil,
        status === 'late' ? found.payUrl : null,
        confirmed ? 1 : 0,
        stop,
        stopAt,
        stoppedAt,
        now,
        status === 'ended' ? null : askedAgain(now, since, nextAt),
        status,
        now,
        row.id,
        now,
        row.stop,
      ),
    ...membership(db, row.user_id),
    // The one a new purchase in Google Play took the place of.
    db.prepare('UPDATE insight_renewals SET look_at = ? WHERE provider = ? AND provider_ref = ? AND look_at IS NOT NULL').bind(now, provider, found?.replaces ?? ''),
  ]);
  if (meta.changes === 1 && stop && !stoppedAt && status !== 'ended') await askToStop(env, gateway, { ...row, stop, status, next_at: nextAt }, now);
  return true;
}

// The gateway asked to take no payment of the renewal any more: so that the
// player may turn it back on till the paid days end (his own wish, before a
// payment was due), else for good. Not taken, the cron asks again.
async function askToStop(env, gateway, row, now) {
  const kindly = row.stop === 'player' && row.next_at > now && row.status !== 'late' && row.status !== 'held';
  const taken = await gateway.renewals[kindly ? 'stop' : 'end']({ env, ref: row.provider_ref });
  if (!taken) {
    console.error(`renewal ${row.id}: its end was not taken by the gateway; the cron asks again`);
    return;
  }
  const over = row.next_at <= now;
  await env.DB.prepare('UPDATE insight_renewals SET stopped_at = ?, status = ?, look_at = ?, ended_at = ? WHERE id = ? AND stop = ?')
    .bind(now, over ? 'ended' : 'ending', over ? null : now + 2 * MINUTE, over ? now : null, row.id, row.stop)
    .run();
}

// The renewals settled at once where the gateway answers; the wish written
// before stays where it does not, and the cron goes on asking.
async function settleNow(env, rows, now) {
  for (const row of rows) {
    await settleRenewal(env, row.provider, row.provider_ref, now).catch((error) => console.error(`renewal ${row.id} not settled: ${error?.message ?? error}`));
  }
}

const livingRenewals = async (db, userId) => (await db.prepare("SELECT * FROM insight_renewals WHERE user_id = ? AND status != 'ended' ORDER BY id DESC").bind(userId).all()).results;
// One that may still take a payment: it has not ended, and nobody wished it.
const stillPays = (row) => row.status !== 'ended' && !row.stop;

// The quarter's room for the renewals of the coming days, in their order: the
// sales leave them room (payments.js), and one is sold only while its payments
// fit in this quarter and the next, but the quarters after that come too. A
// renewal the quarter would have no room for is ended a week ahead: nothing is
// charged, the pass works to the end of the days paid, and its page says why
// and from when it can be bought again. What the game's other server took and
// its renewals are to take comes first, on each of the two.
async function guardQuarter(env, now) {
  if (limits.quarterLimit === null) return;
  const db = env.DB;
  await compareSums(env, now);
  const quarter = quarterAt(now, limits);
  const { paid, waiting, elsewhere } = await quarterSums(db, quarter, now);
  const { elsewhere: elsewhereNext } = await quarterSums(db, quarterAt(quarter.endsAt, limits), now);
  const { results } = await db
    .prepare("SELECT * FROM insight_renewals WHERE sandbox = 0 AND status IN ('active', 'late', 'held') AND stop IS NULL AND next_at < ? ORDER BY next_at, id")
    .bind(now + GUARD_DAYS * DAY)
    .all();
  const taken = { now: paid + waiting + elsewhere, next: elsewhereNext };
  for (const row of results) {
    const when = row.next_at < quarter.endsAt ? 'now' : 'next';
    if (quarterFits(limits, taken[when], row)) taken[when] += row.price;
    else {
      console.error(`renewal ${row.id}: the quarter has no room for its payment; it ends with the days paid`);
      await endRenewals(db, 'quarter', now, 'id = ? AND stop IS NULL', row.id).run();
      await settleNow(env, [row], now);
    }
  }
}

// The refunds of passes the gateway has not done yet, asked about again, and
// those it did not take asked for again, each once an hour; they wait for the
// author too (authorPayments).
async function refundsAgain(env, now) {
  const db = env.DB;
  const { results } = await db
    .prepare(`SELECT * FROM purchases WHERE status = 'refunding' AND ${PASS_ROWS} AND COALESCE(refund_at, 0) <= ? ORDER BY COALESCE(refund_at, 0) LIMIT 10`)
    .bind(now - HOUR)
    .all();
  for (const row of results) {
    if (row.refund_state === 'asked') await settleRefund(env, db, row, now);
    else await askRefund(db, gatewayOf(env, row.provider), env, row, now);
  }
}

// The cron (index.js): the renewals whose moment came asked about, the wishes
// to end them the gateway has not taken yet among them, the refunds, and once
// an hour the quarter's room. It works also where INSIGHT is off: a renewal
// sold before goes on at the gateway, and a player who ended his, or deleted
// his account, must not pay for it. With none sold it asks for nothing.
export async function insightMaintenance(env, now) {
  const db = env.DB;
  const { results } = await db.prepare('SELECT * FROM insight_renewals WHERE look_at <= ? ORDER BY look_at LIMIT 20').bind(now).all();
  for (const row of results) {
    let settled = false;
    try {
      settled = await settleRenewal(env, row.provider, row.provider_ref, now);
    } catch (error) {
      console.error(`renewal ${row.id} not settled: ${error?.message ?? error}`);
    }
    if (!settled) await db.prepare('UPDATE insight_renewals SET look_at = ? WHERE id = ? AND look_at <= ?').bind(now + 10 * MINUTE, row.id, now).run();
  }
  const minute = Math.floor(now / MINUTE) % 60;
  if (minute % 10 === 7) await refundsAgain(env, now);
  if (minute === 37) await guardQuarter(env, now);
}

// --- Its page ----------------------------------------------------------------

// The end of the days paid for (or given), null without any.
const endOf = (passes) => (passes.length > 0 ? Math.max(...passes.map((pass) => pass.ends_at)) : null);

// GET /api/insight/door: what its card in the Sklep Systemu says of the
// account: until when it works (null: it does not), and whether points wait.
// Apart from the page, as every player who opens the shop asks for it.
export async function passDoor(context) {
  const { session } = await requirePassPage(context);
  const db = context.env.DB;
  const { member, active } = await insightOf(db, session.userId, context.now);
  const passes = member ? await passesOf(db, session.userId) : [];
  return json({ door: { until: active ? endOf(passes) : null, points: passPoints(passes.map(asPass), context.now, insight, TIME_ZONE).total > 0 } });
}

// The last payment that can still be given back, with what goes back of it
// now, or null: within the days of data/insight.json after it, a renewal's as
// well.
function withdrawalOf(passes, now) {
  const [last] = passes.filter((pass) => pass.payment === 'paid' && pass.kept === 1).sort((a, b) => b.paid_at - a.paid_at);
  if (!last || now >= passRefundEnds(last.paid_at, insight, TIME_ZONE)) return null;
  return { row: last, ends: passRefundEnds(last.paid_at, insight, TIME_ZONE), ...passRefund(asPass(last), last.price, now, TIME_ZONE) };
}

// How many payments of a pass bought now and renewed fall in this quarter and
// in the next, and what the game is to take in the next one besides.
async function nextQuarter(db, quarter, now, from = now) {
  const next = quarterAt(quarter.endsAt, limits);
  return { quarter: next, taken: await renewalsComing(db, next, now), charges: chargesBetween(from, quarter.endsAt, next.endsAt, LENGTH) };
}

// Why the account cannot buy the pass each way now, by the ways' ids (null: it
// can), with everything else it is asked for taken as given.
async function saleOf(context, session, busy) {
  const db = context.env.DB;
  const { now } = context;
  const quarter = quarterAt(now, limits);
  const [{ spent, blocked, taken }, next] = await Promise.all([moneyOf(db, session.userId, quarter, now), nextQuarter(db, quarter, now)]);
  const asked = { rules: insight, limits, consents: { terms: true, adult: true, now: true }, busy, spent, blocked, taken, charges: chargesBetween(now, null, quarter.endsAt, LENGTH), next, quarter };
  return { blockOf: (way, more) => insightBlock({ ...asked, ...more, way }), quarter, next, charges: asked.charges };
}

// The renewed pass the page speaks of: one on hold, or, while the account has
// the pass, the last one that lives or that the game ended (the quarter's), so
// it can say why.
const renewalView = (row, env, now) => ({
  provider: row.provider,
  status: row.status,
  price: row.price,
  nextAt: row.next_at,
  stop: row.stop,
  payUrl: row.pay_url,
  // Whether it can be renewed again here; Google Play has its own page for it.
  resumable: row.status === 'ending' && row.stop === 'player' && row.next_at > now && Boolean(gatewayOf(env, row.provider)?.renewals?.resume),
});

// What the page shows (screens/insight-pass.js): how the account stands
// (`state`: 'new', 'active' or 'ended'), until when the paid days are
// (`until`), its renewals, the points and the months' things that wait, what
// can be given back, an order that waits for its payment and a refund on its
// way; and to buy, the prices and the ways of paying the account has here.
async function passView(context, session, player) {
  const { env, now } = context;
  const db = env.DB;
  const [member, passes, { results: renewals }, purchases] = await Promise.all([
    insightOf(db, session.userId, now),
    passesOf(db, session.userId),
    db.prepare('SELECT * FROM insight_renewals WHERE user_id = ? ORDER BY id DESC LIMIT 20').bind(session.userId).all(),
    accountPurchases(db, session.userId),
  ]);
  // One that waits for a payment and does not work any more (on hold in Google
  // Play), and the page says why.
  const held = member.active ? null : renewals.find((row) => (row.status === 'held' || row.status === 'late') && !row.stop);
  const renewal = held ?? (member.active ? renewals.find((row) => (row.status !== 'ended' && row.status !== 'pending') || (row.stop === 'quarter' && row.next_at > now)) : null);
  const sale = member.active || renewals.some(stillPays) ? null : await saleOf(context, session, false);
  const ways = waysFor(env, session.user);
  const wayView = (way) => way && way.gateway.passWays?.length > 0 && { provider: way.name, ways: way.gateway.passWays };
  const cosmetics = cosmeticsOfRow(player.row);
  const monthThing = currentThing(now, insight, TIME_ZONE);
  const withdrawal = withdrawalOf(passes, now);
  const passRows = purchases.filter((row) => isPassPack(row.pack_id));
  // Google Play's order waits once the app has bought it there, and Google may
  // take days to say that it is paid for (cash in a shop), longer than any
  // other order waits.
  const waiting = passRows.find((row) => (row.provider === GOOGLE_PLAY ? renewals.some((one) => one.status === 'pending' && one.purchase_id === row.id) : row.status === 'pending'));
  const back = passRows.find((row) => row.status === 'refunding' || (row.status === 'refunded' && row.closed_at > now - DAY));
  return {
    price: insight.price,
    currency: insight.currency,
    days: insight.days,
    pointsPerDay: insight.pointsPerDay,
    withdrawalDays: insight.withdrawalDays,
    state: member.active ? 'active' : member.member ? 'ended' : 'new',
    // The account's first purchase of it, which the author's welcome follows.
    ...(member.active && passRows.filter((row) => row.status === 'paid').length === 1 && { firstBuy: true }),
    // The end of the days paid for, and until when it works, longer while a
    // late payment is tried again.
    until: endOf(passes),
    worksUntil: member.until,
    renewal: renewal ? renewalView(renewal, env, now) : null,
    points: passPoints(passes.map(asPass), now, insight, TIME_ZONE),
    // The thing there is now, and those of before that this character has not
    // taken yet.
    things: thingsOf(passes, now)
      .map(({ item }) => ({ item, owned: cosmetics.owned.includes(item), worn: cosmetics[content().cosmeticsById[item].kind] === item }))
      .filter((thing) => thing.item === monthThing?.item || !thing.owned),
    // The thing there is now, and `until` when, for the page before buying too.
    monthThing,
    withdrawal: withdrawal && { used: withdrawal.used, back: withdrawal.back, provider: withdrawal.row.provider, ends: withdrawal.ends },
    waiting: waiting ? { orderId: waiting.public_id, provider: waiting.provider, createdAt: waiting.created_at } : null,
    refund: back ? { back: back.refund_amount ?? back.price, provider: back.provider, done: back.status === 'refunded' } : null,
    // How it can be paid for here: on the game's page in a browser, and in the
    // app; and why not now, by the way.
    pay: { web: wayView(ways.web) || null, app: wayView(ways.main) || null },
    blocks: { monthly: sale?.blockOf('monthly') ?? null, once: sale?.blockOf('once') ?? null },
    resumesAt: quarterAt(now, limits).endsAt,
    // The new answers in the talks and the votes under way, for the tiles that
    // lead there, which only one who has it now sees.
    news: member.active ? await squaresNews(env, session.userId, now) : { answers: 0, votes: 0, talks: false, toVote: false },
  };
}

const answer = async (context, session, more = {}) => {
  const player = await loadPlayer(context.env.DB, session.userId);
  return { ...more, pass: await passView(context, session, player), character: characterView(player, context.now) };
};

// GET /api/insight/pass: the page. The account's orders waiting are asked
// about first, as in the shop of the Punkty Systemu, and its renewals, once a
// minute at most: the player may come from the gateway's own page, where he
// ended them or paid, and Google Play sends no news of it.
export async function getPass(context) {
  const { session } = await requirePassPage(context);
  const { env, now } = context;
  const db = env.DB;
  await expireOrders(db, session.userId, now);
  await settleWaiting(env, db, session.userId, now);
  await settleNow(env, (await livingRenewals(db, session.userId)).filter((row) => row.looked_at <= now - MINUTE), now);
  return json(await answer(context, session));
}

// POST /api/insight/order { way, via, terms, adult, now }: the order of the
// pass, `way` 'monthly' (renewed) or 'once', written before the payment as a
// pack's is, and the gateway's payment for it (`url`; `sku` in the app). The
// three are the player's own ticks: the terms, being of age, and that the pass
// is to begin at once, which the law asks for before the days used can be kept
// after a withdrawal. One order at a time: the ones before it are closed, so
// two are never paid.
export async function orderPass(context) {
  const { session, player } = await requirePassPage(context);
  const body = await readJson(context.request);
  const { env, now } = context;
  const db = env.DB;
  const ways = waysFor(env, session.user);
  const via = body.via === 'web' ? ways.web : ways.main;
  if (!via) throw notFound();
  const { gateway } = via;
  if (!gateway.passWays?.includes(body.way)) throw refuse({ code: 'invalid_pack', message: 'Wybierz, jak chcesz płacić.' });
  await expireOrders(db, session.userId, now);
  await settleWaiting(env, db, session.userId, now);
  const before = (await accountPurchases(db, session.userId)).filter((row) => isPassPack(row.pack_id) && (row.status === 'pending' || row.status === 'failed') && !row.renewal_id);
  for (const row of before) {
    await db.prepare("UPDATE purchases SET status = 'expired', closed_at = ? WHERE id = ? AND status IN ('pending', 'failed')").bind(now, row.id).run();
    await gatewayOf(env, row.provider)?.cancel?.({ env, ref: row.provider_ref });
  }
  const busy = async () => (await insightOf(db, session.userId, now)).active || (await livingRenewals(db, session.userId)).some(stillPays);
  const asked = { terms: body.terms, adult: body.adult, now: body.now };
  const { blockOf, quarter, next, charges } = await saleOf(context, session, await busy());
  const block = blockOf(body.way, { consents: asked });
  if (block) throw refuse(block);
  const monthly = body.way === 'monthly';
  const pack = { id: PASS_PACKS[body.way], points: 0, price: insight.price };
  const alone = {
    sql: `NOT EXISTS (SELECT 1 FROM insight_members WHERE user_id = ? AND paid_until > ?) AND NOT EXISTS (SELECT 1 FROM insight_renewals WHERE user_id = ? AND status != 'ended' AND stop IS NULL)
      AND NOT EXISTS (SELECT 1 FROM purchases WHERE user_id = ? AND status = 'pending' AND ${PASS_ROWS})`,
    values: [session.userId, now, session.userId, session.userId],
  };
  const orderId = newToken();
  const order = {
    orderId,
    userId: session.userId,
    characterId: player.row.id,
    pack,
    provider: via.name,
    consents: { terms: insight.termsVersion, adult: body.adult === true, start: body.now === true },
    sandbox: gateway.sandbox?.(env) ? 1 : 0,
  };
  if (!(await writeOrder(context, order, quarter, { charges: monthly ? charges : 1, next: monthly ? next : null, also: alone }))) {
    // Another purchase took the room meanwhile, or this account's own order.
    const after = await saleOf(context, session, true);
    throw refuse(after.blockOf(body.way, { busy: await busy() }) ?? { code: 'busy', message: 'Zamówienie już czeka na płatność. Odśwież stronę.' });
  }
  const payment = await startPayment(context, gateway, {
    orderId,
    packId: pack.id,
    amount: pack.price,
    currency: insight.currency,
    points: 0,
    title: monthly ? t('Insight – Autorski Wgląd, co {days} dni', { days: insight.days }) : t('Insight – Autorski Wgląd, {days} dni', { days: insight.days }),
    every: monthly ? insight.days : null,
    said: monthly ? t('Zamawiasz z obowiązkiem zapłaty. Płacisz teraz i co {days} dni, dopóki nie zrezygnujesz w grze.', { days: insight.days }) : null,
    page: 'wglad',
  });
  return json({ orderId, url: payment.url ?? null, sku: payment.sku ?? null }, 201);
}

// POST /api/insight/play { orderId, token }: the subscription the app bought in
// Google Play, taken into the ledger once Google says it is one (as
// confirmPlayPurchase does with a pack): for the order the app names, else the
// account's latest one without a purchase, else, as Google has the money
// already, a new one outside the limits. The app gives every purchase Google
// lists for the phone, also one the server has: then it is only settled.
// `state`: 'paid', 'pending' or 'canceled'; `credited`: whether this ask
// brought days. While Google does not answer, the token waits on its order and
// the cron asks again. One that is the game's other server's is settled there,
// and here it changes nothing (`elsewhere`).
const PLAY_TOKEN = /^[\w.:-]{8,1024}$/;
export async function confirmPass(context) {
  const { session, player } = await requirePassPage(context);
  const { env, now } = context;
  const db = env.DB;
  const way = waysFor(env, session.user).main;
  if (way?.name !== GOOGLE_PLAY) throw notFound();
  const body = await readJson(context.request);
  const token = typeof body.token === 'string' ? body.token : '';
  if (!PLAY_TOKEN.test(token)) throw new ApiError(400, 'invalid_token', 'Nie ma takiego zakupu.');
  const own = (row) => {
    if (row && row.user_id !== session.userId) throw new ApiError(409, 'not_yours', 'Ten zakup jest na innym koncie.');
    return row;
  };
  const known = own(await renewalOf(db, GOOGLE_PLAY, token));
  const open = async () =>
    (await db.prepare(`SELECT * FROM purchases WHERE user_id = ? AND public_id = ? AND ${GOOGLE_ORDERS}`).bind(session.userId, String(body.orderId ?? '')).first()) ??
    (await db.prepare(`SELECT * FROM purchases WHERE user_id = ? AND ${GOOGLE_ORDERS} ORDER BY created_at DESC LIMIT 1`).bind(session.userId).first());
  const days = async () => (await db.prepare('SELECT COUNT(*) AS count FROM insight_passes WHERE user_id = ?').bind(session.userId).first()).count;
  const had = await days();
  let found;
  try {
    found = await way.gateway.renewals.look({ env, ref: token });
  } catch (error) {
    console.error(`google play: ${error?.message ?? error}`);
    const order = known || (await notHere(db, body.orderId)) ? null : await open();
    if (order && (await mayTake(env, token).catch(() => false))) await openRenewal(db, order, token, now);
    throw playDown(isAuthor(env, session.user) ? String(error?.message ?? error).slice(0, 200) : null);
  }
  if (!found) throw new ApiError(400, 'invalid_purchase', 'Google Play nie zna tego zakupu.');
  if (!known) {
    const onOther = async () => json(await answer(context, session, { state: 'paid', credited: false, elsewhere: true }));
    let elsewhere;
    try {
      elsewhere = (await takenElsewhere(env, GOOGLE_PLAY, token, body.orderId)) || !(await mayTake(env, token));
    } catch (error) {
      console.error(error);
      throw notNow();
    }
    if (elsewhere) return onOther();
    const order = (await open()) ?? (found.state === 'ended' ? null : await orderAfter(db, session, player, now));
    if (!order) throw new ApiError(409, 'canceled', 'Ten zakup anulowano w Google Play.');
    const row = await openRenewal(db, order, token, now);
    // The same token given twice at once: the other ask was first, so an order
    // made here is for nothing.
    if (row?.purchase_id !== order.id && order.consents.includes('"recovered":true')) await db.prepare(`DELETE FROM purchases WHERE id = ? AND ${GOOGLE_ORDERS}`).bind(order.id).run();
    if (!row) return onOther();
    own(row);
  }
  await settleRenewal(env, GOOGLE_PLAY, token, now, found);
  const { status } = await renewalOf(db, GOOGLE_PLAY, token);
  const credited = (await days()) > had;
  return json(await answer(context, session, { state: status === 'pending' ? 'pending' : status === 'ended' && !credited ? 'canceled' : 'paid', credited }));
}

// The subscription of `order`, given to the game's other server (purchaseGiven
// in payments.js), taken as if the app had given it here. Whether it was.
export async function passGivenOver(env, order, token, now) {
  if (!(await mayTake(env, token))) return false;
  const row = await openRenewal(env.DB, order, token, now);
  return row?.purchase_id === order.id && settleRenewal(env, GOOGLE_PLAY, token, now);
}

// An order for a purchase Google Play has already taken the money for.
async function orderAfter(db, session, player, now) {
  const orderId = newToken();
  await db
    .prepare(
      `INSERT INTO purchases (public_id, user_id, character_id, pack_id, points, price, currency, provider, status, consents, created_at)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?, 'pending', ?, ?)`,
    )
    .bind(orderId, session.userId, player.row.id, PASS_PACKS.monthly, insight.price, insight.currency, GOOGLE_PLAY, JSON.stringify({ terms: insight.termsVersion, adult: true, start: true, at: now, recovered: true }), now)
    .run();
  console.error(`google play: „Autorski Wgląd” without its order; a new order ${orderId} for it`);
  return db.prepare('SELECT * FROM purchases WHERE public_id = ?').bind(orderId).first();
}

// POST /api/insight/claim: every portion of Punkty Systemu that is ready, of
// all the account's passes, also those of a pass that has ended, to the
// character in play. As points won in the game, not bought ones: they are not
// what a withdrawal of a pack counts. A second tap finds them taken.
export async function claimPass(context) {
  const { session, player } = await requirePassPage(context);
  const db = context.env.DB;
  const { now } = context;
  const ready = (await passesOf(db, session.userId)).map((row) => ({ row, portions: passDaysOpen(asPass(row), now, TIME_ZONE) - row.claimed })).filter(({ portions }) => portions > 0);
  if (ready.length === 0) throw new ApiError(409, 'nothing_to_claim', 'Nie ma teraz punktów do odebrania.');
  const points = ready.reduce((sum, { portions }) => sum + portions, 0) * insight.pointsPerDay;
  await atomically(db, [
    ...ready.map(({ row }) => assertion(db, '(SELECT claimed FROM insight_passes WHERE id = ? AND days = ?) = ?', [row.id, row.days, row.claimed])),
    ...ready.flatMap(({ row, portions }) => [
      db.prepare('UPDATE insight_passes SET claimed = claimed + ? WHERE id = ?').bind(portions, row.id),
      db
        .prepare('INSERT INTO insight_claims (pass_id, character_id, points) VALUES (?, ?, ?) ON CONFLICT (pass_id, character_id) DO UPDATE SET points = points + excluded.points')
        .bind(row.id, player.row.id, portions * insight.pointsPerDay),
    ]),
    db.prepare('UPDATE characters SET system_points = system_points + ?, version = version + 1 WHERE id = ?').bind(points, player.row.id),
  ]);
  return json(await answer(context, session, { claimed: points }));
}

// POST /api/insight/wear { id }: a month's thing of the account's, for good the
// character's in play, and worn at once („Załóż”). Each of the account's
// characters may take it.
export async function wearPassThing(context) {
  const { session, player } = await requirePassPage(context);
  const { id } = await readJson(context.request);
  const { row } = player;
  const item = content().cosmeticsById[id];
  if (!item || !thingsOf(await passesOf(context.env.DB, session.userId), context.now).some((thing) => thing.item === id)) throw new ApiError(404, 'invalid_cosmetic', 'Nie ma takiego przedmiotu.');
  if (item.kind === 'outfit' && item.classId && item.classId !== row.class_id) throw new ApiError(409, 'other_class', 'Ta skórka jest dla innej klasy.');
  const stored = cosmeticsOfRow(row);
  const next = afterWearing(item.kind, id, { ...stored, owned: [...new Set([...stored.owned, id])] }, { classId: row.class_id, evolution: row.evolution ?? null });
  await saveCosmetics(context, session, row, next);
  return json(await answer(context, session));
}

// POST /api/insight/stop: „Zrezygnuj z odnawiania”, one tap: no payment any
// more, and the pass works to the end of the days paid. The wish is written
// first, so it holds also when the gateway does not answer. One whose payment
// is late or due already ends at once, so the gateway does not try again.
export async function stopPass(context) {
  const { session } = await requirePassPage(context);
  const { env, now } = context;
  const { results } = await env.DB.prepare(
    "UPDATE insight_renewals SET stop = 'player', stop_at = ?, stopped_at = NULL, works_until = 0, look_at = ? WHERE user_id = ? AND status != 'ended' AND stop IS NULL RETURNING *",
  )
    .bind(now, now, session.userId)
    .all();
  await settleNow(env, results, now);
  return json(await answer(context, session));
}

// POST /api/insight/resume: renewed again, before the paid days end, where the
// gateway lets the game do it (Stripe; in Google Play the player does it on
// Google's own page), and only while the quarters have room for the payments.
export async function resumePass(context) {
  const { session } = await requirePassPage(context);
  const { env, now } = context;
  const db = env.DB;
  const row = (await livingRenewals(db, session.userId)).find((one) => renewalView(one, env, now).resumable);
  const late = () => new ApiError(409, 'not_resumable', 'Tego odnawiania nie da się już włączyć. Kupisz Autorski Wgląd znowu, gdy skończą się opłacone dni.');
  if (!row) throw late();
  await compareSums(env, now).catch((error) => {
    console.error(error);
    throw notNow();
  });
  const quarter = quarterAt(now, limits);
  const room = {
    rules: insight,
    limits,
    taken: (await quarterSums(db, quarter, now)).taken,
    charges: chargesBetween(row.next_at, null, quarter.endsAt, LENGTH),
    next: await nextQuarter(db, quarter, now, row.next_at),
  };
  if (!renewalsFit(room)) throw refuse({ code: 'renewals_full', message: 'Odnawianie jest teraz niedostępne.' });
  const taken = await gatewayOf(env, row.provider).renewals.resume({ env, ref: row.provider_ref });
  if (taken) await db.prepare("UPDATE insight_renewals SET stop = NULL, stop_at = NULL, stopped_at = NULL WHERE id = ? AND stop = 'player'").bind(row.id).run();
  await settleNow(env, [row], now);
  if (!taken) throw late();
  return json(await answer(context, session));
}

// POST /api/insight/withdraw { used }: the last payment given back within its
// days („Odstąp od umowy”): the pass ends now and its renewals with it, the
// days it worked are paid for and stay (their points too), and the money for
// the rest goes back through the gateway. The month's thing goes, unless
// another pass gives it. `used`: how many days the player saw he pays for; if
// one more began meanwhile, he is asked again.
export async function withdrawPass(context) {
  const { session } = await requirePassPage(context);
  const { used } = await readJson(context.request);
  const { env, now } = context;
  const db = env.DB;
  const passes = await passesOf(db, session.userId);
  const asked = withdrawalOf(passes, now);
  if (!asked) throw refuse({ code: 'withdrawal_expired', message: `Od umowy możesz odstąpić przez ${insight.withdrawalDays} dni od zapłaty.` });
  if (used !== asked.used) throw refuse({ code: 'withdrawal_changed', message: 'Zaczął się kolejny dzień. Sprawdź kwotę zwrotu jeszcze raz.' });
  const { row } = asked;
  const ended = { ...row, ends_at: now, days: asked.used, kept: 0 };
  const left = thingsOf(passes.map((pass) => (pass.id === row.id ? ended : pass)), now).map(({ item }) => item);
  const gone = thingsOf(passes, now)
    .map(({ item }) => item)
    .filter((item) => !left.includes(item));
  const token = newToken();
  const mine = '(SELECT credit_token FROM purchases WHERE id = ?) = ?';
  const [moved] = await db.batch([
    db.prepare("UPDATE purchases SET status = 'refunding', refund_amount = ?, credit_token = ? WHERE id = ? AND status = 'paid'").bind(asked.back, token, row.purchase_id),
    db.prepare(`UPDATE insight_passes SET starts_at = MIN(starts_at, ?), ends_at = ?, days = ?, kept = 0 WHERE purchase_id = ? AND ${mine}`).bind(now, now, asked.used, row.purchase_id, row.purchase_id, token),
    ...withoutThings(db, session.userId, gone, mine, [row.purchase_id, token]),
    endRenewals(db, 'withdrawn', now, `id = ? AND ${mine}`, row.renewal_id, row.purchase_id, token),
    ...membership(db, session.userId),
  ]);
  if (moved.meta.changes !== 1) throw refuse({ code: 'not_withdrawable', message: 'Tego zakupu nie można już zwrócić.' });
  const purchase = await db.prepare('SELECT * FROM purchases WHERE id = ?').bind(row.purchase_id).first();
  await askRefund(db, gatewayOf(env, purchase.provider), env, purchase, now);
  if (row.renewal_id) await settleNow(env, (await livingRenewals(db, session.userId)).filter((one) => one.id === row.renewal_id), now);
  return json(await answer(context, session));
}

// --- The author's and the test version's -------------------------------------

// A pass with no payment behind it: `days` from now, or from the end of the
// last one the account has.
const giftOf = (db, userId, days, from, now) => [
  db
    .prepare(
      `INSERT INTO insight_passes (user_id, starts_at, ends_at, days, created_at)
       SELECT id, starts_at, starts_at + ?, ?, ? FROM (SELECT u.id, MAX(?, COALESCE((SELECT MAX(ends_at) FROM insight_passes WHERE user_id = u.id), 0)) AS starts_at FROM users u WHERE u.id = ?)`,
    )
    .bind(days * DAY, days, now, from, userId),
  ...membership(db, userId),
];

// Whether and how the pass of a row of `members` below goes on: it renews, its
// payment is late, it runs to its end after a renewal was given up, it was bought
// once or given by the author; or it is over.
function memberState(row, now) {
  if (row.paid_until <= now) return 'ended';
  if (row.renewal === 'late' || row.renewal === 'held') return 'late';
  if (row.renewal === 'active' && !row.stop) return 'renews';
  if (row.renewal === 'active' || row.renewal === 'ending') return 'ending';
  return row.payments > 0 ? 'once' : 'gift';
}

// GET /api/author/insight: for the author, how many accounts have the pass, how
// many of them renew it, whose payment is late, the refunds the gateway has not
// done yet, the days he gave, and `members`: who has it or had it (the author,
// 29.12.2026: „Chciałbym móc też sprawdzić ile jest i kto kupił Autorski
// Wgląd”), those who have it now first, each with the character in play or the
// one played last, its payments that stand (none of a free test) and the way
// the last of them came by.
export async function authorInsight(context) {
  requireInsight();
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw notFound();
  const db = context.env.DB;
  const { now } = context;
  const [counts, refunds, gifts, members] = await db.batch([
    db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM insight_members WHERE paid_until > ?) AS active, (SELECT COUNT(*) FROM insight_members) AS ever,
           (SELECT COUNT(*) FROM insight_renewals WHERE status = 'active' AND stop IS NULL) AS renewing, (SELECT COUNT(*) FROM insight_renewals WHERE status IN ('late', 'held')) AS late`,
      )
      .bind(now),
    db.prepare(`SELECT public_id, price, refund_amount, refund_state, provider FROM purchases WHERE status = 'refunding' AND ${PASS_ROWS} ORDER BY id LIMIT 30`),
    db.prepare(
      `SELECT p.id, p.starts_at, p.ends_at, p.days, (SELECT name FROM characters WHERE user_id = p.user_id AND ${OWN_CHARACTERS} ORDER BY id LIMIT 1) AS name
       FROM insight_passes p WHERE p.purchase_id IS NULL ORDER BY p.id DESC LIMIT 30`,
    ),
    db
      .prepare(
        `SELECT u.login, u.account_name, m.since, m.paid_until, c.name, c.level, r.status AS renewal, r.stop,
           (SELECT COUNT(*) FROM purchases WHERE user_id = m.user_id AND ${PASS_ROWS} AND status = 'paid' AND sandbox = 0) AS payments,
           (SELECT provider FROM purchases WHERE user_id = m.user_id AND ${PASS_ROWS} AND status = 'paid' AND sandbox = 0 ORDER BY id DESC LIMIT 1) AS provider
         FROM insight_members m JOIN users u ON u.id = m.user_id
         LEFT JOIN characters c ON c.id =
           (SELECT o.id FROM characters o WHERE o.user_id = m.user_id AND o.${OWN_CHARACTERS} ORDER BY o.role = 'player' DESC, o.seen_at DESC, o.id LIMIT 1)
         LEFT JOIN insight_renewals r ON r.id = (SELECT MAX(id) FROM insight_renewals WHERE user_id = m.user_id AND status NOT IN ('pending', 'ended'))
         ORDER BY m.paid_until > ? DESC, m.since DESC, m.user_id LIMIT 1000`,
      )
      .bind(now),
  ]);
  return json({
    ...counts.results[0],
    currency: insight.currency,
    refunds: refunds.results.map((row) => ({ orderId: row.public_id, amount: row.refund_amount ?? row.price, state: row.refund_state, provider: row.provider })),
    members: members.results.map((row) => ({
      login: row.login,
      accountName: row.account_name ?? null,
      name: row.name ?? null,
      level: row.level ?? null,
      since: row.since,
      until: row.paid_until,
      state: memberState(row, now),
      payments: row.payments,
      provider: row.provider ?? null,
    })),
    gifts: gifts.results.map((row) => ({ id: row.id, name: row.name, days: row.days, startsAt: row.starts_at, endsAt: row.ends_at, works: row.starts_at <= now && row.ends_at > now })),
  });
}

// POST /api/author/insight { name, days }: the pass given for some days to the
// account of the character so named.
export async function giveInsight(context) {
  requireInsight();
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw notFound();
  const db = context.env.DB;
  const body = await readJson(context.request);
  const days = Number(body.days);
  if (!Number.isInteger(days) || days < 1 || days > 366) throw new ApiError(400, 'bad_days', 'Dni to liczba całkowita od 1 do 366.');
  const name = String(body.name ?? '').trim();
  const row = await db.prepare(`SELECT user_id FROM characters WHERE name_key = ? AND ${OWN_CHARACTERS}`).bind(nameKey(name)).first();
  if (!row) throw new ApiError(404, 'no_character', `Nie ma postaci o imieniu „${name}”.`);
  await db.batch(giftOf(db, row.user_id, days, context.now, context.now));
  return authorInsight(context);
}

// POST /api/author/insight/end { id }: a pass the author gave ends now; the
// days it worked stay, with their points.
export async function endGift(context) {
  requireInsight();
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw notFound();
  const db = context.env.DB;
  const { now } = context;
  const { id } = await readJson(context.request);
  const row = await db.prepare('SELECT * FROM insight_passes WHERE id = ? AND purchase_id IS NULL AND ends_at > ?').bind(Number(id), now).first();
  if (!row) throw new ApiError(404, 'no_gift', 'Tych dni już nie ma.');
  await db.batch([
    db.prepare('UPDATE insight_passes SET starts_at = MIN(starts_at, ?), ends_at = ?, days = ? WHERE id = ?').bind(now, now, passDaysOpen(asPass(row), now, TIME_ZONE), row.id),
    ...membership(db, row.user_id),
  ]);
  return authorInsight(context);
}

// POST /api/test/insight { state }: on the test version, where nothing is
// bought and there is no author's panel, a tester's account as it is before the
// purchase ('new'), with the pass begun two days ago ('active') and a day
// after its end ('ended'). Only the passes nobody paid for change.
const TEST_STATES = { new: null, active: -2 * DAY, ended: -LENGTH - DAY };
export async function testPass(context) {
  const { session } = await requirePassPage(context);
  if (!tutorialTestsFor(context.env, session.user.login)) throw notFound();
  const { state } = await readJson(context.request);
  if (!Object.hasOwn(TEST_STATES, String(state))) throw new ApiError(400, 'invalid_state', 'Nie ma takiego stanu.');
  const db = context.env.DB;
  const from = TEST_STATES[state];
  await db.batch([
    db.prepare('DELETE FROM insight_passes WHERE user_id = ? AND purchase_id IS NULL').bind(session.userId),
    ...(from === null ? membership(db, session.userId) : giftOf(db, session.userId, insight.days, context.now + from, context.now)),
  ]);
  return json(await answer(context, session));
}
