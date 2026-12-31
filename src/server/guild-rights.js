// Who may do what in a guild (GUILD_PEOPLE; data/guilds.json `people`; DECISIONS.md,
// „Gildia: członkowie, karta członka i własne rangi”; the author accepted 4010 and 4012
// on 31.12.2026). Every guild has four ranks: the leader, who may do everything and alone
// makes, changes and gives ranks, the deputy, the member and the Nowicjusz. Their rights
// are the usual ones (`standing`) until the leader changes them. A rank of the guild's
// own (guild_ranks) has a name, a wax seal and its rights; whoever has one keeps the role
// of a member (guild_members.rank_id).
//
// Without the switch it is as it was: a deputy may do all of it, a member the chest and
// the Forum, a Nowicjusz the Forum.
//
// Every part of the guild asks here, before it does something (mayIn, requireRight) and
// again as it is written (mayNow, stillMay), since a rank may be taken or changed between
// the two; and the phones and the dots ask whom a thing is for (maySql).

import { assertion } from './atomic.js';
import { content, contentIn } from './content.js';
import { guildKeeperOn, guildPeopleOn, siegesOn } from './features.js';
import { ApiError } from './http.js';

const people = () => content().guilds.people;
const HERE = { siege: siegesOn, keeper: guildKeeperOn };

/** The rights a rank may have, in the order of the page: those of a module that is off are not there. */
export const rightsHere = () => people().rights.filter(({ on }) => !on || HERE[on]());

/** The ranks every guild has, from the highest. */
export const STANDING = ['leader', 'deputy', 'member', 'novice'];

/**
 * The ranks of a member's guild that say what it may do, as a column of a query over
 * guild_members `m`: a JSON object of each changed standing rank, and of the member's own
 * one by its id, to its rights.
 */
export const RIGHTS_COLUMN = `(SELECT json_group_object(COALESCE(r.standing, r.id), json(r.rights)) FROM guild_ranks r WHERE r.guild_id = m.guild_id AND (r.standing IS NOT NULL OR r.id = m.rank_id)) AS rank_rights`;

/**
 * The rank of a member: one of the standing ones, or the id of the guild's own. Whoever
 * was given one is no Nowicjusz any more; a rank that is gone leaves a member.
 * @param {{ role: string, rankId?: number | null, probationUntil?: number | null, rights?: Record<string, string[]> }} membership
 * @param {number} now
 */
export function rankIdOf(membership, now) {
  const { role, rankId = null, probationUntil = null, rights = {} } = membership;
  if (role === 'leader' || role === 'deputy') return role;
  if (guildPeopleOn() && rankId !== null && Object.hasOwn(rights, rankId)) return rankId;
  return (probationUntil ?? 0) > now ? 'novice' : 'member';
}

/** What a rank may do, `changed` being the rights the guild gave its ranks: ids of `people.rights`, those here alone. */
export function rightsOfRank(rank, changed = {}) {
  const here = rightsHere().map(({ id }) => id);
  if (rank === 'leader') return here;
  const own = (guildPeopleOn() && changed[rank]) || people().standing[rank] || [];
  return here.filter((id) => own.includes(id));
}

/** Whether the one with this membership (guildOf) may do `right`. */
export const mayIn = (guild, right, now) => Boolean(guild) && rightsOfRank(rankIdOf(guild, now), guild.rights).includes(right);

/**
 * The refusal for one who may not do `right`: `refused`, the place's own of before there were
 * ranks. Where there are, the same one says which right it takes, as a deputy may be without
 * it and somebody else may have it.
 */
export function rightRefused(right, refused = () => new ApiError(403, 'not_allowed', 'Może to zrobić lider albo zastępca.')) {
  const error = refused();
  return guildPeopleOn() ? new ApiError(error.status, error.code, withRight(people().ranks.errors.right, right)) : error;
}
/** `text` with the name of a right in it. */
export const withRight = (text, right) => text.replace('{right}', () => people().rights.find(({ id }) => id === right).name);
/** Throws it unless the one with this membership may do `right`. */
export function requireRight(guild, right, now, refused = undefined) {
  if (!mayIn(guild, right, now)) throw rightRefused(right, refused);
}

// --- The same in SQL ---------------------------------------------------------

// Whether the rights of a rank, `r` of guild_ranks, have this one.
const has = (right) => `EXISTS (SELECT 1 FROM json_each(r.rights) WHERE value = '${right}')`;
// Whether one of the standing ranks may do it in the guild of the member `m`: as the leader
// changed it, else as usual.
const standingMay = (rank, right, m) => `COALESCE((SELECT ${has(right)} FROM guild_ranks r WHERE r.guild_id = ${m}.guild_id AND r.standing = '${rank}'), ${Number(people().standing[rank].includes(right))})`;

/**
 * mayIn of a row `m` of guild_members, as it is while the statement runs: a condition and
 * the values it takes.
 * @param {string} right
 * @param {number} now
 * @returns {{ sql: string, binds: number[] }}
 */
