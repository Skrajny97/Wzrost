// The ranks of a guild on their page (GUILD_PEOPLE; data/guilds.json `people`;
// DECISIONS.md, „Gildia: członkowie, karta członka i własne rangi”, 4010 and 4012; the
// author, 31.12.2026: „zróbmy dodatkowo możliwość tworzenia rang w gildii”). Every member
// sees all of them, who has each and what it may do. The leader alone makes and changes
// those of the guild's own, says what a deputy, a member and a Nowicjusz may do, takes a
// rank away, so that its people are members again, and gives a member another one. What a
// rank lets one do is asked in guild-rights.js, and the lead itself is handed over as it
// always was (guilds.js, handGuildLead).
//
// Each change is one batch that holds only while everything is as it was read (atomic.js):
// the one who asks still leads the guild, the rank is as it was, and the member still has
// the one it had. So of two taps at once one is saved, and one who hands the guild over
// meanwhile changes nothing in it any more. How many ranks a guild may have is counted by
// the write itself, and the base keeps each name and each seal once in a guild (0376).

import { nameLook } from '../engine/index.js';
import { assertion, atomically } from './atomic.js';
import { content, contentIn } from './content.js';
import { guildPeopleOn } from './features.js';
import { lookOf } from './guild-map.js';
import { rankIdOf, rankLogged, ranksAsked, ranksLogged, ranksView, rightsHere, STANDING } from './guild-rights.js';
import { requireMember } from './guild-trials.js';
import { guildAnswer, guildChanged, guildName, memberOf, sameRank, stillAsRead } from './guilds.js';
import { ApiError, json, readJson } from './http.js';
import { LANGUAGES } from './i18n.js';
import { reservedName } from './names.js';

const rules = () => content().guilds.people;
const words = () => rules().ranks;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const refused = (status, code, text, vars = {}) => new ApiError(status, code, filled(words().errors[text], vars));
const gone = () => refused(404, 'no_rank', 'gone');

