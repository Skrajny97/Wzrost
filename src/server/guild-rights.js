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

import { content } from './content.js';
import { guildKeeperOn, guildPeopleOn, siegesOn } from './features.js';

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
export const mayIn = (guild, right, now) => guild !== null && rightsOfRank(rankIdOf(guild, now), guild.rights).includes(right);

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
