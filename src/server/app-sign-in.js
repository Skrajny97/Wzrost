// Signing in inside the iPhone app (ios/; stage 3): Google through the
// phone's browser and back (google.js, ?mode=app), and Apple's own sheet
// (apple.js). Offered only where APPLE_SIGN_IN is "on": Apple allows
// Google's button in an app only beside one of its own kind (4.8), so the
// two come together. Everywhere else all of this answers "not found".

import { sha256Hex, toBase64Url } from './encoding.js';
import { linkGoogle, signInGoogle } from './google.js';
import { ApiError, json, readJson } from './http.js';
import { iosApp } from './platform.js';
import { getSession, sessionCookie } from './sessions.js';

// Where the phone's browser hands the app back what came of it. Only the app
// that opened the browser gets it (ASWebAuthenticationSession), and the code
// is worth nothing without that app's secret.
export const APP_RETURN = 'insightrpg://auth';
const CODE_MS = 60_000;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const appSignInOn = (env) => env.APPLE_SIGN_IN === 'on';

export function requireAppSignIn(env) {
  if (!iosApp() || !appSignInOn(env)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
}

// Keeps who Google said it was for the app that asked, and returns the
// one-time code for it.
export async function keepAppIdentity(db, { sub, email, challenge, ref }, now) {
  const code = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  await db.batch([
    db.prepare('DELETE FROM app_sign_ins WHERE expires_at <= ?').bind(now),
    db.prepare("INSERT INTO app_sign_ins (id, kind, sub, email, challenge, ref, expires_at) VALUES (?, 'google', ?, ?, ?, ?, ?)").bind(await sha256Hex(code), sub, email, challenge, ref, now + CODE_MS),
  ]);
  return code;
}

// The cron's: what is out of date goes within a minute, whether or not
// anyone signs in after it, so an address of a sign-in given up halfway is
// not kept.
export const forgetSignIns = (db, now) => db.prepare('DELETE FROM app_sign_ins WHERE expires_at <= ?').bind(now).run();

// The identity behind a code, gone with this first use whatever comes of it;
// null when there is none, it is too old, or the secret is not that app's.
async function takeAppIdentity(db, code, verifier, now) {
  if (!TOKEN_PATTERN.test(code ?? '') || !TOKEN_PATTERN.test(verifier ?? '')) return null;
  const row = await db.prepare("DELETE FROM app_sign_ins WHERE id = ? AND kind = 'google' RETURNING *").bind(await sha256Hex(code)).first();
  if (!row || row.expires_at <= now) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return toBase64Url(new Uint8Array(digest)) === row.challenge ? row : null;
}

// POST /api/auth/app/google { code, verifier, link }: the app's code for a
// session, or, with `link`, for the link of the account in use to that
// Google account. Answers { result }, a word of the page's GOOGLE_NOTES.
export async function appGoogle({ request, env, now }) {
  requireAppSignIn(env);
  const body = await readJson(request);
  const identity = await takeAppIdentity(env.DB, body.code, body.verifier, now);
  if (!identity) return json({ result: 'expired' });
  const session = await getSession(env.DB, request, now);
  if (body.link === true) return json({ result: session ? await linkGoogle(env.DB, env, session, identity, now) : 'expired' });
  const { result, created } = await signInGoogle(env.DB, session, identity, identity.ref, now);
  return json({ result }, 200, created && { 'Set-Cookie': sessionCookie(created.token, created.expiresAt, now) });
}
