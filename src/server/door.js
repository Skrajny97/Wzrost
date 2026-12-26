// The door to the game's other servers (DECISIONS.md, „Serwer 1: własna baza
// i własny Worker za drzwiami” and „Jedno konto na wszystkich serwerach”).
// Server 1 is this same code in a Worker and a database of its own
// (tools/servers.mjs), with no address: a request for it comes to the game's
// Worker as /api/s1/…, and goes on as it came, with its body, its headers and
// what Cloudflare says of it, through the binding `env.S1`, which a release
// makes where SERVERS in wrangler.jsonc is not "". SERVERS says who gets to it.
//
// The account is one, and server 0's: only here one signs in, and only here
// the session in the cookie counts. So the door looks it up for every request
// it lets through, and one that ended here (a sign-out, a new password, any
// other way) has ended on every server at once, with nothing to tell them.
// Server 1 keeps a copy of the account's row, under the same number, and of
// the session (behind-door.js): its characters belong to that row, and every
// part of the game reads the account in its own database. The copy is made
// anew at each start there (GET /api/s1/me) and after each change of the
// account asked for there, and never changed by server 1: its own on each
// server are only the columns not named here, as the chat's name and rules,
// the days in a row and the chest.

import { isAuthor } from './author.js';
import { NO_PASSWORD } from './google.js';
import { ApiError } from './http.js';
import { referralCode } from './referrals.js';
import { accountWaits, getSession, refreshSession } from './sessions.js';

const SERVER = /^\/api\/s([1-9])(?=\/)/;
// The name the servers call each other by, when they speak themselves and pass
// no player's request on (behind-door.js). No address of the internet can be
// this one, so nobody else can.
export const DOOR = 'door';
// How long one waits for the other's answer, so that no tap of a player hangs.
const WAIT_MS = 15000;

// What of the account server 1 copies at each start there. Never the
// password: a word that no password matches says only that there is one.
export const COPIED = [
  'login', 'email', 'password_hash', 'google_sub', 'apple_sub', 'email_confirmed_at', 'email_required', 'language',
  'age_confirmed_at', 'age_required', 'adult_confirmed_at', 'adult_answered_at', 'purchases_blocked', 'referral_code', 'referred_by', 'rating_asked_at',
];
// And once, as the account first comes there: when it was made, by which a
// number given again to another person is told, and whether it skips the
// narrator, its own on each server from then on.
export const COPIED_ONCE = ['created_at', 'skip_tutorials'];
const PASSWORD_HERE = 'server 0';

// What is asked of the account and not of the game: server 0 answers it, as
// if asked without the number. The phones too: they are the account's, and
// server 0 sends them what came due on every server (push.js).
const ACCOUNT = /^\/(auth\/.+|me\/.+|account\/rating|push\/.+|discord\/.+)$/;
// Of it, what may change the row.
const CHANGES = /^\/(auth|me|account)\//;

// The number of the server the address names (/api/s1/…), or undefined: this
// look is all that a request of the game itself pays for the door.
export const serverNamed = (path) => SERVER.exec(path)?.[1];

// The request by the address every part of the game knows, /api/me for
// /api/s1/me, and `url` with it.
export function withoutServer(request, url) {
  url.pathname = url.pathname.replace(SERVER, '/api');
  return new Request(url, request);
}

