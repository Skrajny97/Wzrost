// The chat of the Społeczność tab (DECISIONS.md, "Czat"): the Globalny and
// the Wymiana channels of data/chat.json, the English one where English is
// on (chatChannels in content.js), and the private conversations of
// two characters beside them, open from the character level of its unlock
// (community in data/unlocks.json). A message in the Wymiana can show items
// from the writer's bag, as they were when it was sent, and the writer's
// materials, minerals, herbs, potions and camp resources, each with the
// number of pieces shown, for offers made in words. A character closes a private conversation until a newer message
// comes. The open chat asks every few seconds for the messages after the
// last one it has. A player writes once they accept the rules, once every few seconds,
// with no links and with rude words masked (both lists, the Polish and the
// English, in every channel); words that insult people for who they are, erotic
// ones and threats are not sent at all (chat-guard.js). Only the admin writes links,
// bare or with a label, "[Changelog - 1](https://…)", which the chat shows
// as the label (the author: "Daj mi - adminowi możliwość dawania linków w
// czacie" and "żebym mógł gdzies taki link podpisać jako Changelog - 1"),
// and a guild's leader and deputies in its channels (#360, the author on
// 15.12.2026: „Pozwól liderom i zastępcom dodawać linki na czacie
// gildii”), or whoever's rank lets it (guild-rights.js). As the Play Store asks of
// content made by players, every message can be reported, a player can
// hide the messages of another, a message reported by a few players goes
// down until the moderation looks at it, and the moderation takes messages
// down and silences accounts. A player takes its own messages down too
// (deleteChat). The moderation is the author's account (the
// admin) and the accounts the author names moderators in the author's
// panel; the chat marks their characters. "@" and a character's whole name
// tag it in a message (mentions.js). Where English is on, a message in the
// other language than the reader's has "A→ Przetłumacz", a machine's
// translation (translate.js). A guild's leader and its deputies, or whoever keeps
// order there, pin one
// message of its channel over the Gildia tab (pinChat). A guild's description
// and a character's are messages of no tab, under the same rules
// (descriptions.js).
//
// The posts of the talks with the author (insight-talks.js) are messages too,
// of a channel for each topic, "insight:<id>": read and written there alone,
// under the same words refused, silences, reports, hidden players and
// moderation. So are those of a guild's Forum (guild-forum.js), "forum:<id>",
// where the announcements of its board are topics too. The System's lines about a
// guild are messages of its channel, but no part of the chat (ofChannel): they are
// read in the Kronika of its Sala Narad (guild-chronicle.js).
//
// The game's servers have each a chat of its own. Only the comments under "Co
// nowego?" are one for all of them, on server 0: a player of another server
// comes to them by the door (door.js) as a guest, to addresses of their own
// (/api/news/talk), and to nothing else of this chat.

import { canonicalCounts, canonicalStack, isUnlocked, itemView, knownStack, materialView, questPeriod, refusedTextKind } from '../engine/index.js';
import { atOnce } from './at-once.js';
import { isAuthor } from './author.js';
import { WAITING_SILENCES, forgiven, playersText, silencesView } from './chat-guard.js';
import { judgeLater } from './chat-judge.js';
import { chatChannels, content } from './content.js';
import { friendNews, friendsWaiting } from './community.js';
import { nameColorOf } from './cosmetics.js';
import { describedGuildSql, describes } from './descriptions.js';
import { inBook } from './house-visits.js';
import { tell } from './door.js';
import { noticeTopics, noticesAdopted, ofForum, postCounted, postKept, postTaken, readsForum, topicIdSql as forumTopicSql } from './guild-topics.js';
import { tagAndCrest, tagAndCrestSql } from './tag-and-crest.js';
import { guildAsked, guildChannel, guildFrom, guildNews, guildOf } from './guilds.js';
import { findMentions, mentionPeople, mentionsAsked, mentionsSaved, mentionsSql, mentionsView, newestMentions } from './mentions.js';
import { chatAccountName } from './names.js';
import { withoutDraws } from './parlour.js';
import { partyNews } from './parties.js';
import { iosApp } from './platform.js';
import { liveTrades, tradeNews } from './trades.js';
import { ofTalk, readsTopic, topicBack, topicDown, topicIdSql } from './insight-topics.js';
import { duelNews, duelsAsked } from './card-duel.js';
import { duelNews as friendDuelNews } from './friend-duels.js';
import { guildForumOn, guildPeopleOn, newsCommentsOn, thisServer } from './features.js';
import { mayIn, mayNow, OWN_RANK, rankBeside, requireRight, rightRefused, withRight } from './guild-rights.js';
import { ApiError, json, readJson } from './http.js';
import { language, t } from './i18n.js';
import { OF_WRITER, alsoThere, characterOfGuest, guestWrites, serverOfGuest } from './insight-guests.js';
import { OWN_CHARACTERS } from './roles.js';
import { OF_SESSION, requirePlayableWith, requireSession } from './sessions.js';
import { guessLanguage, translateText, translationOn } from './translate.js';

const DAY = 24 * 3600000;
// How often the time the game last asked is written down: who is online
// for a Wymiana (trades.js).
const SEEN_EVERY = 30000;
// A silence "na stałe" lasts until the end of the time Date knows.
export const FOREVER = 8.64e15;

