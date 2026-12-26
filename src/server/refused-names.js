// The names the game does not allow (the author, 22.12.2026: „spróbuj zrobić
// cenzurę na takie a aktualnie założone rozkaż zmienić graczom/liderom
// gildii przy pierwszym zalogowaniu”; data/names.json, names.js in the
// engine; DECISIONS.md, "Cenzura nazw"), and those the author orders changed
// in the Panel Autora (author-names.js).
//
// The one place of it is the name's own row: a name refused moves to
// refused_names (migration 0210), and the character or the guild takes a
// neutral name with its number („Postać 12”), the account none. Every
// screen reads the names from those rows, so everyone sees the neutral one
// at once, and what keeps a copy of a name (the chat's messages, the open
// offers, the chest's log, the guilds' matches) gets it too. Only the
// playbacks of fights already fought keep the old one, until they lapse.
// While it waits, its player (a guild's leader) chooses a new name first:
// every other action is refused (renameFirst), and the page shows a window
// that cannot be closed (src/client/rename.js). After `awayDays` days
// without the player the System gives a name itself, and an account stays
// without one; the author may do it sooner, with a name of his own or one
// the System draws (giveNewName; the author, 22.12.2026: „Pozwól mi ręcznie
// wymusić zmianę nazwy przed upływem dwóch tygodni nielogowania się do
// gry”).

import { createRng, refusedNameKind } from '../engine/index.js';
import { assertion, raced } from './atomic.js';
import { content } from './content.js';
import { ApiError } from './http.js';
import { accountLanguage, runInLanguage } from './i18n.js';
import { looksLike, nameKey } from './names.js';

const DAY = 24 * 3600000;
const rules = () => content().names;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));

// --- What waits, and the gate --------------------------------------------

// SQL for the names the player of the account `user` has to change, as JSON
// ([{ kind, name }]): the played character's, the account's own, and those
// of the guild it leads. Only an account with a character in play has any,
// as the page asks for them in the game.
export const waitingNamesSql = (user) => `(WITH me AS (SELECT id, user_id FROM characters WHERE user_id = ${user} AND role = 'player'),
    mine AS (SELECT 'character' AS kind, id FROM me UNION ALL SELECT 'account', user_id FROM me
      UNION ALL SELECT k.value, m.guild_id FROM me JOIN guild_members m ON m.character_id = me.id AND m.role = 'leader' JOIN json_each('["guild","tag"]') k)
  SELECT json_group_array(json_object('kind', r.kind, 'name', r.name)) FROM mine CROSS JOIN refused_names r ON r.kind = mine.kind AND r.subject_id = mine.id AND r.ended_at IS NULL)`;

// What a player may still do with a name to change: change it, play another
// character or remove this one, report a mistake; and what the page sends by
// itself, the minute of play and the narrator's cards.
const FREE = new Set(['/api/character/name', '/api/account/name', '/api/guild/name', '/api/characters/choose', '/api/bug-reports', '/api/play', '/api/tutorial']);

// Refuses any other action until the names that wait are changed.
export function renameFirst({ request }, waiting) {
  if (waiting.length === 0 || request.method === 'GET') return;
  const { pathname } = new URL(request.url);
  if (FREE.has(pathname) || (request.method === 'DELETE' && pathname === '/api/character')) return;
  throw new ApiError(409, 'rename_first', rules().texts.first);
}

// Throws for a name the author ordered this player or guild to change: it
// cannot be taken again. `kinds`: of a person (character, account), a guild
// or a tag.
export async function refuseOrdered(db, kinds, { userId, guildId = 0 }, name) {
  const { results } = await db
    .prepare(
      `SELECT name FROM refused_names WHERE source = 'author' AND COALESCE(outcome, '') != 'withdrawn' AND kind IN (${kinds.map(() => '?').join(', ')})
         AND (user_id = ? OR (kind IN ('guild', 'tag') AND subject_id = ?))`,
    )
    .bind(...kinds, userId, guildId)
    .all();
  if (results.some((row) => looksLike(row.name, name))) {
    const tag = kinds.includes('tag');
    throw new ApiError(400, tag ? 'invalid_tag' : 'invalid_name', tag ? rules().texts.againTag : rules().texts.again);
  }
}

// The statement that ends the wait of a name, once a new one took its place.
export const endWait = (db, kind, id, outcome, now) => db.prepare('UPDATE refused_names SET ended_at = ?, outcome = ? WHERE kind = ? AND subject_id = ? AND ended_at IS NULL').bind(now, outcome, kind, id);