function requireRanks() {
  if (!guildPeopleOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
}

// --- What the page shows -----------------------------------------------------

// The ranks from the highest (ranksView), each with those who have it, in the order they
// joined, and whether the one who looks leads the guild and so may change them.
async function ranksPage(db, guild, now) {
  const [kept, members] = await db.batch([
    ranksAsked(db, guild.id),
    db
      .prepare(
        `SELECT c.id, c.name, c.class_id, c.appearance, c.skin, c.evolution, c.cosmetics, m.role, m.rank_id, m.probation_until
         FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ? ORDER BY m.joined_at, m.character_id`,
      )
      .bind(guild.id),
  ]);
  const rights = Object.fromEntries(kept.results.filter((row) => row.standing === null).map((row) => [row.id, []]));
  const people = Map.groupBy(members.results, (row) => rankIdOf({ role: row.role, rankId: row.rank_id, probationUntil: row.probation_until, rights }, now));
  return {
    leads: guild.role === 'leader',
    ranks: ranksView(kept.results).map((rank) => ({ ...rank, people: (people.get(rank.id) ?? []).map((row) => ({ id: row.id, name: row.name, ...lookOf(row) })) })),
  };
}

// GET /api/guild/ranks.
export async function getGuildRanks(context) {
  requireRanks();
  const { guild, db } = await requireMember(context);
  return json(await ranksPage(db, guild, context.now));
}

// --- What a request says -----------------------------------------------------

// The leader who asks, and what for.
async function leaderAsks(context) {
  requireRanks();
  const { player, guild, db } = await requireMember(context);
  if (guild.role !== 'leader') throw refused(403, 'not_allowed', 'leader');
  return { db, guild, now: context.now, leaderId: player.row.id, body: await readJson(context.request), leads: stillAsRead(db, guild.id, [[player.row.id, ['leader']]]) };
}

// The name of a rank, held to what a guild's is (guildName) and to what no name in the
// chat may be, as it stands there beside its owner's; none that every guild has already,
// in either language, as each reader sees those in its own.
function rankName(value) {
  const { name: length } = rules().own;
  const name = guildName(value, length, { length: filled(words().errors.length, length), signs: words().errors.signs });
  if (reservedName(name)) throw refused(400, 'invalid_name', 'reserved');
  const standing = LANGUAGES.flatMap((lang) => Object.values(contentIn(lang).guilds.ranks.names));
  if (standing.some((one) => nameLook(one) === nameLook(name))) throw refused(400, 'invalid_name', 'standing');
  return name;
}

// Its seal, one of those there are; the deputy's is taken in every guild.
function rankSeal(value) {
  const { seals, seal } = rules();
  if (!seals.some(({ id }) => id === value)) throw refused(400, 'invalid_seal', 'seal');
  if (value === seal) throw refused(409, 'seal_taken', 'sealTaken');
  return value;
}

// Its rights as the base keeps them, in the order of the page; those of a module that is
// off now, which the page does not show, stay as the rank had them (`before`).
function rankRights(value, before = []) {
  const here = rightsHere().map(({ id }) => id);
  if (!Array.isArray(value) || !value.every((id) => here.includes(id))) throw refused(400, 'invalid_rights', 'rights');
  return JSON.stringify(rules().rights.map(({ id }) => id).filter((id) => (here.includes(id) ? value : before).includes(id)));
}

// The base's own word that the name or the seal is taken.
function taken(error) {
  const text = String(error?.message ?? error);
  if (!/UNIQUE/i.test(text) || !/guild_ranks/i.test(text)) return error;
  return /seal/i.test(text) ? refused(409, 'seal_taken', 'sealTaken') : refused(409, 'name_taken', 'nameTaken');
}
const written = (db, statements) =>
  atomically(db, statements, guildChanged).catch((error) => {
    throw taken(error);
  });

// A rank of the guild's own a request names by its id, as it is now.
async function ownRank(db, guild, id) {
  const row = Number.isSafeInteger(id) ? await db.prepare('SELECT id, name, seal, rights FROM guild_ranks WHERE id = ? AND guild_id = ? AND standing IS NULL').bind(id, guild.id).first() : null;
  if (!row) throw gone();
  return row;
}
// The assertion that it still is so when a batch changes or gives it.
const rankAsRead = (db, guild, { id, name, seal, rights }) => assertion(db, 'EXISTS (SELECT 1 FROM guild_ranks WHERE id = ? AND guild_id = ? AND standing IS NULL AND name = ? AND seal = ? AND rights = ?)', [id, guild.id, name, seal, rights]);

// --- What the leader does ------------------------------------------------------

const answer = async (db, guild, now, said, vars = {}) => json({ ...(await ranksPage(db, guild, now)), text: filled(words().said[said], vars) });

// POST /api/guild/ranks { name, seal, rights }: a new rank of the guild's own, at most
// `own.most` of them, which nobody has yet.
export async function makeGuildRank(context) {
  const { db, guild, now, body, leads } = await leaderAsks(context);
  const { most } = rules().own;
  const [name, seal, rights] = [rankName(body.name), rankSeal(body.seal), rankRights(body.rights)];
  const [, made] = await written(db, [
    leads,
    db
      .prepare(
        `INSERT INTO guild_ranks (guild_id, name, name_key, seal, rights, created_at)
         SELECT ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM guild_ranks WHERE guild_id = ? AND standing IS NULL) < ?`,
      )
      .bind(guild.id, name, nameLook(name), seal, rights, now, guild.id, most),
  ]);
  if (made.meta.changes !== 1) throw refused(409, 'ranks_full', 'full', { most });
  return answer(db, guild, now, 'made', { name });
}

// POST /api/guild/ranks/change { rank, name, seal, rights }: one of the guild's own by its
// id, or only the rights of one every guild has: 'deputy', 'member' or 'novice'.
export async function changeGuildRank(context) {
  const { db, guild, now, body, leads } = await leaderAsks(context);
  if (STANDING.includes(body.rank) && body.rank !== 'leader') {
    const before = await db.prepare('SELECT rights FROM guild_ranks WHERE guild_id = ? AND standing = ?').bind(guild.id, body.rank).first('rights');
    const rights = rankRights(body.rights, before === null ? rules().standing[body.rank] : JSON.parse(before));
    await written(db, [
      leads,
      assertion(db, '(SELECT rights FROM guild_ranks WHERE guild_id = ? AND standing = ?) IS ?', [guild.id, body.rank, before]),
      db
        .prepare('INSERT INTO guild_ranks (guild_id, standing, rights, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (guild_id, standing) WHERE standing IS NOT NULL DO UPDATE SET rights = excluded.rights')
        .bind(guild.id, body.rank, rights, now),
    ]);
  } else {
    const before = await ownRank(db, guild, body.rank);
    const [name, seal, rights] = [rankName(body.name), rankSeal(body.seal), rankRights(body.rights, JSON.parse(before.rights))];
    await written(db, [
      leads,
      rankAsRead(db, guild, before),
      db.prepare('UPDATE guild_ranks SET name = ?, name_key = ?, seal = ?, rights = ? WHERE id = ? AND guild_id = ?').bind(name, nameLook(name), seal, rights, before.id, guild.id),
    ]);
  }
  return answer(db, guild, now, 'changed');
}

// POST /api/guild/ranks/remove { rank }: one of the guild's own gone, and those who had it
// members again.
export async function removeGuildRank(context) {
  const { db, guild, now, body, leads } = await leaderAsks(context);
  const rank = await ownRank(db, guild, body.rank);
  await written(db, [
    leads,
    rankAsRead(db, guild, rank),
    ...ranksLogged(db, "SELECT guild_id, character_id FROM guild_members WHERE guild_id = ? AND rank_id = ? AND role = 'member'", [guild.id, rank.id], 'member', now),
    db.prepare('UPDATE guild_members SET rank_id = NULL WHERE guild_id = ? AND rank_id = ?').bind(guild.id, rank.id),
    db.prepare('DELETE FROM guild_ranks WHERE id = ? AND guild_id = ?').bind(rank.id, guild.id),
  ]);
  return answer(db, guild, now, 'removed', { name: rank.name });
}

// POST /api/guild/ranks/give { characterId, rank }: another rank for a member, one of the
// guild's own by its id, 'deputy' or 'member', from now on: a Nowicjusz's first days end
// with it. The leader's is the lead itself (guilds.js, handGuildLead). Answered with the
// Gildia anew, as the other changes of a member are.
export async function giveGuildRank(context) {
  const { db, guild, now, leaderId, body, leads } = await leaderAsks(context);
  const member = await memberOf(db, guild, body, now);
  if (member.character_id === leaderId) throw refused(400, 'self', 'own');
  const standing = body.rank === 'deputy' || body.rank === 'member';
  const own = standing ? null : await ownRank(db, guild, body.rank);
  const name = own?.name ?? content().guilds.ranks.names[body.rank];
  if (member.rank !== body.rank) {
    await written(db, [
      leads,
      stillAsRead(db, guild.id, [[member.character_id, [member.role]]]),
      ...sameRank(db, guild.id, member),
      ...(own ? [rankAsRead(db, guild, own)] : []),
      db
        .prepare("UPDATE guild_members SET role = ?, rank_id = ?, probation_until = NULL WHERE guild_id = ? AND character_id = ? AND role != 'leader'")
        .bind(body.rank === 'deputy' ? 'deputy' : 'member', own?.id ?? null, guild.id, member.character_id),
      ...rankLogged(db, guild.id, member.character_id, own?.name ?? body.rank, now),
    ]);
  }
  return guildAnswer(db, leaderId, now, { text: filled(words().said.given, { name: member.name, rank: name }) });
}
