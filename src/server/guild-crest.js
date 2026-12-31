// The guild's crest (3460–3463, accepted by the author on 24.12.2026; a
// player's idea: „tworzenie własnego herbu (np element główny do wyboru typu
// miecz, głowa biesa, rogi jelenia itp) + kolor przewodni”): a sign on a cloth
// in the guild's colour, both from the lists of data/guilds.json (`crest`),
// kept as "oak-green" (guilds.crest, 0330). Its leader and deputies, or whoever has
// the right "crest" (guild-rights.js), choose it,
// for free and whenever they like; until then the guild has the blue banner
// with the stag, as the Ramka Sztandaru had for everyone. The crest goes with
// the guild's tag in every answer that has it (tag-and-crest.js), read anew each
// time, so a change shows with the next look at any part of the page.

import { content } from './content.js';
import { mayIn, mayNow, requireRight } from './guild-rights.js';
import { requireMember } from './guild-trials.js';
import { ApiError, json, readJson } from './http.js';

// Whether a character with its place in a guild (guildOf) may change its crest and what
// the guild says of itself (descriptions.js).
export const changesCrest = (guild, now) => mayIn(guild, 'crest', now);

// POST /api/guild/crest { sign, colour }: the guild's crest from now on. The
// character still may change it at the write.
export async function setGuildCrest(context) {
  const { player, guild, db } = await requireMember(context);
  requireRight(guild, 'crest', context.now);
  const { sign, colour } = await readJson(context.request);
  const { signs, colours, texts } = content().guilds.crest;
  if (!signs.some((one) => one.id === sign) || !colours.some((one) => one.id === colour)) throw new ApiError(400, 'invalid_crest', texts.unknown);
  const crest = `${sign}-${colour}`;
  const may = mayNow('crest', player.row.id, guild.id, context.now);
  const { meta } = await db.prepare(`UPDATE guilds SET crest = ? WHERE id = ? AND ${may.sql}`).bind(crest, guild.id, ...may.binds).run();
  if (meta.changes !== 1) throw new ApiError(409, 'guild_changed', 'Gildia zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
  return json({ crest, text: texts.saved });
}
