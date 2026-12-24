// Sign in with Apple, in the iPhone app (stage 3; DECISIONS.md, D3 A). The
// app shows Apple's own sheet and sends the identity token it got; the token
// is a signed one, and it came through the player's phone, so its signature
// is checked with Apple's published keys (unlike Google's, which comes from
// Google straight to the server, google.js). An account is found by Apple's
// number of the player (`apple_sub`), never by e-mail. Offered where
// APPLE_SIGN_IN is "on" (app-sign-in.js).
//
// Apple wants the link ended when the account is deleted. For that the
// server trades the sheet's code for a token (`apple_token`) and gives it
// back at the end; both need the author's service key (APPLE_SERVICE_KEY_ID,
// APPLE_SERVICE_KEY_P8, APPLE_TEAM_ID). Without the key signing in works and
// nothing is kept to give back.

import { requireAppSignIn } from './app-sign-in.js';
import { isAuthor } from './author.js';
import { content } from './content.js';
import { rewardStatements } from './email.js';
import { fromBase64Url, sha256Hex, toBase64Url } from './encoding.js';
import { NO_PASSWORD, addressRefused, keepEmail, loginBase, randomDigits } from './google.js';
import { ApiError, json, readJson } from './http.js';
import { language } from './i18n.js';
import { referredStatements, referrerOf } from './referrals.js';
import { createSession, deleteSession, getSession, sessionCookie } from './sessions.js';
import { testModeFor } from './test-mode.js';

const APPLE = 'https://appleid.apple.com';
// Tests point APPLE_URL at a stand-in for Apple.
const appleUrl = (env) => env.APPLE_URL || APPLE;
export const bundleId = (env) => env.APPLE_BUNDLE_ID || 'com.insightrpg.app';
const KEYS_MS = 3600000;
const FIRST_RETRY_MS = 60000;
const MOST_TRIES = 12;

const badToken = (why) => Object.assign(new Error(`Apple sign-in: ${why}`), { token: true });

// Apple's published keys, kept for an hour, and asked for again at once when
// a token names one not among them (Apple changes them now and then).
let keys = { at: -Infinity, byId: new Map(), url: null };
async function keyNamed(env, kid, now) {
  const url = `${appleUrl(env)}/auth/keys`;
  if (keys.url !== url || now - keys.at > KEYS_MS || (!keys.byId.has(kid) && now - keys.at > 10000)) {
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`Apple sign-in: keys answered ${response.status}`);
    const { keys: list } = await response.json();
    keys = { at: now, byId: new Map(list.map((key) => [key.kid, key])), url };
  }
  return keys.byId.get(kid) ?? null;
}

const part = (text) => JSON.parse(new TextDecoder().decode(fromBase64Url(text)));

