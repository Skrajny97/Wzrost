// Phone notifications: the end of an exploration, of a build, and a full
// store (src/engine/notifications.js says when and in what words), a tag in
// a guild's chat and a private message (mentions.js), the start of the
// guild's rally (guild-rally.js, 1199 A) and what comes to its Opiekun
// (guild-keeper.js). The
// switch in the settings asks the phone for permission and hands the server
// its push subscription; every minute the cron trigger (wrangler.jsonc)
// takes the minute that passed and sends what came due in it to the phones
// of those players. The service worker (src/client/sw.js) shows them; to the
// iPhone app they go through Apple (apns.js). The
// cron runs outside any request, so each player's are written in the
// language of its account (users.language, i18n.js); a test notification
// in the language of the page that asks for it.
//
// The phones are the account's, so the game's own server has them all (door.js).
// What comes due on another server of the game it asks of that one every
// minute, and sends it too, with that server's name in its title.

import { notificationsDue } from '../engine/index.js';
import { PHONES, sendToIphones } from './apns.js';
import { say } from '../engine/text.js';
import { content, contentIn } from './content.js';
import { tell } from './door.js';
import { fromBase64Url } from './encoding.js';
import { thisServer } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { applicationNotices } from './guild-applications.js';
import { keeperNotices } from './guild-keeper.js';
import { rallyNotices } from './guild-rally.js';
import { invasionNotices } from './invasions.js';
import { waitingBehind } from './work-orders.js';
import { accountLanguage } from './i18n.js';
import { mentionNotices, privateNotices } from './mentions.js';
import { requireSession } from './sessions.js';
import { createVapidKeys, sendPush, vapidAuthorization } from './webpush.js';

// The push services of browsers that have them: Google's (Chrome, Edge,
// Samsung Internet, Opera on Android), Apple's (Safari), Mozilla's (Firefox)
// and Microsoft's (Edge on Windows). The server sends nowhere else.
const PUSH_HOSTS = ['.googleapis.com', '.push.apple.com', '.mozilla.com', '.notify.windows.com'];
// An account keeps its newest few phones and browsers.
const MAX_SUBSCRIPTIONS = 10;
// How long a push service keeps a message for a phone that is off.
const MESSAGE_TTL_SECONDS = 6 * 3600;
// The news is the player's to act on, so it wakes a sleeping phone at once
// rather than when the phone wakes up by itself, maybe hours later.
const URGENCY = 'high';
// How often a phone may ask for a test notification.
const TEST_EVERY_MS = 30000;
// How long a subscription the push service has given up on is kept, so that
// its phone learns it and makes a new one.
const GONE_KEPT_MS = 30 * 24 * 3600000;
// The first run looks at the last minute. After a break (a failed run) the
// next one looks back at most this far: older news would only come late.
const FIRST_WINDOW_MS = 60000;
const MAX_WINDOW_MS = 15 * 60000;

const unsupported = () => new ApiError(400, 'invalid_subscription', 'Ta przeglądarka nie obsługuje powiadomień gry.');

// The public key the phone subscribes with.
export async function pushKey(context) {
  await requireSession(context);
  return json({ key: (await vapidKeys(context.env.DB)).publicKey });
}