// The line a guild's members see while its leader has its name or its tag to
// change, or null.
export const guildRenaming = async (db, guildId) => guildRenamingLine(await guildRenamingAsked(db, guildId).first());
// The question of it, to ask with others at once, and what its row says.
export const guildRenamingAsked = (db, guildId) => db.prepare("SELECT MIN(kind) AS kind FROM refused_names WHERE kind IN ('guild', 'tag') AND subject_id = ? AND ended_at IS NULL").bind(guildId);
export const guildRenamingLine = (row) => ({ guild: rules().texts.members, tag: rules().texts.membersTag })[row?.kind] ?? null;

// --- The copies of a name ------------------------------------------------

// What shows a character's name besides its own row, once it has `to`: its
// chat messages and its offers open on the Targowisko, whose seller
// everyone sees (the code review, 12.11.2026: a blocked name the System
// renamed stayed on them until the auction ended).
export const nameShown = (db, id, to) => [
  db.prepare('UPDATE chat_messages SET name = ? WHERE character_id = ?').bind(to, id),
  db.prepare("UPDATE market_offers SET seller_name = ? WHERE seller_id = ? AND state = 'open'").bind(to, id),
];

// The tags of a name in the chat's messages ("@Name", chat_mentions with the
// name as written) of the characters `whose` (SQL after `character_id`, with
// `bind`), as `to`.
function tagsNamed(db, whose, bind, from, to) {
  const tag = `character_id ${whose} AND lower(written) = lower(?2)`;
  return [
    db
      .prepare(
        `UPDATE chat_messages SET text = replace(text, '@' || (SELECT written FROM chat_mentions WHERE message_id = chat_messages.id AND ${tag} LIMIT 1), '@' || ?3)
         WHERE id IN (SELECT message_id FROM chat_mentions WHERE ${tag})`,
      )
      .bind(bind, from, to),
    db.prepare(`UPDATE chat_mentions SET written = ?3 WHERE ${tag}`).bind(bind, from, to),
  ];
}

// The rest of what keeps it, for a name nobody should see any more (`from`,
// also the neutral one, once a new name replaces it): the pinned message,
// the lists of the players hidden and blocked, the guild chest and its log,
// the Loteria's draws, the log of the Targowisko, a party's event, and in
// the chat the Kronika's and the System's lines and the tags ("@Name").
const nameTraces = (db, id, userId, from, to) => [
  db.prepare('UPDATE chat_pins SET name = ? WHERE character_id = ?').bind(to, id),
  db.prepare('UPDATE chat_blocks SET name = ? WHERE blocked_id = ? AND name = ?').bind(to, userId, from),
  db.prepare('UPDATE trade_blocks SET name = ? WHERE blocked_id = ? AND name = ?').bind(to, userId, from),
  db.prepare('UPDATE guild_chest SET put_by_name = ? WHERE put_by = ?').bind(to, id),
  db.prepare('UPDATE guild_chest_log SET name = CASE WHEN name = ?1 THEN ?2 ELSE name END, for_name = CASE WHEN for_name = ?1 THEN ?2 ELSE for_name END WHERE name = ?1 OR for_name = ?1').bind(from, to),
  db.prepare('UPDATE lottery_draws SET name = ? WHERE character_id = ?').bind(to, id),
  db.prepare('UPDATE market_log SET other_name = ? WHERE other_name = ?').bind(to, from),
  db.prepare('UPDATE party_events SET leader_name = ? WHERE leader_id = ?').bind(to, id),
  // A name of two or three letters may stand in a word of a System's line,
  // so there only longer ones are replaced.
  db
    .prepare(
      `UPDATE chat_messages SET text = CASE WHEN length(?1) > 3 THEN replace(text, ?1, ?2) ELSE text END, chronicle = replace(chronicle, ?3, ?4)
       WHERE system = 1 AND (instr(text, ?1) > 0 OR instr(COALESCE(chronicle, ''), ?3) > 0)`,
    )
    .bind(from, to, JSON.stringify(from), JSON.stringify(to)),
  ...tagsNamed(db, '= ?1', id, from, to),
];
export const nameEverywhere = (db, id, userId, from, to) => [...nameShown(db, id, to), ...nameTraces(db, id, userId, from, to)];

