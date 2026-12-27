// The game's servers a player chooses between (data/servers.json; DECISIONS.md,
// „Wybór serwera”; the author, 3614-B: a new player chooses himself, and
// 3645-A: on a screen of its own before his first character). Whether there is
// more than one for an account says the door (door.js); while there is not,
// nothing here answers anything, and the page asks nothing.
//
// The choice is the account's, so server 0 keeps it (users.server). The page
// remembers where it plays by itself (src/client/server.js); this says where a
// new phone opens, and whether a new player was asked.

import { classNameOf } from '../engine/index.js';
import { lookOfRow } from './characters.js';
import { content, dataIn } from './content.js';
import { opensTo, tell } from './door.js';
import { thisServer } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { language, runInLanguage } from './i18n.js';
import { OWN_CHARACTERS } from './roles.js';
import { requirePlayable, requireSession } from './sessions.js';

const serversNow = () => dataIn(language()).servers.servers;
// A new player never waits long for another server: when it does not answer in
// this time, he begins on the game's own.
const WAIT_MS = 2000;

const notFound = () => new ApiError(404, 'not_found', 'Nie znaleziono.');

// What the page needs to know of the servers with every start: which one it is
// on (`here`), and the one the account chose last (`last`), null before it has.
// Nothing for an account with no other server to go to.
export async function serversWith(env, user, userId, here = thisServer()) {
  if (!opensTo(env, user)) return {};
  const { id, name, at, art } = serversNow().find((server) => server.id === here);
  return { servers: { here: { id, name, at, art }, last: await env.DB.prepare('SELECT server FROM users WHERE id = ?').bind(userId).first('server') } };
}

// The character an account plays here, or the highest of those that wait, as a
// card shows it: its name, class, level and bust. Null without any.
async function playedHere(db, userId) {
  const row = await db
    .prepare(`SELECT name, class_id, appearance, skin, evolution, cosmetics, level FROM characters WHERE user_id = ? AND ${OWN_CHARACTERS} ORDER BY role = 'player' DESC, level DESC LIMIT 1`)
    .bind(userId)
    .first();
  if (!row) return null;
  return {
    name: row.name,
    level: row.level,
    classId: row.class_id,
    className: classNameOf({ classId: row.class_id, evolution: row.evolution, appearance: row.appearance }, content()),
    appearance: row.appearance,
    skin: row.skin ?? content().defaultSkin,
    evolution: content().evolutionsById[row.evolution] ? row.evolution : null,
    ...lookOfRow(row),
  };
}

// The same for the game's own server, asked of another one by the door
// (behind-door.js): of each account of `ids`, in the words' language.
export const playedThere = async ({ DB }, { ids, lang }) => runInLanguage(lang, async () => ({ played: await Promise.all(ids.map((id) => playedHere(DB, id))) }));

// Those of the accounts `ids` on every server, by its number; null for one that
// does not answer now.
async function playedOn({ DB, S1 }, ids) {
  const there = tell(S1, 'played', { ids, lang: language() }, WAIT_MS).catch((error) => console.error(error));
  const here = await Promise.all(ids.map((id) => playedHere(DB, id)));
  return { 0: here, 1: (await there)?.played ?? null };
}

// The one of `found` (each server's, by its number) an account invites its
// friends with: on the server it chose last, else where it has one; null
// without any.
function invitesWith(found, last) {
  const server = [last ?? '0', '0', '1'].find((id) => found[id]);
  return server ? { server, ...found[server] } : null;
}

// The same for a player's link, looked at before anyone signs in
// (referrals.js), where the servers are open to everybody.
export async function inviterOn(env, id) {
  const [played, last] = await Promise.all([playedOn(env, [id]), env.DB.prepare('SELECT server FROM users WHERE id = ?').bind(id).first('server')]);
  return invitesWith({ 0: played[0][0], 1: played[1]?.[0] }, last);
}

// GET /api/servers: the servers in the order a new player sees them, each with
// the character the account has there (`own`), or null, and `away` for one that
// does not answer now. An account with no character anywhere that came by a
// player's link hears where that one plays (`inviter`).
export async function listServers(context) {
  const { env } = context;
  if (!env.SERVERS) throw notFound();
  const session = await requirePlayable(context);
  if (!opensTo(env, session.user)) throw notFound();
  const friend = await env.DB.prepare('SELECT f.id, f.server FROM users u JOIN users f ON f.id = u.referred_by WHERE u.id = ?').bind(session.userId).first();
  const played = await playedOn(env, [session.userId, ...(friend ? [friend.id] : [])]);
  const servers = serversNow().map((server) => ({ ...server, own: played[server.id]?.[0] ?? null, ...(!played[server.id] && { away: true }) }));
  const invited = friend !== null && !servers.some((server) => server.own);
  return json({ servers, inviter: invited ? invitesWith({ 0: played[0][1], 1: played[1]?.[1] }, friend.server) : null });
}

// POST /api/me/server { server }: the account chose it, before its first
// character or later in the Ustawienia.
export async function chooseServer(context) {
  const { env } = context;
  if (!env.SERVERS) throw notFound();
  const session = await requireSession(context);
  const { server } = await readJson(context.request);
  if (!opensTo(env, session.user) || !serversNow().some(({ id }) => id === server)) throw new ApiError(404, 'no_server', 'Nie ma takiego serwera.');
  await env.DB.prepare('UPDATE users SET server = ? WHERE id = ?').bind(server, session.userId).run();
  return json({ ok: true });
}