// The phone's subscription, as PushSubscription.toJSON() gives it. A phone
// already known moves to the account signed in now. One its push service
// has given up on stays given up (`gone`): the phone, which hands it in on
// every start, makes a new one instead (push.js in the client), so the
// player need not switch anything off and on again.
export async function subscribePush(context) {
  const session = await requireSession(context);
  const { endpoint, keys } = await readJson(context.request);
  // The phone's public key: an uncompressed point of P-256.
  const phoneKey = keyOf(keys?.p256dh, 65);
  if (!pushAddress(endpoint, context.env) || phoneKey?.[0] !== 4 || !keyOf(keys?.auth, 16)) throw unsupported();
  const db = context.env.DB;
  const known = await db.prepare('SELECT gone_at FROM push_subscriptions WHERE endpoint = ?').bind(endpoint).first();
  if (known && known.gone_at !== null) return json({ ok: false, gone: true });
  await db.batch([
    db
      .prepare(
        `INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (endpoint) DO UPDATE
           SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = excluded.created_at`,
      )
      .bind(endpoint, session.userId, keys.p256dh, keys.auth, context.now),
    db
      .prepare(
        `DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint NOT IN
           (SELECT endpoint FROM push_subscriptions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?)`,
      )
      .bind(session.userId, session.userId, MAX_SUBSCRIPTIONS),
  ]);
  return json({ ok: true });
}

export async function unsubscribePush(context) {
  const session = await requireSession(context);
  const { endpoint } = await readJson(context.request);
  if (typeof endpoint !== 'string') throw unsupported();
  await context.env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?').bind(endpoint, session.userId).run();
  return json({ ok: true });
}

// A test notification to the phone that asks for it (Ustawienia, "Wyślij
// próbne powiadomienie"), sent at once. It shows even while the game is open
// (`always`, sw.js), and the push service's answer comes back, so the player
// sees where the way to the phone breaks: "sent" (the service took it),
// "gone" (the service no longer knows the phone, and nothing goes to it),
// "failed" with the service's status (0: unreachable), "unknown" (the server
// has no such phone of this account) or "wait" (one a half minute).
export async function testPush(context) {
  const session = await requireSession(context);
  const { endpoint } = await readJson(context.request);
  if (typeof endpoint !== 'string') throw unsupported();
  const db = context.env.DB;
  const subscription = await db
    .prepare('SELECT endpoint, p256dh, auth, tested_at, gone_at FROM push_subscriptions WHERE endpoint = ? AND user_id = ?')
    .bind(endpoint, session.userId)
    .first();
  if (!subscription) return json({ result: 'unknown' });
  if (subscription.gone_at !== null) return json({ result: 'gone' });
  if (subscription.tested_at !== null && context.now - subscription.tested_at < TEST_EVERY_MS) return json({ result: 'wait' });
  // The half minute is taken in the write itself, so of the taps sent at the
  // same moment one sends (the code review, 12.11.2026: each of them passed
  // the check above, and each made the server sign and send a message).
  const taken = await db
    .prepare('UPDATE push_subscriptions SET tested_at = ? WHERE endpoint = ? AND user_id = ? AND gone_at IS NULL AND (tested_at IS NULL OR tested_at <= ?)')
    .bind(context.now, endpoint, session.userId, context.now - TEST_EVERY_MS)
    .run();
  if (taken.meta.changes !== 1) return json({ result: 'wait' });
  const message = { title: say(content().texts, 'pushTestTitle', 0), body: say(content().texts, 'pushTestBody', 0), tag: 'test', url: '#/walka', at: context.now, always: true };
  let status = 0;
  try {
    const authorization = await vapidAuthorization(endpoint, await vapidKeys(db), context.now);
    status = await sendPush(subscription, message, { authorization, ttl: 60, topic: 'test', urgency: URGENCY });
  } catch (error) {
    console.warn(`Push test: ${new URL(endpoint).host} unreachable: ${error?.message}`);
  }
  if (status === 404 || status === 410) {
    await db.prepare('UPDATE push_subscriptions SET gone_at = ? WHERE endpoint = ?').bind(context.now, endpoint).run();
    return json({ result: 'gone' });
  }
  if (status >= 200 && status < 300) return json({ result: 'sent' });
  console.warn(`Push test: ${new URL(endpoint).host} answered ${status}.`);
  return json({ result: 'failed', status });
}