// Signs that change how text looks without showing (zero-width, the
// direction of writing), and the control ones such as new lines. The
// zero-width joiner stays between two emoji, where it makes them one: 🤷
// and ♂️ joined are 🤷‍♂️, a man shrugging, and apart a shrug and the sign of
// a man (the author, 8.12.2026: „Niektóre emotikony w czacie powodują
// wysyłanie jednocześnie emotikony symbolu męskiej płci”). Before the
// joiner an emoji may carry its look (U+FE0F) or a skin tone. Elsewhere
// the joiner goes, as it could hide a word from the filter.
const INVISIBLE = /(\p{Extended_Pictographic}[\ufe0f\p{Emoji_Modifier}]{0,2}\u200d)(?=\p{Extended_Pictographic})|[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/gu;
const unseen = (text) => text.replace(INVISIBLE, (whole, joined) => joined ?? '');
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;
// An address: http(s), www., a name with a known domain ending, or any
// name with a two-letter or longer ending and a path ("gra.co/konto").
// Endings that are words of their own in Polish ("co", "to", "no") count
// only with a path, so "Hej.co tam?" is no link. The text is read with
// wide letters as plain ones and every kind of full stop as a dot (review
// of 12.11.2026: "gra．pl" with a full-width dot passed).
const LINK =
  /https?:\/\/|www\.|[\p{L}\p{N}-]+\.(?:pl|com|net|org|eu|io|gg|me|tv|ly|xyz|ru|info|app|dev|link|site|online|shop|club|fun|top|uk|de|us|ua|cz|sk|biz|cc|live|store|tk|ml|gq|cf|click|icu|cn|su|vip|life|world|space|website|tech|page|ws|fr|nl|au|gift|games|rocks|buzz|work|wtf|ai|gl|ink|cam|bond|cyou|sbs|cfd|mobi|asia|network|digital|email|center|news|blog|cloud|host|art|xn--[a-z0-9-]+)(?![\p{L}\p{N}])|[\p{L}\p{N}-]+\.\p{L}{2,}\//iu;
const asRead = (text) => text.normalize('NFKC').replace(/[\u3002\uff61\uff0e]/g, '.');
const WORD = /[\p{L}\p{N}_]+/gu;
// An admin's link: a label in square brackets with its address in round
// ones, or a bare address; http(s) only, the address without spaces.
export const ADMIN_LINK = /\[([^[\]]{1,80})\]\((https?:\/\/[^\s()]{1,500})\)|(https?:\/\/[^\s()]{1,500})/giu;

// The address of a question of the FAQ, as its "Kopiuj link" copies it: kept
// as the question's number, "FAQ #12", which the page shows as the way there
// (src/client/links.js, faqMarks), so a moderator or any player may send it
// to someone who asks, with no link in the message. An address under the
// admin's label stays a link.
const FAQ_ADDRESS = /(?<!\]\()https?:\/\/[^\s()/]{1,200}\/#\/faq\/(\d{1,9})(?![\d/])/giu;

// The end of a silence, Polish time, as the request's language writes it:
// "06.11, 14:30", in English "06/11, 14:30".
const untilOptions = { timeZone: 'Europe/Warsaw', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' };
const untilFormats = { pl: new Intl.DateTimeFormat('pl-PL', untilOptions), en: new Intl.DateTimeFormat('en-GB', untilOptions) };

// A channel of this server (chatChannels): the English one only where
// English is on.
function channelOf(id) {
  const channel = chatChannels().find((entry) => entry.id === id);
  if (!channel) throw new ApiError(404, 'no_channel', 'Nie ma takiego kanału.');
  return channel;
}

const whole = (value) => (/^\d{1,15}$/.test(value ?? '') ? Number(value) : 0);

// The channel of the private messages, each with its recipient.
const PRIVATE = 'private';
// The channel of the character's guild (guilds.js), kept as "guild:<id>".
const GUILD = 'guild';
// The guild's two more channels (998.1 and 998.2, accepted by the author on
// 16.11.2026; a player asked for „tablica ogłoszeń albo czat lidera i
// zastępców”), kept as "<kind>:<id>" too: its board of announcements on
// the Gildia's page ("notice"), which its members read and its leader and
// deputies write, and the channel of its leader and deputies alone
// ("lead", the chat's tab Dowództwo). The words of those who apply to the
// guild ("apply", guild-applications.js) are such messages too, of no tab, which
// its leader and deputies read beside the application. Where a guild has ranks
// of its own, each of the three is for those with a right to it: "notices",
// "council" and "recruit" (guild-rights.js).
const NOTICE = 'notice';
const LEAD = 'lead';
const APPLY = 'apply';
const GUILD_KINDS = [GUILD, NOTICE, LEAD];
// The right to read a channel that is not every member's.
const READS = { [LEAD]: 'council', [APPLY]: 'recruit' };
// Whether a member adds links in a channel of its guild (#360): who writes its
// announcements does, and in Dowództwo everyone who is there.
const addsLinks = (guild, kind, now) => mayIn(guild, kind === LEAD ? READS[LEAD] : 'notices', now);
// Whether a guild's channel is a guild channel at all.
const ofGuild = (channel) => [...GUILD_KINDS, APPLY].some((kind) => channel.startsWith(`${kind}:`));
// Whether the character in `guild` (guildOf) reads `channel`, a guild's:
// its own guild's, and the leaders' and the applicants' only with the right to it.
function readsGuildChannel(guild, channel, now) {
  if (!guild) return false;
  const [kind, id] = channel.split(':');
  return [...GUILD_KINDS, APPLY].includes(kind) && Number(id) === guild.id && (!READS[kind] || mayIn(guild, READS[kind], now));
}

// The messages of a channel (`m`, its id bound) in SQL. Of a guild's own one only
// what people write: the System's lines there are the Kronika's
// (guild-chronicle.js; a player, 28.12.2026: „bardzo ciężko rozmawia się z kimś
// na chacie”), so the chat shows none of them, counts none as unread and drops no
// message for them. An index of its own (0356) passes them over.
const ofChannel = (channel) => `m.channel = ?${channel.startsWith(`${GUILD}:`) ? ' AND m.system = 0' : ''}`;

// The guild channel a request names, `kind` of GUILD_KINDS: the one of the
// asking character's guild, which only its members read and write in; the
// leaders' only for its leader and deputies, and the board written only by
// them (`writing`), or by those whose rank lets them.
function guildChannelFor({ guild }, kind, writing, now) {
  if (!guild) throw new ApiError(403, 'no_guild', 'Nie należysz do gildii.');
  if (kind === LEAD) requireRight(guild, READS[LEAD], now, () => new ApiError(403, 'no_lead', 'Kanał Dowództwo jest dla lidera i zastępców.'));
  if (kind === NOTICE && writing) requireRight(guild, 'notices', now, () => new ApiError(403, 'no_lead', 'Ogłoszenia piszą lider i zastępcy.'));
  return `${kind}:${guild.id}`;
}
// The channel of the character's Drużyna (parties.js; the author,
// 16.11.2026: „Stwórz też czat dla założonej Drużyny”), kept as
// "party:<id>": only its members read and write in it, and its messages go
// with the party (partyRemoval).
const PARTY = 'party';
const ofParty = (channel) => channel.startsWith(`${PARTY}:`);
// The channel of the party the character is in, or null. A party's id is
// never given again (AUTOINCREMENT), so a new party reads none of an old
// one's messages.
const partyChannelOf = async (db, characterId) => partyChannelFrom(await partyAsked(db, characterId).first());
const partyAsked = (db, value, who = '?1') => db.prepare(`SELECT m.party_id FROM party_members m JOIN parties p ON p.id = m.party_id WHERE m.character_id = ${who}`).bind(value);
const partyChannelFrom = (row) => (row ? `${PARTY}:${row.party_id}` : null);
function partyChannelFor({ party }) {
  if (!party) throw new ApiError(403, 'no_party', 'Nie jesteś w przymierzu.');
  return party;
}
// The guild and the party of the one who asks, read with its session
// (requireChatter's `beside`): { guild, party }, the party's channel, each
// null outside one.
const groupsAsked = (db, id) => [guildAsked(db, id, OF_SESSION.id), partyAsked(db, id, OF_SESSION.id)];
const groupsFrom = async (db, [guild, party]) => ({ guild: await guildFrom(db, guild.results[0]), party: partyChannelFrom(party.results[0]) });
// The channel of the moderation, the tab Administracja (the author,
// 18.11.2026: „dodaj też zakładkę czatu dla administracji (i moderatorów)
// nazwij go administracja”): only the admin and the moderators (chatRole)
// read and write it, whatever their characters' guilds and parties.
const STAFF = 'staff';
function staffChannelFor(role) {
  if (!role) throw new ApiError(403, 'no_staff', 'Ten kanał jest tylko dla administracji.');
  return STAFF;
}
// The veterans' channel, the tab Weterani (the author, 28.12.2026: „dla Weteranów specjalną
// zakładkę czatu”): the accounts with that rank and the moderation read and write it.
const VETERANS = 'veterans';
function veteransChannelFor(member) {
  if (!member) throw new ApiError(403, 'no_veterans', 'Ten kanał jest tylko dla weteranów i administracji.');
  return VETERANS;
}
// The comments under a bigger change of "Co nowego?" (news.js; the author,
// 22.12.2026: „dodać opcje "Zostaw komentarz"”), a channel for each entry,
// kept as "news:<entry's id>": every player with the Społeczność reads and
// writes it, with the chat's rules, silences, reports and hidden players.
// Its tags are only words (findMentions), as it lights nothing. The entry's
// deletion takes the channel along (news.js, deleteNews).
const NEWS = 'news';
export const newsChannel = (id) => `${NEWS}:${id}`;
const ofNews = (channel) => typeof channel === 'string' && channel.startsWith(`${NEWS}:`);
// SQL true while the entry (its id bound) takes comments.
const TAKES_COMMENTS = 'EXISTS (SELECT 1 FROM news WHERE id = ? AND big = 1)';
async function newsChannelFor(db, asked) {
  const id = whole(asked.slice(NEWS.length + 1));
  const there = newsCommentsOn() && id > 0 && (await db.prepare(`SELECT ${TAKES_COMMENTS} AS there`).bind(id).first()).there === 1;
  if (!there) throw new ApiError(404, 'no_entry', 'Tu nie można już pisać komentarzy.');
  return newsChannel(id);
}
// A guest reads and writes nothing here but the comments.
function commentsOnly({ guest }, channel) {
  if (guest && !ofNews(channel)) throw new ApiError(404, 'no_channel', 'Nie ma takiego kanału.');
}
// The channel of the character's own group (`groups`, groupsFrom) a request
// names: its guild's (GUILD_KINDS), its party's, the moderation's (`role`,
// chatRole) or the veterans' (`veterans`: whether it is let in there), or the
// comments' of an entry; null for another channel.
function groupChannelFor(db, groups, asked, writing, { role = null, veterans = false, now }) {
  if (ofNews(asked)) return newsChannelFor(db, asked);
  if (GUILD_KINDS.includes(asked)) return guildChannelFor(groups, asked, writing, now);
  if (asked === PARTY) return partyChannelFor(groups);
  if (asked === STAFF) return staffChannelFor(role);
  if (asked === VETERANS) return veteransChannelFor(veterans);
  return null;
}
// The pinned message of a guild's channel (1.12.2026; a player: „Brakuje
// opcji aby Lider i Vice gildii miał możliwość podwieszać wiadomości
// bezpośrednio na czacie Gildii”, the author: „funkcja "Przypnij"”;
// chat_pins, migration 0178): one for the guild at a time, over its Gildia
// tab, pinned and unpinned by its leader and deputies, or whoever has the right
// "order" (guild-rights.js). It keeps a copy of
// the message, as the channel keeps its last messages only, and shows its
// writer's name now; a reader who hides the writer does not see it. A
// message taken down goes from it (reportChat, moderateChat), and a guild
// gone takes it along (guilds.js, guildRemoval).
const pinOf = (db, channel, userId) =>
  db
    .prepare(
      `SELECT p.message_id, COALESCE(c.name, p.name) AS name, p.text, p.created_at, p.pinned_at, b.name AS pinned_by_name
       FROM chat_pins p LEFT JOIN characters c ON c.id = p.character_id LEFT JOIN characters b ON b.id = p.pinned_by
       WHERE p.channel = ? AND p.user_id NOT IN (SELECT blocked_id FROM chat_blocks WHERE user_id = ?)`,
    )
    .bind(channel, userId);
// The pin as the page shows it: an admin's links as their labels, as in a
// message's sheet (shownText).
const pinView = (row) =>
  row ? { messageId: row.message_id, name: row.name, text: shownText(row.text), createdAt: row.created_at, pinnedBy: row.pinned_by_name ?? null, pinnedAt: row.pinned_at } : null;
// The rank of who wrote a message `m` in the channel of the guild `?`, for its
// name beside the writer's (4013), as JSON: { role, own }.
const WRITERS_RANK = `(SELECT json_object('role', w.role, 'own', ${OWN_RANK}) FROM guild_members w WHERE w.character_id = m.character_id AND w.guild_id = ?) AS writers_rank`;
function rankPart(row) {
  const rank = row.writers_rank && rankBeside(JSON.parse(row.writers_rank));
  return rank ? { rank } : {};
}

// The messages between two characters, either way (`m` is chat_messages).
const PAIR = '((m.character_id = ? AND m.recipient_id = ?) OR (m.character_id = ? AND m.recipient_id = ?))';
const pairOf = (one, other) => [one, other, other, one];

// The other character of a private conversation: another player's, played
// now or set aside (it reads the message when its player plays it again).
const partnerOf = async (db, character, id, userId) => partnerFrom(id > 0 ? await partnerAsked(db, id).first() : null, character, userId);
const partnerAsked = (db, id) => db.prepare(`SELECT id, user_id, name, level FROM characters WHERE id = ? AND ${OWN_CHARACTERS}`).bind(id);
function partnerFrom(other, character, userId) {
  if (!other) throw new ApiError(404, 'no_character', 'Nie ma takiej postaci.');
  if (other.id === character.id || other.user_id === userId) throw new ApiError(400, 'self', 'Do siebie nie napiszesz.');
  return other;
}

// The beginning of a message, as the bar over the chat and the bubble of
// a new private message show it (#397), on one line, cut between whole
// signs (an emoji is not split).
const PREVIEW = 80;
function preview(text) {
  const signs = Array.from(shownText(text ?? '').replace(/\s+/g, ' ').trim());
  return signs.length > PREVIEW ? `${signs.slice(0, PREVIEW - 1).join('')}…` : signs.join('');
}

// The private conversations of a character, the most recent first, each
// with the other character and the newest message that one wrote, without
// the players it hides and those it closed, until a newer message comes.
// Each also with its last message either way, for the bar over the chat
// and the bubble of a new private message (#397).
// Its messages are read either way apart, each by its own index of private
// ones (0043 and 0303): with an OR between them, every look at the chat went
// through all the character ever wrote on any channel, and these looks were
// almost half of what the database reads (24.12.2026).
const conversationsOf = (db, userId, characterId) =>
  db
    .prepare(
      `SELECT c.id, c.name, c.class_id, s.latest, s.last, l.text AS last_text, l.character_id AS last_from
       FROM (SELECT other, MAX(id) AS last, MAX(theirs) AS latest
             FROM (SELECT m.recipient_id AS other, m.id, NULL AS theirs FROM chat_messages m
                   WHERE m.character_id = ? AND m.recipient_id IS NOT NULL AND m.channel = '${PRIVATE}' AND m.hidden_at IS NULL
                   UNION ALL
                   SELECT m.character_id, m.id, m.id FROM chat_messages m
                   WHERE m.recipient_id = ? AND m.character_id != ? AND m.channel = '${PRIVATE}' AND m.hidden_at IS NULL)
             GROUP BY other) s
       JOIN characters c ON c.id = s.other
       JOIN chat_messages l ON l.id = s.last
       LEFT JOIN chat_closed x ON x.character_id = ? AND x.other_id = s.other
       WHERE c.${OWN_CHARACTERS} AND c.user_id NOT IN (SELECT blocked_id FROM chat_blocks WHERE user_id = ?) AND (x.last_id IS NULL OR s.last > x.last_id)
       ORDER BY s.last DESC LIMIT ?`,
    )
    .bind(characterId, characterId, characterId, characterId, userId, content().chat.rules.conversations);
// A conversation for the tabs: the other character, the newest message it
// wrote (`latest`) and the conversation's last message: its id, its
// beginning and whether the reader wrote it (`mine`).
const conversationView = (row, characterId) => ({
  id: row.id,
  name: row.name,
  classId: row.class_id,
  latest: row.latest ?? 0,
  last: row.last,
  text: preview(row.last_text),
  mine: row.last_from === characterId,
});

// Why a silenced account cannot write, in the request's language, which
// writes the date its own way.
export function mutedText(until) {
  if (until >= FOREVER) return t('Czat jest dla Ciebie wyciszony na stałe.');
  return t('Czat jest dla Ciebie wyciszony do {until}.', { until: untilWords(until) });
}
export const untilWords = (until) => (untilFormats[language()] ?? untilFormats.pl).format(new Date(until));

// "admin" for the author's account, "moderator" for an account the author
// named, null for everyone else. `row` has the account's login, google_sub
// and chat_moderator.
export const chatRole = (env, row) =>
  isAuthor(env, { login: row.login, google: row.google_sub !== null }) ? 'admin' : row.chat_moderator === 1 ? 'moderator' : null;
// "veteran" for an account with that rank and no role of the moderation (the author,
// 28.12.2026: „Stwórz też rangę jak moderator "weteran"”): marked by the name like a role and
// let into the veterans' channel, with no power over anyone's messages, so never a `role`.
export const veteranPart = (env, row) => (row.chat_veteran === 1 && !chatRole(env, row) ? { veteran: true } : {});

// The text of an announcement on a guild's board with its lines and spaces
// as written (a guild's leader, 22.12.2026: „żeby ogłoszenie gildii po
// zatwierdzeniu […] utrzymywało format z odstępami i linijkami”): no spaces
// at a line's end, at most eight together and two empty lines in a row.
// The page's counter counts the same way (src/client/chat-length.js).
const linesKept = (text) =>
  text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(CONTROL, ' ').replace(/\s/g, ' ').replace(/ {9,}/g, ' '.repeat(8)).trimEnd())
    .join('\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();

// Words that do not go out at all (data/chat.json, `guard`): the `kind` of what is in
// them, and the `text`, for the moderation to see (chat-guard.js).
export class RefusedText extends ApiError {
  constructor(kind, text) {
    super(400, 'refused', content().chat.texts.guard[kind]);
    this.kind = kind;
    this.text = text;
  }
}

// The message as it is kept, for playersText (chat-guard.js), by which every text for
// other players comes: one line of visible signs (an announcement on
// a guild's board keeps its lines, `notice`), within the length, without what the
// automat refuses (but the `author`'s own words) and without
// links, with the words of data/chat.json turned into stars, of
// both lists (words, wordsEn) in every channel and language. The
// admin's (`admin`), and those of who adds links in a guild's
// channels (`links`, #360; addsLinks), may hold links (ADMIN_LINK): a labelled one
// counts as its label towards the length, the whole message stays within
// linkMaxLength signs, and the addresses keep their letters, stars only in
// the words around them and in the labels. Only the admin's may be longer
// (adminMaxLength), and an announcement (noticeMaxLength). Another member's link in a guild's channel (`guild`)
// hears who adds links there. A post of the talks with the author keeps its
// lines too, and has its own most signs (`talk`, insight-talks.js), and so has one
// of a guild's Forum (with `guild`, guild-forum.js).
export function cleanText(raw, { author = false, admin = false, links = admin, guild = false, notice = false, talk = 0 } = {}) {
  const empty = () => new ApiError(400, 'empty', talk ? 'Najpierw coś napisz.' : 'Napisz wiadomość.');
  if (typeof raw !== 'string') throw empty();
  const seen = unseen(raw.normalize('NFC'));
  const text = (notice || talk ? linesKept(seen) : seen.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim()).replace(FAQ_ADDRESS, 'FAQ #$1');
  if (!text) throw empty();
  // The admin writes much longer (the author, 1.12.2026: „admin powinien
  // mieć nieograniczoną albo bardzo dużą liczbę znaków”; 500 for everyone
  // else since 14.11.2026). The page's counter by the line to write in
  // counts the same way (src/client/chat-length.js).
  const { maxLength, adminMaxLength, noticeMaxLength, linkMaxLength } = content().chat.rules;
  const limit = talk || (admin ? adminMaxLength : notice ? noticeMaxLength : maxLength);
  const shown = links ? text.replace(ADMIN_LINK, (whole, label) => label ?? whole) : text;
  if ([...shown].length > limit || [...text].length > linkMaxLength) throw new ApiError(400, 'too_long', talk ? `Wpis może mieć najwyżej ${limit} znaków.` : `Wiadomość może mieć najwyżej ${limit} znaków.`);
  // The addresses aside, whose letters are no words.
  const refused = author ? null : refusedTextKind(links ? text.replace(ADMIN_LINK, (whole, label) => label ?? ' ') : text, content().chat.guard);
  if (refused) throw new RefusedText(refused, text);
  const words = [...content().chat.words, ...(content().chat.wordsEn ?? [])];
  // A word whose rude part sits inside one of wordsAllowed stays as written
  // ("pushujący", "rushujemy": 19.11.2026, the chat starred a player's
  // "pushujący" for its "huj"); the part goes out as a space, so that the
  // letters around it do not join into a rude word.
  const allowed = content().chat.wordsAllowed ?? [];
  const rude = (word) => {
    const plain = allowed.reduce((text, fine) => text.replaceAll(fine, ' '), word.toLowerCase());
    return words.some((bad) => plain.includes(bad));
  };
  const masked = (part) => part.replace(WORD, (word) => (rude(word) ? '*'.repeat([...word].length) : word));
  if (!links) {
    if (LINK.test(asRead(text))) {
      if (guild && guildPeopleOn()) throw new ApiError(400, 'link', withRight(content().guilds.people.ranks.errors.links, 'notices'));
      throw new ApiError(400, 'link', guild ? (talk ? 'Linki na Forum dodają tylko lider i zastępcy.' : 'Linki na czacie gildii dodają tylko lider i zastępcy.') : talk ? 'Linki może tu dodawać tylko autor gry.' : 'Linki w czacie są niedozwolone.');
    }
    return masked(text);
  }
  // With links: the words between the links and the labels masked, the
  // addresses as written.
  let kept = '';
  let at = 0;
  for (const found of text.matchAll(ADMIN_LINK)) {
    kept += masked(text.slice(at, found.index));
    const [whole, label, address] = found;
    kept += label === undefined ? whole : `[${masked(label)}](${address})`;
    at = found.index + whole.length;
  }
  return kept + masked(text.slice(at));
}

// The message as the chat shows it: the links as their labels, a bare
// address left out (mentions.js reads the tags in it, and a phone
// notification its beginning).
export function shownText(text) {
  return String(text).replace(ADMIN_LINK, (whole, label) => label ?? '');
}

// A message of the System (the Loteria's result in the Globalny, casino.js)
// shows as the System's: its words and time only. `readerId`: the character that
// reads, whom the message may tag (mentions.js); `from`: the server it plays on.
const messageView = (row, userId, env, readerId, from) =>
  row.system ? { id: row.id, system: true, text: row.text, createdAt: row.created_at, own: false } : playerMessageView(row, userId, env, readerId, from);

// Whether the page shows the message's addresses as links (links.js): the
// admin's anywhere, and any in a guild's channels, where nobody but those
// who add links there (and the admin) gets an address through (cleanText,
// #360). `row.channel` is the message's channel.
const linksShown = (row, role) => (role === 'admin' || (typeof row.channel === 'string' && ofGuild(row.channel))) && /https?:\/\//i.test(row.text);

// Who wrote it, for a reader on the server `from`: the number of the character
// there, by which the page opens a private conversation; one who plays on
// another server is met nowhere but here, so of him only which one it is.
export function writerOf({ character_id: id, guest }, from = thisServer()) {
  const server = guest ? serverOfGuest(guest) : thisServer();
  return server === from ? { characterId: guest ? characterOfGuest(guest) : id } : { server };
}

const playerMessageView = (row, userId, env, readerId, from) => ({
  id: row.id,
  ...writerOf(row, from),
  name: row.name,
  // The writer's account's name now, before the character's, "Wędrowiec
  // (Radomira)" (832 A, names.js), or null.
  account: chatAccountName(row.account_name, row.name),
  // The writer's guild now: its crest and its tag in square brackets beside
  // the name (guilds.js).
  ...tagAndCrest(row.tag_and_crest),
  // Its rank in the guild, in the guild's channels (4013), but for a member and
  // a Nowicjusz.
  ...rankPart(row),
  // The writer's name in its frame's colour now, or null (cosmetics.js).
  nameColor: nameColorOf(row.cosmetics),
  level: row.level,
  classId: row.class_id,
  text: row.text,
  createdAt: row.created_at,
  // An announcement changed since (editNotice).
  ...(row.edited_at && { editedAt: row.edited_at }),
  own: row.user_id === userId,
  role: chatRole(env, row),
  ...veteranPart(env, row),
  // Its addresses shown as links (#360).
  ...(linksShown(row, chatRole(env, row)) && { links: true }),
  ...(row.items && { items: JSON.parse(row.items) }),
  ...stacksPart(row.stacks),
  // The names it tags, as written, and whether it tags the reader.
  ...mentionsView(JSON.parse(row.mentions ?? '[]'), readerId),
  // The language it is written in, where the chat translates (translate.js).
  ...(translationOn(env) && { language: guessLanguage(shownText(row.text), row.writer_language) }),
});

// An item a Wymiana message shows: what its sheet tells.
const offeredItem = (item) => {
  const view = itemView(item, content());
  return {
    name: view.name,
    base: view.base,
    slot: view.slot,
    slotName: view.slotName,
    level: view.level,
    upgrade: view.upgrade,
    ...(view.stars ? { stars: view.stars } : {}),
    rarity: view.rarity,
    rarityName: view.rarityName,
    color: view.color,
    properties: view.properties,
    classNames: view.classNames,
    classLevel: view.classLevel,
  };
};

// The items of the writer's bag a message names by id, in that order: in a
// channel that has items, at most rules.items of them, none twice.
async function offeredItems(db, channel, characterId, ids) {
  if (ids === undefined || (Array.isArray(ids) && ids.length === 0)) return null;
  if (!channel?.items) throw new ApiError(400, 'no_items_here', 'Przedmioty pokażesz tylko w kanale Handel.');
  const most = content().chat.rules.items;
  if (!Array.isArray(ids) || !ids.every(Number.isInteger) || new Set(ids).size !== ids.length) throw new ApiError(400, 'bad_items', 'Nie ma takich przedmiotów.');
  if (ids.length > most) throw new ApiError(400, 'too_many_items', `Jedna wiadomość pokaże najwyżej ${most} przedmioty.`);
  const rows = await db
    .prepare(`SELECT id, data FROM items WHERE character_id = ? AND slot IS NULL AND id IN (${ids.map(() => '?').join(', ')})`)
    .bind(characterId, ...ids)
    .all();
  const byId = new Map(rows.results.map((row) => [row.id, JSON.parse(row.data)]));
  if (byId.size !== ids.length) throw new ApiError(409, 'not_in_bag', 'Pokażesz tylko przedmioty z plecaka, nie założone.');
  return ids.map((id) => offeredItem(byId.get(id)));
}

// The goods beside the items (a player's request through the author,
// 13.11.2026: "oznaczanie nie tylko przedmiotów z plecaka ale także
// materiałów, żeby się nimi wymieniać"): what a trade carries besides gold
// and items (trades.js), each kind in the characters' column of its name.
const STACK_COLUMNS = { material: 'materials', mineral: 'minerals', herb: 'herbs', potion: 'potions', resource: 'resources' };

// A good a message shows, as the reader sees it: its name in the reader's
// language, its rarity where it has one, and what it is; null for one the
// game no longer has. The message keeps only its kind, id and count.
function stackView({ kind, id, count }) {
  const game = content();
  if (kind === 'material') {
    // A message from before #295 names a creature's own material
    // ("wolf-pelt:rare"): shown as the universal material of its rarity.
    const key = canonicalStack(id, game);
    if (!knownStack(key, game)) return null;
    const { materialId, label, rarity, rarityName, color } = materialView(key, count, game);
    return { kind, id: key, count, materialId, name: label.charAt(0).toUpperCase() + label.slice(1), rarity, rarityName, color, description: game.materialsById[materialId].description ?? '' };
  }
  const table = { mineral: game.mineralsById, herb: game.herbsById, potion: game.potionsById, resource: game.resourcesById }[kind];
  const entry = table && Object.hasOwn(table, id) ? table[id] : null;
  if (!entry) return null;
  const rarity = kind === 'mineral' ? game.raritiesById[entry.rarity ?? entry.for[0]] : null;
  return { kind, id, count, name: entry.name, ...(rarity && { rarity: rarity.id, rarityName: rarity.name, color: rarity.color }), description: entry.description ?? '' };
}

// The goods of a message as kept, for its view: those the game still has.
function stacksPart(raw) {
  if (!raw) return {};
  const stacks = JSON.parse(raw).map(stackView).filter(Boolean);
  return stacks.length > 0 ? { stacks } : {};
}

// The goods the writer names, {kind, id, count} each, in that order: in a
// channel that has items, at most rules.stacks kinds, none twice, none more
// pieces than the writer has now.
async function offeredStacks(db, channel, characterId, asked) {
  if (asked === undefined || (Array.isArray(asked) && asked.length === 0)) return null;
  if (!channel?.items) throw new ApiError(400, 'no_items_here', 'Materiały pokażesz tylko w kanale Handel.');
  const most = content().chat.rules.stacks;
  const shaped =
    Array.isArray(asked) &&
    asked.every((one) => one && typeof one === 'object' && Object.hasOwn(STACK_COLUMNS, one.kind) && typeof one.id === 'string' && Number.isInteger(one.count) && one.count > 0);
  // A page from before #295 names a creature's own material: taken as the
  // universal material of its rarity, as the row keeps it (canonicalCounts).
  const stacks = shaped ? asked.map(({ kind, id, count }) => ({ kind, id: kind === 'material' ? canonicalStack(id, content()) : id, count })) : [];
  if (!shaped || new Set(stacks.map((one) => `${one.kind} ${one.id}`)).size !== stacks.length) throw new ApiError(400, 'bad_stacks', 'Nie ma takich materiałów.');
  if (stacks.length > most) throw new ApiError(400, 'too_many_stacks', `Jedna wiadomość pokaże najwyżej ${most} rodzajów materiałów.`);
  const row = await db.prepare('SELECT herbs, potions, materials, minerals, resources FROM characters WHERE id = ?').bind(characterId).first();
  for (const stack of stacks) {
    const view = stackView(stack);
    if (!view) throw new ApiError(400, 'bad_stacks', 'Nie ma takich materiałów.');
    const kept = JSON.parse(row?.[STACK_COLUMNS[stack.kind]] ?? '{}');
    const have = stack.kind === 'material' ? canonicalCounts(kept, content()) : kept;
    if (!Object.hasOwn(have, stack.id) || have[stack.id] < stack.count) throw new ApiError(409, 'not_enough', `Nie masz tylu sztuk: ${view.name}.`);
  }
  return stacks;
}

const blockedList = (db, userId) => db.prepare('SELECT id, name FROM chat_blocks WHERE user_id = ? ORDER BY id').bind(userId);

// The account and its character as the chat needs them, once the character
// reaches the chat's level, read in one go with the session
// (requirePlayableWith). `beside(id)`: more questions the request has, by the
// session's id (OF_SESSION), whose results come as `read`. Of a guest, the
// character he plays on his own server, which marks him as seen itself.
export async function requireChatter(context, beside = () => []) {
  const { guest = null } = context;
  const db = context.env.DB;
  const {
    session,
    read: [characters, accounts, ...read],
  } = await requirePlayableWith(context, (id) => [
    db.prepare(`SELECT id, name, level, class_id, cosmetics, prefs FROM characters WHERE id = ${OF_SESSION.id}`).bind(id),
    db.prepare(`SELECT login, google_sub, chat_moderator, chat_veteran, chat_rules_at, chat_muted_until, trade_off, seen_at, language, account_name FROM users WHERE id = ${OF_SESSION.account}`).bind(id),
    ...beside(id),
  ]);
  const character = guest ? guest.character : characters.results[0];
  if (!character) throw new ApiError(404, 'no_character', 'Nie masz jeszcze postaci.');
  if (!(guest ? guest.community : isUnlocked('community', character.level, content()))) {
    throw new ApiError(403, 'locked', `Zakładkę Gracze odblokujesz na poziomie postaci ${content().unlocksById.community.level}.`);
  }
  const account = guest ? alsoThere(accounts.results[0], guest) : accounts.results[0];
  // The account and the character in play are seen (the character's own
  // time: a guild's leader away for days hands the guild over, guilds.js).
  if (!guest && !(context.now - (account.seen_at ?? 0) < SEEN_EVERY)) {
    await db.batch([
      db.prepare('UPDATE users SET seen_at = ? WHERE id = ?').bind(context.now, session.userId),
      db.prepare('UPDATE characters SET seen_at = ? WHERE id = ?').bind(context.now, character.id),
    ]);
  }
  const role = chatRole(context.env, account);
  // `veterans`: whether it is let into the veterans' channel; a guest is in no channel but the comments.
  return { session, character, account, role, veterans: !guest && (role !== null || account.chat_veteran === 1), db, read };
}

// The moderation: the admin and the moderators, also below the chat's level.
export async function requireModeration(context) {
  const session = await requireSession(context);
  const account = await context.env.DB.prepare('SELECT login, google_sub, chat_moderator FROM users WHERE id = ?').bind(session.userId).first();
  const role = chatRole(context.env, account);
  if (!role) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  return { session, role, db: context.env.DB };
}

async function requireAdmin(context) {
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  return { session, db: context.env.DB };
}

// GET /api/chat?channel=global&after=<id>&from=<id>, or ?with=<character
// id> for a private conversation: the newest messages after `after` (the
// last ones when it is 0), without those taken down and those of the
// players this one hides, and of the messages the page shows (from `from`
// to `after`) the ones taken down since, with the private conversations for
// the tabs. The moderation also hears how many messages wait in the reports.
// The guild's channel comes with its pinned message (`pin`, pinView, or
// null) and whether the reader pins and unpins there (`canPin`: its right
// "order"); the page asks every few seconds, so a pin reaches the
// whole guild with its next asking.
export async function readChat(context) {
  const { DB } = context.env;
  const url = new URL(context.request.url);
  const withId = whole(url.searchParams.get('with'));
  const {
    session,
    character,
    account,
    role,
    veterans,
    db,
    read: [inGuildRow, inPartyRow, partner],
  } = await requireChatter(context, (id) => [...groupsAsked(DB, id), ...(withId ? [partnerAsked(DB, withId)] : [])]);
  const asked = url.searchParams.get('channel') ?? 'global';
  commentsOnly(context, withId ? PRIVATE : asked);
  const other = withId ? partnerFrom(partner.results[0], character, session.userId) : null;
  const groups = await groupsFrom(db, [inGuildRow, inPartyRow]);
  // The channel of the character's guild or party, kept with its id, or
  // the moderation's.
  const { now } = context;
  const group = other ? null : await groupChannelFor(db, groups, asked, false, { role, veterans, now });
  const channel = other || group ? null : channelOf(asked);
  const where = other ? `m.channel = '${PRIVATE}' AND ${PAIR}` : ofChannel(group ?? channel.id);
  const binds = other ? pairOf(character.id, other.id) : [group ?? channel.id];
  const after = whole(url.searchParams.get('after'));
  const from = whole(url.searchParams.get('from'));
  const { userId } = session;
  // The guild's own channel, whose pin comes along; in any of the guild's
  // channels the ranks of who wrote there, where a guild has its own.
  const pinned = !other && asked === GUILD ? group : null;
  const inGuild = Boolean(group) && ofGuild(group);
  // The guild's board, whose announcements are topics of its Forum.
  const board = !other && asked === NOTICE && guildForumOn() ? { guildId: groups.guild.id, characterId: character.id, userId } : null;
  // Without the Loteria's draws where the iPhone app has no Salon (parlour.js).
  const draws = withoutDraws('m.');
  const ranked = inGuild && guildPeopleOn();
  const [messages, hidden, blocked, reports, conversations, more] = await db.batch([
    db
      .prepare(
        `SELECT m.id, m.channel, m.user_id, m.character_id, m.guest, m.name, COALESCE(c.level, m.level) AS level, m.class_id, m.text, m.items, m.stacks, m.created_at, m.edited_at, m.system, u.login, u.google_sub, u.chat_moderator, u.chat_veteran, u.language AS writer_language, u.account_name,
                COALESCE(c.cosmetics, g.cosmetics) AS cosmetics, ${tagAndCrestSql('c.id')} AS tag_and_crest, ${ranked ? `${WRITERS_RANK}, ` : ''}${mentionsSql('m.id')} AS mentions
         FROM chat_messages m JOIN users u ON u.id = m.user_id ${OF_WRITER}
         WHERE ${where} AND m.id > ? AND m.hidden_at IS NULL AND (m.system = 1 OR m.user_id NOT IN (SELECT blocked_id FROM chat_blocks WHERE user_id = ?))${draws.sql}
         ORDER BY m.id DESC LIMIT ?`,
      )
      // The comments of an entry all at once: nothing asks for them again.
      .bind(...(ranked ? [groups.guild.id] : []), ...binds, after, userId, ...draws.binds, group && ofNews(group) ? content().chat.rules.keep : content().chat.rules.page),
    db.prepare(`SELECT m.id FROM chat_messages m WHERE ${where} AND m.id >= ? AND m.id <= ? AND m.hidden_at IS NOT NULL`).bind(...binds, from || after, after),
    blockedList(db, userId),
    // With the silences of the automat nobody has looked at (chat-guard.js).
    db.prepare(role ? `SELECT (SELECT COUNT(DISTINCT message_id) FROM chat_reports WHERE closed_at IS NULL) + ${WAITING_SILENCES} AS count` : 'SELECT NULL AS count'),
    conversationsOf(db, userId, character.id),
    ...(pinned ? [pinOf(db, pinned, userId)] : board ? [noticeTopics(db, board, content().chat.rules.page)] : []),
  ]);
  const topics = board && (await boardTopics(db, board, messages.results, more.results));
  return json({
    channel: other ? PRIVATE : group ? asked : channel.id,
    with: other && { id: other.id, name: other.name },
    messages: messages.results.reverse().map((row) => ({ ...messageView(row, userId, context.env, character.id, context.guest?.server), ...(topics?.has(row.id) && { topic: topics.get(row.id) }) })),
    hidden: hidden.results.map((row) => row.id),
    conversations: conversations.results.map((row) => conversationView(row, character.id)),
    rulesAccepted: Boolean(account.chat_rules_at),
    mutedUntil: account.chat_muted_until > now ? account.chat_muted_until : null,
    blocked: blocked.results,
    role,
    reports: role ? reports.results[0].count : undefined,
    ...(pinned && { pin: pinView(more.results[0]), canPin: mayIn(groups.guild, 'order', now) }),
    // Whether the reader adds links here (addsLinks); the admin does everywhere.
    ...(inGuild && addsLinks(groups.guild, asked, now) && { canLink: true }),
  });
}

// The topics of the Forum the announcements of a board open (guild-topics.js), by
// the message: its number, its title where it was written with one, how many
// answered, whether an answer is new to the reader and whether it is closed. An
// announcement without a topic was written by the game's version before the Forum,
// and gets it now.
async function boardTopics(db, reader, messages, asked) {
  let rows = asked;
  if (messages.some(({ id }) => !rows.some((row) => row.first_id === id))) {
    await noticesAdopted(db, reader.guildId).run();
    rows = (await noticeTopics(db, reader, content().chat.rules.page).all()).results;
  }
  return new Map(rows.map((row) => [row.first_id, { id: row.id, ...(row.title !== null && { title: row.title }), answers: row.answers, ...(row.fresh === 1 && { fresh: true }), ...(row.closed_at !== null && { closed: true }) }]));
}

// The channels whose reading a character keeps, besides the private
// conversations: the Globalny, the Wymiana (where tags light it,
// mentions.js), the English one where English is on, the guild's, under
// "guild", its board, "notice", and its leaders', "lead", and the party's,
// under "party". The Prośby Gildii, no channel of the chat, keep their mark
// with them, under "requests": the moment of the newest request seen
// (guild-requests.js, `asked`).
const REQUESTS = 'requests';
const seenChannels = () => [...chatChannels().map((channel) => channel.id), ...GUILD_KINDS, PARTY, STAFF, VETERANS, REQUESTS];

// What a character has read, as POST /api/chat/seen keeps it: the newest
// message of each channel and of each private conversation, by the other
// character's id.
export function seenOf(text) {
  let seen;
  try {
    seen = JSON.parse(text ?? '{}');
  } catch {
    seen = {};
  }
  const entries = Object.entries(seen?.private ?? {}).map(([other, id]) => [other, whole(String(id))]);
  return {
    ...Object.fromEntries(seenChannels().map((id) => [id, whole(String(seen?.[id] ?? 0))])),
    private: Object.fromEntries(entries.filter(([other, id]) => whole(other) && id)),
  };
}

// GET /api/chat/latest: the newest message someone else wrote in the
// Globalny that this player may read (the page's first channel, the English
// one for a page in English: chatChannels), the private conversations with
// the newest message of each other character, the newest message of each
// channel that tags the character (mentions.js), the Upominki and
// invitations waiting in Znajomi (community.js), for the light on the
// Społeczność tab, a Wymiana proposed or going on (trades.js), what the
// character has read on any of its devices, and when its activity ends: a
// Drużyna's trip moves when another member skips its time (time.js), and
// the page follows. Also a live card match challenged or going on
// (card-duel.js), its deadlines kept as it is read.
export async function latestChat(context) {
  const { DB } = context.env;
  // With what the character has read and when its activity ends.
  const {
    session,
    character,
    role,
    veterans,
    db,
    read: [inGuildRow, inPartyRow, own],
  } = await requireChatter(context, (id) => [
    ...groupsAsked(DB, id),
    DB.prepare(`SELECT c.chat_seen, a.ends_at FROM characters c LEFT JOIN activities a ON a.character_id = c.id WHERE c.id = ${OF_SESSION.id}`).bind(id),
  ]);
  const { guild, party } = await groupsFrom(db, [inGuildRow, inPartyRow]);
  const [state] = own.results;
  // The System's messages light it for everyone, the winner too.
  const draws = withoutDraws('m.');
  const newest = (channel, { sql, binds } = { sql: '', binds: [] }) =>
    db
      .prepare(
        `SELECT MAX(m.id) AS id FROM chat_messages m
         WHERE ${ofChannel(channel)} AND m.hidden_at IS NULL AND (m.system = 1 OR (m.user_id != ? AND m.user_id NOT IN (SELECT blocked_id FROM chat_blocks WHERE user_id = ?)))${sql}`,
      )
      .bind(channel, session.userId, session.userId, ...binds);
  const leading = mayIn(guild, READS[LEAD], context.now);
  const news = await atOnce(db, {
    latest: newest(chatChannels({ own: true })[0].id, draws),
    conversations: conversationsOf(db, session.userId, character.id),
    friends: friendNews(db, character.id, context.now),
    friendDuels: friendDuelNews(db, character.id, context.now),
    trades: liveTrades(db, character.id),
    partyInvites: partyNews(db, character.id),
    guildInvites: guildNews(db, character.id),
    mentions: mentionsAsked(db, character.id, session.userId),
    duels: duelsAsked(db, character.id),
    guild: guild && newest(guildChannel(guild.id)),
    notice: guild && newest(`${NOTICE}:${guild.id}`),
    lead: leading ? newest(`${LEAD}:${guild.id}`) : null,
    party: party && newest(party),
    staff: role ? newest(STAFF) : null,
    veterans: veterans ? newest(VETERANS) : null,
  });
  const newestOf = (channel) => news[channel][0]?.id ?? 0;
  return json({
    latest: newestOf('latest'),
    conversations: news.conversations.map((one) => conversationView(one, character.id)),
    mentions: newestMentions(news.mentions, guild ? guildChannel(guild.id) : null),
    ...friendsWaiting(news.friends[0], news.friendDuels[0]?.count ?? 0),
    partyInvites: news.partyInvites[0].count,
    trade: await tradeNews(db, character.id, news.trades, context.now),
    duel: await duelNews(db, character.id, news.duels, context.now),
    // The guild's channel, its board and, for those who read it, Dowództwo:
    // the newest message of each by someone else.
    guild: guild && { name: guild.name, tag: guild.tag, latest: newestOf('guild'), notice: newestOf('notice'), ...(leading && { lead: newestOf('lead') }) },
    guildInvites: news.guildInvites[0].count,
    // The party's channel while the character is in one: the newest message
    // there by someone else.
    party: party && { latest: newestOf('party') },
    // The moderation's channel for the admin and the moderators: the newest
    // message there by someone else.
    staff: role ? { latest: newestOf('staff') } : null,
    // The veterans' channel the same, for whoever is let in there.
    veterans: veterans ? { latest: newestOf('veterans') } : null,
    seen: seenOf(state?.chat_seen),
    activityEndsAt: state?.ends_at ?? null,
  });
}

// POST /api/chat/seen {global: id}, {trade: id}, {english: id} where
// English is on, {guild: id}, {notice: id}, {lead: id}, {party: id},
// {requests: moment} for the Prośby Gildii, or {with: character id, id}: the
// character has read a channel, or its private conversation with that
// character, up to message `id` on one of its devices; the others hear it
// from /api/chat/latest and put out the light (the tester: a message read on
// the computer still waited as new on the phone). A mark only goes forward.
export async function markChatSeen(context) {
  const { character, db } = await requireChatter(context);
  const body = await readJson(context.request);
  const marks = Object.fromEntries(seenChannels().map((id) => [id, Number.isInteger(body[id]) && body[id] > 0 ? body[id] : 0]));
  const other = Number.isInteger(body.with) && body.with > 0 ? body.with : 0;
  const id = Number.isInteger(body.id) && body.id > 0 ? body.id : 0;
  // A conversation is marked only by a message of it, so the record keeps
  // real conversations only (the code review: any number grew it).
  const known =
    other > 0 && id > 0 && (await db.prepare(`SELECT 1 AS ok FROM chat_messages m WHERE m.id = ? AND m.channel = ? AND ${PAIR}`).bind(id, PRIVATE, ...pairOf(character.id, other)).first());
  // Saved only over the record as read, read again when another device
  // saved meanwhile, so a mark never goes back.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const read = await db.prepare('SELECT chat_seen FROM characters WHERE id = ?').bind(character.id).first();
    const seen = seenOf(read?.chat_seen);
    let changed = false;
    for (const key of seenChannels()) {
      if (marks[key] > seen[key]) {
        seen[key] = marks[key];
        changed = true;
      }
    }
    if (known && id > (seen.private[other] ?? 0)) {
      seen.private[other] = id;
      changed = true;
    }
    if (!changed) return json({ seen });
    const saved = await db.prepare('UPDATE characters SET chat_seen = ? WHERE id = ? AND chat_seen IS ?').bind(JSON.stringify(seen), character.id, read?.chat_seen ?? null).run();
    if (saved.meta.changes === 1) return json({ seen });
  }
  throw new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
}

// POST /api/chat/rules: the player accepts the rules of the chat.
export async function acceptChatRules(context) {
  const { session, db } = await requireChatter(context);
  await db.prepare('UPDATE users SET chat_rules_at = COALESCE(chat_rules_at, ?) WHERE id = ?').bind(context.now, session.userId).run();
  return json({ rulesAccepted: true });
}

// GET /api/chat/settings: the Ustawienia czatu of the character in play
// (#355): whether "@wszyscy" in its guild's channel tags it (`everyone`),
// on unless its player turned it off (mentions.js).
export async function chatSettings(context) {
  const { session, character, db } = await requireChatter(context);
  const row = await db.prepare("SELECT CASE WHEN json_valid(prefs) THEN json_extract(prefs, '$.everyone') END AS everyone FROM characters WHERE id = ?").bind(character.id).first();
  // In the iPhone app also whether the player agreed to the translations.
  const translate = iosApp() && translationOn(context.env) ? { translate: await agreedToTranslate(db, session.userId) } : {};
  return json({ everyone: row?.everyone !== 0, ...translate });
}

// POST /api/chat/settings {everyone}: "@wszyscy" tags the character again,
// or passes it over, as its name alone still tags it (the author,
// 15.12.2026: „Daj też możliwość wyłączenia tej opcji sobie z pozycji
// ustawień czatu”). Kept with the character, as its guild is its own, on
// every device; its other preferences stay as they are.
export async function setChatSettings(context) {
  const { session, character, db } = await requireChatter(context);
  const body = await readJson(context.request);
  // {translate}: the iPhone app's agreement to the translations, given or
  // taken back.
  if (typeof body?.translate === 'boolean' && iosApp()) {
    await db.prepare('UPDATE users SET translate_consent_at = ? WHERE id = ?').bind(body.translate ? context.now : null, session.userId).run();
    return chatSettings(context);
  }
  if (typeof body?.everyone !== 'boolean') throw new ApiError(400, 'invalid_settings', 'Nieprawidłowe ustawienie.');
  await db
    .prepare("UPDATE characters SET prefs = json_set(CASE WHEN json_valid(prefs) THEN prefs ELSE '{}' END, '$.everyone', json(?)) WHERE id = ?")
    .bind(String(body.everyone), character.id)
    .run();
  return json({ everyone: body.everyone });
}

// A private message goes only to a character that has the Społeczność,
// and not between two players when either hides the other.
async function privateAllowed(db, userId, other) {
  if (!isUnlocked('community', other.level, content())) {
    throw new ApiError(409, 'locked', `${other.name} nie ma jeszcze zakładki Gracze. Otworzy się na ${content().unlocksById.community.level}. poziomie.`);
  }
  const [hiding, hidden] = await db.batch([
    db.prepare('SELECT 1 FROM chat_blocks WHERE user_id = ? AND blocked_id = ?').bind(userId, other.user_id),
    db.prepare('SELECT 1 FROM chat_blocks WHERE user_id = ? AND blocked_id = ?').bind(other.user_id, userId),
  ]);
  if (hiding.results.length > 0) throw new ApiError(403, 'hiding', `${other.name} jest wśród ukrytych postaci. Pokaż ją w ustawieniach czatu, żeby napisać.`);
  if (hidden.results.length > 0) throw new ApiError(403, 'refused', `${other.name} nie przyjmuje Twoich wiadomości.`);
}

// POST /api/chat {channel, text}, or {with: character id, text} for a
// private message: a message under the character's name, level and class;
// in the Wymiana also with items (ids from the bag) and stacks
// ({kind, id, count} each, offeredStacks).
// The channel keeps its last messages, a private conversation its last
// privateKeep, and both the reported ones still waiting for the moderation. The
// announcements of a guild's board are kept all, as each is a topic of its Forum
// (guild-topics.js), made with it.
// The characters it tags with "@" are kept with it (mentions.js); a
// message refused tags nobody.
export async function sendChat(context) {
  const { session, character, account, role, veterans, db, read } = await requireChatter(context, (id) => groupsAsked(context.env.DB, id));
  const groups = await groupsFrom(db, read);
  const admin = isAuthor(context.env, session.user);
  // The admin's long message (1.12.2026), and a message with links in a
  // guild (#360), takes more than a request's usual 4 KB:
  // its longest, each sign as long as JSON writes it at most (6 bytes), and
  // room for the rest of the request. Whether the writer may send it, the
  // message's own checks decide (cleanText): who is to know only once the
  // request names its channel.
  const body = await readJson(context.request, content().chat.rules.linkMaxLength * 6 + 1024);
  const { guest } = context;
  commentsOnly(context, Number.isInteger(body.with) ? PRIVATE : body.channel);
  const other = Number.isInteger(body.with) ? await partnerOf(db, character, body.with, session.userId) : null;
  // The channel of the character's guild or party, kept with its id, or
  // the moderation's.
  const now = context.now;
  const group = other ? null : await groupChannelFor(db, groups, body.channel, true, { role, veterans, now });
  const channel = other || group ? null : channelOf(body.channel ?? 'global');
  const { userId } = session;
  if (!account.chat_rules_at) throw new ApiError(403, 'rules', 'Najpierw zaakceptuj zasady czatu.');
  if (account.chat_muted_until > now) throw new ApiError(403, 'muted', mutedText(account.chat_muted_until));
  // In a guild's channels its leader and deputies add links too (#360; the
  // author, 15.12.2026: „Pozwól liderom i zastępcom dodawać linki na czacie
  // gildii”), or whoever may by its rank (addsLinks), as the admin does everywhere.
  const guildHere = Boolean(group) && ofGuild(group);
  const linking = guildHere && addsLinks(groups.guild, body.channel, now);
  const notice = guildHere && group.startsWith(`${NOTICE}:`);
  const text = await playersText({ db, now, userId, character, role }, other ? PRIVATE : (group ?? channel.id), body.text, { admin, links: admin || linking, guild: guildHere, notice });
  if (other) await privateAllowed(db, userId, other);
  const offered = await offeredItems(db, channel, character.id, body.items);
  const items = offered && JSON.stringify(offered);
  const goods = await offeredStacks(db, channel, character.id, body.stacks);
  const stacks = goods && JSON.stringify(goods);
  const tags = await findMentions(db, shownText(text), { userId, channel: other ? PRIVATE : (group ?? channel.id), recipientId: other?.id ?? null }, now);
  const { everySeconds, keep, privateKeep } = content().chat.rules;
  const where = other ? `m.channel = '${PRIVATE}' AND ${PAIR}` : ofChannel(group ?? channel.id);
  const binds = other ? pairOf(character.id, other.id) : [group ?? channel.id];
  // The entry a comment is written under: still there at the write, too.
  const entry = group && ofNews(group) ? whole(group.slice(NEWS.length + 1)) : 0;
  const writer = guest ? await guestWrites(db, { userId, guest: guest.guest, character }) : character.id;
  const [sent, , tagged] = await db.batch([
    db
      .prepare(
        `INSERT INTO chat_messages (channel, user_id, character_id, guest, recipient_id, name, level, class_id, text, items, stacks, created_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM chat_messages WHERE user_id = ? AND created_at > ? AND system = 0)${entry ? ` AND ${TAKES_COMMENTS}` : ''}`,
      )
      .bind(other ? PRIVATE : (group ?? channel.id), userId, writer, guest?.guest ?? null, other?.id ?? null, character.name, character.level, character.class_id, text, items, stacks, now, userId, now - everySeconds * 1000, ...(entry ? [entry] : [])),
    notice && guildForumOn()
      ? noticesAdopted(db, groups.guild.id)
      : db
          .prepare(
            `DELETE FROM chat_messages WHERE id IN (SELECT m.id FROM chat_messages m WHERE ${where}
               AND m.id <= (SELECT m.id FROM chat_messages m WHERE ${where} ORDER BY m.id DESC LIMIT 1 OFFSET ?)
               AND m.id NOT IN (SELECT message_id FROM chat_reports WHERE closed_at IS NULL))`,
          )
          .bind(...binds, ...binds, other ? privateKeep : keep),
    // The writer's guild now, as the messages read later show it (a player,
    // 21.11.2026: „jak piszę wiadomość to nie widać nazwy gildii, wraca
    // dopiero po przełączeniu okna”).
    // With its rank there, as they show it.
    guildHere && guildPeopleOn()
      ? db.prepare(`SELECT ${tagAndCrestSql('m.character_id')} AS tag_and_crest, ${WRITERS_RANK} FROM guild_members m WHERE m.character_id = ?`).bind(groups.guild.id, character.id)
      : db.prepare(`SELECT ${tagAndCrestSql('?')} AS tag_and_crest`).bind(character.id),
  ]);
  if (sent.meta.changes !== 1 && entry) await newsChannelFor(db, group);
  if (sent.meta.changes !== 1) throw new ApiError(429, 'too_fast', `Za szybko. Kolejną wiadomość wyślesz po ${everySeconds} sekundach.`);
  const id = sent.meta.last_row_id;
  // The message is written: tags that fail to keep do not undo it.
  let kept = [];
  if (tags.length > 0) {
    try {
      await db.batch(mentionsSaved(db, id, tags, now));
      kept = tags;
    } catch (error) {
      console.error(error);
    }
  }
  const row = {
    ...account,
    id,
    channel: other ? PRIVATE : (group ?? channel.id),
    user_id: userId,
    character_id: character.id,
    guest: guest?.guest ?? null,
    name: character.name,
    level: character.level,
    class_id: character.class_id,
    cosmetics: character.cosmetics,
    tag_and_crest: tagged.results[0]?.tag_and_crest ?? null,
    writers_rank: tagged.results[0]?.writers_rank ?? null,
    text,
    items,
    stacks,
    created_at: now,
    writer_language: account.language,
    mentions: JSON.stringify(kept.map((tag) => ({ id: tag.characterId, text: tag.written }))),
  };
  judgeLater(context, { id, channel: row.channel, role, text, tags });
  return json({ message: messageView(row, userId, context.env, character.id, guest?.server) }, 201);
}

// Whether the character reads the message: in a channel of this server, in
// its guild's or its party's, in the moderation's for the admin and the
// moderators (`role`), in the veterans' for whoever is let in there
// (`veterans`), a description on a card, which anyone opens
// (descriptions.js), or a private one it wrote or got; never one taken
// down, the System's, or one of a player it hides.
async function readable(db, character, userId, row, { role = null, veterans = false, now }) {
  if (!row || row.hidden_at !== null || row.system) return false;
  if (row.channel === PRIVATE) {
    if (row.character_id !== character.id && row.recipient_id !== character.id) return false;
  } else if (ofGuild(row.channel)) {
    if (!readsGuildChannel(await guildOf(db, character.id), row.channel, now)) return false;
  } else if (ofParty(row.channel)) {
    if (row.channel !== (await partyChannelOf(db, character.id))) return false;
  } else if (row.channel === STAFF) {
    if (!role) return false;
  } else if (row.channel === VETERANS) {
    if (!veterans) return false;
  } else if (ofNews(row.channel)) {
    if (!newsCommentsOn()) return false;
  } else if (ofForum(row.channel)) {
    if (!(await readsForum(db, character.id, row.channel))) return false;
  } else if (ofTalk(row.channel)) {
    // Whom the reader hides, the talks tell by themselves: never the author.
    return readsTopic(db, userId, row.channel, role);
  } else if (!describes(row.channel) && !chatChannels().some((channel) => channel.id === row.channel)) return false;
  return !(await db.prepare('SELECT 1 FROM chat_blocks WHERE user_id = ? AND blocked_id = ?').bind(userId, row.user_id).first());
}

// Whether the player agreed to the machine translation, which the iPhone app
// asks for (0230).
const agreedToTranslate = async (db, userId) => Boolean(await db.prepare('SELECT translate_consent_at AS at FROM users WHERE id = ?').bind(userId).first('at'));

// POST /api/chat/translate {id}: the message in the language the player
// plays in, by the machine (714 A, translate.js). A translation made once
// is kept for everyone who asks in that language; a new one counts towards
// the account's rules.translations of the day (Polish time) and is given
// back when the translator gives nothing.
export async function translateChat(context) {
  const { session, character, role, veterans, db } = await requireChatter(context);
  const { env, now } = context;
  if (!translationOn(env)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const body = await readJson(context.request);
  // In the iPhone app only once the player agreed (0230): asked by the page
  // at the first tap, which then asks again with `consent`.
  if (iosApp()) {
    if (body.consent === true) await db.prepare('UPDATE users SET translate_consent_at = COALESCE(translate_consent_at, ?) WHERE id = ?').bind(now, session.userId).run();
    else if (!(await agreedToTranslate(db, session.userId))) throw new ApiError(403, 'translate_consent', 'Najpierw zgódź się na tłumaczenie wiadomości.');
  }
  const id = Number.isInteger(body.id) && body.id > 0 ? body.id : 0;
  const row = id
    ? await db
        .prepare(
          `SELECT m.id, m.channel, m.user_id, m.character_id, m.recipient_id, m.text, m.system, m.hidden_at, u.language AS writer_language
           FROM chat_messages m JOIN users u ON u.id = m.user_id WHERE m.id = ?`,
        )
        .bind(id)
        .first()
    : null;
  if (row) commentsOnly(context, row.channel);
  if (!(await readable(db, character, session.userId, row, { role, veterans, now }))) throw new ApiError(404, 'no_message', 'Nie ma takiej wiadomości.');
  return json(await translated(context, session.userId, row));
}

// A message the account `userId` reads (`row`: its id, its text and the
// language of its writer), in its language.
export async function translated({ env, now }, userId, row) {
  const db = env.DB;
  const { id } = row;
  const target = language();
  const text = shownText(row.text);
  const source = guessLanguage(text, row.writer_language);
  if (source === target) return { id, text };
  const kept = await db.prepare('SELECT text FROM chat_translations WHERE message_id = ? AND language = ?').bind(id, target).first();
  if (kept) return { id, text: kept.text };
  const most = content().chat.rules.translations;
  const day = questPeriod('daily', now, content()).key;
  // One more of the day's, only while some are left; SQLite reads the old
  // day in all assignments. A count of a later day (a request begun before
  // midnight, done after one of the new day) is the day's limit used, and
  // stays as it is: the day never goes back (the code review of 13.11.2026).
  const counted = await db
    .prepare(
      `UPDATE users SET translations_used = CASE WHEN translations_day = ? THEN translations_used + 1 ELSE 1 END,
         translations_returned = CASE WHEN translations_day = ? THEN translations_returned ELSE 0 END, translations_day = ?
       WHERE id = ? AND (translations_day IS NULL OR translations_day < ? OR (translations_day = ? AND translations_used < ?))`,
    )
    .bind(day, day, day, userId, day, day, most)
    .run();
  if (counted.meta.changes !== 1) throw new ApiError(429, 'translations_used', `Dzisiejsze tłumaczenia (${most}) są już wykorzystane. Nowe od północy.`);
  const words = await translateText(env, text, source, target);
  if (!words) {
    // A failed one goes back to the day's, at most as many times a day as
    // the day has (review of 12.11.2026: a text the translator answers with
    // nothing could be sent to it without end).
    await db
      .prepare(
        `UPDATE users SET translations_used = translations_used - 1, translations_returned = translations_returned + 1
         WHERE id = ? AND translations_day = ? AND translations_used > 0 AND translations_returned < ?`,
      )
      .bind(userId, day, most)
      .run();
    throw new ApiError(502, 'translate_failed', 'Tłumaczenie się nie udało. Spróbuj za chwilę.');
  }
  await db.prepare('INSERT OR IGNORE INTO chat_translations (message_id, language, text, created_at) VALUES (?, ?, ?, ?)').bind(id, target, words, now).run();
  return { id, text: words };
}

// POST /api/chat/close {with: character id}: the private conversation
// leaves the tabs of this character until a message newer than its last one
// comes, either way. Opening it from a character's sheet brings it back.
export async function closeChat(context) {
  const { session, character, db } = await requireChatter(context);
  const body = await readJson(context.request);
  const other = await partnerOf(db, character, Number.isInteger(body.with) ? body.with : 0, session.userId);
  await db
    .prepare(
      `INSERT INTO chat_closed (character_id, other_id, last_id)
       VALUES (?, ?, COALESCE((SELECT MAX(m.id) FROM chat_messages m WHERE m.channel = '${PRIVATE}' AND ${PAIR}), 0))
       ON CONFLICT (character_id, other_id) DO UPDATE SET last_id = excluded.last_id`,
    )
    .bind(character.id, other.id, ...pairOf(character.id, other.id))
    .run();
  return json({ closed: other.id });
}

// GET /api/chat/people: whom "@" suggests in the line to write in besides
// those who wrote in the channel shown: the character's friends and the
// members of its guild (mentions.js).
export async function chatPeople(context) {
  const { session, character, db } = await requireChatter(context);
  return json(await mentionPeople(db, character.id, session.userId));
}

// The message a request names, still in the chat, with its writer's
// account. A private one only its two characters see, and the moderation;
// `character` is the one who asks, none for the moderation. A post of the
// talks with the author is no message of the chat's to a player: the talks
// have ways of their own to it (insight-talks.js); and none but a comment is
// one to a guest. A post of a guild's Forum is one to whoever reads its topic.
async function namedMessage({ now, guest = null }, db, body, character = null) {
  const message = Number.isInteger(body.messageId)
    ? await db
        .prepare(
          `SELECT m.id, m.channel, m.user_id, m.character_id, m.recipient_id, m.name, m.hidden_at, m.system, u.login, u.google_sub, u.chat_moderator
           FROM chat_messages m JOIN users u ON u.id = m.user_id WHERE m.id = ?`,
        )
        .bind(body.messageId)
        .first()
    : null;
  const unseen = message?.channel === PRIVATE && character && ![message.character_id, message.recipient_id].includes(character.id);
  // A guild's message only its members see (the leaders' channel only those
  // with the right to it), a party's only its members, and the moderation.
  const outside =
    message &&
    character &&
    (ofTalk(message.channel) ||
      (guest && !ofNews(message.channel)) ||
      (ofGuild(message.channel) && !readsGuildChannel(await guildOf(db, character.id), message.channel, now)) ||
      (ofForum(message.channel) && !(await readsForum(db, character.id, message.channel))) ||
      (ofParty(message.channel) && message.channel !== (await partyChannelOf(db, character.id))));
  if (!message || unseen || outside) throw new ApiError(404, 'no_message', 'Tej wiadomości już nie ma.');
  return message;
}

// POST /api/chat/report {messageId}: a report for the moderation, once per
// player and message; enough reports take the message down until the
// moderation decides, and off the pin of its guild's channel.
export async function reportChat(context) {
  const { session, character, db } = await requireChatter(context);
  const message = await namedMessage(context, db, await readJson(context.request), character);
  if (message.system) throw new ApiError(400, 'system', 'Komunikatu Systemu nie zgłosisz.');
  if (message.user_id === session.userId) throw new ApiError(400, 'own', 'Własnej wiadomości nie zgłosisz.');
  await reported(db, message.id, session.userId, context.now);
  return json({ text: t('Zgłoszono. Moderacja sprawdzi tę wiadomość.') });
}

// The report of a message written down, with what enough of them do; also of a
// post of the talks with the author, whose topic goes with its opening post, and of
// one of a guild's Forum, whose topic counts it no more.
export const reported = (db, messageId, userId, now) =>
  db.batch([
    db.prepare('INSERT OR IGNORE INTO chat_reports (message_id, user_id, created_at) VALUES (?, ?, ?)').bind(messageId, userId, now),
    db
      .prepare(
        `UPDATE chat_messages SET hidden_at = ? WHERE id = ? AND hidden_at IS NULL
           AND (SELECT COUNT(*) FROM chat_reports WHERE message_id = ? AND closed_at IS NULL) >= ?`,
      )
      .bind(now, messageId, messageId, content().chat.rules.hideAfterReports),
    db.prepare('DELETE FROM chat_pins WHERE message_id = ? AND EXISTS (SELECT 1 FROM chat_messages WHERE id = ? AND hidden_at IS NOT NULL)').bind(messageId, messageId),
    topicDown(db, messageId, now),
    postCounted(db, messageId),
  ]);

// POST /api/chat/block {messageId}: the player stops seeing the messages of
// the one who wrote it, also of their later characters.
export async function blockInChat(context) {
  const { session, character, db } = await requireChatter(context);
  const message = await namedMessage(context, db, await readJson(context.request), character);
  if (message.system) throw new ApiError(400, 'system', 'Komunikatu Systemu nie ukryjesz.');
  if (message.user_id === session.userId) throw new ApiError(400, 'own', 'Siebie nie ukryjesz.');
  await writerHidden(db, message, session.userId, context.now);
  return json({ blocked: (await blockedList(db, session.userId).all()).results });
}

// The one who wrote a message (its `user_id` and `name`) among those the
// account hides, in the chat and in the talks with the author alike.
export const writerHidden = (db, message, userId, now) =>
  db.prepare('INSERT OR IGNORE INTO chat_blocks (user_id, blocked_id, name, created_at) VALUES (?, ?, ?, ?)').bind(userId, message.user_id, message.name, now).run();

// GET /api/news/talk/hidden: the players the account hides on this server, for
// the Ustawienia czatu of another one, whose own list has not those it hid
// under a comment or in the talks with the author.
export async function hiddenInChat(context) {
  const { session, db } = await requireChatter(context);
  return json({ blocked: (await blockedList(db, session.userId).all()).results });
}

// POST /api/chat/unblock {id}: the messages of a hidden player show again.
export async function unblockInChat(context) {
  const { session, db } = await requireChatter(context);
  const body = await readJson(context.request);
  if (Number.isInteger(body.id)) await db.prepare('DELETE FROM chat_blocks WHERE id = ? AND user_id = ?').bind(body.id, session.userId).run();
  return json({ blocked: (await blockedList(db, session.userId).all()).results });
}

// POST /api/chat/delete {messageId}: the player takes down a message of its
// own (the author, 1.12.2026: „Potrzebujemy możliwości usuwania wiadomości
// na czacie”), in any channel it reads and in a private conversation: one a
// character of its account wrote (as the page marks one's own, `own`), not
// a line of the System, silenced or not. It goes down for everyone as a
// message the moderation takes down (hidden_at: the pages that show it drop
// it at their next asking, its tags light nothing, a conversation of it
// alone leaves the tabs), and off the pin of its guild's channel. Its
// reports stay for the moderation, which sees it as deleted by its writer
// (deleted_at, chatReports), so deleting hides nothing from the moderation,
// and the moderation's "keep" does not bring it back. An announcement takes its
// topic of the guild's Forum along (guild-topics.js, THERE); the other posts there
// are taken down there (guild-forum.js), where a topic may go with them.
export async function deleteChat(context) {
  const { session, character, db } = await requireChatter(context);
  const message = await namedMessage(context, db, await readJson(context.request), character);
  if (message.system) throw new ApiError(400, 'system', 'Komunikatu Systemu nie usuniesz.');
  if (message.user_id !== session.userId) throw new ApiError(403, 'not_own', 'Usunąć możesz tylko własną wiadomość.');
  if (message.hidden_at !== null || ofForum(message.channel)) throw new ApiError(404, 'no_message', 'Tej wiadomości już nie ma.');
  await db.batch([
    db.prepare('UPDATE chat_messages SET hidden_at = ?, deleted_at = ? WHERE id = ? AND hidden_at IS NULL').bind(context.now, context.now, message.id),
    db.prepare('DELETE FROM chat_pins WHERE message_id = ?').bind(message.id),
  ]);
  return json({ deleted: message.id });
}

// POST /api/chat/edit {messageId, text}: an announcement on the guild's
// board changed by the one who wrote it (a player, 24.12.2026: „Żeby można
// było edytować notkę gildii. Bo można tylko usunąć i dać nową”), while it
// may write there, by the same rules as a new one. It keeps its place on the
// board and its time, says when it was changed (`editedAt`) and lights no
// dot anew; a translation of the old words goes. Not one somebody reported
// and the moderation has not decided on: it reads the words reported.
export async function editNotice(context) {
  const { session, character, account, role, db, read } = await requireChatter(context, (id) => groupsAsked(context.env.DB, id));
  const groups = await groupsFrom(db, read);
  // As a new one (sendChat).
  const body = await readJson(context.request, content().chat.rules.linkMaxLength * 6 + 1024);
  const { now } = context;
  const board = guildChannelFor(groups, NOTICE, true, now);
  if (!account.chat_rules_at) throw new ApiError(403, 'rules', 'Najpierw zaakceptuj zasady czatu.');
  if (account.chat_muted_until > now) throw new ApiError(403, 'muted', mutedText(account.chat_muted_until));
  const text = await playersText({ db, now, userId: session.userId, character, role }, board, body.text, { admin: isAuthor(context.env, session.user), links: true, guild: true, notice: true });
  const id = Number.isInteger(body.messageId) ? body.messageId : 0;
  const [changed, , found] = await db.batch([
    db
      .prepare(
        `UPDATE chat_messages SET text = ?, edited_at = ? WHERE id = ? AND channel = ? AND user_id = ? AND system = 0 AND hidden_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM chat_reports WHERE message_id = ? AND closed_at IS NULL)`,
      )
      .bind(text, now, id, board, session.userId, id),
    db.prepare('DELETE FROM chat_translations WHERE message_id = ? AND EXISTS (SELECT 1 FROM chat_messages WHERE id = ? AND edited_at = ?)').bind(id, id, now),
    db.prepare('SELECT user_id FROM chat_messages WHERE id = ? AND channel = ? AND system = 0 AND hidden_at IS NULL').bind(id, board),
  ]);
  if (changed.meta.changes !== 1) {
    const notice = found.results[0];
    if (!notice) throw new ApiError(404, 'no_message', 'Tego ogłoszenia już nie ma.');
    if (notice.user_id !== session.userId) throw new ApiError(403, 'not_own', 'Zmienić możesz tylko własne ogłoszenie.');
    throw new ApiError(409, 'reported', 'Tego ogłoszenia nie można teraz zmienić, bo sprawdza je moderacja.');
  }
  return json({ edited: id, text, editedAt: now });
}

const pinRefused = () => rightRefused('order', () => new ApiError(403, 'no_lead', 'Przypinać i odpinać wiadomości mogą lider i zastępcy.'));
const pinChanged = () => new ApiError(409, 'guild_changed', 'Gildia zmieniła się w międzyczasie. Spróbuj jeszcze raz.');

// POST /api/chat/pin {messageId}: one with the right "order" in the guild pins a
// message of the guild's channel over its Gildia tab, in place of the one
// pinned before (the guild has one), with the rules of the chat accepted
// and not silenced, as for a message of its own. Not a line of the System,
// which each member reads in its own language, nor a message taken down.
// The copy is made from the message as it is at the write, while the
// character still may (mayNow): of a pin and a removal at once, either
// lands whole.
export async function pinChat(context) {
  const { session, character, account, db } = await requireChatter(context);
  const now = context.now;
  const message = await namedMessage(context, db, await readJson(context.request), character);
  const guild = await guildOf(db, character.id);
  const channel = guild && guildChannel(guild.id);
  if (message.hidden_at !== null) throw new ApiError(404, 'no_message', 'Tej wiadomości już nie ma.');
  if (message.channel !== channel) throw new ApiError(400, 'pin_channel', 'Przypiąć można tylko wiadomość z kanału Gildia.');
  if (!mayIn(guild, 'order', now)) throw pinRefused();
  if (message.system) throw new ApiError(400, 'system', 'Komunikatu Systemu nie przypniesz.');
  if (!account.chat_rules_at) throw new ApiError(403, 'rules', 'Najpierw zaakceptuj zasady czatu.');
  if (account.chat_muted_until > now) throw new ApiError(403, 'muted', mutedText(account.chat_muted_until));
  const may = mayNow('order', character.id, guild.id, now);
  const saved = await db
    .prepare(
      `INSERT OR REPLACE INTO chat_pins (channel, message_id, user_id, character_id, name, text, created_at, pinned_by, pinned_at)
       SELECT m.channel, m.id, m.user_id, m.character_id, m.name, m.text, m.created_at, ?, ?
       FROM chat_messages m WHERE m.id = ? AND m.channel = ? AND m.hidden_at IS NULL AND m.system = 0 AND ${may.sql}`,
    )
    .bind(character.id, now, message.id, channel, ...may.binds)
    .run();
  if (saved.meta.changes !== 1) throw pinChanged();
  return json({ pin: pinView(await pinOf(db, channel, session.userId).first()) });
}

// POST /api/chat/unpin {channel: "guild"}: one with the right "order"
// takes the pin off its guild's channel; none there, nothing changes.
export async function unpinChat(context) {
  const { character, db } = await requireChatter(context);
  const { now } = context;
  const body = await readJson(context.request);
  if (body.channel !== GUILD) throw new ApiError(400, 'pin_channel', 'Przypięta wiadomość jest tylko w kanale Gildia.');
  const guild = await guildOf(db, character.id);
  if (!guild) throw new ApiError(403, 'no_guild', 'Nie należysz do gildii.');
  if (!mayIn(guild, 'order', now)) throw pinRefused();
  const channel = guildChannel(guild.id);
  const may = mayNow('order', character.id, guild.id, now);
  const removed = await db.prepare(`DELETE FROM chat_pins WHERE channel = ? AND ${may.sql}`).bind(channel, ...may.binds).run();
  // Not removed: no pin there, or the character no longer may.
  if (removed.meta.changes === 0 && (await db.prepare('SELECT 1 AS pinned FROM chat_pins WHERE channel = ?').bind(channel).first())) throw pinChanged();
  return json({ pin: null });
}

// GET /api/chat/reports: for the moderation, the messages with reports not
// decided yet, the longest waiting first, those their writers deleted since
// marked (`deleted`, deleteChat); the admin also sees the login of the
// account that wrote each. One the AI hid says what it found (`judged`,
// chat-judge.js). And the accounts the automat has silenced since (`silences`,
// chat-guard.js).
export async function chatReports(context) {
  const { role, db } = await requireModeration(context);
  const rows = await db
    .prepare(
      `SELECT m.id, m.channel, m.name, m.text, m.created_at, m.hidden_at, m.deleted_at, u.login, u.google_sub, u.chat_moderator, u.chat_muted_until,
         topic.title AS topic, topic.first_id = m.id AS opening, forum.title AS forum_topic, forum.first_id = m.id AS forum_opening,
         g.name AS guild_name, COUNT(*) FILTER (WHERE r.kind IS NULL) AS reports, MAX(r.kind) AS judged, MIN(r.created_at) AS reported_at
       FROM chat_reports r JOIN chat_messages m ON m.id = r.message_id JOIN users u ON u.id = m.user_id
         LEFT JOIN insight_topics topic ON topic.id = CASE WHEN m.channel LIKE 'insight:%' THEN ${topicIdSql('m.channel')} END
         LEFT JOIN guild_topics forum ON forum.id = CASE WHEN m.channel LIKE 'forum:%' THEN ${forumTopicSql('m.channel')} ELSE (SELECT id FROM guild_topics WHERE first_id = m.id) END
         LEFT JOIN guilds g ON g.id = ${describedGuildSql('m.channel')}
       WHERE r.closed_at IS NULL
       GROUP BY m.id
       ORDER BY reported_at
       LIMIT 100`,
    )
    .all();
  return json({
    reports: rows.results.map((row) => ({
      messageId: row.id,
      name: row.name,
      login: role === 'admin' ? row.login : undefined,
      role: chatRole(context.env, row),
      text: row.text,
      private: row.channel === PRIVATE,
      guild: ofGuild(row.channel),
      comment: ofNews(row.channel),
      // Written with an application to a guild (guild-applications.js).
      application: row.channel.startsWith(`${APPLY}:`),
      // A post of the talks with the author: its topic's title, and whether it
      // opens it, as the title is its writer's too and goes down with it.
      ...(ofTalk(row.channel) && { topic: row.topic, opening: row.opening === 1 }),
      // The same of a guild's Forum, whose announcements have a title only where
      // it was given one.
      ...((ofForum(row.channel) || row.channel.startsWith(`${NOTICE}:`)) && { forum: true, topic: row.forum_topic ?? undefined, opening: !ofForum(row.channel) || row.forum_opening === 1 }),
      // A guild's description, with its name, or a character's.
      ...(describes(row.channel) && { describes: describes(row.channel), guildName: row.guild_name ?? undefined }),
      // An entry in the guest book of a Chata (house-visits.js).
      ...(inBook(row.channel) && { book: true }),
      createdAt: row.created_at,
      hidden: row.hidden_at !== null,
      deleted: row.deleted_at !== null,
      reports: row.reports,
      ...(row.judged && { judged: content().chat.texts.guard.kinds[row.judged] }),
      reportedAt: row.reported_at,
      mutedUntil: row.chat_muted_until > context.now ? row.chat_muted_until : null,
    })),
    silences: await silencesView(context, role),
  });
}

// POST /api/chat/moderate {messageId, action}: the moderation's decision on
// a message. "hide" takes it down, also off the pin of its guild's channel,
// "keep" brings it back (not onto the pin, and not one its writer deleted,
// deleteChat), and both close its reports; "muteDay" and "muteForever"
// silence the account that wrote it. A moderator decides on no message of
// the admin or of another moderator. A topic of the talks with the author, or of a
// guild's Forum, goes down and comes back with its opening post.
export async function moderateChat(context) {
  const { role, db } = await requireModeration(context);
  const body = await readJson(context.request);
  const now = context.now;
  const message = await namedMessage(context, db, body);
  if (role === 'moderator' && chatRole(context.env, message)) throw new ApiError(403, 'protected', 'Wiadomości moderacji nie moderujesz.');
  const close = db.prepare('UPDATE chat_reports SET closed_at = ? WHERE message_id = ? AND closed_at IS NULL').bind(now, message.id);
  const mute = (until) => [db.prepare('UPDATE users SET chat_muted_until = MAX(COALESCE(chat_muted_until, 0), ?) WHERE id = ?').bind(until, message.user_id)];
  const actions = {
    hide: () => [db.prepare('UPDATE chat_messages SET hidden_at = COALESCE(hidden_at, ?) WHERE id = ?').bind(now, message.id), close, db.prepare('DELETE FROM chat_pins WHERE message_id = ?').bind(message.id), topicDown(db, message.id, now), ...postTaken(db, message.id, now)],
    keep: () => [db.prepare('UPDATE chat_messages SET hidden_at = NULL WHERE id = ? AND deleted_at IS NULL').bind(message.id), close, topicBack(db, message.id), ...postKept(db, message.id)],
    muteDay: () => mute(now + DAY),
    muteForever: () => mute(FOREVER),
  };
  if (!Object.hasOwn(actions, body.action)) throw new ApiError(400, 'invalid_action', 'Nieznana decyzja.');
  // The System's message silences nobody: its account is the winner's.
  if (message.system && body.action.startsWith('mute')) throw new ApiError(400, 'system', 'Komunikat Systemu nikogo nie wycisza.');
  await db.batch(actions[body.action]());
  return json({ ok: true });
}

// POST /api/author/chat/unmute {login}: only the admin lets an account
// write again.
export async function unmuteInChat(context) {
  const { db } = await requireAdmin(context);
  const body = await readJson(context.request);
  if (typeof body.login !== 'string') throw new ApiError(400, 'invalid_login', 'Nie ma takiego konta.');
  await db.batch([db.prepare('UPDATE users SET chat_muted_until = NULL WHERE login = ?').bind(body.login), forgiven(db, body.login, context.now)]);
  return json({ ok: true });
}

// POST /api/author/chat/moderator {login, moderator}: only the admin names
// moderators and takes the role back, for every server of the game (door.js).
// Another one hears of it at once; if it does not, then as that account next
// starts there, with the rest of its row.
export async function setModerator(context) {
  const { db } = await requireAdmin(context);
  const { env } = context;
  const { login, moderator } = await readJson(context.request);
  if (typeof login !== 'string' || typeof moderator !== 'boolean') throw new ApiError(400, 'invalid_login', 'Nie ma takiego konta.');
  await moderatorNamed(env, { login, moderator });
  if (thisServer() === '0' && env.SERVERS && env.S1) await tell(env.S1, 'moderator', { login, moderator }).catch((error) => console.error(error));
  return json({ ok: true });
}
// POST /api/author/chat/veteran {login, veteran}: the rank of a veteran given or taken
// back by the admin, for every server of the game too.
export async function setVeteran(context) {
  await requireAdmin(context);
  const { env } = context;
  const { login, veteran } = await readJson(context.request);
  if (typeof login !== 'string' || typeof veteran !== 'boolean') throw new ApiError(400, 'invalid_login', 'Nie ma takiego konta.');
  await veteranNamed(env, { login, veteran });
  if (thisServer() === '0' && env.SERVERS && env.S1) await tell(env.S1, 'veteran', { login, veteran }).catch((error) => console.error(error));
  return json({ ok: true });
}
export const veteranNamed = async ({ DB: db }, { login, veteran }) => void (await db.prepare('UPDATE users SET chat_veteran = ? WHERE login = ?').bind(veteran ? 1 : 0, login).run());
export const moderatorNamed = async ({ DB: db }, { login, moderator }) => void (await db.prepare('UPDATE users SET chat_moderator = ? WHERE login = ?').bind(moderator ? 1 : 0, login).run());