// Who the token says the player is, once everything about it holds: signed
// by Apple, for this app, not run out, and made for this very question
// (`nonce`, a random number of the app's, in the token as its SHA-256).
export async function identityFromApple(env, token, nonce, now) {
  const pieces = typeof token === 'string' && token.length < 8000 ? token.split('.') : [];
  if (pieces.length !== 3) throw badToken('no token');
  let head;
  let claims;
  try {
    [head, claims] = [part(pieces[0]), part(pieces[1])];
  } catch {
    throw badToken('unreadable token');
  }
  // Apple signs with RS256; no other way of signing is taken, "none" least of all.
  if (head?.alg !== 'RS256' || typeof head.kid !== 'string') throw badToken('wrong algorithm');
  const key = await keyNamed(env, head.kid, now);
  if (!key || key.kty !== 'RSA') throw badToken('unknown key');
  const imported = await crypto.subtle.importKey('jwk', { kty: key.kty, n: key.n, e: key.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  let signature;
  try {
    signature = fromBase64Url(pieces[2]);
  } catch {
    throw badToken('unreadable signature');
  }
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', imported, signature, new TextEncoder().encode(`${pieces[0]}.${pieces[1]}`)))) throw badToken('wrong signature');
  if (claims.iss !== APPLE) throw badToken('wrong issuer');
  if (claims.aud !== bundleId(env)) throw badToken('another app');
  if (!(Number(claims.exp) * 1000 > now)) throw badToken('run out');
  if (typeof nonce !== 'string' || nonce.length < 32 || nonce.length > 128 || claims.nonce !== (await sha256Hex(nonce))) throw badToken('wrong nonce');
  if (typeof claims.sub !== 'string' || claims.sub === '' || claims.sub.length > 255) throw badToken('no user');
  const confirmed = claims.email_verified === true || claims.email_verified === 'true';
  return { sub: claims.sub, email: confirmed && typeof claims.email === 'string' && claims.email.length <= 254 ? claims.email.toLowerCase() : null, exp: Number(claims.exp) * 1000 };
}

// Marks the token as used; false when it was used before.
async function firstUse(db, nonce, exp, now) {
  const [, kept] = await db.batch([
    db.prepare('DELETE FROM app_sign_ins WHERE expires_at <= ?').bind(now),
    db.prepare("INSERT INTO app_sign_ins (id, kind, expires_at) VALUES (?, 'apple', ?) ON CONFLICT (id) DO NOTHING").bind(`apple:${await sha256Hex(nonce)}`, exp),
  ]);
  return kept.meta.changes === 1;
}

const userByApple = (db, sub) => db.prepare('SELECT id, login, google_sub FROM users WHERE apple_sub = ?').bind(sub).first();

// An account with test mode and the author's own, once linked to Google,
// open only with Google (accounts.js, login): not with Apple either.
const googleOnly = (env, { login, google }) => google && (testModeFor(env, login) || isAuthor(env, { login, google }));

// POST /api/auth/apple { token, nonce, code, link, ref }: signs in the
// account of the Apple account, made now when there is none, or with `link`
// links it to the account in use. Answers { result }, a word of the page's
// APPLE_NOTES (app.js).
export async function signInApple({ request, env, now }) {
  requireAppSignIn(env);
  const db = env.DB;
  const body = await readJson(request);
  let identity;
  try {
    identity = await identityFromApple(env, body.token, body.nonce, now);
  } catch (error) {
    console.error(error.message);
    return json({ result: 'failed' });
  }
  if (!(await firstUse(db, body.nonce, identity.exp, now))) return json({ result: 'expired' });
  const session = await getSession(db, request, now);
  if (body.link === true) return json({ result: session ? await linkApple(env, session, identity, body.code, now) : 'expired' });

  let user = await userByApple(db, identity.sub);
  const made = !user;
  if (user && googleOnly(env, { login: user.login, google: user.google_sub !== null })) return json({ result: 'googleOnly' });
  if (user) await keepEmail(db, user.id, identity.email);
  else {
    const refused = await addressRefused(db, identity.email);
    if (refused) return json({ result: refused });
    user = await createAppleUser(db, identity, now);
    const referred = referredStatements(db, user.id, await referrerOf(db, body.ref));
    if (referred.length > 0) await db.batch(referred);
  }
  await keepToken(env, user.id, body.code, now);
  if (session) await deleteSession(db, session.id);
  await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now).run();
  const created = await createSession(db, user.id, now);
  return json({ result: made ? 'created' : 'signed' }, 200, { 'Set-Cookie': sessionCookie(created.token, created.expiresAt, now) });
}

// A new account for the Apple account, as google.js makes one: its address
// is confirmed when Apple confirmed it (it may be one that only passes mail
// on), and it has no password until the player sets one.
async function createAppleUser(db, identity, now) {
  // An address of Apple's that hides the player's own says nothing of a name.
  const base = identity.email?.endsWith('@privaterelay.appleid.com') ? 'gracz' : loginBase(identity.email);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const login = attempt === 0 && base !== 'gracz' ? base : `${base}${randomDigits(4)}`;
    if (await db.prepare('SELECT 1 FROM users WHERE login = ?').bind(login).first()) continue;
    const confirmed = identity.email ? now : null;
    try {
      const result = await db
        .prepare(
          'INSERT INTO users (login, email, password_hash, apple_sub, created_at, system_points_waiting, email_confirmed_at, email_rewarded_at, language, age_required) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
        )
        .bind(login, identity.email, NO_PASSWORD, identity.sub, now, content().balance.account.emailSystemPoints, confirmed, now, language())
        .run();
      return { id: result.meta.last_row_id };
    } catch (error) {
      const message = String(error?.message);
      if (message.includes('users.apple_sub')) return userByApple(db, identity.sub);
      if (!message.includes('users.login')) throw error;
    }
  }
  throw new Error('Apple sign-in: no free login');
}