// The cron run at `now`: the notifications that came due since the last run
// go to the phones of their players. A run takes its stretch of time first,
// so two runs never send the same news. Returns how many messages the push
// services took and how many subscriptions they no longer know. Another
// server of the game has no phones, and leaves its stretch to noticesThere.
export async function sendNotifications(env, now) {
  const db = env.DB;
  const from = thisServer() === '0' ? await claimWindow(db, now) : null;
  if (from === null) return { sent: 0, gone: 0 };
  const subscriptions = (await db.prepare('SELECT endpoint, user_id, p256dh, auth FROM push_subscriptions WHERE gone_at IS NULL').all()).results;
  if (subscriptions.length === 0 && !(await db.prepare('SELECT 1 FROM apns_devices LIMIT 1').first())) return { sent: 0, gone: 0 };
  // The game's own first, so they never wait for the other server.
  const away = await phonesElsewhere(env);
  const own = await noticesDue(db, from, now);
  const here = await deliver(env, subscriptions, new Map([...own].map(([userId, notices]) => [userId, away.has(userId) ? notices.map((one) => ({ ...one, url: placeOn(thisServer(), one.url) })) : notices])), now);
  const there = await deliver(env, subscriptions, await noticesElsewhere(env, away, now), now);
  return { sent: here.sent + there.sent, gone: here.gone + there.gone };
}

// A place of the game (#/walka) on one of its servers (src/client/server.js).
const placeOn = (server, url) => url.replace('#/', `#/s${server}/`);

// The accounts with a phone that have been to the game's other server. Each of
// their notices leads to its own one, whichever the page plays on. Everybody
// else's lead where they always have: a copy of the page from before the
// servers, as in an iPhone app not yet brought up to date, knows no address
// with a server and would open the game's first screen instead.
async function phonesElsewhere(env) {
  if (!env.S1) return new Set();
  const { results } = await env.DB.prepare(`SELECT id FROM users WHERE servers IS NOT NULL AND id IN (${PHONES})`).all();
  return new Set(results.map(({ id }) => id));
}

// What came due on the game's other server, asked of it for the accounts
// `away`; while there are none nobody is asked.
async function noticesElsewhere(env, away, now) {
  return new Map(away.size > 0 ? await tell(env.S1, 'notices', { now, phones: [...away] }) : []);
}

