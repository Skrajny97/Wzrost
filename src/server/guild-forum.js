// The guild's Forum, a part of the Sala Narad (DECISIONS.md, „Forum gildii”; a
// player's proposal the author passed on, 27.12.2026: „Proponuje dodać jakieś
// wewnętrzne forum w gildiach na wzór innych starych gier przeglądarkowych”; the
// mock-ups 3757-1…4 he accepted on 28.12.2026): one place for the guild's
// announcements, its guides and its talks. Every member reads all of it, opens
// topics, answers and corrects and takes down its own posts. The leader and the
// deputies write the announcements, pin and close topics and take down anyone's.
//
// Where a guild has ranks of its own, each of these is a right (guild-rights.js):
// "forum" to write, "notices" to announce, "order" to pin, close and take down. Without
// the first a member still reads, and takes down its own posts, as one silenced does.
//
// A post is a message of the chat in its topic's own channel (guild-topics.js,
// chat.js): the same words refused, links only from who writes the announcements, as
// in the guild's channels, the chat's rules accepted first, the same silences,
// reports, hidden players, translations and moderation, by the chat's own addresses.
// A post taken down leaves a line that it is gone, without a name or a word of it.
//
// An announcement is written on the guild's page as before, or here with a title,
// and stands in both places: here with its answers. It is one message, so it is
// changed and taken down in both at once.
//
// The list goes by the newest answer, the pinned topics first. What is new to a
// member is told by the ids of the chat's messages, which only grow: its mark in
// each topic it opened (guild_topic_reads) and at its last look at the list
// (guild_members.forum_seen). The numbers are in data/guilds.json (forum).

import { playersText } from './chat-guard.js';
import { chatRole, mutedText, requireChatter, shownText } from './chat.js';
import { content } from './content.js';
import { nameColorOf } from './cosmetics.js';
import { guildForumOn, guildPeopleOn } from './features.js';
import { lookOf } from './guild-map.js';
import { mayIn, mayNow, OWN_RANK, rankBeside, requireRight } from './guild-rights.js';
import { forumChannel, fresh, noticeChannel, noticesAdopted, OF_TOPIC, ofForumSql, ofPostSql, postCounted, THERE, topicIdSql } from './guild-topics.js';
import { guildAsked, guildChanged, guildFrom } from './guilds.js';
import { ApiError, json, readJson } from './http.js';
import { t } from './i18n.js';
import { OF_SESSION } from './sessions.js';
import { guessLanguage, translationOn } from './translate.js';

const DAY = 24 * 3600000;
const KINDS = ['notice', 'guide', 'talk'];
const rules = () => content().guilds.forum;
// The longest post with its links, each sign as long as JSON writes it at most (6
// bytes), and room for the rest of the request, as of an announcement (chat.js).
const mostBody = () => content().chat.rules.linkMaxLength * 6 + 2048;

const whole = (value) => (/^\d{1,15}$/.test(String(value ?? '')) ? Number(value) : 0);
const noTopic = () => new ApiError(404, 'no_topic', 'Tego tematu już nie ma.');
const noPost = () => new ApiError(404, 'no_post', 'Tego wpisu już nie ma.');

// --- Who asks ----------------------------------------------------------------