// What keeps a guild's name and tag besides its own row: the matches of the
// guilds' league and the Oblężenia with the lists of their weeks, and the
// Kronika's lines in every guild's chat. `from` and `to`: { name, tag }.
export function guildEverywhere(db, id, from, to) {
  const pair = (key, one) => `"${key}":${JSON.stringify(one[key])}`;
  const side = (table, guild, name, tag) => db.prepare(`UPDATE ${table} SET ${name} = ?, ${tag} = ? WHERE ${guild} = ?`).bind(to.name, to.tag, id);
  const list = (table) =>
    db
      .prepare(`UPDATE ${table} SET guilds = replace(replace(guilds, ?1, ?2), ?3, ?4) WHERE instr(guilds, ?1) > 0 OR instr(guilds, ?3) > 0`)
      .bind(pair('name', from), pair('name', to), pair('tag', from), pair('tag', to));
  const said = { name: `"guild":${JSON.stringify(from.name)}`, now: `"guild":${JSON.stringify(to.name)}` };
  return [
    side('guild_wars', 'guild_a', 'name_a', 'tag_a'),
    side('guild_wars', 'guild_b', 'name_b', 'tag_b'),
    side('guild_sieges', 'attacker_id', 'attacker_name', 'attacker_tag'),
    side('guild_sieges', 'defender_id', 'defender_name', 'defender_tag'),
    list('guild_war_weeks'),
    list('guild_siege_weeks'),
    db
      .prepare('UPDATE chat_messages SET chronicle = replace(replace(chronicle, ?1, ?2), ?3, ?4) WHERE chronicle IS NOT NULL AND (instr(chronicle, ?1) > 0 OR instr(chronicle, ?3) > 0)')
      .bind(said.name, said.now, pair('tag', from), pair('tag', to)),
  ];
}

// --- A name refused, and given back --------------------------------------

// Whether another character or account has the name, or another guild it as
// its name or its tag.
const taken = {
  character: async (db, name, { id, user_id }) =>
    Boolean(
      (await db.prepare('SELECT EXISTS (SELECT 1 FROM characters WHERE name_key = ?1 AND id != ?2) OR EXISTS (SELECT 1 FROM users WHERE account_name_key = ?1 AND id != ?3) AS taken').bind(nameKey(name), id, user_id).first()).taken,
    ),
  account: async (db, name, { id }) =>
    Boolean((await db.prepare('SELECT EXISTS (SELECT 1 FROM characters WHERE name_key = ?1 AND user_id != ?2) OR EXISTS (SELECT 1 FROM users WHERE account_name_key = ?1 AND id != ?2) AS taken').bind(nameKey(name), id).first()).taken),
  guild: async (db, name, { id }) => Boolean(await db.prepare('SELECT 1 FROM guilds WHERE name_key = ? AND id != ?').bind(nameKey(name), id).first()),
  tag: async (db, tag, { id }) => Boolean(await db.prepare('SELECT 1 FROM guilds WHERE tag = ? AND id != ?').bind(tag, id).first()),
};

// The neutral name of a character or a guild, or a guild's neutral tag, with
// its number, and another number after it should someone have it already.
async function placeholder(db, kind, row) {
  const pattern = rules().placeholders[kind];
  const base = filled(pattern, { id: kind === 'tag' ? row.id.toString(36).toUpperCase() : row.id });
  for (let more = 1; ; more += 1) {
    const name = more === 1 ? base : `${base}${kind === 'tag' ? '' : ' '}${more}`;
    if (!(await taken[kind](db, name, row)) && refusedNameKind(name, content(), { tag: kind === 'tag' }) === null) return name;
  }
}

// The row whose name it is, with the account that answers for it (a
// guild's: its leader's), or null.
const subject = {
  character: (db, id) => db.prepare('SELECT id, user_id, name FROM characters WHERE id = ?').bind(id).first(),
  account: (db, id) =>
    db
      .prepare("SELECT id, id AS user_id, account_name AS name, (SELECT name FROM characters WHERE user_id = users.id ORDER BY role = 'player' DESC, id LIMIT 1) AS shown FROM users WHERE id = ? AND account_name IS NOT NULL")
      .bind(id)
      .first(),
  guild: (db, id) =>
    db
      .prepare("SELECT g.id, g.name, g.tag, (SELECT c.user_id FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = g.id AND m.role = 'leader') AS user_id FROM guilds g WHERE g.id = ?")
      .bind(id)
      .first(),
};
subject.tag = subject.guild;

