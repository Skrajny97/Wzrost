// „Każ zmienić nazwę” in the Panel Autora (the author, 22.12.2026: „Chcę
// taki przycisk też jak mówisz w Panelu Autora”): the author orders the name
// of a character, of an account, or a guild's name or tag changed, as when
// the filter refuses it (refused-names.js), sees the names that wait, whoever
// refused them, and gives one back while it waits, or gives it its new one at
// once, without waiting for the player (22.12.2026: „Pozwól mi ręcznie wymusić
// zmianę nazwy przed upływem dwóch tygodni nielogowania się do gry”). Only the author's account
// (isAuthor), as the rest of the panel (author.js); refused_names keeps who
// ordered what and when, and how it ended.

import { refusedNameKind } from '../engine/index.js';
import { isAuthor } from './author.js';
import { content } from './content.js';
import { guildName, guildTag } from './guilds.js';
import { ApiError, json, readJson } from './http.js';
import { checkedName, looksLike, nameKey, validateName } from './names.js';
import { giveNameBack, giveNewName, refuseName } from './refused-names.js';
import { requireSession } from './sessions.js';

const KINDS = ['character', 'account', 'guild', 'tag'];
const GUILDS_MAX = 20;

async function requireAuthor(context) {
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  return { session, db: context.env.DB };
}

// The names that wait, the oldest first: what each was, whose, what stands
// in its place, why (the filter's kind, or the author's order), since when,
// and when its player was last in the game.
async function waitingNames(db) {
  const { results } = await db
    .prepare(
      `SELECT r.id, r.kind, r.name, r.source, r.since, u.login, u.seen_at,
         CASE r.kind WHEN 'character' THEN c.name WHEN 'guild' THEN g.name WHEN 'tag' THEN g.tag END AS now, g.name AS guild_name
       FROM refused_names r LEFT JOIN characters c ON r.kind = 'character' AND c.id = r.subject_id LEFT JOIN guilds g ON r.kind IN ('guild', 'tag') AND g.id = r.subject_id
         LEFT JOIN users u ON u.id = CASE WHEN r.kind IN ('guild', 'tag')
           THEN (SELECT o.user_id FROM guild_members m JOIN characters o ON o.id = m.character_id WHERE m.guild_id = r.subject_id AND m.role = 'leader') ELSE r.user_id END
       WHERE r.ended_at IS NULL ORDER BY r.since, r.id LIMIT 500`,
    )
    .all();
  return results.map((row) => ({
    id: row.id,
    kind: row.kind,
    name: row.name,
    now: row.now ?? null,
    guild: row.kind === 'tag' ? row.guild_name : null,
    source: row.source,
    reason: refusedNameKind(row.name, content(), { tag: row.kind === 'tag' }),
    since: row.since,
    login: row.login ?? null,
    seenAt: row.seen_at ?? null,
  }));
}

// GET /api/author/names: { waiting }.
export async function authorNames(context) {
  const { db } = await requireAuthor(context);
  return json({ waiting: await waitingNames(db) });
}

// GET /api/author/guilds?q=…: the guilds whose name or tag holds the words,
// the biggest first, each with its leader and whether its name or tag waits.
export async function authorGuilds(context) {
  const { db } = await requireAuthor(context);
  const words = (new URL(context.request.url).searchParams.get('q') ?? '').trim();
  if (words.length < 2 || words.length > 64) throw new ApiError(400, 'invalid_query', 'Wpisz od 2 do 64 znaków.');
  const like = `%${nameKey(words).replace(/[\\%_]/g, (sign) => `\\${sign}`)}%`;
  const { results } = await db
    .prepare(
      `SELECT g.id, g.name, g.tag, (SELECT COUNT(*) FROM guild_members m WHERE m.guild_id = g.id) AS members,
         (SELECT c.name FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = g.id AND m.role = 'leader') AS leader,
         (SELECT group_concat(r.kind) FROM refused_names r WHERE r.kind IN ('guild', 'tag') AND r.subject_id = g.id AND r.ended_at IS NULL) AS waiting
       FROM guilds g WHERE g.name_key LIKE ?1 ESCAPE '\\' OR lower(g.tag) LIKE ?1 ESCAPE '\\' OR g.tag = ?2 ORDER BY members DESC, g.id LIMIT ${GUILDS_MAX}`,
    )
    .bind(like, words.toLocaleUpperCase('pl-PL'))
    .all();
  return json({ guilds: results.map((row) => ({ id: row.id, name: row.name, tag: row.tag, members: row.members, leader: row.leader ?? null, waiting: row.waiting?.split(',') ?? [] })) });
}

