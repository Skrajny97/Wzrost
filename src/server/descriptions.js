// What a guild and a character say of themselves (two players' ideas, sent by
// the author on 26.12.2026 as „propozycje do zrealizowania”; DECISIONS.md, "Opis
// gildii i opis postaci"): the guild's, its rules above all, up to a thousand
// signs with their lines, written by its leader and deputies, stands under its
// crest where every member sees it (guild-board.js) and on its card, which
// anyone opens (guild-apply.js); a character's, up to two hundred in one
// paragraph, under the title on its card (profile.js).
//
// Each is a message of the chat in a channel of its own that no tab shows,
// guild-about:<id> and about:<id>, as the words of those who apply to a guild
// are (guild-applications.js). So the chat's rules are its rules: the words it
// stars, no links (but a guild's, whose leader and deputies write them on its
// board of announcements too), the rules accepted first, silences, hidden
// players, reports with the moderators' list, the translation, and what goes
// with a character, an account and a guild. A channel holds the last message
// alone: the one before goes, or, while the moderation has a report of it to
// decide on, stays for it as one taken down by its writer (chat.js, deleteChat).

import { atomically } from './atomic.js';
import { playersText } from './chat-guard.js';
import { ADMIN_LINK, mutedText, requireChatter, shownText } from './chat.js';
import { content } from './content.js';
import { changesCrest } from './guild-crest.js';
import { guildAsked, guildChanged, guildFrom, stillAsRead } from './guilds.js';
import { ApiError, json, readJson } from './http.js';
import { t } from './i18n.js';
import { OF_SESSION } from './sessions.js';
import { guessLanguage, translationOn } from './translate.js';

const GUILD = 'guild-about';
const CHARACTER = 'about';
const rules = () => content().chat.rules;

// Whose description a channel holds, "guild" or "character", or null for any
// other channel; and in SQL the guild's id out of it, null for the others.
export const describes = (channel) => (channel.startsWith(`${GUILD}:`) ? 'guild' : channel.startsWith(`${CHARACTER}:`) ? 'character' : null);
export const describedGuildSql = (channel) => `CASE WHEN ${channel} LIKE '${GUILD}:%' THEN CAST(substr(${channel}, ${GUILD.length + 2}) AS INTEGER) END`;
// The channels of the guilds' descriptions, for what goes with a guild gone
// (guilds.js, guildRemoval).
export const GUILD_DESCRIPTIONS = `${GUILD}:%`;

// --- What is read ------------------------------------------------------------

// The question of the description in `channel` for the account `reader`, who sees
// none by a player it hides, to ask with others at once (descriptionView): both
// in SQL over the bound values.
const asked = (db, channel, reader, binds) =>
  db
    .prepare(
      `SELECT m.id, m.user_id, m.text, u.language AS writer_language FROM chat_messages m JOIN users u ON u.id = m.user_id
       WHERE m.channel = ${channel} AND m.hidden_at IS NULL AND m.user_id NOT IN (SELECT blocked_id FROM chat_blocks WHERE user_id = ${reader})
       ORDER BY m.id DESC LIMIT 1`,
    )
    .bind(...binds);
export const characterDescriptionAsked = (db, characterId, reader, ...binds) => asked(db, `'${CHARACTER}:' || ${characterId}`, reader, binds);
// `guild` (guildOf): the reader's own, whose leader and deputies see the
// description they may change whoever wrote it.
export const guildDescriptionAsked = (db, guildId, userId, guild = null) => asked(db, '?1', '?2', [`${GUILD}:${guildId}`, guild?.id === guildId && changesCrest(guild) ? 0 : userId]);

