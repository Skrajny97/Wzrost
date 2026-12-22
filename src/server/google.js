// Google sign-in: OAuth 2.0 with PKCE and OpenID Connect. "Zaloguj się przez
// Google" on the start screen signs in, or makes an account on the first
// visit; "Połącz z Google" in the settings links Google to the account in
// use. The Google client comes from the GOOGLE_CLIENT_ID and
// GOOGLE_CLIENT_SECRET secrets; without them the buttons stay hidden.
//
// /api/auth/google/start keeps a random state and the PKCE verifier in a
// short-lived cookie and sends the browser to Google, which sends it back to
// /api/auth/google/callback with a code. The server trades the code for an ID
// token that comes straight from Google over TLS, so the token's claims are
// checked without its signature (OpenID Connect Core 3.1.3.7). An account is
// found by its Google user id, never by e-mail: e-mails in the game are not
// confirmed. The page learns how it went from /?google=… (app.js). An
// account made with Google, or linked to it, gets the Punkty Systemu of a
// confirmed e-mail, once an account (the author: "Niech rejestracja/podpięcie
// konta Google też daje ten bonus 10 Punktów Systemu").
//
// In the iPhone app Google refuses the game's own page, so the app opens the
// phone's browser with ?mode=app and the hash of a secret of its own
// (`challenge`). The callback then signs nobody in: it goes back to the app
// (insightrpg://auth) with a one-time code for who Google said it was, and
// the app trades the code and its secret for the session, or for the link to
// the account in use (app-sign-in.js).

import { content } from './content.js';
import { rewardStatements } from './email.js';
import { fromBase64Url, toBase64Url } from './encoding.js';
import { registrationOpen } from './features.js';
import { language } from './i18n.js';
import { APP_RETURN, appSignInOn, keepAppIdentity } from './app-sign-in.js';
import { createSession, deleteSession, getSession, readCookie, sessionCookie } from './sessions.js';
import { codePattern, referredStatements, referrerOf } from './referrals.js';
import { testModeFor } from './test-mode.js';

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
// Tests point GOOGLE_TOKEN_URL at a stand-in for Google.
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const CALLBACK_PATH = '/api/auth/google/callback';
const FLOW_COOKIE = '__Host-google';
const FLOW_SECONDS = 600; // the time to choose an account at Google
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const MODES = ['login', 'link', 'app'];
// The state of a flow of the app's, so that its return finds the app even
// when the cookie is gone.
const APP_STATE = '.app';
// The password hash of accounts made with Google: no password matches it.
export const NO_PASSWORD = 'google';

export const googleConfigured = (env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

export async function startGoogle({ request, env }) {
  const url = new URL(request.url);
  const inApp = url.searchParams.get('mode') === 'app';
  const appChallenge = url.searchParams.get('challenge') ?? '';
  if (inApp && !(googleConfigured(env) && appSignInOn(env) && TOKEN_PATTERN.test(appChallenge))) return redirect(`${APP_RETURN}?google=unavailable`);
  if (!googleConfigured(env)) return redirect('/?google=unavailable');
  // Google sends the browser back only to the registered addresses
  // (GOOGLE_HOSTS); from any other one, such as the spare workers.dev
  // address, the sign-in moves to the first of them.
  const hosts = registeredHosts(env);
  if (hosts.length > 0 && !hosts.includes(url.hostname)) {
    return redirect(`https://${hosts[0]}${url.pathname}${url.search}`);
  }
  const mode = inApp ? 'app' : url.searchParams.get('mode') === 'link' ? 'link' : 'login';
  // A player's link (Poleć grę, referrals.js) the new account came by.
  const ref = url.searchParams.get('ref') ?? '';
  const kept = codePattern().test(ref) ? ref : '';
  const state = randomToken();
  const verifier = randomToken();
  const challenge = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const target = new URL(AUTHORIZE_URL);
  target.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: `${url.origin}${CALLBACK_PATH}`,
    response_type: 'code',
    scope: 'openid email',
    state: inApp ? `${state}${APP_STATE}` : state,
    code_challenge: toBase64Url(new Uint8Array(challenge)),
    code_challenge_method: 'S256',
    // The player picks the account, also when the phone has only one.
    prompt: 'select_account',
  });
  const flow = inApp ? `${state}.${verifier}.app.${kept}.${appChallenge}` : `${state}.${verifier}.${mode}${kept ? `.${kept}` : ''}`;
  return redirect(target.href, flowCookie(flow, FLOW_SECONDS));
}

