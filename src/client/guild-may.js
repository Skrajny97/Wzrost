// What the character may do in its guild, for the pages of the guild's parts: what its
// rank lets it where a guild has ranks of its own (GUILD_PEOPLE; `may` of the server's
// answer, src/server/guild-rights.js), else what the leader and the deputies always might.
// And the words that say who does it, true there too.

import { state } from './state.js';

/** Whether the one the Gildia's page is for (`guild`, its answer) may do `right`. */
export const mayIn = (guild, right) => guild?.may?.includes(right) ?? (guild?.role === 'leader' || guild?.role === 'deputy');

/**
 * Who does it, where a guild has ranks of its own (data/guilds.json, people.ranks.elsewhere),
 * else `before`, the words about the leader and the deputies.
 */
export function byRank(key, before, vars = {}) {
  const words = state.content?.guildPeople?.elsewhere;
  return words ? words[key].replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? '')) : before;
}