// POST /api/author/names { kinds, id }: these names of a character, an
// account or a guild (its 'guild', 'tag' or both) wait for a change from now.
export async function orderNames(context) {
  const { session, db } = await requireAuthor(context);
  const body = await readJson(context.request);
  const kinds = Array.isArray(body.kinds) ? [...new Set(body.kinds)] : [];
  const fine = kinds.length > 0 && kinds.every((kind) => KINDS.includes(kind)) && (kinds.length === 1 || kinds.every((kind) => kind === 'guild' || kind === 'tag'));
  if (!fine || !Number.isInteger(body.id)) throw new ApiError(400, 'invalid_name', 'Wybierz nazwę do zmiany.');
  let ordered = 0;
  for (const kind of kinds) if (await refuseName(db, kind, body.id, { source: 'author', by: session.userId }, context.now)) ordered += 1;
  if (ordered === 0) throw new ApiError(409, 'not_ordered', 'Tej nazwy już nie ma albo już czeka na zmianę.');
  return json({ waiting: await waitingNames(db) });
}

const gone = () => new ApiError(409, 'gone', 'Ta nazwa już nie czeka: gracz ją zmienił.');
async function waitingName(db, id) {
  const row = Number.isInteger(id) ? await db.prepare('SELECT * FROM refused_names WHERE id = ? AND ended_at IS NULL').bind(id).first() : null;
  if (!row) throw gone();
  return row;
}

// The new name the author wrote for a kind, by the same rules as a player's
// own choice.
const WRITTEN = {
  character: validateName,
  account: (name) => checkedName(name, content().chat.accounts),
  guild: guildName,
  tag: guildTag,
};

// POST /api/author/names/give { id, name }: a name that waits gets its new
// one now, `name` or, when empty, one the System draws (an account then
// stays without a name). The player reads of it at the next visit.
export async function giveName(context) {
  const { db } = await requireAuthor(context);
  const body = await readJson(context.request);
  const row = await waitingName(db, body.id);
  const written = typeof body.name === 'string' && body.name.trim() !== '' ? WRITTEN[row.kind](body.name) : null;
  if (written && nameKey(written) === row.name_key) throw new ApiError(400, 'same_name', 'To ta sama nazwa. Żeby ją przywrócić, użyj „Cofnij” albo „Zostaw nazwę”.');
  // Nor the account's login, as when the player chooses (setAccountName).
  if (written && row.kind === 'account' && looksLike(written, (await db.prepare('SELECT login FROM users WHERE id = ?').bind(row.subject_id).first('login')) ?? '')) {
    throw new ApiError(400, 'account_name_login', content().chat.accounts.login);
  }
  const given = await giveNewName(db, row, written, context.now);
  if (given === 'gone') throw gone();
  if (given === 'taken') throw new ApiError(409, 'name_taken', 'Tę nazwę ma już ktoś inny. Wpisz inną.');
  return json({ name: given.name, waiting: await waitingNames(db) });
}

// POST /api/author/names/withdraw { id }: a name that waits comes back.
export async function withdrawName(context) {
  const { db } = await requireAuthor(context);
  const body = await readJson(context.request);
  const row = await waitingName(db, body.id);
  const answer = await giveNameBack(db, row, context.now);
  if (answer === 'gone') throw gone();
  if (answer === 'taken') throw new ApiError(409, 'name_taken', 'Tę nazwę ma już ktoś inny, więc nie może wrócić.');
  return json({ waiting: await waitingNames(db) });
}
