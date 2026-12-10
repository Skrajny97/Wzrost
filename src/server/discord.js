// The draw on the game's Discord server (the author, 10.12.2026: „Trzeba
// też do oficjalnego Discorda dołączyć opcję codziennego losowania […]
// Nie wiem czy da się i jak to rozwiązać, ale nie chciałbym tego ręcznie
// musieć robić.” and „chodzi by on to klikał na discordzie to biorę udział
// poprzez jakiegoś bota”). The game's Discord application, its bot in the
// game's server, does it all by itself:
// - every minute (runDiscordDraws, the cron in index.js) it draws a day's
//   draw once its hour has come (community.discord.draw.hour, Polish
//   time): the winner's character gets its Punkty Czasu and the game's
//   chat says so, and on a Sunday the week's draw follows; then the bot
//   writes the winners in the server's channel, closes the draw's message
//   and posts the next day's draw with its button „Biorę udział”;
// - Discord sends each click of the button here (discordInteraction,
//   /api/discord/interactions, signed with the application's key): the
//   player takes part, and one whose Discord account is not linked to an
//   account of the game yet gets a link to the game (?discord=…) where,
//   signed in, it confirms the link (linkDiscord).
// A Discord account takes part once a day; only those linked when the draw
// comes are drawn, and the prize goes to the character the account plays
// then. Clicks come only while the draw is open, so the ones drawn are all
// there are. An account's first link also brings it Punkty Systemu, once
// (rewardStatements). The draw runs where the Worker has the application's
// public key (DISCORD_PUBLIC_KEY in wrangler.jsonc) and its bot's token
// (the secret DISCORD_BOT_TOKEN, which the deploy takes from GitHub's
// secrets); the tests give DISCORD_API and DISCORD_GATEWAY, a local
// Discord.

import { countedForm, discordDayWinner, discordDrawAt, discordWeekStart, discordWeekWinner, gendered } from '../engine/index.js';
import { assertion, raced } from './atomic.js';
import { content } from './content.js';
import { sha256Hex, toBase64Url, toHex } from './encoding.js';
import { ApiError, json, readBody, readJson } from './http.js';
import { numberText, runInLanguage } from './i18n.js';
import { requireSession } from './sessions.js';

const MINUTE = 60 * 1000;
// How long a failed look for the channel or a failed first connection to
// Discord's gateway waits for the next, and how long after its draw a
// result Discord does not take is given up.
const RETRY = 10 * MINUTE;
const GIVE_UP = 24 * 60 * MINUTE;
// The clicks are kept for the week's draw only (the Polityka prywatności:
// „dni z ostatniego tygodnia”).
const KEEP_ENTRIES = 7 * 24 * 60 * MINUTE;
// The most an interaction's body may have (Discord sends the clicked
// message with it).
const INTERACTION_BYTES = 64 * 1024;
// A signed interaction older or newer than this is refused.
const SIGNATURE_SECONDS = 10 * 60;
// An answer only the clicking player sees (Discord's "ephemeral" flag).
const EPHEMERAL = 64;

// Whether the bot draws here: the application's key and the bot's token.
export const discordDrawOn = (env) => Boolean(env.DISCORD_PUBLIC_KEY && env.DISCORD_BOT_TOKEN);