async function linkApple(env, session, identity, code, now) {
  const db = env.DB;
  if (googleOnly(env, session.user)) return 'googleOnly';
  const owner = await userByApple(db, identity.sub);
  if (owner && owner.id !== session.userId) return 'taken';
  const before = await db.prepare('SELECT apple_sub, email_rewarded_at FROM users WHERE id = ?').bind(session.userId).first();
  if (before.apple_sub && before.apple_sub !== identity.sub) return 'other';
  try {
    const [linked] = await db.batch([
      db.prepare('UPDATE users SET apple_sub = ? WHERE id = ? AND (apple_sub IS NULL OR apple_sub = ?)').bind(identity.sub, session.userId, identity.sub),
      ...rewardStatements(db, session.userId, now),
    ]);
    if (linked.meta.changes !== 1) return 'other';
  } catch (error) {
    if (String(error?.message).includes('users.apple_sub')) return 'taken';
    throw error;
  }
  await keepEmail(db, session.userId, identity.email);
  // The very address Apple confirmed is confirmed here; another one the
  // player typed in stays as it was, as Apple says nothing of it.
  if (identity.email) await db.prepare('UPDATE users SET email_confirmed_at = ? WHERE id = ? AND email = ? AND email_confirmed_at IS NULL').bind(now, session.userId, identity.email).run();
  await keepToken(env, session.userId, code, now);
  return before.email_rewarded_at === null ? 'rewarded' : 'linked';
}

// --- The service key: ending the link when the account goes --------------

const keyed = (env) => Boolean(env.APPLE_SERVICE_KEY_ID && env.APPLE_SERVICE_KEY_P8 && env.APPLE_TEAM_ID);

// A key of Apple's (.p8) for signing with ES256.
export async function appleKey(pem) {
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (char) => char.charCodeAt(0));
  return crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
}

// A token of the game's own for Apple, signed with one of its keys.
export async function appleJwt(pem, head, claims) {
  const encoded = [{ alg: 'ES256', ...head }, claims].map((one) => toBase64Url(new TextEncoder().encode(JSON.stringify(one)))).join('.');
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await appleKey(pem), new TextEncoder().encode(encoded));
  return `${encoded}.${toBase64Url(new Uint8Array(signature))}`;
}

async function askApple(env, path, fields, now) {
  const seconds = Math.floor(now / 1000);
  const secret = await appleJwt(env.APPLE_SERVICE_KEY_P8, { kid: env.APPLE_SERVICE_KEY_ID }, { iss: env.APPLE_TEAM_ID, iat: seconds, exp: seconds + 300, aud: APPLE, sub: bundleId(env) });
  return fetch(`${appleUrl(env)}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({ client_id: bundleId(env), client_secret: secret, ...fields }),
  });
}

// What Apple gives for the sheet's code, kept to end the link one day. The
// player is signed in whatever comes of it.
async function keepToken(env, userId, code, now) {
  if (!keyed(env) || typeof code !== 'string' || code === '' || code.length > 2000) return;
  try {
    const response = await askApple(env, '/auth/token', { grant_type: 'authorization_code', code }, now);
    const data = await response.json().catch(() => null);
    if (!response.ok || typeof data?.refresh_token !== 'string') throw new Error(`token answered ${response.status} ${data?.error ?? ''}`.trim());
    await env.DB.prepare('UPDATE users SET apple_token = ? WHERE id = ?').bind(data.refresh_token, userId).run();
  } catch (error) {
    console.error('Apple sign-in:', error.message);
  }
}

// The statement that puts a deleted account's link among those to end,
// before the account itself goes (accounts.js removeAccount).
export const endAppleLink = (db, userId, now) =>
  db.prepare('INSERT OR IGNORE INTO apple_revocations (token, created_at, next_at) SELECT apple_token, ?, ? FROM users WHERE id = ? AND apple_token IS NOT NULL').bind(now, now, userId);

// The cron's: ends the links that wait, a few at a time, later and later
// after a failure, and gives up on one after about a day and a half.
export async function endAppleLinks(env, now) {
  if (!keyed(env)) return 0;
  const { results } = await env.DB.prepare('SELECT token, tries FROM apple_revocations WHERE next_at <= ? ORDER BY next_at LIMIT 5').bind(now).all();
  let ended = 0;
  for (const { token, tries } of results) {
    const response = await askApple(env, '/auth/revoke', { token, token_type_hint: 'refresh_token' }, now).catch(() => null);
    if (response?.ok) ended += 1;
    if (response?.ok || tries + 1 >= MOST_TRIES) await env.DB.prepare('DELETE FROM apple_revocations WHERE token = ?').bind(token).run();
    else await env.DB.prepare('UPDATE apple_revocations SET tries = tries + 1, next_at = ? WHERE token = ?').bind(now + FIRST_RETRY_MS * 2 ** tries, token).run();
  }
  return ended;
}
