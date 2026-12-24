// @ts-check
// How a guild shows beside a character's name in the answers: its tag, which
// the page puts in square brackets, and its crest (guild-crest.js).

// SQL for the tag of the guild of the character whose id `column` holds, or
// NULL, shown beside its name in the chat, the Ranking, the Znajomi, the
// Drużyna and on its card (the author: "koło nicka na czacie ogólnym i
// wszędzie powinien wyśiwetlać sie tez skrót nazwy Gildii [....] w kwadratowym
// nawiasie"), and after a colon the guild's crest, once it has chosen one:
// "DĄB:oak-green". Both in one value, so the crest costs no question and no
// row read more than the tag did.
export const tagAndCrestSql = (/** @type {string} */ column) =>
  `(SELECT g.tag || COALESCE(':' || g.crest, '') FROM guild_members gm JOIN guilds g ON g.id = gm.guild_id WHERE gm.character_id = ${column})`;

/**
 * What such a value tells the page: the tag, null outside a guild, and the
 * crest where the guild has chosen one. Without it the page shows the blue
 * banner with the stag (src/client/crest.js).
 * @param {string | null | undefined} value
 * @returns {{ guildTag: string | null, guildCrest?: string }}
 */
export function tagAndCrest(value) {
  if (!value) return { guildTag: null };
  const [guildTag, guildCrest] = value.split(':');
  return { guildTag, ...(guildCrest && { guildCrest }) };
}

/**
 * A guild's crest beside its name and tag in an answer, where it has chosen
 * one (`guild`: a row or a view with its `crest`).
 * @param {{ crest?: string | null } | null | undefined} guild
 * @returns {{ crest?: string }}
 */
export const crestOf = (guild) => (guild?.crest ? { crest: guild.crest } : {});