const rules = () => content().community.discord.draw;
const newSeed = () => toHex(crypto.getRandomValues(new Uint8Array(16)));
// A moment as Discord shows it, in the reader's own time and language: "t"
// the hour, "R" how long until it, "d" the date.
const stamp = (ms, style) => `<t:${Math.floor(ms / 1000)}:${style}>`;
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (whole, key) => (Object.hasOwn(values, key) ? String(values[key]) : whole));
// "60 Punktów Czasu", in the language of the moment.
const pointsText = (points) => `${numberText(points)} ${countedForm(points, rules().timePointForms)}`;
// A message for everyone on the server: Polish, and below it the same in
// English in Discord's small print.
const bothLanguages = (words) =>
  `${runInLanguage('pl', words)}\n\n${runInLanguage('en', words)
    .split('\n')
    .map((line) => `-# ${line}`)
    .join('\n')}`;

const setting = (db, key) => db.prepare('SELECT value FROM server_settings WHERE key = ?').bind(key).first('value');
const putSetting = (db, key, value) => db.prepare('INSERT INTO server_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').bind(key, value).run();

// A call of Discord's API as the bot: its answer, or an error with the
// answer's status.
async function discordApi(env, method, path, body) {
  const base = String(env.DISCORD_API ?? 'https://discord.com/api/v10').replace(/\/+$/, '');
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`,
      'Content-Type': 'application/json',
      'User-Agent': 'DiscordBot (https://insightrpg.com, 1)',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const error = new Error(`Discord ${method} ${path.replace(/\d{5,}/g, '…')}: ${response.status} ${data?.message ?? ''}`);
    error.status = response.status;
    throw error;
  }
  return data;
}

const fromHex = (text) => (typeof text === 'string' && /^(?:[0-9a-f]{2})+$/i.test(text) ? Uint8Array.from(text.match(/../g), (pair) => parseInt(pair, 16)) : null);

// Whether Discord signed the interaction: Ed25519 of its time and body
// with the application's key, as Discord's guide to interactions asks
// (an endpoint that takes a wrong signature is refused by Discord).
async function signedByDiscord(env, request, body, now) {
  const signature = fromHex(request.headers.get('X-Signature-Ed25519'));
  const key = fromHex(env.DISCORD_PUBLIC_KEY);
  const time = request.headers.get('X-Signature-Timestamp') ?? '';
  if (signature?.length !== 64 || key?.length !== 32 || !/^\d{1,12}$/.test(time)) return false;
  if (Math.abs(Number(time) - now / 1000) > SIGNATURE_SECONDS) return false;
  const signed = new Uint8Array(time.length + body.length);
  signed.set(new TextEncoder().encode(time));
  signed.set(body, time.length);
  try {
    const publicKey = await crypto.subtle.importKey('raw', key, { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'Ed25519' }, publicKey, signature, signed);
  } catch {
    return false;
  }
}

// POST /api/discord/interactions: what Discord sends, a check of the
// address (PING) or a click of the button; the answer is the message only
// the clicking player sees, in its Discord's language.
export async function discordInteraction({ request, env, now }) {
  if (!env.DISCORD_PUBLIC_KEY) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const body = await readBody(request, INTERACTION_BYTES);
  if (!(await signedByDiscord(env, request, body, now))) return new Response('invalid request signature', { status: 401 });
  let interaction;
  try {
    interaction = JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new ApiError(400, 'invalid_json', 'Nieprawidłowe dane żądania.');
  }
  if (interaction?.type === 1) return json({ type: 1 });
  const lang = String(interaction?.locale ?? '').startsWith('pl') ? 'pl' : 'en';
  return runInLanguage(lang, async () => json(await answerClick(env, interaction, now, new URL(request.url).origin)));
}

