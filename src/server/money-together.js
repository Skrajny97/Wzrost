// The money of the game's servers counted as one (DECISIONS.md, „Pieniądze obu
// serwerów liczone razem”; door.js). Each server keeps a ledger of its own
// (payments.js), as an order, its payment and the character's points are
// written in one batch. But the quarter's limit is the game's, an account's 400
// zł are its player's, and a purchase is credited once.
//
// So each database keeps, in one row, what the other server last said it had
// taken: in this quarter, in the next one (the renewals to come) and from every
// account in the last days that count (`taken_s1` in the game's own, `taken_s0`
// in server 1's). Every count reads that row beside its own ledger, in the same
// statement (ELSEWHERE in payments.js).
//
// The game's own server decides alone and waits for nobody: an order there is
// written in one statement with the count, as ever. Another server writes its
// order first, then says its sums with that order in them (compareSums), and
// the game's writes them down and answers with its own, all in one transaction;
// only when everything still fits can the order be paid (writeOrder). So of two
// orders at one moment, one on each server, at least one counts the other, and
// whatever can be paid stands in the game's own database before it can. A
// server that gets no answer sells nothing, and one that does not answer stops
// nobody but itself.
//
// A purchase in Google Play or at Apple has a number there, and the phone gives
// it to the server it plays on. Another server takes none that the game's own
// has not granted it (tokens_elsewhere, in the game's own database), and the
// game's takes none it has granted: one statement in one database says whose it
// is. One whose order is in the other's ledger is given over to it.
//
// While there is no other server, the row and the table are empty, and nobody
// is asked anything.

import { tell } from './door.js';
import { thisServer } from './features.js';
import { sumsHere } from './payments.js';

// Whether this is the game's own server, the one the others ask.
const decides = () => thisServer() === '0';
// The other server, null where there is none.
const otherOne = (env) => (decides() ? env.S1 : env.S0) ?? null;

// A number for the words of this server, larger than that of any before: of two
// that come out of turn the later ones stay. By the clock, so it is so too
// after a database was put back to an earlier hour.
const NUMBER = `INSERT INTO server_settings (key, value) VALUES ('taken_said', ?)
  ON CONFLICT (key) DO UPDATE SET value = MAX(CAST(value AS INTEGER) + 1, CAST(excluded.value AS INTEGER)) RETURNING value`;

// What this server has taken, in its words for the other one; `first`: more to
// do in the same transaction, before it is counted.
async function wordsHere(db, now, first = []) {
  const { statements, read } = sumsHere(db, now);
  const results = await db.batch([...first, db.prepare(NUMBER).bind(String(Date.now())), ...statements]);
  const [number, ...sums] = results.slice(first.length);
  return { number: Number(number.results[0].value), ...read(sums) };
}

// The other server's words written down, unless later ones are there.
const written = (db, server, words) =>
  db
    .prepare(
      `INSERT INTO server_settings (key, value) VALUES (?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value WHERE json_extract(value, '$.number') < json_extract(excluded.value, '$.number')`,
    )
    .bind(`taken_s${server}`, JSON.stringify(words));

// On another server of the game: its sums said to the game's own, and that
// one's written down here. Before an order can be paid (writeOrder), when the
// shop is opened, and every ten minutes (the cron, index.js), so that what was
// given up or given back frees its room there. Fails where the game's does not
// answer. On the game's own nothing: it hears the others.
export async function compareSums(env, now) {
  if (decides()) return;
  const theirs = await tell(env.S0, 'taken', { server: thisServer(), now, words: await wordsHere(env.DB, now) });
  await written(env.DB, '0', theirs).run();
}

// The game's own side of it (behind-door.js).
export const sumsSaid = (env, { server, now, words }) => wordsHere(env.DB, now, [written(env.DB, server, words)]);

// Whether no other server has taken a purchase, as SQL with its number, for the
// statement that puts the number in the ledger.
export const UNTAKEN = 'NOT EXISTS (SELECT 1 FROM tokens_elsewhere WHERE token = ?)';

// Whether a purchase in Google Play or at Apple, by its number as the ledger
// keeps it, is this server's to take. Another server asks before it writes the
// number down, and may ask again: what it was granted stays its own.
export async function mayTake(env, token) {
  if (!decides()) return (await tell(env.S0, 'token', { server: thisServer(), token })).yours;
  return (await env.DB.prepare(`SELECT ${UNTAKEN} AS free`).bind(token).first('free')) === 1;
}

// The game's own side of it.
export async function tokenAsked(env, { server, token }, now) {
  const db = env.DB;
  const [, { results }] = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO tokens_elsewhere (token, server, taken_at) SELECT ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM purchases WHERE provider_token = ?) AND NOT EXISTS (SELECT 1 FROM insight_renewals WHERE provider = 'google-play' AND provider_ref = ?)`,
      )
      .bind(token, server, now, token, token),
    db.prepare('SELECT server FROM tokens_elsewhere WHERE token = ?').bind(token),
  ]);
  return { yours: results[0]?.server === server };
}

// A purchase whose order (`orderId`) this ledger does not have, given over to
// the other server (purchaseGiven in payments.js). Whether it was that one's.
export async function givenOver(env, purchase) {
  const other = otherOne(env);
  return other !== null && (await tell(other, 'purchase', purchase)).ours;
}

// A gateway's news of a payment this ledger does not know, passed on: the
// gateway has one address, the game's own server's. Whether the other one took
// it, null where it does not know it either. Fails where it does not answer, so
// the gateway sends the news again.
export async function newsElsewhere(env, provider, notice) {
  const other = decides() ? otherOne(env) : null;
  return other && (await tell(other, 'payment-news', { provider, notice })).taken;
}

// An account that buys and renews nothing any more, after a bank's chargeback,
// on the other server too. Fails where that one does not answer: the news of
// the chargeback comes again, and with it this.
export async function stopElsewhere(env, userId) {
  const other = otherOne(env);
  if (other && userId > 0) await tell(other, 'stop', { id: userId });
}