// A request for another server: its answer, or, of the account, server 0's
// (`here` answers a request as the game's own). Null where the door is closed,
// for an address the game does not know.
export async function throughDoor(server, request, env, url, here) {
  const there = env[`S${server}`];
  if (!env.SERVERS || !there) return null;
  const now = Date.now();
  const session = await getSession(env.DB, request, now);
  if (!(env.SERVERS === 'authors' ? isAuthor(env, session?.user) : env.SERVERS === 'on')) return null;

  const path = url.pathname.replace(SERVER, '');
  const plays = session !== null && !accountWaits(session.user);
  const start = path === '/me' && request.method === 'GET' && plays;
  // The account's own, "Usuń konto" with it; and who it is, while it is nobody
  // or cannot play yet, as its e-mail or its player's age waits.
  if (ACCOUNT.test(path) || (path === '/me' && !start)) {
    const answer = await here(withoutServer(request, url));
    if (answer.ok && request.method !== 'GET' && CHANGES.test(path)) await comeAgain(server, there, env, request, now);
    return answer;
  }
  // Such a one comes no further than any stranger: to the content, which the
  // page needs of the server it is on.
  if (!plays) return there.fetch(signedOut(request));
  if (start) await comeIn(server, there, env, session, now);
  const answer = await there.fetch(request);
  // It does not know a session just begun: in, and asked once more.
  if (answer.status !== 401 || start || request.method !== 'GET') return answer;
  await comeIn(server, there, env, session, now);
  return there.fetch(request);
}

// The account and its session as they are now, for server 1 to keep a copy of
// (behind-door.js). First written down here that it has been there, so that
// "Usuń konto" knows where to look for it.
async function comeIn(server, there, env, session, now) {
  const db = env.DB;
  const columns = [...COPIED_ONCE, ...COPIED].map((column) => (column === 'password_hash' ? `CASE password_hash WHEN '${NO_PASSWORD}' THEN password_hash ELSE '${PASSWORD_HERE}' END AS password_hash` : column));
  const { servers, ...account } = await db.prepare(`SELECT id, servers, ${columns.join(', ')} FROM users WHERE id = ?`).bind(session.userId).first();
  // The account's code for "Poleć grę" is looked up here as someone signs up,
  // so server 1 must not make another one.
  account.referral_code ??= await referralCode(db, session.userId);
  if (!beenTo(servers).includes(server)) await db.prepare('UPDATE users SET servers = ? WHERE id = ?').bind([...beenTo(servers), server].join(), session.userId).run();
  await tell(there, 'account', { account, session: { id: session.id, expiresAt: session.expiresAt } });
  // Extended past half of its life by the same rule as the copy, which sends
  // the cookie (accounts.js, me).
  await refreshSession(db, session, now);
}

// After a change of the account asked for on another server, that server hears
// of it at once: the answer to „Masz skończone 18 lat?” is read there by the
// very next request. The change is made whether or not it hears.
async function comeAgain(server, there, env, request, now) {
  try {
    const session = await getSession(env.DB, request, now);
    if (session && !accountWaits(session.user)) await comeIn(server, there, env, session, now);
  } catch (error) {
    console.error(error);
  }
}

const beenTo = (servers) => (servers ? servers.split(',') : []);

// "Usuń konto": on every other server the account has been to, and then here
// (`remove`). Should one not answer, nothing is deleted here either, and the
// player tries again.
export async function deleteEverywhere(env, userId, remove) {
  const servers = env.SERVERS ? beenTo(await env.DB.prepare('SELECT servers FROM users WHERE id = ?').bind(userId).first('servers')) : [];
  const forget = async (server) => tell(env[`S${server}`], 'forget', { id: userId });
  try {
    for (const server of servers) await forget(server);
  } catch (error) {
    console.error(error);
    throw new ApiError(503, 'server_away', 'Nie udało się teraz usunąć konta. Spróbuj ponownie za chwilę.');
  }
  await remove();
  // Another of the account's phones may have come in there in between; now
  // none can.
  for (const server of servers) await forget(server).catch((error) => console.error(error));
}

// Words from one server to another (`there`, its binding), and its answer;
// fails where it does not answer.
export async function tell(there, what, words) {
  const answer = await there.fetch(`https://${DOOR}/api/${what}`, { method: 'POST', body: JSON.stringify(words), signal: AbortSignal.timeout(WAIT_MS) });
  if (!answer.ok) throw new Error(`Behind the door, ${what}: ${answer.status}`);
  return answer.json();
}

function signedOut(request) {
  if (!request.headers.has('Cookie')) return request;
  const headers = new Headers(request.headers);
  headers.delete('Cookie');
  return new Request(request, { headers });
}