async function answerClick(env, interaction, now, origin) {
  const { texts, linkMinutes } = rules();
  const reply = (text, components) => ({ type: 4, data: { content: text, flags: EPHEMERAL, allowed_mentions: { parse: [] }, ...(components ? { components } : {}) } });
  const drawId = /^join:(\d{1,12})$/.exec(String(interaction?.data?.custom_id ?? ''))?.[1];
  const user = interaction?.member?.user ?? interaction?.user;
  const discordId = String(user?.id ?? '');
  if (interaction?.type !== 3 || !drawId || !/^\d{1,25}$/.test(discordId)) return reply(texts.broken);
  const db = env.DB;
  const draw = await db.prepare('SELECT id, ends_at, drawn_at FROM discord_draws WHERE id = ?').bind(Number(drawId)).first();
  if (!draw || draw.drawn_at !== null || now >= draw.ends_at) return reply(texts.closed);
  const values = { time: stamp(draw.ends_at, 't'), relative: stamp(draw.ends_at, 'R'), minutes: linkMinutes };
  const [entry, link] = await db.batch([
    db.prepare('INSERT OR IGNORE INTO discord_entries (draw_id, discord_id, at) VALUES (?, ?, ?)').bind(draw.id, discordId, now),
    db.prepare('SELECT 1 FROM discord_links WHERE discord_id = ?').bind(discordId),
  ]);
  if (link.results.length > 0) return reply(fill(entry.meta.changes > 0 ? texts.joined : texts.already, values));
  // Not linked yet: the click counts once the account is linked before the
  // draw; the link to the game is a new one each time, the one before it
  // gone.
  const token = toBase64Url(crypto.getRandomValues(new Uint8Array(24)));
  const name = String(user.global_name || user.username || discordId).slice(0, 100);
  await db.batch([
    db.prepare('DELETE FROM discord_link_tokens WHERE expires_at <= ? OR discord_id = ?').bind(now, discordId),
    db
      .prepare('INSERT INTO discord_link_tokens (token_hash, discord_id, name, expires_at) VALUES (?, ?, ?, ?)')
      .bind(await sha256Hex(token), discordId, name, now + linkMinutes * MINUTE),
  ]);
  return reply(fill(texts.unlinked, values), [{ type: 1, components: [{ type: 2, style: 5, label: texts.connect, url: `${origin}/?discord=${token}` }] }]);
}

// The Discord account linked to the account `userId`, or null.
async function linkedDiscord(db, userId) {
  const row = await db.prepare('SELECT name FROM discord_links WHERE user_id = ?').bind(userId).first();
  return row ? { name: row.name } : null;
}

// The Punkty Systemu for linking a Discord account (rewardStatements).
const linkReward = () => content().balance.account.discordSystemPoints;

// Punkty Systemu for linking a Discord account to the game (the author,
// 10.12.2026: „Przygotuj też jednorazową nagrodę za połączenie Discorda z
// grą 50 Punktów Systemu. Niech wejdzie każdemu kto już połączył konta i
// każdemu kto to zrobi.”), once an account (users.discord_rewarded_at),
// whichever Discord account and however many times it links: to the
// character the account plays, or to the first one it makes or chooses
// when it plays none, as a confirmed e-mail's (email.js). Statements for
// the end of a batch that pay only while the account has a Discord account
// linked and has not had them, so two batches at once pay once; the last
// one changes the account's row only when it paid. None while the reward
// is 0.
function rewardStatements(db, userId, now) {
  if (linkReward() <= 0) return [];
  const linked = 'EXISTS (SELECT 1 FROM discord_links WHERE user_id = ?1)';
  return [
    db
      .prepare(
        `UPDATE characters SET system_points = system_points + ?2, version = version + 1
         WHERE user_id = ?1 AND role = 'player' AND ${linked} AND EXISTS (SELECT 1 FROM users WHERE id = ?1 AND discord_rewarded_at IS NULL)`,
      )
      .bind(userId, linkReward()),
    db
      .prepare(
        `UPDATE users SET discord_rewarded_at = ?3,
           system_points_waiting = system_points_waiting + CASE WHEN EXISTS (SELECT 1 FROM characters WHERE user_id = ?1 AND role = 'player') THEN 0 ELSE ?2 END
         WHERE id = ?1 AND discord_rewarded_at IS NULL AND ${linked}`,
      )
      .bind(userId, linkReward(), now),
  ];
}

// Whether the batch whose last statements were `reward` paid.
const paidBy = (reward, results) => reward.length > 0 && results.at(-1).meta.changes === 1;

// The Discord account linked as the page shows it: its name, and the
// Punkty Systemu the link has just brought (`reward`), only in the answer
// of the request that paid them.
const linkView = (name, paid) => ({ name, ...(paid && { reward: linkReward() }) });

