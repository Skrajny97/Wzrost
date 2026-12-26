// The iPhone app's notifications, through Apple (stage 3; push.js says what
// is sent and when). A Worker reaches Apple by itself (checked on the test
// version on 22.12.2026). Where APNS is "on" and the game has the author's
// service key (APPLE_SERVICE_KEY_ID, APPLE_SERVICE_KEY_P8, APPLE_TEAM_ID);
// elsewhere the app's settings do not offer them.

import { appleJwt, bundleId } from './apple.js';
import { ApiError, json, readJson } from './http.js';
import { iosApp } from './platform.js';
import { requireSession } from './sessions.js';

// An account keeps its newest few phones, as push.js its browsers.
const MAX_DEVICES = 10;
const TOKEN = /^[0-9a-f]{32,200}$/;
// Apple takes a signature for an hour, and wants no new one sooner than
// after 20 minutes: one is made every 40, for all the servers together.
const SIGNED_MS = 40 * 60000;
const KEPT_SECONDS = 6 * 3600;
// Apple's words for a phone that has no such app any more, or an address
// that was never this app's.
const GONE = new Set(['BadDeviceToken', 'DeviceTokenNotForTopic', 'Unregistered', 'ExpiredToken']);

export const apnsOn = (env) => env.APNS === 'on' && Boolean(env.APPLE_SERVICE_KEY_ID && env.APPLE_SERVICE_KEY_P8 && env.APPLE_TEAM_ID);

// The accounts with a phone or a browser signed up, as a piece of SQL: whose
// news is worth looking for (push.js, mentions.js, guild-rally.js). On another
// server of the game, which has no phones, the ones the game's own asks about
// (push.js, noticesThere).
export const PHONES = `SELECT user_id FROM push_subscriptions WHERE gone_at IS NULL UNION SELECT user_id FROM apns_devices
  UNION SELECT value FROM json_each((SELECT value FROM server_settings WHERE key = 'phones'))`;

async function device(context) {
  const session = await requireSession(context);
  if (!iosApp() || !apnsOn(context.env)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const { token, sandbox } = await readJson(context.request);
  if (typeof token !== 'string' || !TOKEN.test(token)) throw new ApiError(400, 'invalid_device', 'Nieprawidłowe ustawienie.');
  return { session, token, sandbox: sandbox === true ? 1 : 0 };
}

// POST /api/push/apns { token, sandbox }: this phone's address, told by the
// app at every start with the notifications on (ios/Insight/Notifications.swift).
export async function subscribeApns(context) {
  const { session, token, sandbox } = await device(context);
  const db = context.env.DB;
  await db.batch([
    db
      .prepare(
        `INSERT INTO apns_devices (token, user_id, sandbox, created_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (token) DO UPDATE SET user_id = excluded.user_id, sandbox = excluded.sandbox, created_at = excluded.created_at`,
      )
      .bind(token, session.userId, sandbox, context.now),
    db
      .prepare('DELETE FROM apns_devices WHERE user_id = ? AND token NOT IN (SELECT token FROM apns_devices WHERE user_id = ? ORDER BY created_at DESC LIMIT ?)')
      .bind(session.userId, session.userId, MAX_DEVICES),
  ]);
  return json({ ok: true });
}

// POST /api/push/apns/remove { token }: switched off, or signed out.
export async function unsubscribeApns(context) {
  const { session, token } = await device(context);
  await context.env.DB.prepare('DELETE FROM apns_devices WHERE token = ? AND user_id = ?').bind(token, session.userId).run();
  return json({ ok: true });
}

// The signature Apple knows the game by, kept in the database for them all.
async function signature(env, now) {
  const db = env.DB;
  const kept = JSON.parse((await db.prepare("SELECT value FROM server_settings WHERE key = 'apns_signature'").first('value')) ?? 'null');
  if (kept && kept.key === env.APPLE_SERVICE_KEY_ID && now - kept.at >= 0 && now - kept.at < SIGNED_MS) return kept.token;
  const token = await appleJwt(env.APPLE_SERVICE_KEY_P8, { kid: env.APPLE_SERVICE_KEY_ID }, { iss: env.APPLE_TEAM_ID, iat: Math.floor(now / 1000) });
  await db
    .prepare("INSERT INTO server_settings (key, value) VALUES ('apns_signature', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value")
    .bind(JSON.stringify({ key: env.APPLE_SERVICE_KEY_ID, at: now, token }))
    .run();
  return token;
}

// Tests point APNS_URL at a stand-in for Apple.
const hostOf = (env, sandbox) => env.APNS_URL || (sandbox ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com');

// What a notice is on the phone: its words, the game's place it opens and,
// of the same `tag`, the newest in place of the one before (as sw.js does).
// A browser's notice is encrypted for that browser alone; Apple gets this one
// as it is, so nothing anyone wrote on the chat goes into it, only that they
// did (`bare`, mentions.js): not a private talk (3272 A), and by the same
// rule not a guild's. The open channels send no notices.
function message({ title, body, bare, url, always }) {
  return JSON.stringify({ aps: { alert: { title, body: bare ?? body }, sound: 'default' }, url, ...(always && { always: true }) });
}

// Sends each account's notices (Map of user id → [{ tag, url, title, body }])
// to its iPhones, and forgets the phones Apple no longer knows.
export async function sendToIphones(env, due, now) {
  if (!apnsOn(env)) return { sent: 0, gone: 0 };
  const db = env.DB;
  const devices = (await db.prepare('SELECT token, user_id, sandbox FROM apns_devices').all()).results.filter((one) => due.has(one.user_id));
  if (devices.length === 0) return { sent: 0, gone: 0 };
  const authorization = `bearer ${await signature(env, now)}`;
  let sent = 0;
  const gone = new Set();
  await Promise.all(
    devices.flatMap((phone) =>
      due.get(phone.user_id).map(async (notice) => {
        try {
          const response = await fetch(`${hostOf(env, phone.sandbox)}/3/device/${phone.token}`, {
            method: 'POST',
            headers: {
              authorization,
              'apns-topic': bundleId(env),
              'apns-push-type': 'alert',
              'apns-priority': '10',
              'apns-expiration': String(Math.floor(now / 1000) + KEPT_SECONDS),
              ...(notice.tag && { 'apns-collapse-id': String(notice.tag).slice(0, 64) }),
              'Content-Type': 'application/json',
            },
            body: message(notice),
          });
          if (response.ok) {
            sent += 1;
            return;
          }
          const { reason = '' } = (await response.json().catch(() => null)) ?? {};
          if (response.status === 410 || GONE.has(reason)) gone.add(phone.token);
          else console.warn(`APNs answered ${response.status} ${reason}`);
        } catch (error) {
          console.warn(`APNs unreachable: ${error?.message}`);
        }
      }),
    ),
  );
  if (gone.size > 0) await db.batch([...gone].map((token) => db.prepare('DELETE FROM apns_devices WHERE token = ?').bind(token)));
  return { sent, gone: gone.size };
}