// The statements that give a row another name (null: an account without
// one), held to the name it was read with, with its copies.
function renamed(db, kind, row, to) {
  if (kind === 'account') {
    return [
      assertion(db, 'EXISTS (SELECT 1 FROM users WHERE id = ? AND account_name IS ?)', [row.id, row.name]),
      db.prepare('UPDATE users SET account_name = ?, account_name_key = ?, account_name_at = NULL WHERE id = ?').bind(to, to && nameKey(to), row.id),
      // Its tags in the chat name its character from now.
      ...(row.name && row.shown ? tagsNamed(db, 'IN (SELECT id FROM characters WHERE user_id = ?1)', row.id, row.name, row.shown) : []),
    ];
  }
  if (kind === 'character') {
    return [
      assertion(db, 'EXISTS (SELECT 1 FROM characters WHERE id = ? AND name = ?)', [row.id, row.name]),
      db.prepare('UPDATE characters SET name = ?, name_key = ?, version = version + 1 WHERE id = ?').bind(to, nameKey(to), row.id),
      ...nameEverywhere(db, row.id, row.user_id, row.name, to),
    ];
  }
  const next = { name: row.name, tag: row.tag, ...(kind === 'tag' ? { tag: to } : { name: to }) };
  return [assertion(db, 'EXISTS (SELECT 1 FROM guilds WHERE id = ? AND name = ? AND tag = ?)', [row.id, row.name, row.tag]), ...guildNamed(db, row, next)];
}

// A guild's name and tag changed, with their copies.
export const guildNamed = (db, from, to) => [
  db.prepare('UPDATE guilds SET name = ?, name_key = ?, tag = ? WHERE id = ?').bind(to.name, nameKey(to.name), to.tag, from.id),
  ...guildEverywhere(db, from.id, from, to),
];

