// POST /api/guild/name { name, tag }: the leader gives the guild a new name,
// a new tag or both in place of those the game does not allow or the author
// ordered changed (refused-names.js), for free. Only what waits changes: a
// name that may stand stays as it is, whatever is sent. The same rules as in
// founding a guild (guilds.js), and the ordered name cannot be taken again.
// The guild's chat, the Ranking, Podbój and the matches show it at once.

import { assertion, atomically } from './atomic.js';
import { characterView, loadPlayer, requirePlayer } from './characters.js';
import { content } from './content.js';
import { guildName, guildOf, guildTag, refuseGuildTaken } from './guilds.js';
import { ApiError, json, readJson } from './http.js';
import { endWait, guildNamed, refuseOrdered } from './refused-names.js';

export async function renameGuild(context) {
  const { session, player } = await requirePlayer(context);
  const db = context.env.DB;
  const guild = await guildOf(db, player.row.id);
  // The names that wait are the leader's to change alone (waitingNamesSql).
  const kinds = player.renames.map((one) => one.kind).filter((kind) => kind === 'guild' || kind === 'tag');
  if (!guild || kinds.length === 0) throw new ApiError(403, 'not_allowed', content().names.texts.notNow);
  const body = await readJson(context.request);
  const next = { name: kinds.includes('guild') ? guildName(body.name) : guild.name, tag: kinds.includes('tag') ? guildTag(body.tag) : guild.tag };
  const whose = { userId: session.userId, guildId: guild.id };
  if (kinds.includes('guild')) await refuseOrdered(db, ['guild'], whose, next.name);
  if (kinds.includes('tag')) await refuseOrdered(db, ['tag'], whose, next.tag);
  await refuseGuildTaken(db, next.name, next.tag, guild.id);
  try {
    await atomically(
      db,
      [
        assertion(db, "EXISTS (SELECT 1 FROM guilds WHERE id = ? AND name = ? AND tag = ?) AND EXISTS (SELECT 1 FROM guild_members WHERE guild_id = ? AND character_id = ? AND role = 'leader')", [
          guild.id,
          guild.name,
          guild.tag,
          guild.id,
          player.row.id,
        ]),
        ...guildNamed(db, guild, next),
        ...kinds.map((kind) => endWait(db, kind, guild.id, 'changed', context.now)),
      ],
      () => new ApiError(409, 'guild_changed', 'Gildia zmieniła się w międzyczasie. Spróbuj jeszcze raz.'),
    );
  } catch (error) {
    if (/UNIQUE/.test(String(error?.message ?? error))) throw new ApiError(409, 'name_taken', 'Gildia o tej nazwie albo z tym skrótem już istnieje.');
    throw error;
  }
  return json({ guild: next, character: characterView(await loadPlayer(db, session.userId), context.now) });
}