// The member who asks, with its guild and what it may do in it: `leads`, whether it
// keeps order, `notices`, whether it announces, and so whether its posts may have
// `links`, `writes`, whether it writes at all, and `moderates`, the
// chat's own role. `beside(id)`: more questions, read in the same go by the
// session's id (OF_SESSION), whose results come as `read`.
async function requireMember(context, beside = () => []) {
  if (!guildForumOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const { env, now } = context;
  const {
    session: { userId },
    character,
    account,
    role,
    db,
    read: [membership, ...read],
  } = await requireChatter(context, (id) => [guildAsked(env.DB, id, OF_SESSION.id), ...beside(id)]);
  const guild = await guildFrom(db, membership.results[0]);
  if (!guild) throw new ApiError(403, 'no_guild', 'Nie należysz do gildii.');
  const may = (right) => mayIn(guild, right, now);
  return { db, env, now, userId, character, account, guild, leads: may('order'), notices: may('notices'), writes: may('forum'), links: may('notices') || role === 'admin', moderates: role, read };
}

const requireOrder = ({ guild, now }) => requireRight(guild, 'order', now, () => new ApiError(403, 'no_lead', 'Może to zrobić lider albo zastępca.'));
const requireForum = ({ guild, now }) => requireRight(guild, 'forum', now);
const requireNotices = ({ guild, now }) => requireRight(guild, 'notices', now, () => new ApiError(403, 'no_lead', 'Ogłoszenia piszą lider i zastępcy.'));

// Whether the account may write a word now, as in the chat.
function requireWriter({ account, now }) {
  if (!account.chat_rules_at) throw new ApiError(403, 'rules', 'Najpierw zaakceptuj zasady czatu.');
  if (account.chat_muted_until > now) throw new ApiError(403, 'muted', mutedText(account.chat_muted_until));
}

// The condition that the character still may do `right` in the guild at the moment of
// the write, with its values.
const still = ({ character, guild, now }, right) => mayNow(right, character.id, guild.id, now);

// What the page needs to know of the reader, and how long a title and a post may be.
const readerView = ({ account, leads, notices, writes, links, moderates, now }) => ({
  leads,
  ...(guildPeopleOn() && { notices, writes }),
  links,
  moderates,
  rulesAccepted: Boolean(account.chat_rules_at),
  mutedUntil: account.chat_muted_until > now ? account.chat_muted_until : null,
  title: rules().title,
  post: rules().post,
});

// --- What is read ------------------------------------------------------------

// Whose a post or a topic is, for the page: its character with its name and its
// bust, or nobody's, once that character is gone. `m`: the message.
const WRITER = 'c.name, c.class_id, c.appearance, c.skin, c.evolution, c.cosmetics';
const OF_WRITER = 'LEFT JOIN characters c ON c.id = m.character_id';
const writerView = (row) => (row.name === null ? {} : { name: row.name, nameColor: nameColorOf(row.cosmetics), look: lookOf(row) });

// The title of an announcement written without one, on the guild's page: its first
// line with a word in it, its links as their labels, cut after a whole word.
const BEGINNING = 2000;
function firstLine(text) {
  const { max } = rules().title;
  const line = shownText(text ?? '')
    .split('\n')
    .map((one) => one.replace(/\s+/g, ' ').trim())
    .find((one) => /[\p{L}\p{N}]/u.test(one));
  if (!line) return t('Ogłoszenie');
  const signs = [...line];
  if (signs.length <= max) return line;
  const cut = signs.slice(0, max - 1).join('');
  const word = cut.lastIndexOf(' ');
  return `${(word > max / 2 ? cut.slice(0, word) : cut).replace(/[\s,.;:–-]+$/u, '')}…`;
}
const TITLE = `t.title, CASE WHEN t.title IS NULL THEN substr(m.text, 1, ${BEGINNING}) END AS words`;
const titleOf = (row) => row.title ?? firstLine(row.words);

// The reader's own marks, by its session's id: at its last look at the list, and on
// the announcements of the guild's page (chat.js, `seen`). `newest`: the newest post
// of the whole Forum; `unknown`: an announcement there without its topic yet.
const marksAsked = (db, id) =>
  db
    .prepare(
      `SELECT g.forum_seen, CASE WHEN json_valid(c.chat_seen) THEN json_extract(c.chat_seen, '$.notice') END AS notices,
         (SELECT MAX(last_id) FROM guild_topics WHERE guild_id = g.guild_id) AS newest,
         EXISTS (SELECT 1 FROM chat_messages n WHERE n.id = (SELECT MAX(id) FROM chat_messages WHERE channel = '${noticeChannel('')}' || g.guild_id)
           AND NOT EXISTS (SELECT 1 FROM guild_topics WHERE first_id = n.id)) AS unknown
       FROM guild_members g JOIN characters c ON c.id = g.character_id WHERE g.character_id = ${OF_SESSION.id}`,
    )
    .bind(id);

// The topics of the reader's guild, without those of the players it hides: the
// pinned ones, the last pinned first, or a page of the others by their newest post.
const topicsAsked = (db, id, { kind, before = 0, pinned, most }) =>
  db
    .prepare(
      `SELECT t.id, t.kind, ${TITLE}, t.first_id, t.answers, t.last_id, t.last_at, t.pinned_at, t.closed_at, ${WRITER}, ${fresh(OF_SESSION.account)} AS fresh
       FROM guild_members g JOIN guild_topics t ON t.guild_id = g.guild_id ${OF_TOPIC} ${OF_WRITER}
       WHERE g.character_id = ${OF_SESSION.id} AND ${pinned ? 't.pinned_at IS NOT NULL' : 't.pinned_at IS NULL AND t.last_id < ?2'} AND (?3 IS NULL OR t.kind = ?3) AND ${THERE}
         AND (m.id IS NULL OR m.user_id NOT IN (SELECT blocked_id FROM chat_blocks WHERE user_id = ${OF_SESSION.account}))
       ORDER BY ${pinned ? 't.pinned_at' : 't.last_id'} DESC LIMIT ?4`,
    )
    .bind(id, before || Number.MAX_SAFE_INTEGER, kind, most);

// `notices`: the newest announcement the reader has read on the guild's page. One
// nobody has answered is then not new here either.
const topicView = (row, notices) => ({
  id: row.id,
  kind: row.kind,
  title: titleOf(row),
  ...writerView(row),
  answers: row.answers,
  at: row.last_at,
  ...(row.pinned_at !== null && { pinned: true }),
  ...(row.closed_at !== null && { closed: true }),
  ...(row.fresh === 1 && !(row.kind === 'notice' && row.answers === 0 && row.first_id <= notices) && { fresh: true }),
});

// GET /api/guild/forum?kind=notice|guide|talk&before=<next>: a page of the topics,
// of one kind or of all, the pinned ones first on the first of them. `next`: where
// the next page starts, or null. A look at all the topics puts out the tab's dot.
export async function listForum(context) {
  const url = new URL(context.request.url);
  const kind = url.searchParams.get('kind');
  if (kind !== null && !KINDS.includes(kind)) throw new ApiError(404, 'no_kind', 'Nie ma takiej zakładki.');
  const before = whole(url.searchParams.get('before'));
  const { topicsShown, pinnedMost } = rules();
  let asked = null;
  const who = await requireMember(context, (id) => {
    const { DB } = context.env;
    asked = () => [marksAsked(DB, id), topicsAsked(DB, id, { kind, before, pinned: false, most: topicsShown + 1 }), ...(before ? [] : [topicsAsked(DB, id, { kind, pinned: true, most: pinnedMost })])];
    return asked();
  });
  const { db, guild } = who;
  let { read } = who;
  if (read[0].results[0].unknown === 1) {
    await noticesAdopted(db, guild.id).run();
    read = await db.batch(asked());
  }
  const [marks, topics, pinned] = read;
  const [mine] = marks.results;
  if (!before && !kind && mine.newest > mine.forum_seen) {
    await db.prepare('UPDATE guild_members SET forum_seen = MAX(forum_seen, ?) WHERE character_id = ? AND guild_id = ?').bind(mine.newest, who.character.id, guild.id).run();
  }
  const page = topics.results.slice(0, topicsShown);
  return json({
    topics: [...(pinned?.results ?? []), ...page].map((row) => topicView(row, mine.notices ?? 0)),
    next: topics.results.length > page.length ? page.at(-1).last_id : null,
    me: readerView(who),
  });
}

// A post `m` with who wrote it and its rank in the guild `t` is of, now.
const POST = `SELECT m.id, m.user_id, m.text, m.created_at, m.edited_at, m.hidden_at, m.deleted_at, ${WRITER}, w.role, ${OWN_RANK} AS own_rank, u.login, u.google_sub, u.chat_moderator, u.language AS writer_language,
    CASE WHEN m.hidden_at IS NOT NULL AND m.deleted_at IS NULL THEN EXISTS (SELECT 1 FROM chat_reports r WHERE r.message_id = m.id AND r.closed_at IS NULL) END AS waits`;
const OF_POST = `JOIN users u ON u.id = m.user_id ${OF_WRITER} LEFT JOIN guild_members w ON w.character_id = m.character_id AND w.guild_id = t.guild_id`;
// A page of answers and one more, which tells whether there are others before it.
const answersAsked = (db, id, where, ...binds) =>
  db.prepare(`${POST} FROM guild_topics t JOIN chat_messages m ON m.channel = '${forumChannel('')}' || t.id AND m.id != t.first_id ${OF_POST} WHERE t.id = ? AND ${where} ORDER BY m.id DESC LIMIT ?`).bind(id, ...binds, rules().postsShown + 1);

// A post as the page shows it. One taken down is a line without its words and its
// writer: `gone` "waits" while the reports wait for the moderation's decision, else
// "removed". `role`: the leader's or a deputy's, and `rank`: the name of its writer's
// rank where a guild has its own (4013); `staff`: the chat's admin or a
// moderator wrote it, for those who moderate (chat.js, moderateChat).
function postView(row, { env, userId, moderates }) {
  if (row.hidden_at !== null) return { id: row.id, gone: row.waits === 1 ? 'waits' : 'removed' };
  const rank = rankBeside({ role: row.role, own: row.own_rank });
  return {
    id: row.id,
    ...writerView(row),
    ...((row.role === 'leader' || row.role === 'deputy') && { role: row.role }),
    ...(rank && { rank }),
    text: row.text,
    at: row.created_at,
    ...(row.edited_at !== null && { edited: true }),
    ...(row.user_id === userId && { own: true }),
    // Only those who add links there and the admin get an address through
    // (playersText), so any there shows as a link.
    ...(/https?:\/\//i.test(row.text) && { links: true }),
    ...(moderates && chatRole(env, row) && { staff: true }),
    // The language it is written in, where the chat translates.
    ...(translationOn(env) && { language: guessLanguage(shownText(row.text), row.writer_language) }),
  };
}
// The answers of answersAsked as the page shows them: the oldest first, without those
// of the players the reader hides. `earlier`: the answer the ones before them come
// before, or null.
const postsView = ({ results }, hides, who) => {
  const { postsShown } = rules();
  const page = results.slice(0, postsShown);
  const hidden = new Set(hides.results.map((row) => row.blocked_id));
  return {
    posts: [...page].reverse().filter((row) => !hidden.has(row.user_id)).map((row) => postView(row, who)),
    earlier: results.length > postsShown ? page.at(-1).id : null,
  };
};

// The newest announcement of the guild that `userId` does not hide, for the page of the
// guild's gród (guild-fame-chest.js), to ask with others at once; and what its row says
// there: the post with its topic, its title or, without one, its first line
// (`beginning`), and whether it is new to a reader who has read the announcements up to
// `seen`, on any device (chat.js, seenOf).
export const newestNoticeAsked = (db, guildId, userId) =>
  db
    .prepare(
      `${POST}, t.id AS topic_id, t.title, t.answers, t.closed_at FROM chat_messages m JOIN guild_topics t ON t.first_id = m.id ${OF_POST}
       WHERE m.channel = ?1 AND m.system = 0 AND m.hidden_at IS NULL AND t.hidden_at IS NULL AND m.user_id NOT IN (SELECT blocked_id FROM chat_blocks WHERE user_id = ?2)
       ORDER BY m.id DESC LIMIT 1`,
    )
    .bind(noticeChannel(guildId), userId);
export const newestNoticeView = (row, { env, userId, seen }) =>
  row
    ? {
        ...postView(row, { env, userId, moderates: null }),
        ...(row.title !== null ? { title: row.title } : { beginning: firstLine(row.text) }),
        topic: { id: row.topic_id, answers: row.answers, ...(row.closed_at !== null && { closed: true }) },
        ...(row.user_id !== userId && row.id > seen && { unread: true }),
      }
    : null;

const hidesAsked = (db, value, account = '?1') => db.prepare(`SELECT blocked_id FROM chat_blocks WHERE user_id = ${account}`).bind(value);

// GET /api/guild/forum/topic?id=<id>&before=<earlier>: the opening post and the newest
// answers, the oldest of them first, or with `before` the ones before that.
// `earlier`: where the next ones begin, or null; `seen`: the newest post the character
// had read here before, which this look moves on. `titled`: a title of its own, which
// its writer changes with the post.
export async function readForumTopic(context) {
  const url = new URL(context.request.url);
  const id = whole(url.searchParams.get('id'));
  const before = whole(url.searchParams.get('before'));
  const { DB } = context.env;
  const who = await requireMember(context, (session) => [
    DB.prepare(
      `SELECT t.kind, ${TITLE}, t.first_id, t.last_id, t.pinned_at, t.closed_at, (SELECT post_id FROM guild_topic_reads WHERE character_id = g.character_id AND topic_id = t.id) AS seen
       FROM guild_members g JOIN guild_topics t ON t.guild_id = g.guild_id ${OF_TOPIC} WHERE g.character_id = ${OF_SESSION.id} AND t.id = ?2 AND ${THERE}`,
    ).bind(session, id),
    DB.prepare(`${POST} FROM guild_topics t ${OF_TOPIC} ${OF_POST} WHERE t.id = ?`).bind(id),
    answersAsked(DB, id, 'm.id < ?', before || Number.MAX_SAFE_INTEGER),
    hidesAsked(DB, session, OF_SESSION.account),
  ]);
  const { db, character } = who;
  const [topics, openings, answers, hides] = who.read;
  const [topic] = topics.results;
  if (!topic) throw noTopic();
  if (!before && topic.last_id > (topic.seen ?? 0)) await topicRead(db, character.id, id, topic.last_id).run();
  const [opening] = openings.results;
  const hidden = opening && hides.results.some((row) => row.blocked_id === opening.user_id);
  return json({
    topic: {
      id,
      kind: topic.kind,
      title: titleOf(topic),
      ...(topic.title !== null && { titled: true }),
      ...(topic.pinned_at !== null && { pinned: true }),
      ...(topic.closed_at !== null && { closed: true }),
    },
    // The one who opened it is gone, or hidden by the reader.
    first: !opening ? { id: topic.first_id, gone: 'removed' } : hidden ? { id: opening.id, gone: 'hidden' } : postView(opening, who),
    ...postsView(answers, hides, who),
    seen: topic.seen,
    me: readerView(who),
  });
}

const topicRead = (db, characterId, id, postId) =>
  db
    .prepare('INSERT INTO guild_topic_reads (character_id, topic_id, post_id) VALUES (?, ?, ?) ON CONFLICT (character_id, topic_id) DO UPDATE SET post_id = MAX(post_id, excluded.post_id)')
    .bind(characterId, id, postId);

// --- What is written ---------------------------------------------------------

// A title in one line and a post with its lines, as the chat keeps words
// (playersText): the rude ones starred, an address only in a post of who may write
// it. `channel`: the topic's, for the moderation; a new one has no number yet.
const writerOf = (who) => ({ ...who, role: who.moderates });
async function cleanTitle(who, channel, raw) {
  const { min, max } = rules().title;
  const line = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  const { length } = [...line];
  if (length < min || length > max) throw new ApiError(400, 'invalid_title', `Tytuł musi mieć od ${min} do ${max} znaków.`);
  try {
    return await playersText(writerOf(who), channel, line, { guild: true, talk: max });
  } catch (error) {
    throw error.code === 'link' ? new ApiError(400, 'link', 'W tytule nie może być linku.') : error;
  }
}
const cleanPost = (who, channel, raw) => playersText(writerOf(who), channel, raw, { admin: who.moderates === 'admin', links: who.links, guild: true, talk: rules().post });

// The account wrote no post here since ?: how often one may write.
const NOT_LATELY = `NOT EXISTS (SELECT 1 FROM chat_messages WHERE user_id = ? AND created_at > ? AND ${ofPostSql('channel')})`;
const lately = ({ userId, now }) => [userId, now - rules().everySeconds * 1000];
const tooFast = () => new ApiError(429, 'too_fast', `Za szybko. Kolejny wpis wyślesz po ${rules().everySeconds} sekundach.`);
// The guides and the talks the account began within a day; the announcements are
// not counted.
const BEGUN = "(SELECT COUNT(*) FROM guild_topics WHERE user_id = ? AND created_at > ? AND kind != 'notice')";

// The message of a post, in SQL; the values that follow come from `written`.
const WRITTEN = 'INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at)';
const written = ({ userId, character, now }, text) => [userId, character.id, character.name, character.level, character.class_id, text, now];

// POST /api/guild/forum/topics { kind, title, text }: a new topic with its opening
// post, both or neither. An announcement, only by one who writes them, goes to
// the guild's board as well.
export async function openForumTopic(context) {
  const body = await readJson(context.request, mostBody());
  const who = await requireMember(context);
  const { db, now, userId, character, guild } = who;
  const { kind } = body;
  if (!KINDS.includes(kind)) throw new ApiError(400, 'invalid_kind', 'Wybierz rodzaj tematu.');
  const notice = kind === 'notice';
  requireWriter(who);
  if (notice) requireNotices(who);
  else requireForum(who);
  const channel = notice ? noticeChannel(guild.id) : forumChannel('new');
  const title = await cleanTitle(who, channel, body.title);
  const text = await cleanPost(who, channel, body.text);
  const { topicsPerDay } = rules();
  const allowed = still(who, notice ? 'notices' : 'forum');
  const [made] = await db.batch([
    db
      .prepare(
        `INSERT INTO guild_topics (guild_id, kind, title, user_id, created_at, last_at)
         SELECT ?, ?, ?, ?, ?, ? WHERE ${allowed.sql} AND ${NOT_LATELY}${notice ? '' : ` AND ${BEGUN} < ?`}`,
      )
      .bind(guild.id, kind, title, userId, now, now, ...allowed.binds, ...lately(who), ...(notice ? [] : [userId, now - DAY, topicsPerDay])),
    db.prepare(`${WRITTEN} SELECT ${notice ? '?' : '? || last_insert_rowid()'}, ?, ?, ?, ?, ?, ?, ? WHERE changes() = 1`).bind(notice ? noticeChannel(guild.id) : forumChannel(''), ...written(who, text)),
    // The newest topic is the one just made, as no other comes within a batch.
    db.prepare('UPDATE guild_topics SET first_id = last_insert_rowid(), last_id = last_insert_rowid() WHERE changes() = 1 AND id = (SELECT MAX(id) FROM guild_topics)'),
    db.prepare('INSERT INTO guild_topic_reads (character_id, topic_id, post_id) SELECT ?, id, first_id FROM guild_topics WHERE changes() = 1 AND first_id = last_insert_rowid()').bind(character.id),
  ]);
  if (made.meta.changes !== 1) {
    const after = await db.prepare(`SELECT ${allowed.sql} AS allowed, ${BEGUN} AS begun`).bind(...allowed.binds, userId, now - DAY).first();
    if (after.allowed !== 1) throw guildChanged();
    throw notice || after.begun < topicsPerDay ? tooFast() : new ApiError(429, 'topics_limit', `W ciągu doby założysz najwyżej ${topicsPerDay} tematów. Następny dodasz później.`);
  }
  return json({ id: made.meta.last_row_id }, 201);
}

// A topic of the member's guild that is there to read; `t` and `m` as in THERE.
const topicAsked = (db, id, guildId) => db.prepare(`SELECT t.id, t.first_id, t.closed_at FROM guild_topics t ${OF_TOPIC} WHERE t.id = ? AND t.guild_id = ? AND ${THERE}`).bind(id, guildId);

// POST /api/guild/forum/posts { topic, text, after }: an answer, to anyone but in a
// closed topic. Comes back with the posts after `after`, the last one the page has:
// this one, and those the others wrote meanwhile, the newest of them where there are
// more than a page holds (`earlier`, as of a topic).
export async function answerForum(context) {
  const body = await readJson(context.request, mostBody());
  const id = whole(body.topic);
  const who = await requireMember(context);
  const { db, now, userId, character, guild } = who;
  requireWriter(who);
  requireForum(who);
  const text = await cleanPost(who, forumChannel(id), body.text);
  const allowed = still(who, 'forum');
  const [sent, , , hides, posts] = await db.batch([
    db
      .prepare(
        `${WRITTEN} SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE ${allowed.sql} AND ${NOT_LATELY}
           AND EXISTS (SELECT 1 FROM guild_topics t ${OF_TOPIC} WHERE t.id = ? AND t.guild_id = ? AND t.closed_at IS NULL AND ${THERE})`,
      )
      .bind(forumChannel(id), ...written(who, text), ...allowed.binds, ...lately(who), id, guild.id),
    db.prepare('UPDATE guild_topics SET answers = answers + 1, last_id = last_insert_rowid(), last_at = ? WHERE changes() = 1 AND id = ?').bind(now, id),
    db
      .prepare('INSERT INTO guild_topic_reads (character_id, topic_id, post_id) SELECT ?, id, last_id FROM guild_topics WHERE changes() = 1 AND id = ? ON CONFLICT (character_id, topic_id) DO UPDATE SET post_id = MAX(post_id, excluded.post_id)')
      .bind(character.id, id),
    hidesAsked(db, userId),
    answersAsked(db, id, 'm.id > ?', whole(body.after)),
  ]);
  if (sent.meta.changes !== 1) {
    // No longer a member who may, the topic closed or taken down, or written too soon
    // after the last one.
    const [mine, topics] = await db.batch([db.prepare(`SELECT ${allowed.sql} AS allowed`).bind(...allowed.binds), topicAsked(db, id, guild.id)]);
    if (mine.results[0].allowed !== 1) throw guildChanged();
    const [topic] = topics.results;
    if (!topic) throw noTopic();
    throw topic.closed_at !== null ? new ApiError(409, 'closed', 'Ten temat jest zamknięty.') : tooFast();
  }
  return json(postsView(posts, hides, who), 201);
}

// The post a request names, still there, with its topic. `p`: the post, as `m` is
// the one that opens the topic (THERE).
async function postNamed({ db, guild }, value) {
  const row = await db
    .prepare(
      `SELECT p.id, p.user_id, t.id AS topic_id, t.kind, t.title, t.first_id = p.id AS opening
       FROM chat_messages p JOIN guild_topics t ON t.id = CASE WHEN ${ofForumSql('p.channel')} THEN ${topicIdSql('p.channel')} ELSE (SELECT id FROM guild_topics WHERE first_id = p.id) END ${OF_TOPIC}
       WHERE p.id = ? AND t.guild_id = ? AND p.hidden_at IS NULL AND ${THERE}`,
    )
    .bind(whole(value), guild.id)
    .first();
  if (!row) throw noPost();
  return { ...row, opening: row.opening === 1 };
}

// POST /api/guild/forum/posts/edit { post, text, title }: one's own post corrected,
// at any time, as a guide grows; with an opening post its topic's title too, where it
// has one. An announcement only while its writer may write them. It keeps its place
// and lights nothing anew. Not one somebody reported and the moderation has not
// decided on: it reads the words reported.
export async function editForumPost(context) {
  const body = await readJson(context.request, mostBody());
  const who = await requireMember(context);
  const { db, now, userId, guild } = who;
  requireWriter(who);
  const post = await postNamed(who, body.post);
  if (post.user_id !== userId) throw new ApiError(403, 'not_own', 'Poprawić możesz tylko własny wpis.');
  const notice = post.opening && post.kind === 'notice';
  if (notice) requireNotices(who);
  else requireForum(who);
  const allowed = still(who, notice ? 'notices' : 'forum');
  const channel = notice ? noticeChannel(guild.id) : forumChannel(post.topic_id);
  const title = post.opening && post.title !== null ? await cleanTitle(who, channel, body.title) : null;
  const text = await cleanPost(who, channel, body.text);
  const [changed] = await db.batch([
    db
      .prepare(
        `UPDATE chat_messages SET text = ?, edited_at = ? WHERE id = ? AND user_id = ? AND hidden_at IS NULL AND ${allowed.sql}
           AND NOT EXISTS (SELECT 1 FROM chat_reports WHERE message_id = ? AND closed_at IS NULL)`,
      )
      .bind(text, now, post.id, userId, ...allowed.binds, post.id),
    ...(title === null ? [] : [db.prepare('UPDATE guild_topics SET title = ? WHERE changes() = 1 AND first_id = ?').bind(title, post.id)]),
    db.prepare('DELETE FROM chat_translations WHERE message_id = ? AND EXISTS (SELECT 1 FROM chat_messages WHERE id = ? AND edited_at = ?)').bind(post.id, post.id, now),
  ]);
  if (changed.meta.changes !== 1) {
    await postNamed(who, post.id);
    const reported = await db.prepare('SELECT 1 AS open FROM chat_reports WHERE message_id = ? AND closed_at IS NULL').bind(post.id).first();
    throw reported ? new ApiError(409, 'reported', 'Tego wpisu nie można teraz zmienić, bo sprawdza go moderacja.') : guildChanged();
  }
  return json({ id: post.id, text, title: title ?? (post.opening ? firstLine(text) : undefined), edited: true, ...(/https?:\/\//i.test(text) && { links: true }) });
}

// POST /api/guild/forum/posts/delete { post }: a post taken down for good, as a
// message of the chat (deleteChat): one's own, also by one silenced, or anyone's by
// who keeps order. Its line stays. An opening post takes its topic along
// where it is an announcement or nobody has answered (`topicGone`); under one's guide
// or talk with answers the topic stays with its title. Taken down by who keeps
// order, someone else's opening post is the whole topic.
export async function deleteForumPost(context) {
  const body = await readJson(context.request);
  const who = await requireMember(context);
  const { db, now, userId, guild } = who;
  const post = await postNamed(who, body.post);
  const own = post.user_id === userId;
  if (!own && !who.leads) throw new ApiError(403, 'not_own', 'Usunąć możesz tylko własny wpis.');
  if (!own && post.opening) {
    await topicGone(who, post.topic_id);
    return json({ id: post.id, topicGone: true });
  }
  const allowed = still(who, 'order');
  const [gone, , left] = await db.batch([
    db.prepare(`UPDATE chat_messages SET hidden_at = ?, deleted_at = ? WHERE id = ? AND hidden_at IS NULL AND (user_id = ? OR ${allowed.sql})`).bind(now, now, post.id, userId, ...allowed.binds),
    postCounted(db, post.id),
    topicAsked(db, post.topic_id, guild.id),
  ]);
  if (gone.meta.changes !== 1) {
    await postNamed(who, post.id);
    throw guildChanged();
  }
  return json({ id: post.id, topicGone: left.results.length === 0 });
}

// The whole topic taken down by who keeps order, with its opening post, so
// that an announcement leaves the guild's page too, and the moderation's "keep" on a
// report of that post does not bring the topic back.
async function topicGone(who, id) {
  const { db, now, guild } = who;
  const allowed = still(who, 'order');
  const [gone] = await db.batch([
    db.prepare(`UPDATE guild_topics SET hidden_at = ?, pinned_at = NULL WHERE id = ? AND guild_id = ? AND hidden_at IS NULL AND ${allowed.sql}`).bind(now, id, guild.id, ...allowed.binds),
    db.prepare('UPDATE chat_messages SET hidden_at = COALESCE(hidden_at, ?), deleted_at = COALESCE(deleted_at, ?) WHERE changes() = 1 AND id = (SELECT first_id FROM guild_topics WHERE id = ?)').bind(now, now, id),
  ]);
  if (gone.meta.changes !== 1) throw await whyNot(db, id, guild);
}
// Why the hand of who keeps order did nothing to a topic: it is gone, or the
// guild has changed since.
const whyNot = async (db, id, guild) => ((await topicAsked(db, id, guild.id).first()) ? guildChanged() : noTopic());

// POST /api/guild/forum/topics/delete { topic }.
export async function deleteForumTopic(context) {
  const body = await readJson(context.request);
  const who = await requireMember(context);
  requireOrder(who);
  await topicGone(who, whole(body.topic));
  return json({ topicGone: true });
}

// POST /api/guild/forum/topics/pin { topic, pinned }: a topic pinned at the top of the
// list, at most forum.pinnedMost at once, or not any more.
export async function pinForumTopic(context) {
  const body = await readJson(context.request);
  const who = await requireMember(context);
  requireOrder(who);
  const { db, now, guild } = who;
  const allowed = still(who, 'order');
  const [id, pinned] = [whole(body.topic), body.pinned !== false];
  const { pinnedMost } = rules();
  const standing = `EXISTS (SELECT 1 FROM guild_topics t ${OF_TOPIC} WHERE t.id = guild_topics.id AND ${THERE})`;
  const room = `(pinned_at IS NOT NULL OR (SELECT COUNT(*) FROM guild_topics t ${OF_TOPIC} WHERE t.guild_id = ? AND t.pinned_at IS NOT NULL AND ${THERE}) < ?)`;
  const { meta } = await db
    .prepare(`UPDATE guild_topics SET pinned_at = ${pinned ? 'COALESCE(pinned_at, ?)' : 'NULL'} WHERE id = ? AND guild_id = ? AND ${allowed.sql} AND ${standing}${pinned ? ` AND ${room}` : ''}`)
    .bind(...(pinned ? [now] : []), id, guild.id, ...allowed.binds, ...(pinned ? [guild.id, pinnedMost] : []))
    .run();
  if (meta.changes !== 1) {
    const refused = await whyNot(db, id, guild);
    const leads = await db.prepare(`SELECT ${allowed.sql} AS leads`).bind(...allowed.binds).first('leads');
    throw refused.code === 'no_topic' || leads !== 1 ? refused : new ApiError(409, 'pins_limit', `Przypiętych tematów może być najwyżej ${pinnedMost}. Najpierw odepnij któryś.`);
  }
  return json({ pinned });
}

// POST /api/guild/forum/topics/close { topic, closed }: nobody answers in a closed
// topic any more, until it is opened again.
export async function closeForumTopic(context) {
  const body = await readJson(context.request);
  const who = await requireMember(context);
  requireOrder(who);
  const { db, now, guild } = who;
  const allowed = still(who, 'order');
  const [id, closed] = [whole(body.topic), body.closed !== false];
  const { meta } = await db
    .prepare(`UPDATE guild_topics SET closed_at = ? WHERE id = ? AND guild_id = ? AND ${allowed.sql} AND EXISTS (SELECT 1 FROM guild_topics t ${OF_TOPIC} WHERE t.id = guild_topics.id AND ${THERE})`)
    .bind(closed ? now : null, id, guild.id, ...allowed.binds)
    .run();
  if (meta.changes !== 1) throw await whyNot(db, id, guild);
  return json({ closed });
}