export function maySql(right, now, m = 'm') {
  const novice = `COALESCE(${m}.probation_until, 0) > ?`;
  if (!guildPeopleOn()) {
    const { member, novice: fresh } = people().standing;
    if (!member.includes(right)) return { sql: `${m}.role IN ('leader', 'deputy')`, binds: [] };
    return fresh.includes(right) ? { sql: '1', binds: [] } : { sql: `NOT (${m}.role = 'member' AND ${novice})`, binds: [now] };
  }
  const own = `(SELECT ${has(right)} FROM guild_ranks r WHERE r.id = ${m}.rank_id AND r.guild_id = ${m}.guild_id AND r.standing IS NULL)`;
  const usual = `CASE WHEN ${novice} THEN ${standingMay('novice', right, m)} ELSE ${standingMay('member', right, m)} END`;
  return { sql: `CASE ${m}.role WHEN 'leader' THEN 1 WHEN 'deputy' THEN ${standingMay('deputy', right, m)} ELSE COALESCE(${own}, ${usual}) END`, binds: [now] };
}

/** The condition that a character is in a guild and may do `right` there, at the moment of the write. */
export function mayNow(right, characterId, guildId, now) {
  const { sql, binds } = maySql(right, now);
  return { sql: `EXISTS (SELECT 1 FROM guild_members m WHERE m.character_id = ? AND m.guild_id = ? AND ${sql})`, binds: [characterId, guildId, ...binds] };
}
/** The same as the assertion that heads a batch (atomic.js). */
export function stillMay(db, right, characterId, guildId, now) {
  const { sql, binds } = mayNow(right, characterId, guildId, now);
  return assertion(db, sql, binds);
}

// --- Their names ---------------------------------------------------------------

/** The question of a guild's own ranks and the standing ones it changed. */
export const ranksAsked = (db, guildId) => db.prepare('SELECT id, standing, name, seal, rights FROM guild_ranks WHERE guild_id = ? ORDER BY id').bind(guildId);

/**
 * The ranks of a guild for the page, from the highest: the leader and the deputy, the
 * guild's own in the order they were made, the member and the Nowicjusz. `standing`: one
 * every guild has; `may`: its rights.
 * @param {Record<string, any>[]} rows ranksAsked's
 */
export function ranksView(rows) {
  const { names } = content().guilds.ranks;
  const changed = Object.fromEntries(rows.map((row) => [row.standing ?? row.id, JSON.parse(row.rights)]));
  const standing = (id) => ({ id, name: names[id], ...(id === 'deputy' && { seal: people().seal }), standing: true, may: rightsOfRank(id, changed) });
  const own = rows.filter((row) => row.standing === null).map((row) => ({ id: row.id, name: row.name, seal: row.seal, may: rightsOfRank(row.id, changed) }));
  return [standing('leader'), standing('deputy'), ...own, standing('member'), standing('novice')];
}

// The rank beside the name of who writes to its guild, in the chat, in Dowództwo and on the
// Forum (4013): SQL of the name of its own one, `w` its row of guild_members, and the name
// shown, null for a member and a Nowicjusz.
export const OWN_RANK = '(SELECT r.name FROM guild_ranks r WHERE r.id = w.rank_id AND r.guild_id = w.guild_id AND r.standing IS NULL)';
export function rankBeside({ role, own }) {
  if (!guildPeopleOn()) return null;
  return role === 'leader' || role === 'deputy' ? content().guilds.ranks.names[role] : (own ?? null);
}

// Each rank given is written down (guild_rank_log) for the last things on a member's card, by
// its name as it was; one every guild has by its Polish name, whoever gives it.
const LOG = 'INSERT INTO guild_rank_log (guild_id, character_id, name, created_at)';
const keptNames = () => contentIn('pl').guilds.ranks.names;
const keptName = (rank) => keptNames()[rank] ?? rank;

/** The statement that a member has another rank from now on: a standing one by its id, or the guild's own by its name. */
export const rankLogged = (db, guildId, characterId, rank, now) => (guildPeopleOn() ? [db.prepare(`${LOG} VALUES (?, ?, ?, ?)`).bind(guildId, characterId, keptName(rank), now)] : []);
/** The same for those `select` finds, SQL that gives each one's guild and character, with its `binds`. */
export const ranksLogged = (db, select, binds, rank, now) => (guildPeopleOn() ? [db.prepare(`${LOG} SELECT x.guild_id, x.character_id, ?, ? FROM (${select}) x`).bind(keptName(rank), now, ...binds)] : []);
/** A name out of guild_rank_log in the language of who reads it. */
export function loggedRank(name) {
  const [standing] = Object.entries(keptNames()).find(([, kept]) => kept === name) ?? [];
  return standing ? content().guilds.ranks.names[standing] : name;
}