export async function googleCallback({ request, env, now }) {
  const url = new URL(request.url);
  // A flow of the app's ends in the app, however it went.
  const inApp = (url.searchParams.get('state') ?? '').endsWith(APP_STATE);
  const finish = (location, ...cookies) => redirect(inApp && location.startsWith('/?') ? `${APP_RETURN}${location.slice(1)}` : location, flowCookie('', 0), ...cookies);
  if (!googleConfigured(env)) return finish('/?google=unavailable');
  const flow = readFlow(request);
  const params = url.searchParams;
  if (!flow || (flow.mode === 'app') !== inApp || params.get('state') !== `${flow.state}${inApp ? APP_STATE : ''}`) return finish('/?google=expired');
  if (params.has('error')) return finish(params.get('error') === 'access_denied' ? '/?google=cancelled' : '/?google=failed');

  try {
    const identity = await exchangeCode(env, params.get('code'), flow.verifier, `${url.origin}${CALLBACK_PATH}`, now);
    const db = env.DB;
    if (inApp) return finish(`${APP_RETURN}?code=${await keepAppIdentity(db, { ...identity, challenge: flow.challenge, ref: flow.ref }, now)}`);
    const session = await getSession(db, request, now);
    if (flow.mode === 'link') {
      if (!session) return finish('/?google=expired');
      return finish(`/?google=${await linkGoogle(db, env, session, identity, now)}`);
    }

    const { result, created } = await signInGoogle(db, session, identity, flow.ref, now);
    // A new account hears of its Punkty Systemu; one that exists chooses
    // the character to play, as after a sign-in with the login (app.js).
    return finish(`/?google=${result}`, ...(created ? [sessionCookie(created.token, created.expiresAt, now)] : []));
  } catch (error) {
    console.error(error);
    return finish('/?google=failed');
  }
}

// Signs in the account of a Google account, made now when there is none; the
// session in use, if any, ends. Returns how it went, a word of the page's
// GOOGLE_NOTES (app.js), and the new session unless nobody signed in.
export async function signInGoogle(db, session, identity, ref, now) {
  let user = await userByGoogle(db, identity.sub);
  const made = !user;
  if (user) await keepEmail(db, user.id, identity.email);
  if (!user) {
    const refused = await addressRefused(db, identity.email);
    if (refused) return { result: refused };
    user = await createGoogleUser(db, identity, now);
    // Made from a player's link: tied to that account (referrals.js).
    const referred = referredStatements(db, user.id, await referrerOf(db, ref));
    if (referred.length > 0) await db.batch(referred);
  }
  if (session) await deleteSession(db, session.id);
  await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now).run();
  return { result: made ? 'created' : 'signed', created: await createSession(db, user.id, now) };
}

// Why no account can be made now for this address, confirmed by Google or
// Apple (apple.js), or null.
export async function addressRefused(db, email) {
  // An account with the same e-mail may belong to the same person, who
  // signs in with the password and links Google in the settings. It is
  // not linked here, because nobody confirmed that e-mail in the game.
  const holder = email ? await db.prepare('SELECT id, email_confirmed_at, google_sub, apple_sub, email_required FROM users WHERE email = ?').bind(email).first() : null;
  // An account made since e-mails are confirmed (email_required) that
  // never confirmed it gives the address up to the one Google showed
  // owns it: such an account cannot play yet, and anyone could have
  // written someone else's address in (review of 12.11.2026).
  const unconfirmed = holder && holder.email_confirmed_at === null && holder.google_sub === null && holder.apple_sub === null && holder.email_required === 1;
  if (holder && !unconfirmed) return 'exists';
  if (!registrationOpen()) return 'closed';
  if (unconfirmed) {
    await db.batch([
      db.prepare('UPDATE users SET email = NULL WHERE id = ? AND email = ? AND email_confirmed_at IS NULL AND google_sub IS NULL AND apple_sub IS NULL').bind(holder.id, email),
      db.prepare('DELETE FROM email_links WHERE user_id = ?').bind(holder.id),
    ]);
  }
  return null;
}

// Trades the code for an ID token. Returns the Google user id and the
// e-mail, if Google confirmed it.
async function exchangeCode(env, code, verifier, redirectUri, now) {
  if (!code) throw new Error('Google sign-in: no code');
  const response = await fetch(env.GOOGLE_TOKEN_URL || TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
      code_verifier: verifier,
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || typeof data?.id_token !== 'string') {
    throw new Error(`Google sign-in: token endpoint answered ${response.status} ${data?.error ?? ''}`.trim());
  }
  return identityFromIdToken(data.id_token, env.GOOGLE_CLIENT_ID, now);
}

// The claims of an ID token that came straight from Google's token endpoint.
export function identityFromIdToken(idToken, clientId, now) {
  let claims;
  try {
    claims = JSON.parse(new TextDecoder().decode(fromBase64Url(idToken.split('.')[1])));
  } catch {
    throw new Error('Google sign-in: unreadable ID token');
  }
  if (!ISSUERS.includes(claims?.iss)) throw new Error('Google sign-in: wrong issuer');
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(clientId) || (claims.azp !== undefined && claims.azp !== clientId)) {
    throw new Error('Google sign-in: wrong audience');
  }
  if (!(Number(claims.exp) * 1000 > now)) throw new Error('Google sign-in: expired ID token');
  if (typeof claims.sub !== 'string' || claims.sub === '' || claims.sub.length > 255) {
    throw new Error('Google sign-in: no user id');
  }
  const confirmed = claims.email_verified === true || claims.email_verified === 'true';
  const email = confirmed && typeof claims.email === 'string' && claims.email.length <= 254 ? claims.email.toLowerCase() : null;
  return { sub: claims.sub, email };
}

