// Server 1's side of the door (door.js): what the game's Worker says to it by
// itself, of an account that comes in or that is deleted. The account is
// server 0's; here is its copy, under the same number, for everything the
// account has on this server to belong to.

import { removeAccount } from './accounts.js';
import { COPIED, COPIED_ONCE } from './door.js';
import { serverPace } from './features.js';
import { ApiError, json } from './http.js';

// Of the copied columns, those no two accounts may have alike.
const ONE_ACCOUNTS = ['email', 'google_sub', 'apple_sub', 'referral_code'];

export async function behindDoor(request, env, url) {
  const work = { '/api/account': keepAccount, '/api/forget': forgetAccount }[url.pathname];
  // Never on the game's own server, whoever asks it by the door's name.
  if (!work || request.method !== 'POST' || serverPace() === '0') throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  await work(env.DB, await request.json(), Date.now());
  return json({ ok: true });
}

async function keepAccount(db, { account, session }, now) {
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
      .prepare(`INSERT INTO users (${all.join(', ')}) VALUES (${all.map(() => '?').join(', ')}) ON CONFLICT (id) DO UPDATE SET ${kept.map((column) => `${column} = excluded.${column}`).join(', ')}`)
      .bind(...all.map((column) => account[column])),
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    db
      .prepare('INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET user_id = excluded.user_id, expires_at = excluded.expires_at')
      .bind(session.id, account.id, now, session.expiresAt),
  ]);
}

// "Usuń konto": as on server 0, and only then there.
async function forgetAccount(db, { id }, now) {
  const row = await db.prepare('SELECT id, login, email FROM users WHERE id = ?').bind(id).first();
  if (row) await removeAccount(db, { userId: row.id, user: row }, now);
}