// The account's Discord for the page (/api/me and the sign-in): the
// Discord account linked (`discord`, or null), and whether the account has
// had its Punkty Systemu for linking one (`discordRewarded`; the Ustawienia
// name them while it has not). An account linked without them, before the
// reward came into the game or by the game's previous Worker while this
// one was being deployed (migrations/0200_discord_reward.sql), gets them
// now, once, and `discord.reward` says so.
export async function accountDiscord(db, userId, now) {
  const read = () => db.prepare('SELECT u.discord_rewarded_at, l.name FROM users u LEFT JOIN discord_links l ON l.user_id = u.id WHERE u.id = ?').bind(userId);
  let row = await read().first();
  let paid = false;
  if (row && row.name !== null && row.discord_rewarded_at === null) {
    const reward = rewardStatements(db, userId, now);
    if (reward.length > 0) {
      const results = await db.batch([...reward, read()]);
      paid = paidBy(reward, results.slice(0, -1));
      row = results.at(-1).results[0] ?? null;
    }
  }
  const linked = row && row.name !== null;
  return { discord: linked ? linkView(row.name, paid) : null, discordRewarded: Boolean(row && row.discord_rewarded_at !== null) };
}

const linkGone = () => new ApiError(410, 'discord_link_gone', 'Ten link już nie działa. Kliknij „Biorę udział” na Discordzie jeszcze raz, a bot da Ci nowy.');

async function linkToken(db, token, now) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(token)) throw linkGone();
  const row = await db.prepare('SELECT * FROM discord_link_tokens WHERE token_hash = ? AND expires_at > ?').bind(await sha256Hex(token), now).first();
  if (!row) throw linkGone();
  return row;
}

// POST /api/discord/link/check: the Discord account the bot's link names,
// for the question before the link, and the one linked to the account now.
export async function checkDiscordLink(context) {
  const session = await requireSession(context);
  const { token } = await readJson(context.request);
  const row = await linkToken(context.env.DB, token, context.now);
  return json({ name: row.name, linked: await linkedDiscord(context.env.DB, session.userId) });
}

// POST /api/discord/link: the bot's link confirmed by the account signed
// in. Either side's link before gives way; the account's first link
// brings its Punkty Systemu (`discord.reward`), in the same batch;
// `entered`: whether the account already takes part in the draw open now.
export async function linkDiscord(context) {
  const session = await requireSession(context);
  const { env, now } = context;
  const db = env.DB;
  const { token } = await readJson(context.request);
  const row = await linkToken(db, token, now);
  const reward = rewardStatements(db, session.userId, now);
  let results;
  try {
    results = await db.batch([
      assertion(db, 'EXISTS (SELECT 1 FROM discord_link_tokens WHERE token_hash = ? AND expires_at > ?)', [row.token_hash, now]),
      db.prepare('DELETE FROM discord_links WHERE discord_id = ? OR user_id = ?').bind(row.discord_id, session.userId),
      db.prepare('INSERT INTO discord_links (discord_id, user_id, name, linked_at) VALUES (?, ?, ?, ?)').bind(row.discord_id, session.userId, row.name, now),
      db.prepare('DELETE FROM discord_link_tokens WHERE token_hash = ?').bind(row.token_hash),
      ...reward,
    ]);
  } catch (error) {
    if (raced(error)) throw linkGone();
    throw error;
  }
  const entered = await db
    .prepare('SELECT 1 FROM discord_entries e JOIN discord_draws d ON d.id = e.draw_id WHERE e.discord_id = ? AND d.drawn_at IS NULL AND d.ends_at > ?')
    .bind(row.discord_id, now)
    .first();
  return json({ discord: linkView(row.name, paidBy(reward, results)), entered: Boolean(entered) });
}

// DELETE /api/discord/link: the account's Discord account unlinked.
export async function unlinkDiscord(context) {
  const session = await requireSession(context);
  await context.env.DB.prepare('DELETE FROM discord_links WHERE user_id = ?').bind(session.userId).run();
  return json({ discord: null });
}