// Takes a name off its row until its player chooses another. False when
// there is none, it waits already, or it changed meanwhile.
export async function refuseName(db, kind, id, { source, by = null }, now) {
  const row = await subject[kind](db, id);
  const name = kind === 'tag' ? row?.tag : row?.name;
  if (!name) return false;
  try {
    await db.batch([
      db
        .prepare('INSERT INTO refused_names (kind, subject_id, user_id, name, name_key, source, ordered_by, since) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(kind, id, row.user_id ?? null, name, nameKey(name), source, by, now),
      ...renamed(db, kind, row, kind === 'account' ? null : await placeholder(db, kind, row)),
    ]);
    return true;
  } catch (error) {
    if (raced(error) || /UNIQUE/i.test(String(error?.message))) return false;
    throw error;
  }
}

// Gives a name that waits back to its row (`waiting`, of refused_names): the
// author withdrew the order. The filter then lets this name of this row be.
// Answers 'given', 'gone' (changed meanwhile) or 'taken' by someone else.
export async function giveNameBack(db, waiting, now) {
  const { kind, subject_id: id, name } = waiting;
  const row = kind === 'account' ? { id, user_id: id, name: null } : await subject[kind](db, id);
  if (!row) return 'gone';
  if (await taken[kind](db, name, row)) return 'taken';
  try {
    await db.batch([
      assertion(db, 'EXISTS (SELECT 1 FROM refused_names WHERE id = ? AND ended_at IS NULL)', [waiting.id]),
      endWait(db, kind, id, 'withdrawn', now),
      ...renamed(db, kind, row, name),
    ]);
    return 'given';
  } catch (error) {
    if (raced(error)) return 'gone';
    if (/UNIQUE/i.test(String(error?.message))) return 'taken';
    throw error;
  }
}

// --- The scheduled run ---------------------------------------------------

// How many names one run changes at most, as a run may ask the database
// only so many times: the rest wait for the next.
const RUN_NAMES = 15;

// Every minute (index.js): the names looked at when the lists changed (the
// first minute of a new version of the game, and the next ones until all
// are done) and at the top of every hour, and at the top of an hour the
// names given to those whose players are away.
export async function settleRefusedNames(env, now) {
  const db = env.DB;
  const hour = new Date(now).getUTCMinutes() === 0;
  const lists = listsKey();
  const seen = await db.prepare("SELECT value FROM server_settings WHERE key = 'names_seen'").first('value');
  if (seen !== lists || hour) {
    const next = (await refuseByFilter(db, now)) ? lists : '';
    if (seen !== next) await db.prepare("INSERT INTO server_settings (key, value) VALUES ('names_seen', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(next).run();
  }
  if (hour) await nameTheAway(db, now);
}

// A short key of the lists: another once any of them changes.
let listed = null;
function listsKey() {
  if (!listed) {
    let hash = 5381;
    for (const sign of JSON.stringify([rules().kinds, rules().allowed, content().chat.words])) hash = (hash * 33 + sign.codePointAt(0)) % 2 ** 32;
    listed = hash.toString(36);
  }
  return listed;
}

// Every name the filter refuses, taken off its row, but one the author let
// be (giveNameBack). False when more are left for the next run.
async function refuseByFilter(db, now) {
  const [characters, accounts, guilds, left] = (
    await db.batch([
      db.prepare('SELECT id, name FROM characters'),
      db.prepare('SELECT id, account_name AS name FROM users WHERE account_name IS NOT NULL'),
      db.prepare('SELECT id, name, tag FROM guilds'),
      db.prepare("SELECT kind, subject_id, name FROM refused_names WHERE outcome = 'withdrawn'"),
    ])
  ).map((one) => one.results);
  const key = (kind, id, name) => `${kind} ${id} ${nameKey(name)}`;
  const fine = new Set(left.map((row) => key(row.kind, row.subject_id, row.name)));
  const names = [
    ...characters.map((row) => ['character', row.id, row.name]),
    ...accounts.map((row) => ['account', row.id, row.name]),
    ...guilds.flatMap((row) => [['guild', row.id, row.name], ['tag', row.id, row.tag]]),
  ];
  const refused = names.filter(([kind, id, name]) => refusedNameKind(name, content(), { tag: kind === 'tag' }) !== null && !fine.has(key(kind, id, name)));
  for (const [kind, id] of refused.slice(0, RUN_NAMES)) await refuseName(db, kind, id, { source: 'filter' }, now);
  return refused.length <= RUN_NAMES;
}

// When the player of a character (`c`, its account `u`) was last in the
// game: a character below the chat's level has only the account's time.
const LAST_SEEN = "MAX(c.created_at, COALESCE(c.seen_at, 0), CASE WHEN c.role = 'player' THEN COALESCE(u.seen_at, 0) ELSE 0 END)";

// --- A new name without the player ---------------------------------------

// The statements that give a waiting character, account or guild its new
// name, `written` or else one drawn: a character one of names.generated for
// its look, and it is told (the author, 31.10.2026: "Po prostu im je
// wygeneruj."); a guild one of data/names.json, told to its leader; an
// account stays without one. `outcome` tells the record who chose it.
const CHARACTER_TO_NAME = 'SELECT c.id, c.user_id, c.name, c.appearance, u.language FROM refused_names r JOIN characters c ON c.id = r.subject_id JOIN users u ON u.id = c.user_id';
const GUILD_TO_NAME = `SELECT g.id, g.name, g.tag, c.id AS leader_id, u.language, group_concat(r.kind) AS kinds
           FROM refused_names r JOIN guilds g ON g.id = r.subject_id JOIN guild_members m ON m.guild_id = g.id AND m.role = 'leader' JOIN characters c ON c.id = m.character_id JOIN users u ON u.id = c.user_id`;
const outcomeOf = (written) => (written ? 'given' : 'generated');

async function characterNamed(db, row, now, written = null) {
  const pool = shuffled(content().chat.names.generated[row.appearance === 'female' ? 'female' : 'male'], `name:${row.id}`);
  const name = written ?? (await freeOf(pool, (one) => taken.character(db, one, row), `${pool[0]}${row.id}`));
  const notice = runInLanguage(accountLanguage(row.language), () => content().chat.names.renamed.replace('{name}', () => name));
  return {
    name,
    statements: [...renamed(db, 'character', row, name), db.prepare('UPDATE characters SET name_notice = ? WHERE id = ?').bind(notice, row.id), endWait(db, 'character', row.id, outcomeOf(written), now)],
  };
}

async function guildGivenName(db, row, now, written = null) {
  const kinds = row.kinds.split(',');
  const pool = shuffled(rules().guilds, `guild:${row.id}`);
  const free = async ({ name, tag }) => (!kinds.includes('guild') || !(await taken.guild(db, name, row))) && (!kinds.includes('tag') || !(await taken.tag(db, tag, row)));
  const found = written ? { name: written, tag: written } : await freeOf(pool, async (one) => !(await free(one)), { name: `${pool[0].name} ${row.id}`, tag: row.tag });
  const next = { name: kinds.includes('guild') ? found.name : row.name, tag: kinds.includes('tag') ? found.tag : row.tag };
  const notice = runInLanguage(accountLanguage(row.language), () => filled(rules().texts.guildRenamed, next));
  return {
    name: kinds.includes('guild') ? next.name : next.tag,
    statements: [
      assertion(db, 'EXISTS (SELECT 1 FROM guilds WHERE id = ? AND name = ? AND tag = ?)', [row.id, row.name, row.tag]),
      ...guildNamed(db, row, next),
      db.prepare('UPDATE characters SET name_notice = COALESCE(name_notice, ?) WHERE id = ?').bind(notice, row.leader_id),
      ...kinds.map((kind) => endWait(db, kind, row.id, outcomeOf(written), now)),
    ],
  };
}

// The author gives a name that waits (`waiting`, of refused_names) its new
// one at once: `written`, checked already, or none for one the System draws
// (an account then stays without a name). Answers { name }, or 'gone'
// (changed meanwhile) or 'taken' by someone else.
export async function giveNewName(db, waiting, written, now) {
  const { kind, subject_id: id } = waiting;
  const bound = (text) => db.prepare(`${text} WHERE r.id = ? AND r.ended_at IS NULL`).bind(waiting.id).first();
  const row = kind === 'account' ? { id, user_id: id, name: null } : await bound(kind === 'character' ? CHARACTER_TO_NAME : GUILD_TO_NAME);
  if (!row?.id) return 'gone';
  if (written && (await taken[kind](db, written, row))) return 'taken';
  const { name, statements } =
    kind === 'account'
      ? { name: written, statements: [...(written ? renamed(db, 'account', row, written) : []), endWait(db, 'account', id, written ? 'given' : 'cleared', now)] }
      : await (kind === 'character' ? characterNamed : guildGivenName)(db, row, now, written);
  try {
    await db.batch([assertion(db, 'EXISTS (SELECT 1 FROM refused_names WHERE id = ? AND ended_at IS NULL)', [waiting.id]), ...statements]);
    return { name };
  } catch (error) {
    if (raced(error)) return 'gone';
    if (/UNIQUE/i.test(String(error?.message))) return 'taken';
    throw error;
  }
}

// The names that waited `awayDays` days, their player not in the game since,
// get a new one (characterNamed, guildGivenName).
async function nameTheAway(db, now) {
  const before = now - rules().awayDays * DAY;
  // The names of guilds gone wait for nobody.
  await db.prepare("UPDATE refused_names SET ended_at = ?, outcome = 'removed' WHERE ended_at IS NULL AND kind IN ('guild', 'tag') AND subject_id NOT IN (SELECT id FROM guilds)").bind(now).run();
  const [characters, accounts, guilds] = (
    await db.batch([
      db
        .prepare(`${CHARACTER_TO_NAME} WHERE r.kind = 'character' AND r.ended_at IS NULL AND r.since <= ?1 AND ${LAST_SEEN} <= ?1 LIMIT ${RUN_NAMES}`)
        .bind(before),
      db.prepare("SELECT u.id FROM refused_names r JOIN users u ON u.id = r.subject_id WHERE r.kind = 'account' AND r.ended_at IS NULL AND r.since <= ?1 AND COALESCE(u.seen_at, u.created_at) <= ?1 LIMIT 100").bind(before),
      db
        .prepare(
          `${GUILD_TO_NAME}
           WHERE r.kind IN ('guild', 'tag') AND r.ended_at IS NULL AND r.since <= ?1 AND ${LAST_SEEN} <= ?1 GROUP BY g.id LIMIT ${RUN_NAMES}`,
        )
        .bind(before),
    ])
  ).map((one) => one.results);
  // One run at a time names each; what someone took or changed meanwhile
  // waits for the next hour.
  const attempt = async (statements) => {
    try {
      await db.batch(statements);
    } catch (error) {
      if (!raced(error) && !/UNIQUE/i.test(String(error?.message))) throw error;
    }
  };
  for (const row of characters) await attempt((await characterNamed(db, row, now)).statements);
  for (const row of accounts) await attempt([endWait(db, 'account', row.id, 'cleared', now)]);
  for (const row of guilds) await attempt((await guildGivenName(db, row, now)).statements);
}

// A list in an order drawn from `seed`, and its first one that is not taken.
function shuffled(list, seed) {
  const rng = createRng(seed);
  return list.map((one) => ({ one, key: rng.float(0, 1) })).sort((a, b) => a.key - b.key).map(({ one }) => one);
}
async function freeOf(list, isTaken, otherwise) {
  for (const one of list) if (!(await isTaken(one))) return one;
  return otherwise;
}