// That server's side of it (behind-door.js), for the accounts `phones`: what
// came due since it was last asked. Each notice says in its title which server
// it is from, leads to its place there, and has a tag of its own, so it never
// takes the place of the other server's.
export async function noticesThere({ DB: db }, { now, phones }) {
  const from = await claimWindow(db, now);
  if (from === null) return [];
  // Whose news is worth looking for (PHONES).
  await db.prepare("INSERT INTO server_settings (key, value) VALUES ('phones', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value WHERE value != excluded.value").bind(JSON.stringify(phones)).run();
  const due = await noticesDue(db, from, now);
  const { results } = await db.prepare('SELECT id, language FROM users WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify([...due.keys()])).all();
  const languages = new Map(results.map(({ id, language }) => [id, accountLanguage(language)]));
  const server = thisServer();
  return [...due].map(([userId, notices]) => {
    const { texts } = contentIn(languages.get(userId));
    return [userId, notices.map((one) => ({ ...one, title: say(texts, 'pushServer', 0, { title: one.title, server }), tag: `s${server}-${one.tag}`, url: placeOn(server, one.url) }))];
  });
}

// Everything that came due between `from` and `now`: Map of user id → notices.
async function noticesDue(db, from, now) {
  const due = await notificationsByUser(db, from, now);
  // The tags in the chat and the private messages made meanwhile
  // (mentions.js), the guilds' rallies started meanwhile (guild-rally.js), the
  // applications to the guilds (guild-applications.js) and what came to the guilds'
  // Opiekunowie (guild-keeper.js).
  for (const [userId, notices] of [...(await mentionNotices(db, from, now)), ...(await privateNotices(db, from, now)), ...(await rallyNotices(db, from, now)), ...(await keeperNotices(db, from, now)), ...(await applicationNotices(db, from, now))]) {
    due.set(userId, [...(due.get(userId) ?? []), ...notices]);
  }
  // The last fights of Najazdy (invasions.js); the explorer's takes the
  // place of the word that its exploration has ended, which has the same tag.
  for (const [userId, notices] of await invasionNotices(db, from, now)) {
    due.set(userId, [...(due.get(userId) ?? []).filter((one) => !notices.some((notice) => notice.tag === one.tag)), ...notices]);
  }
  return due;
}

// The notices of `due` sent to their players' phones and browsers.
async function deliver(env, subscriptions, due, now) {
  if (due.size === 0) return { sent: 0, gone: 0 };
  const db = env.DB;
  const keys = await vapidKeys(db);
  // One signature for each push service in a run.
  const signatures = new Map();
  const authorization = (endpoint) => {
    const origin = new URL(endpoint).origin;
    if (!signatures.has(origin)) signatures.set(origin, vapidAuthorization(endpoint, keys, now));
    return signatures.get(origin);
  };
  let sent = 0;
  const gone = new Set();
  await Promise.all(
    subscriptions.flatMap((subscription) =>
      (due.get(subscription.user_id) ?? []).map(async ({ tag, url, at, title, body }) => {
        try {
          const status = await sendPush(subscription, { title, body, tag, url, at }, { authorization: await authorization(subscription.endpoint), ttl: MESSAGE_TTL_SECONDS, topic: tag, urgency: URGENCY });
          if (status === 404 || status === 410) gone.add(subscription.endpoint);
          else if (status >= 200 && status < 300) sent += 1;
          else console.warn(`Push: ${new URL(subscription.endpoint).host} answered ${status}.`);
        } catch (error) {
          console.warn(`Push: ${new URL(subscription.endpoint).host} unreachable: ${error?.message}`);
        }
      }),
    ),
  );
  // Given up on, a subscription stays a while to tell its phone so; after
  // that, a phone that hands it in again has it given up on once more.
  if (gone.size > 0) {
    await db.batch([
      ...[...gone].map((endpoint) => db.prepare('UPDATE push_subscriptions SET gone_at = ? WHERE endpoint = ?').bind(now, endpoint)),
      db.prepare('DELETE FROM push_subscriptions WHERE gone_at < ?').bind(now - GONE_KEPT_MS),
    ]);
  }
  const iphones = await sendToIphones(env, due, now);
  return { sent: sent + iphones.sent, gone: gone.size + iphones.gone };
}

// The start of this run's stretch of time, or null when another run has
// taken it.
async function claimWindow(db, now) {
  const last = await db.prepare("SELECT value FROM server_settings WHERE key = 'push_checked_at'").first('value');
  if (last !== null && Number(last) >= now) return null;
  const claimed =
    last === null
      ? await db.prepare("INSERT INTO server_settings (key, value) VALUES ('push_checked_at', ?) ON CONFLICT (key) DO NOTHING").bind(String(now)).run()
      : await db.prepare("UPDATE server_settings SET value = ? WHERE key = 'push_checked_at' AND value = ?").bind(String(now), last).run();
  if (claimed.meta.changes !== 1) return null;
  return Math.max(last === null ? now - FIRST_WINDOW_MS : Number(last), now - MAX_WINDOW_MS);
}

// The players with a phone signed up, each with what came due between
// `from` and `to`: Map of user id → notifications.
async function notificationsByUser(db, from, to) {
  const subscribed = `role = 'player' AND user_id IN (${PHONES})`;
  const producing = content().buildings.filter((building) => building.effect.kind === 'production').map((building) => building.id);
  // One notice for a whole queue of orders in the Profesje, as its last one
  // ends (work-orders.js).
  const ending = (table) =>
    db
      .prepare(`SELECT a.character_id, a.kind, a.region_id, a.ends_at FROM ${table} a WHERE a.ends_at > ? AND a.ends_at <= ? AND a.character_id IN (SELECT id FROM characters WHERE ${subscribed}) AND NOT ${waitingBehind(table)}`)
      .bind(from, to);
  const [characters, activities, avatarActivities, avatar2Activities, buildings] = await db.batch([
    // With the Zbieracz Systemu (collector_at) no store stands full. The
    // account's language, for the words.
    db.prepare(`SELECT id, user_id, level, build_queue, collector_at, (SELECT language FROM users WHERE users.id = characters.user_id) AS language FROM characters WHERE ${subscribed}`),
    ending('activities'),
    // The works of the Awatar Systemu (avatar.js) and of the second (1066).
    ending('avatar_activities'),
    ending('avatar2_activities'),
    // The production buildings for their stores, the others only when a
    // build of theirs ends now.
    db
      .prepare(
        `SELECT character_id, building_id, level, started_at, ends_at, collected_at FROM buildings
         WHERE character_id IN (SELECT id FROM characters WHERE ${subscribed})
           AND (building_id IN (${producing.map(() => '?').join(', ') || "''"}) OR (ends_at > ? AND ends_at <= ?))`,
      )
      .bind(...producing, from, to),
  ]);
  const players = new Map(
    characters.results.map((row) => [
      row.id,
      { userId: row.user_id, language: accountLanguage(row.language), level: row.level, activity: null, avatarActivity: null, avatar2Activity: null, buildings: {}, queue: JSON.parse(row.build_queue ?? '[]'), collector: Boolean(row.collector_at) },
    ]),
  );
  for (const [rows, key] of [
    [activities.results, 'activity'],
    [avatarActivities.results, 'avatarActivity'],
    [avatar2Activities.results, 'avatar2Activity'],
  ]) {
    for (const row of rows) {
      const player = players.get(row.character_id);
      // region_id holds the inner region (or a whole region, from before them).
      if (player) player[key] = { kind: row.kind, areaId: row.region_id, endsAt: row.ends_at };
    }
  }
  for (const row of buildings.results) {
    const player = players.get(row.character_id);
    if (player) player.buildings[row.building_id] = { level: row.level, startedAt: row.started_at, endsAt: row.ends_at, collectedAt: row.collected_at };
  }
  const due = new Map();
  for (const player of players.values()) {
    const notifications = notificationsDue(player, from, to, contentIn(player.language));
    if (notifications.length > 0) due.set(player.userId, notifications);
  }
  return due;
}

// The game's signing keys: made by the first call that needs them and kept
// in the database. When two calls meet, the pair saved first stays.
async function vapidKeys(db) {
  const read = () => db.prepare("SELECT value FROM server_settings WHERE key = 'vapid'").first('value');
  let stored = await read();
  if (stored === null) {
    await db.prepare("INSERT INTO server_settings (key, value) VALUES ('vapid', ?) ON CONFLICT (key) DO NOTHING").bind(JSON.stringify(await createVapidKeys())).run();
    stored = await read();
  }
  return JSON.parse(stored);
}

// The subscription's address, when it leads to a known push service. Tests
// send to a stand-in on their own machine (PUSH_TEST_HOSTS); without one no
// empty name passes (the code review: "data:" and "file:" addresses, which
// have no host, slipped through).
function pushAddress(value, env) {
  if (typeof value !== 'string' || value.length > 1024) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if ((env.PUSH_TEST_HOSTS ?? '').split(',').filter(Boolean).includes(url.hostname)) return url;
  return url.protocol === 'https:' && PUSH_HOSTS.some((suffix) => url.hostname.endsWith(suffix)) ? url : null;
}

// A key of the subscription in base64url, when it has `length` bytes.
function keyOf(value, length) {
  if (typeof value !== 'string' || value.length > 128) return null;
  try {
    const bytes = fromBase64Url(value);
    return bytes.length === length ? bytes : null;
  } catch {
    return null;
  }
}