// A description as the page shows it, or null for none: its words, the message
// they are, whether the account `userId` wrote it, and where the chat
// translates, the language it is in. The links of a guild's open for its members
// alone (`links`); anyone else reads them as words, since the chat lets no
// player send a link to everyone.
export function descriptionView(row, { env, userId, links = false }) {
  const text = row && (links ? row.text : shownText(row.text).trim());
  if (!text) return null;
  return {
    id: row.id,
    text,
    ...(row.user_id === userId && { own: true }),
    ...(links && /https?:\/\//i.test(text) && { links: true }),
    ...(translationOn(env) && { language: guessLanguage(shownText(text), row.writer_language) }),
  };
}

// --- What is written ---------------------------------------------------------

// The words of who asks (`found`, requireChatter) as the chat keeps them
// (playersText), at most `most` signs of them as they show, or null for none.
async function wordsOf({ now }, found, channel, raw, most, options, noLinks) {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const { session, character, account, role, db } = found;
  if (!account.chat_rules_at) throw new ApiError(403, 'rules', 'Najpierw zaakceptuj zasady czatu.');
  if (account.chat_muted_until > now) throw new ApiError(403, 'muted', mutedText(account.chat_muted_until));
  const tooLong = () => new ApiError(400, 'too_long', `Opis może mieć najwyżej ${most} znaków.`);
  let text;
  try {
    text = await playersText({ db, now, userId: session.userId, character, role }, channel, raw, options);
  } catch (error) {
    if (error.code === 'empty') return null;
    if (error.code === 'too_long') throw tooLong();
    if (error.code === 'link') throw new ApiError(400, 'link', noLinks);
    throw error;
  }
  if ([...text.replace(ADMIN_LINK, (whole, label) => label ?? whole)].length > most) throw tooLong();
  return text;
}

// The description in `channel` is `text` from now on, or none (null), which also
// one silenced may take down, as a message of its own. `guards` hold the
// write, else `changed()`. The row descriptionView shows.
async function described({ now }, { session, character, account, db }, channel, text, guards = [], changed) {
  const { userId } = session;
  const results = await atomically(
    db,
    [
      ...guards,
      db.prepare('DELETE FROM chat_messages WHERE channel = ? AND id NOT IN (SELECT message_id FROM chat_reports WHERE closed_at IS NULL)').bind(channel),
      db.prepare('UPDATE chat_messages SET hidden_at = COALESCE(hidden_at, ?), deleted_at = COALESCE(deleted_at, ?) WHERE channel = ?').bind(now, now, channel),
      ...(text === null
        ? []
        : [
            db
              .prepare('INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
              .bind(channel, userId, character.id, character.name, character.level, character.class_id, text, now),
          ]),
    ],
    changed,
  );
  return text === null ? null : { id: results.at(-1).meta.last_row_id, user_id: userId, text, writer_language: account.language };
}

// POST /api/guild/description { text }: the guild's description, by its leader or
// a deputy, still one of them at the write; empty words take it away.
export async function describeGuild(context) {
  const found = await requireChatter(context, (id) => [guildAsked(context.env.DB, id, OF_SESSION.id)]);
  const { session, character, db } = found;
  const guild = await guildFrom(db, found.read[0].results[0]);
  if (!guild) throw new ApiError(403, 'no_guild', 'Nie należysz do gildii.');
  if (!changesCrest(guild)) throw new ApiError(403, 'not_allowed', 'Może to zrobić lider albo zastępca.');
  // With its links it takes more than a request's usual 4 KB, as an
  // announcement does (chat.js, sendChat).
  const body = await readJson(context.request, rules().linkMaxLength * 6 + 1024);
  const channel = `${GUILD}:${guild.id}`;
  const text = await wordsOf(context, found, channel, body.text, rules().descriptions.guild, { links: true, guild: true, notice: true });
  const row = await described(context, found, channel, text, [stillAsRead(db, guild.id, [[character.id, ['leader', 'deputy']]])], guildChanged);
  return json({ description: descriptionView(row, { env: context.env, userId: session.userId, links: true }), text: row ? t('Opis gildii zapisany.') : t('Opis gildii usunięty.') });
}

// POST /api/character/description { text }: the description of the character
// played now; empty words take it away.
export async function describeCharacter(context) {
  const found = await requireChatter(context);
  const { text } = await readJson(context.request);
  const channel = `${CHARACTER}:${found.character.id}`;
  const row = await described(context, found, channel, await wordsOf(context, found, channel, text, rules().descriptions.character, {}, 'W opisie postaci nie może być linków.'));
  return json({ description: descriptionView(row, { env: context.env, userId: found.session.userId }), text: row ? t('Opis postaci zapisany.') : t('Opis postaci usunięty.') });
}
