// What the game's servers say to each other by themselves, and not for a
// player's request passed on (door.js). To another server the game's own says
// that an account comes in, is named a moderator or is deleted: the account is
// server 0's, and there is its copy, under the same number, for everything it
// has on that server to belong to. It asks there for the notices that came due,
// as the phones are the account's too (push.js), and who plays there, for the
// choice of the server (servers.js) and for what is server 0's for every
// server, "Co nowego?" and the talks with the author (insight-guests.js). Of
// those it hears back whose name or looks changed, and it is asked what waits
// in the talks (insight-news.js), whose a name is that somebody takes there
// (held-names.js) and whether the iPhone app has the Salon Gier's games
// (parlour.js). And both say what they need to count their money as one
// (money-together.js), and what the author's panel shows of the other one
// (author.js).

import { removeAccount } from './accounts.js';
import { panelThere } from './author.js';
import { moderatorNamed, veteranNamed } from './chat.js';
import { COPIED, COPIED_ONCE } from './door.js';
import { thisServer } from './features.js';
import { heldThere } from './held-names.js';
import { ApiError, json } from './http.js';
import { guestOf, guestsChanged } from './insight-guests.js';
import { newsThere } from './insight-news.js';
import { sumsSaid, tokenAsked } from './money-together.js';
import { parlourThere } from './parlour.js';
import { newsGiven, purchaseGiven, stopHere } from './payments.js';
import { noticesThere } from './push.js';
import { playedThere } from './servers.js';

// Of the copied columns, those no two accounts may have alike.
const ONE_ACCOUNTS = ['email', 'google_sub', 'apple_sub', 'referral_code'];

// By the address: what the game's own server hears of another, and what another
// hears of it. Never one in place of the other, whoever asks.
const HEARD = {
  own: {
    '/api/taken': sumsSaid,
    '/api/token': tokenAsked,
    '/api/purchase': purchaseGiven,
    '/api/stop': stopHere,
    '/api/insight-news': newsThere,
    '/api/guests': guestsChanged,
    '/api/name': heldThere,
    '/api/parlour': parlourThere,
    '/api/panel': panelThere,
  },
  other: {
    '/api/account': keepAccount,
    '/api/forget': forgetAccount,
    '/api/moderator': moderatorNamed,
    '/api/veteran': veteranNamed,
    '/api/played': playedThere,
    '/api/guest': guestOf,
    '/api/notices': noticesThere,
    '/api/payment-news': newsGiven,
    '/api/purchase': purchaseGiven,
    '/api/stop': stopHere,
    '/api/panel': panelThere,
  },
};

export async function behindDoor(request, env, url) {
  const work = HEARD[thisServer() === '0' ? 'own' : 'other'][url.pathname];
  if (!work || request.method !== 'POST') throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  return json((await work(env, await request.json(), Date.now())) ?? { ok: true });
}

// Answers whether the account plays a character here (`plays`). `points`: the
// Punkty Systemu server 0 has sent with it so far, all together (door.js); the
// character gets what has not come yet, once however often it is told.
async function keepAccount({ DB: db }, { account, session, points = 0 }, now) {
  // The numbers of deleted accounts are given again, and so may their logins
  // be. Whoever had this one's here before is gone on server 0, though this
  // server was not told then: all it had here goes first.
  const { results: before } = await db.prepare('SELECT id, login, email, created_at FROM users WHERE id = ? OR login = ?').bind(account.id, account.login).all();
  for (const row of before) {
    if (row.id === account.id && row.created_at === account.created_at) continue;
    console.warn(`Account ${row.id} is gone from server 0: what it had here is deleted.`);
    await removeAccount(db, { userId: row.id, user: row }, now);
  }

  // Only what both sides know of: the two may be a version apart for a while.
  const kept = COPIED.filter((column) => column in account);
  const all = ['id', ...COPIED_ONCE, ...kept].filter((column) => column in account);
  await db.batch([
    // An address or a sign-in that is this account's now stays on no other
    // copy: that one is out of date, and is made anew at its next start.
    ...ONE_ACCOUNTS.filter((column) => (account[column] ?? null) !== null).map((column) => db.prepare(`UPDATE users SET ${column} = NULL WHERE ${column} = ? AND id != ?`).bind(account[column], account.id)),
    db
      .prepare(`INSERT INTO users (${all.join(', ')}, came_at) VALUES (${all.map(() => '?').join(', ')}, ?) ON CONFLICT (id) DO UPDATE SET ${kept.map((column) => `${column} = excluded.${column}`).join(', ')}`)
      .bind(...all.map((column) => account[column]), now),
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    db
      .prepare('INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET user_id = excluded.user_id, expires_at = excluded.expires_at')
      .bind(session.id, account.id, now, session.expiresAt),
    db
      .prepare("UPDATE characters SET system_points = system_points + ?1 - (SELECT points_there FROM users WHERE id = ?2), version = version + 1 WHERE user_id = ?2 AND role = 'player' AND ?1 > (SELECT points_there FROM users WHERE id = ?2)")
      .bind(points, account.id),
    db.prepare("UPDATE users SET points_there = ?1 WHERE id = ?2 AND points_there < ?1 AND EXISTS (SELECT 1 FROM characters WHERE user_id = ?2 AND role = 'player')").bind(points, account.id),
  ]);
  return { plays: Boolean(await db.prepare("SELECT 1 FROM characters WHERE user_id = ? AND role = 'player'").bind(account.id).first()) };
}

// "Usuń konto": as on server 0, and only then there.
async function forgetAccount({ DB: db }, { id }, now) {
  const row = await db.prepare('SELECT id, login, email FROM users WHERE id = ?').bind(id).first();
  if (row) await removeAccount(db, { userId: row.id, user: row }, now);
}