// A login made from the name part of the e-mail (jan.kowalski@gmail.com
// gives jan.kowalski), fitted to the login rules, or "gracz".
export function loginBase(email) {
  const name = String(email ?? '')
    .split('@')[0]
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9_.-]/g, '')
    .slice(0, 20);
  return name.length >= 3 ? name : 'gracz';
}

// A new account for the Google account, with the Punkty Systemu for the
// first character it makes, in the language of the return from Google (the
// browser's, i18n.js). A taken login gets 4 digits.
async function createGoogleUser(db, identity, now) {
  const base = loginBase(identity.email);
  for (let attempt = 0; attempt < 10; attempt++) {
    const login = attempt === 0 ? base : `${base}${randomDigits(4)}`;
    if (await db.prepare('SELECT 1 FROM users WHERE login = ?').bind(login).first()) continue;
    try {
      const result = await db
        .prepare('INSERT INTO users (login, email, password_hash, google_sub, created_at, system_points_waiting, email_rewarded_at, language, age_required) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)')
        .bind(login, identity.email, NO_PASSWORD, identity.sub, now, content().balance.account.emailSystemPoints, now, language())
        .run();
      return { id: result.meta.last_row_id };
    } catch (error) {
      // The same Google account signed in twice at once, or another account
      // took the login a moment ago.
      const message = String(error?.message);
      if (message.includes('users.google_sub')) return userByGoogle(db, identity.sub);
      if (!message.includes('users.login')) throw error;
    }
  }
  throw new Error('Google sign-in: no free login');
}

// Links the Google account to the player's account, with the Punkty
// Systemu the account has not had yet (rewardStatements); returns how it
// went: "rewarded" when it brought them, "other" for an account linked to
// another Google account already, which stays linked to it (the security
// review of 12.11.2026: whoever found the game open on someone's phone
// could put their own Google in its place, and open the account with it
// also after a new password).
export async function linkGoogle(db, env, session, { sub, email }, now) {
  const owner = await userByGoogle(db, sub);
  if (owner && owner.id !== session.userId) return 'taken';
  const before = await db.prepare('SELECT email_rewarded_at, google_sub FROM users WHERE id = ?').bind(session.userId).first();
  if (before?.google_sub && before.google_sub !== sub) return 'other';
  try {
    // Over no other Google account linked a moment ago either (the
    // Punkty Systemu are the account's once, whichever way they come).
    const [linked] = await db.batch([
      db.prepare('UPDATE users SET google_sub = ? WHERE id = ? AND (google_sub IS NULL OR google_sub = ?)').bind(sub, session.userId, sub),
      ...rewardStatements(db, session.userId, now),
    ]);
    if (linked.meta.changes !== 1) return 'other';
  } catch (error) {
    // Linked to another account a moment ago.
    if (String(error?.message).includes('users.google_sub')) return 'taken';
    throw error;
  }
  await keepEmail(db, session.userId, email);
  // An account with test mode opens only with Google from now on
  // (accounts.js), so its other sessions, opened with the password, end.
  if (testModeFor(env, session.user.login)) {
    await db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').bind(session.userId, session.id).run();
  }
  return before?.email_rewarded_at === null ? 'rewarded' : 'linked';
}

const userByGoogle = (db, sub) => db.prepare('SELECT id FROM users WHERE google_sub = ?').bind(sub).first();

// The e-mail Google confirmed, kept for an account that has none yet (one
// linked to Google after it was made), unless another account has it. The
// author's panel shows it (author.js).
export async function keepEmail(db, userId, email) {
  if (!email) return;
  await db
    .prepare('UPDATE users SET email = ? WHERE id = ? AND email IS NULL AND NOT EXISTS (SELECT 1 FROM users WHERE email = ?)')
    .bind(email, userId, email)
    .run();
}

function registeredHosts(env) {
  return String(env.GOOGLE_HOSTS ?? '')
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
}

function readFlow(request) {
  const [state = '', verifier = '', mode, ref = '', challenge = ''] = (readCookie(request, FLOW_COOKIE) ?? '').split('.');
  if (!TOKEN_PATTERN.test(state) || !TOKEN_PATTERN.test(verifier) || !MODES.includes(mode)) return null;
  if (mode === 'app' && !TOKEN_PATTERN.test(challenge)) return null;
  return { state, verifier, mode, ref: codePattern().test(ref) ? ref : null, challenge };
}

// SameSite=Lax, so that the cookie comes back with the browser from Google.
function flowCookie(value, maxAge) {
  return `${FLOW_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

const randomToken = () => toBase64Url(crypto.getRandomValues(new Uint8Array(32)));

export const randomDigits = (count) => String(crypto.getRandomValues(new Uint32Array(1))[0] % 10 ** count).padStart(count, '0');

function redirect(location, ...cookies) {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return new Response(null, { status: 302, headers });
}