// The cron's minute: the draws whose hour has come drawn (even while
// Discord does not answer), then Discord's side of them, and the open
// draw's message.
export async function runDiscordDraws(env, now) {
  if (!discordDrawOn(env)) return;
  const db = env.DB;
  const { results: due } = await db.prepare('SELECT * FROM discord_draws WHERE drawn_at IS NULL AND ends_at <= ? ORDER BY ends_at').bind(now).all();
  for (const draw of due) await settleDraw(db, draw, now);
  if (due.length > 0) {
    await db.prepare('DELETE FROM discord_entries WHERE draw_id IN (SELECT id FROM discord_draws WHERE drawn_at IS NOT NULL AND ends_at < ?)').bind(now - KEEP_ENTRIES).run();
  }
  if (!(await gatewayReady(env, now))) return;
  const { results: drawn } = await db.prepare('SELECT * FROM discord_draws WHERE drawn_at IS NOT NULL AND announced_at IS NULL ORDER BY ends_at').all();
  for (const draw of drawn) {
    // One draw Discord does not take keeps none of the others back.
    try {
      await announce(env, draw, now);
    } catch (error) {
      console.error(error);
    }
  }
  await postOpenDraw(env, now);
}

// A draw drawn, once: the day's winner among the linked accounts that took
// part, each as likely, and on a Sunday the week's, a ticket for each day
// of the week an account took part in, both from the draw's own seed. Each
// winner's character gets its points and the game's chat says so in each
// language's channel (as the Loteria's, casino.js). All of it or nothing,
// and only while nothing drew it and the winners still play those
// characters; otherwise the next minute draws it anew.
async function settleDraw(db, draw, now) {
  const { daily, weekly } = rules();
  const eligible = "JOIN discord_links l ON l.discord_id = e.discord_id JOIN characters c ON c.user_id = l.user_id AND c.role = 'player'";
  const { results: players } = await db
    .prepare(`SELECT e.discord_id, c.id AS character_id, c.name, c.appearance FROM discord_entries e ${eligible} WHERE e.draw_id = ? AND e.at < ? ORDER BY e.discord_id`)
    .bind(draw.id, draw.ends_at)
    .all();
  const seed = newSeed();
  const winners = [];
  const day = discordDayWinner(players.length, seed);
  if (day !== null) winners.push({ ...players[day], weekly: 0, points: daily });
  if (discordDrawAt(draw.ends_at - 1, content()).sunday) {
    const { results: tickets } = await db
      .prepare(
        `SELECT e.discord_id, COUNT(*) AS tickets, c.id AS character_id, c.name, c.appearance
         FROM discord_entries e JOIN discord_draws d ON d.id = e.draw_id ${eligible}
         WHERE d.day >= ? AND d.day <= ? AND e.at < d.ends_at
         GROUP BY e.discord_id, c.id ORDER BY e.discord_id`,
      )
      .bind(discordWeekStart(draw.ends_at, content()), draw.day)
      .all();
    const week = discordWeekWinner(tickets, seed);
    if (week !== null) winners.push({ ...tickets[week], weekly: 1, points: weekly });
  }
  const channels = content().chat.channels;
  const said = [{ channel: channels[0].id, language: 'pl' }, ...channels.filter((one) => one.language && one.language !== 'pl').map((one) => ({ channel: one.id, language: one.language }))];
  const announcement = (winner) =>
    gendered(winner.weekly ? rules().texts.announceWeekly : rules().texts.announce, winner.appearance)
      .replaceAll('{name}', winner.name)
      .replaceAll('{points}', pointsText(winner.points));
  try {
    await db.batch([
      assertion(db, 'EXISTS (SELECT 1 FROM discord_draws WHERE id = ? AND drawn_at IS NULL)', [draw.id]),
      db.prepare('UPDATE discord_draws SET drawn_at = ?, entries = ?, seed = ? WHERE id = ?').bind(now, players.length, seed, draw.id),
      ...winners.flatMap((winner) => [
        assertion(db, "EXISTS (SELECT 1 FROM characters WHERE id = ? AND role = 'player')", [winner.character_id]),
        db
          .prepare('INSERT INTO discord_wins (draw_id, weekly, discord_id, character_id, name, points) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(draw.id, winner.weekly, winner.discord_id, winner.character_id, winner.name, winner.points),
        db.prepare('UPDATE characters SET time_points = time_points + ? WHERE id = ?').bind(winner.points, winner.character_id),
        ...said.map(({ channel, language }) =>
          db
            .prepare(
              `INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at, system)
               SELECT ?, user_id, id, name, level, class_id, ?, ?, 1 FROM characters WHERE id = ?`,
            )
            .bind(channel, runInLanguage(language, () => announcement(winner)), now, winner.character_id),
        ),
      ]),
    ]);
  } catch (error) {
    if (raced(error)) return;
    throw error;
  }
}

// A draw taken for a minute's job writing to Discord while `waiting` (SQL)
// still holds, so that two jobs never post the same message; a job that
// died lets it go a minute later. The draw as it is then, or null.
async function claim(db, id, now, waiting) {
  const { meta } = await db
    .prepare(`UPDATE discord_draws SET busy_until = ? WHERE id = ? AND ${waiting} AND (busy_until IS NULL OR busy_until <= ?)`)
    .bind(now + MINUTE, id, now)
    .run();
  return meta.changes > 0 ? db.prepare('SELECT * FROM discord_draws WHERE id = ?').bind(id).first() : null;
}
const release = (db, id) => db.prepare('UPDATE discord_draws SET busy_until = NULL WHERE id = ?').bind(id).run();

// A drawn draw on Discord: the winners in a message of their own, which
// Discord tells them of, and the draw's message closed, without its button.
// A draw without a message (the bot could not post it, so nobody took
// part) or one Discord does not take for a day is left as it is.
async function announce(env, found, now) {
  const db = env.DB;
  if (!found.message_id || now - found.drawn_at > GIVE_UP) {
    await db.prepare('UPDATE discord_draws SET announced_at = ? WHERE id = ?').bind(now, found.id).run();
    return;
  }
  const draw = await claim(db, found.id, now, 'announced_at IS NULL');
  if (!draw) return;
  try {
    const { results: wins } = await db.prepare('SELECT discord_id, weekly, points FROM discord_wins WHERE draw_id = ? ORDER BY weekly').bind(draw.id).all();
    if (wins.length > 0 && !draw.result_id) {
      const result = await discordApi(env, 'POST', `/channels/${draw.channel_id}/messages`, {
        content: bothLanguages(() =>
          wins.map((win) => fill(win.weekly ? rules().texts.resultWeekly : rules().texts.result, { winner: `<@${win.discord_id}>`, points: pointsText(win.points) })).join('\n'),
        ),
        allowed_mentions: { users: [...new Set(wins.map((win) => win.discord_id))] },
        message_reference: { message_id: draw.message_id, fail_if_not_exists: false },
      });
      await db.prepare('UPDATE discord_draws SET result_id = ? WHERE id = ?').bind(String(result.id), draw.id).run();
    }
    try {
      await discordApi(env, 'PATCH', `/channels/${draw.channel_id}/messages/${draw.message_id}`, {
        content: bothLanguages(() => fill(draw.entries > 0 ? rules().texts.ended : rules().texts.nobody, { date: stamp(draw.ends_at, 'd'), count: numberText(draw.entries) })),
        components: [],
        allowed_mentions: { parse: [] },
      });
    } catch (error) {
      // A message someone deleted: nothing to close.
      if (error.status !== 404) throw error;
    }
    await db.prepare('UPDATE discord_draws SET announced_at = ? WHERE id = ?').bind(now, draw.id).run();
  } finally {
    await release(db, draw.id);
  }
}

// The open draw's message with its button, posted once in the draw's
// channel, with the week's draw named under it.
async function postOpenDraw(env, now) {
  const db = env.DB;
  const open = discordDrawAt(now, content());
  const kept = await db.prepare('SELECT * FROM discord_draws WHERE day = ?').bind(open.day).first();
  if (kept && (kept.posted_at !== null || kept.drawn_at !== null)) return;
  const channel = await drawChannel(env, now);
  if (!channel) return;
  if (!kept) await db.prepare('INSERT OR IGNORE INTO discord_draws (day, ends_at) VALUES (?, ?)').bind(open.day, open.endsAt).run();
  const id = kept?.id ?? (await db.prepare('SELECT id FROM discord_draws WHERE day = ?').bind(open.day).first('id'));
  const draw = await claim(db, id, now, 'posted_at IS NULL AND drawn_at IS NULL');
  if (!draw) return;
  try {
    const message = await discordApi(env, 'POST', `/channels/${channel}/messages`, {
      content: bothLanguages(() => {
        const { texts } = rules();
        const values = { points: pointsText(rules().daily), time: stamp(draw.ends_at, 't'), relative: stamp(draw.ends_at, 'R') };
        return `${fill(texts.post, values)}\n${fill(open.sunday ? texts.weeklyToday : texts.weekly, { points: pointsText(rules().weekly) })}`;
      }),
      allowed_mentions: { parse: [] },
      components: [{ type: 1, components: [{ type: 2, style: 1, custom_id: `join:${draw.id}`, label: rules().texts.button }] }],
    });
    await db.prepare('UPDATE discord_draws SET channel_id = ?, message_id = ?, posted_at = ? WHERE id = ?').bind(channel, String(message.id), now, draw.id).run();
  } catch (error) {
    // A channel gone or closed to the bot is looked for anew.
    if (error.status === 403 || error.status === 404) await putSetting(db, 'discord_channel', `wait:${now + RETRY}`);
    throw error;
  } finally {
    await release(db, draw.id);
  }
}

// The channel of the draws: the first text channel whose name has
// community.discord.draw.channel in it, in a server the bot is in, kept
// once found; while there is none, looked for every RETRY.
async function drawChannel(env, now) {
  const db = env.DB;
  const kept = await setting(db, 'discord_channel');
  if (kept && !kept.startsWith('wait:')) return kept;
  if (kept && now < Number(kept.slice(5))) return null;
  await putSetting(db, 'discord_channel', `wait:${now + RETRY}`);
  const name = rules().channel;
  for (const guild of (await discordApi(env, 'GET', '/users/@me/guilds')) ?? []) {
    const channels = (await discordApi(env, 'GET', `/guilds/${guild.id}/channels`)) ?? [];
    const found = channels.filter((one) => one.type === 0 && String(one.name).includes(name)).sort((a, b) => a.position - b.position)[0];
    if (found) {
      await putSetting(db, 'discord_channel', String(found.id));
      return String(found.id);
    }
  }
  return null;
}

// A bot connects to Discord's gateway once before it may post messages
// (Discord's guide to messages): its first connection, kept once it went
// well, tried again every RETRY while it does not.
async function gatewayReady(env, now) {
  const db = env.DB;
  const kept = await setting(db, 'discord_gateway');
  if (kept === 'ready') return true;
  if (kept !== null && now < Number(kept)) return false;
  await putSetting(db, 'discord_gateway', String(now + RETRY));
  if (!(await identify(env))) return false;
  await putSetting(db, 'discord_gateway', 'ready');
  return true;
}

// The gateway's greeting (HELLO) answered with the bot's IDENTIFY, without
// any of its events (intents 0), and closed once Discord says READY.
async function identify(env) {
  const gateway = String(env.DISCORD_GATEWAY ?? 'https://gateway.discord.gg').replace(/\/+$/, '');
  const response = await fetch(`${gateway}/?v=10&encoding=json`, { headers: { Upgrade: 'websocket' } });
  const socket = response.webSocket;
  if (!socket) return false;
  socket.accept();
  return new Promise((resolve) => {
    let done = false;
    const finish = (ready) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        socket.close(1000, 'done');
      } catch {
        // Closed already.
      }
      resolve(ready);
    };
    const timer = setTimeout(() => finish(false), 15000);
    socket.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (message?.op === 10) {
        socket.send(JSON.stringify({ op: 2, d: { token: env.DISCORD_BOT_TOKEN, intents: 0, properties: { os: 'linux', browser: 'insight', device: 'insight' } } }));
      } else if (message?.op === 0 && message.t === 'READY') finish(true);
      else if (message?.op === 9) finish(false);
    });
    socket.addEventListener('close', () => finish(false));
    socket.addEventListener('error', () => finish(false));
  });
}
