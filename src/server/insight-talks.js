// The talks with the author of „Autorski Wgląd” (insight.js; DECISIONS.md,
// „Autorski Wgląd”; the author, 26.12.2026: „specjalny czat w grze, czy
// właściwie coś w rodzaju małego wewnętrznego forum, z którego jako
// pierwszego czerpałbym pomysły na nowe rzeczy”): the topics of the ideas,
// where those who have the subscription write and the author answers, and the
// author's announcements, where only he writes. Who once had it reads all of
// it and writes nothing (3601 A); the author and the moderators always may;
// nobody else sees any of it.
//
// A post is a message of the chat in its topic's own channel
// (insight-topics.js, chat.js): the same words refused, no links but the
// author's, the chat's rules accepted first, the same silences, reports among
// the chat's, hidden players and moderation. A post taken down leaves a line
// that it is gone, without a name or a word of it. The author's posts say only
// that they are the author's, never his character's name.
//
// The talks and the votes are server 0's for every server of the game, so the
// author answers in one place: a player of another one comes as a guest, in the
// name of his character there (insight-guests.js).
//
// The list goes by the newest answer. An account's mark in each topic it
// opened (insight_reads) and at its last look at each list (insight_looks) tell
// what is new to it (insight-news.js). The numbers are in
// data/insight-talks.json.

import data from '../../data/insight-talks.json' with { type: 'json' };
import { lookOfRow } from './characters.js';
import { playersText } from './chat-guard.js';
import { chatRole, moderateChat, mutedText, reported, shownText, translated, writerHidden } from './chat.js';
import { content } from './content.js';
import { nameColorOf } from './cosmetics.js';
import { englishOn } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { language, t } from './i18n.js';
import { OF_WRITER, alsoThere, guestWrites } from './insight-guests.js';
import { waitsAsked, waitsOf } from './insight-news.js';
import { UNDER_POST, allHere, fromPhone, noPicture, putUnder } from './insight-pictures.js';
import { ofTalkSql, talkChannel, topicIdSql } from './insight-topics.js';
import { insightOf, requireInsight } from './insight.js';
import { iosApp } from './platform.js';
import { OF_SESSION, requirePlayableWith } from './sessions.js';
import { tutorialTestsFor } from './test-mode.js';
import { guessLanguage, translateLines, translateText, translationOn } from './translate.js';

const { talks: rules } = data;
const DAY = 24 * 3600000;
const SECTIONS = ['ideas', 'news'];
// The longest post, each sign as long as JSON writes it at most (6 bytes), and
// room for the rest of the request.
const MAX_BODY = rules.authorPost * 6 + 2048;

// --- Who asks ----------------------------------------------------------------

// The author's or a moderator's hand here, as in the chat (chatRole). The test
// version has no author's account (AUTHOR_LOGINS), so there the accounts with
// its test tools are the author, who can try his side of the talks and the
// votes on it too.
const roleOf = (env, row) => chatRole(env, row) ?? (tutorialTestsFor(env, row.login) ? 'admin' : null);

// The account with the character it plays, and what it may do in the talks and
// the votes: `writes`, while its subscription works, or as the author
// (`author`) or a moderator. `beside(userId)`: statements whose results come as
// `read`, asked for together with whether it may read at all. `guest`: the
// character of a player of another server, whose subscription may be there.
export async function requireInsider(context, beside = () => []) {
  requireInsight();
  // Nothing of it is in the iPhone app (insight-pass.js).
  if (iosApp()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const { env, now, guest = null } = context;
  const db = env.DB;
  const {
    session: { userId },
    read: [characters, accounts],
  } = await requirePlayableWith(context, (id) => [
    db.prepare(`SELECT id, name, level, class_id FROM characters WHERE id = ${OF_SESSION.id}`).bind(id),
    db.prepare(`SELECT login, google_sub, chat_moderator, chat_rules_at, chat_muted_until FROM users WHERE id = ${OF_SESSION.account}`).bind(id),
  ]);
  const character = guest ? guest.character : characters.results[0];
  if (!character) throw new ApiError(404, 'no_character', 'Nie masz jeszcze postaci.');
  const asked = beside(userId);
  const [had, read] = await Promise.all([insightOf(db, userId, now), asked.length > 0 ? db.batch(asked) : []]);
  const account = guest ? alsoThere(accounts.results[0], guest) : accounts.results[0];
  const role = roleOf(env, account);
  const [member, active] = [had.member || guest?.insight.member, had.active || guest?.insight.active];
  if (!member && !role) throw new ApiError(403, 'no_insight', 'Rozmowy z autorem i głosowania są dla tych, którzy mają Autorski Wgląd.');
  return { db, env, now, userId, character, guest: guest?.guest ?? null, account, role, author: role === 'admin', writes: active || role !== null, read };
}

// The author alone; anyone else finds nothing there.
export function authorOnly({ author }) {
  if (!author) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
}

const over = () => new ApiError(403, 'insight_over', 'Twój Autorski Wgląd się skończył. Możesz dalej czytać, a pisać i głosować znowu, gdy go przedłużysz.');
export function requireActive({ writes }) {
  if (!writes) throw over();
}

// Whether the account may write a word here now, as in the chat.
function requireWriter(who) {
  requireActive(who);
  if (!who.account.chat_rules_at) throw new ApiError(403, 'rules', 'Najpierw zaakceptuj zasady czatu.');
  if (who.account.chat_muted_until > who.now) throw new ApiError(403, 'muted', mutedText(who.account.chat_muted_until));
}

// What the page needs to know of the reader: what it may do, and how long its
// title and its post may be. `moderates`: the chat's own role, whose decisions
// the chat takes (POST /api/chat/moderate).
export const readerView = ({ account, author, env, now, writes }) => ({
  writes,
  author,
  moderates: chatRole(env, account),
  rulesAccepted: Boolean(account.chat_rules_at),
  mutedUntil: account.chat_muted_until > now ? account.chat_muted_until : null,
  title: rules.title,
  post: author ? rules.authorPost : rules.post,
  ...(author && { pictures: rules.pictures }),
});

// --- What is read ------------------------------------------------------------

export const whole = (value) => (/^\d{1,15}$/.test(String(value ?? '')) ? Number(value) : 0);
const noTopic = () => new ApiError(404, 'no_topic', 'Tego tematu już nie ma.');
const noPost = () => new ApiError(404, 'no_post', 'Tego wpisu już nie ma.');

// Whose a post or a topic is, for the page: the author's, with nothing more of
// him; a player's, with its character's name and bust; or nobody's, once the
// character is gone. `m`: the message, `u`: its account.
const WRITER = `COALESCE(c.name, m.name) AS name, m.class_id, COALESCE(c.appearance, g.appearance) AS appearance, COALESCE(c.skin, g.skin) AS skin,
  COALESCE(c.evolution, g.evolution) AS evolution, COALESCE(c.cosmetics, g.cosmetics) AS cosmetics, u.login, u.google_sub, u.chat_moderator`;
function writerView(row, role) {
  if (role === 'admin') return { author: true };
  if (row.name === null) return {};
  return {
    name: row.name,
    nameColor: nameColorOf(row.cosmetics),
    ...(role && { role }),
    look: { classId: row.class_id, appearance: row.appearance, skin: row.skin ?? content().defaultSkin, evolution: content().evolutionsById[row.evolution] ? row.evolution : null, ...(row.cosmetics && lookOfRow(row)) },
  };
}

// The players the account hides in the chat are hidden here, the author never.
const hidesAsked = (db, userId) => db.prepare('SELECT blocked_id FROM chat_blocks WHERE user_id = ?').bind(userId);
const hidesOf = (rows) => {
  const hidden = new Set(rows.results.map((row) => row.blocked_id));
  return (userId, role) => hidden.has(userId) && role !== 'admin';
};

const topicsAsked = (db, userId, section, before) =>
  db
    .prepare(
      `SELECT t.*, m.user_id AS writer_id, ${WRITER}, r.post_id AS read_id, (SELECT user_id FROM chat_messages WHERE id = t.last_id) AS last_user
       FROM insight_topics t LEFT JOIN chat_messages m ON m.id = t.first_id LEFT JOIN users u ON u.id = m.user_id ${OF_WRITER}
         LEFT JOIN insight_reads r ON r.user_id = ? AND r.topic_id = t.id
       WHERE t.section = ? AND t.hidden_at IS NULL AND t.last_id < ? ORDER BY t.last_id DESC LIMIT ?`,
    )
    .bind(userId, section, before || Number.MAX_SAFE_INTEGER, rules.topicsShown + 1);

// `since`: the newest message as the account first came, or null before;
// `hidden`: whose posts it does not see.
function topicView(row, role, { userId }, since, hidden) {
  const from = row.read_id ?? since;
  return {
    id: row.id,
    title: language() === 'en' && row.title_en ? row.title_en : row.title,
    ...writerView(row, role),
    answers: row.answers,
    at: row.last_at,
    ...(row.section === 'ideas' && row.answered_id !== null && { answered: true }),
    ...(row.closed_at !== null && { closed: true }),
    // Something of someone else's came since the account last read it, and is
    // still there.
    ...(from !== null && row.last_id > from && row.last_user !== null && row.last_user !== userId && !hidden(row.last_user) && { fresh: true }),
  };
}

// The statement that keeps what the account has now seen of `list` ("ideas",
// "news" or "votes"): `newest`, the newest message and the newest vote there
// were as it was read (newestAsked).
export const newestAsked = (db) => db.prepare('SELECT (SELECT COALESCE(MAX(id), 0) FROM chat_messages) AS post, (SELECT COALESCE(MAX(id), 0) FROM insight_votes) AS vote');
export const lookedAt = (db, userId, list, newest) =>
  db
    .prepare(`INSERT INTO insight_looks (user_id, since, ideas, news, votes) VALUES (?1, ?2, ?2, ?2, ?3) ON CONFLICT (user_id) DO UPDATE SET ${list} = MAX(${list}, excluded.${list})`)
    .bind(userId, newest.post, list === 'votes' ? newest.vote : 0);

// GET /api/insight/talks?section=ideas|news&before=<next>: a page of the
// topics, the one with the newest answer first, without those of the players
// this one hides. `next`: where the next page starts, or null; `waits`: which of
// the three lists has something new, for the dots of the tabs.
export async function listTopics(context) {
  const url = new URL(context.request.url);
  const section = sectionOf(url.searchParams.get('section') ?? SECTIONS[0]);
  const before = whole(url.searchParams.get('before'));
  const db = context.env.DB;
  const who = await requireInsider(context, (userId) => [topicsAsked(db, userId, section, before), hidesAsked(db, userId), waitsAsked(db, userId, context.now), newestAsked(db)]);
  const [topics, hides, looks, newest] = who.read;
  const [looked] = looks.results;
  const waits = waitsOf(looked);
  if (!before && (!looked || waits[section])) await lookedAt(db, who.userId, section, newest.results[0]).run();
  const hidden = hidesOf(hides);
  const page = topics.results.slice(0, rules.topicsShown);
  return json({
    section,
    topics: page
      .map((row) => ({ row, role: row.login === null ? null : roleOf(who.env, row) }))
      .filter(({ row, role }) => !hidden(row.writer_id, role))
      .map(({ row, role }) => topicView(row, role, who, looked?.since ?? null, hidden)),
    next: topics.results.length > page.length ? page.at(-1).last_id : null,
    waits: { ...waits, [section]: false },
    me: { ...readerView(who), opens: who.writes && (section === 'ideas' || who.author) },
  });
}

function sectionOf(value) {
  if (!SECTIONS.includes(value)) throw new ApiError(404, 'no_section', 'Nie ma takiej zakładki.');
  return value;
}

const POST = `SELECT m.id, m.user_id, m.text, m.created_at, m.edited_at, m.hidden_at, m.deleted_at, ${WRITER}, u.language AS writer_language, ${UNDER_POST} AS pictures,
    CASE WHEN m.hidden_at IS NOT NULL AND m.deleted_at IS NULL THEN EXISTS (SELECT 1 FROM chat_reports r WHERE r.message_id = m.id AND r.closed_at IS NULL) END AS waits`;
const OF_POST = `FROM chat_messages m JOIN users u ON u.id = m.user_id ${OF_WRITER}`;

// A post as the page shows it. One taken down is a line without its words and
// its writer: `gone` "waits" while the reports wait for the moderation's
// decision, else "removed". `english`: the machine's translation of an
// announcement, made as it was published.
function postView(row, { env, userId, author, now }) {
  if (row.hidden_at !== null) return { id: row.id, gone: row.waits === 1 ? 'waits' : 'removed' };
  const role = roleOf(env, row);
  const own = row.user_id === userId;
  const english = language() === 'en' ? (row.english ?? null) : null;
  return {
    id: row.id,
    ...writerView(row, role),
    text: english ?? row.text,
    at: row.created_at,
    // The author's own (insight-pictures.js).
    ...(row.pictures !== '[]' && { pictures: JSON.parse(row.pictures) }),
    ...(row.edited_at !== null && { edited: true }),
    ...(own && { own, ...(mayEdit(row, author, now) && { editable: true }) }),
    // The author's addresses show as links (src/client/links.js).
    ...(role === 'admin' && /https?:\/\//i.test(row.text) && { links: true }),
    // The language it is written in, where the chat translates.
    ...(translationOn(env) && { language: english ? 'en' : guessLanguage(shownText(row.text), row.writer_language) }),
  };
}
const mayEdit = (row, author, now) => author || now - row.created_at < rules.editMinutes * 60000;

// GET /api/insight/topic?id=<id>&before=<the oldest answer shown>: the opening
// post and the newest answers, the oldest of them first, or with `before` the
// ones before that. `earlier`: whether there are more; `seen`: the newest post
// the account had read here before, which this look moves on.
export async function readTopic(context) {
  const url = new URL(context.request.url);
  const id = whole(url.searchParams.get('id'));
  const before = whole(url.searchParams.get('before'));
  const db = context.env.DB;
  const FIRST = '(SELECT first_id FROM insight_topics WHERE id = ?)';
  const who = await requireInsider(context, (userId) => [
    db.prepare('SELECT * FROM insight_topics WHERE id = ? AND hidden_at IS NULL').bind(id),
    db.prepare(`${POST}, (SELECT x.text FROM chat_translations x WHERE x.message_id = m.id AND x.language = 'en') AS english ${OF_POST} WHERE m.id = ${FIRST}`).bind(id),
    db
      .prepare(`${POST} ${OF_POST} WHERE m.channel = ? AND m.id < ? AND m.id != ${FIRST} ORDER BY m.id DESC LIMIT ?`)
      .bind(talkChannel(id), before || Number.MAX_SAFE_INTEGER, id, rules.postsShown + 1),
    hidesAsked(db, userId),
    db.prepare('SELECT post_id FROM insight_reads WHERE user_id = ? AND topic_id = ?').bind(userId, id),
  ]);
  const [topics, openings, answers, hides, reads] = who.read;
  const [topic] = topics.results;
  if (!topic) throw noTopic();
  const seen = reads.results[0]?.post_id ?? null;
  if (!before && topic.last_id > (seen ?? 0)) await topicRead(db, who.userId, id, topic.last_id).run();
  const hidden = hidesOf(hides);
  const [opening] = openings.results;
  const page = answers.results.slice(0, rules.postsShown);
  return json({
    topic: {
      id,
      section: topic.section,
      title: language() === 'en' && topic.title_en ? topic.title_en : topic.title,
      ...(topic.closed_at !== null && { closed: true }),
    },
    // The one who opened it is gone, or hidden by the reader.
    first: !opening
      ? { id: topic.first_id, gone: 'removed' }
      : hidden(opening.user_id, roleOf(who.env, opening))
        ? { id: opening.id, gone: 'hidden' }
        : postView({ ...opening, english: topic.section === 'news' ? opening.english : null }, who),
    posts: postsView(page, hidden, who),
    earlier: answers.results.length > page.length,
    seen,
    me: { ...readerView(who), answers: mayAnswer(topic, who) },
  });
}

// Rows of posts, the newest first, as the page shows them: the oldest first,
// without those of the players the reader hides.
const postsView = (rows, hidden, who) => [...rows].reverse().filter((row) => !hidden(row.user_id, roleOf(who.env, row))).map((row) => postView(row, who));

// Whether the reader may answer in a topic: in an announcement and in a topic
// the author closed only he.
const mayAnswer = (topic, { writes, author }) => writes && (author || (topic.section === 'ideas' && topic.closed_at === null));

const topicRead = (db, userId, id, postId) =>
  db.prepare('INSERT INTO insight_reads (user_id, topic_id, post_id) VALUES (?, ?, ?) ON CONFLICT (user_id, topic_id) DO UPDATE SET post_id = MAX(post_id, excluded.post_id)').bind(userId, id, postId);

// --- What is written ---------------------------------------------------------

// A title in one line and a post with its lines, as the chat keeps words
// (playersText): the rude ones starred, no links but the author's in his posts.
// `topic`: its number, for the moderation; a new one has none yet.
async function titleOf(who, topic, raw) {
  const { min, max } = rules.title;
  const line = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  const { length } = [...line];
  if (length < min || length > max) throw new ApiError(400, 'invalid_title', `Tytuł musi mieć od ${min} do ${max} znaków.`);
  return playersText(who, talkChannel(topic), line, { talk: max });
}
const textOf = (who, topic, raw) => playersText(who, talkChannel(topic), raw, { admin: who.author, talk: who.author ? rules.authorPost : rules.post });

// The pictures the author puts under his post; nobody else puts any.
async function picturesOf({ db, author }, sent = []) {
  if (!Array.isArray(sent) || sent.length > rules.pictures || !sent.every(fromPhone)) throw noPicture();
  if (sent.length > 0 && !author) throw new ApiError(403, 'author_only', 'Obrazki dodaje tylko autor gry.');
  await allHere(db, sent);
  return sent;
}

// The account wrote no post here since ?: how often one may write. The author
// is not held to it.
const NOT_LATELY = `NOT EXISTS (SELECT 1 FROM chat_messages WHERE user_id = ? AND created_at > ? AND ${ofTalkSql('channel')})`;
const tooFast = () => new ApiError(429, 'too_fast', `Za szybko. Kolejny wpis wyślesz po ${rules.everySeconds} sekundach.`);

// POST /api/insight/topics { section, title, text, pictures }: a new topic with its
// opening post, both or neither; an announcement only of the author's, with
// its English at once.
export async function openTopic(context) {
  const body = await readJson(context.request, MAX_BODY);
  const who = await requireInsider(context);
  const { db, userId, character, author, now } = who;
  const section = sectionOf(body.section);
  requireWriter(who);
  if (section === 'news' && !author) throw new ApiError(403, 'author_only', 'Zapowiedzi pisze tylko autor gry.');
  const title = await titleOf(who, 'new', body.title);
  const text = await textOf(who, 'new', body.text);
  const pictures = await picturesOf(who, body.pictures);
  const writer = who.guest ? await guestWrites(db, who) : character.id;
  const [made, sent] = await db.batch([
    db
      .prepare(
        `INSERT INTO insight_topics (section, title, user_id, created_at, last_at)
         SELECT ?, ?, ?, ?, ? WHERE ? OR ((SELECT COUNT(*) FROM insight_topics WHERE user_id = ? AND created_at > ?) < ? AND ${NOT_LATELY})`,
      )
      .bind(section, title, userId, now, now, author ? 1 : 0, userId, now - DAY, rules.topicsPerDay, userId, now - rules.everySeconds * 1000),
    db
      .prepare(
        `INSERT INTO chat_messages (channel, user_id, character_id, guest, name, level, class_id, text, created_at)
         SELECT '${talkChannel('')}' || last_insert_rowid(), ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() = 1`,
      )
      .bind(userId, writer, who.guest, character.name, character.level, character.class_id, text, now),
    db.prepare(`UPDATE insight_topics SET first_id = last_insert_rowid(), last_id = last_insert_rowid() WHERE changes() = 1 AND id = (SELECT ${topicIdSql('channel')} FROM chat_messages WHERE id = last_insert_rowid())`),
    db.prepare('INSERT INTO insight_reads (user_id, topic_id, post_id) SELECT user_id, id, first_id FROM insight_topics WHERE changes() = 1 AND first_id = last_insert_rowid()'),
    putUnder(db, pictures, { post: 'last_insert_rowid()', when: 'changes() = 1' }),
  ]);
  if (made.meta.changes !== 1) {
    const { count } = await db.prepare('SELECT COUNT(*) AS count FROM insight_topics WHERE user_id = ? AND created_at > ?').bind(userId, now - DAY).first();
    throw count < rules.topicsPerDay ? tooFast() : new ApiError(429, 'topics_limit', `W ciągu doby założysz najwyżej ${rules.topicsPerDay} tematów. Następny dodasz później.`);
  }
  const id = made.meta.last_row_id;
  if (section === 'news') await inEnglish(who, { id, postId: sent.meta.last_row_id, title, text });
  return json({ id }, 201);
}

// POST /api/insight/posts { topic, text, pictures, after }: an answer. Comes back with
// the posts after `after`, the last one the page has: this one, and those the
// others wrote meanwhile.
export async function answerTopic(context) {
  const body = await readJson(context.request, MAX_BODY);
  const id = whole(body.topic);
  const db = context.env.DB;
  const asked = db.prepare('SELECT section, closed_at FROM insight_topics WHERE id = ? AND hidden_at IS NULL').bind(id);
  const who = await requireInsider(context, () => [asked]);
  const { userId, character, author, now } = who;
  requireWriter(who);
  const standing = (topic) => {
    if (!topic) throw noTopic();
    if (mayAnswer(topic, who)) return;
    throw topic.section === 'news' ? new ApiError(403, 'author_only', 'Zapowiedzi pisze tylko autor gry.') : new ApiError(409, 'closed', 'Autor zamknął ten temat.');
  };
  standing(who.read[0].results[0]);
  const text = await textOf(who, id, body.text);
  const pictures = await picturesOf(who, body.pictures);
  const channel = talkChannel(id);
  const writer = who.guest ? await guestWrites(db, who) : character.id;
  const [sent, , , , hides, posts] = await db.batch([
    db
      .prepare(
        `INSERT INTO chat_messages (channel, user_id, character_id, guest, name, level, class_id, text, created_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE (? OR ${NOT_LATELY}) AND EXISTS (SELECT 1 FROM insight_topics WHERE id = ? AND hidden_at IS NULL AND (? OR closed_at IS NULL))`,
      )
      .bind(channel, userId, writer, who.guest, character.name, character.level, character.class_id, text, now, author ? 1 : 0, userId, now - rules.everySeconds * 1000, id, author ? 1 : 0),
    db
      .prepare(`UPDATE insight_topics SET answers = answers + 1, last_id = last_insert_rowid(), last_at = ?${author ? ', answered_id = last_insert_rowid()' : ''} WHERE changes() = 1 AND id = ?`)
      .bind(now, id),
    db
      .prepare('INSERT INTO insight_reads (user_id, topic_id, post_id) SELECT ?, id, last_id FROM insight_topics WHERE changes() = 1 AND id = ? ON CONFLICT (user_id, topic_id) DO UPDATE SET post_id = MAX(post_id, excluded.post_id)')
      .bind(userId, id),
    putUnder(db, pictures, { post: 'last_insert_rowid()', when: 'changes() = 1' }),
    hidesAsked(db, userId),
    db.prepare(`${POST} ${OF_POST} WHERE m.channel = ? AND m.id > ? ORDER BY m.id DESC LIMIT ?`).bind(channel, whole(body.after), rules.postsShown),
  ]);
  if (sent.meta.changes !== 1) {
    // Closed or taken down meanwhile, or written too soon after the last one.
    standing((await asked.all()).results[0]);
    throw tooFast();
  }
  return json({ posts: postsView(posts.results, hidesOf(hides), who) }, 201);
}

// The post a request names, still there, with its writer's account and its
// topic.
async function postNamed({ db }, value) {
  const row = await db
    .prepare(
      `SELECT m.id, m.channel, m.user_id, m.name, m.text, m.created_at, m.hidden_at, u.login, u.google_sub, u.chat_moderator, u.language AS writer_language,
         t.id AS topic_id, t.section, t.first_id = m.id AS opening
       FROM chat_messages m JOIN insight_topics t ON t.id = ${topicIdSql('m.channel')} JOIN users u ON u.id = m.user_id
       WHERE m.id = ? AND ${ofTalkSql('m.channel')} AND t.hidden_at IS NULL`,
    )
    .bind(whole(value))
    .first();
  if (!row || row.hidden_at !== null) throw noPost();
  return { ...row, opening: row.opening === 1 };
}

// POST /api/insight/posts/edit { post, text, title, pictures }: one's own post corrected,
// for rules.editMinutes after it was written, the author's at any time; with an
// opening post its topic's title too. It keeps its place and lights nothing
// anew. Not one somebody reported and the moderation has not decided on: it
// reads the words reported.
export async function editPost(context) {
  const body = await readJson(context.request, MAX_BODY);
  const who = await requireInsider(context);
  const { db, userId, author, now } = who;
  requireWriter(who);
  const post = await postNamed(who, body.post);
  if (post.user_id !== userId) throw new ApiError(403, 'not_own', 'Poprawić możesz tylko własny wpis.');
  if (!mayEdit(post, author, now)) throw new ApiError(403, 'too_late', `Wpis można poprawić tylko przez ${rules.editMinutes} minut po wysłaniu.`);
  const title = post.opening ? await titleOf(who, post.topic_id, body.title) : null;
  const text = await textOf(who, post.topic_id, body.text);
  const pictures = body.pictures === undefined ? null : await picturesOf(who, body.pictures);
  const kept = 'EXISTS (SELECT 1 FROM chat_messages WHERE id = ? AND edited_at = ?)';
  const [changed] = await db.batch([
    db
      .prepare('UPDATE chat_messages SET text = ?, edited_at = ? WHERE id = ? AND user_id = ? AND hidden_at IS NULL AND NOT EXISTS (SELECT 1 FROM chat_reports WHERE message_id = ? AND closed_at IS NULL)')
      .bind(text, now, post.id, userId, post.id),
    ...(title === null ? [] : [db.prepare('UPDATE insight_topics SET title = ?, title_en = NULL WHERE changes() = 1 AND first_id = ?').bind(title, post.id)]),
    db.prepare(`DELETE FROM chat_translations WHERE message_id = ? AND ${kept}`).bind(post.id, post.id, now),
    ...(pictures === null ? [] : [db.prepare(`DELETE FROM insight_post_pictures WHERE post_id = ? AND ${kept}`).bind(post.id, post.id, now), putUnder(db, pictures, { post: post.id, when: kept, binds: [post.id, now] })]),
  ]);
  if (changed.meta.changes !== 1) throw new ApiError(409, 'reported', 'Tego wpisu nie można teraz zmienić, bo sprawdza go moderacja.');
  if (post.opening && post.section === 'news') await inEnglish(who, { id: post.topic_id, postId: post.id, title, text });
  return json({ id: post.id, text, ...(title !== null && { title }), ...(pictures !== null && { pictures }), edited: true });
}

// POST /api/insight/posts/delete { post }: one's own post taken down for good,
// as a message of the chat (deleteChat), also by one silenced or whose
// subscription is over: its line stays. An opening post nobody has answered
// takes its topic along (`topic`: gone); with answers under it the topic stays
// with its title.
export async function deletePost(context) {
  const body = await readJson(context.request);
  const who = await requireInsider(context);
  const { db, userId, now } = who;
  const post = await postNamed(who, body.post);
  if (post.user_id !== userId) throw new ApiError(403, 'not_own', 'Usunąć możesz tylko własny wpis.');
  const [, topic] = await db.batch([
    db.prepare('UPDATE chat_messages SET hidden_at = ?, deleted_at = ? WHERE id = ? AND hidden_at IS NULL').bind(now, now, post.id),
    db.prepare('UPDATE insight_topics SET hidden_at = ? WHERE first_id = ? AND answers = 0').bind(now, post.id),
    // The author's word before this one, if it was his newest here.
    db
      .prepare('UPDATE insight_topics SET answered_id = (SELECT MAX(m.id) FROM chat_messages m WHERE m.channel = ? AND m.user_id = ? AND m.hidden_at IS NULL AND m.id != insight_topics.first_id) WHERE id = ? AND answered_id = ?')
      .bind(post.channel, userId, post.topic_id, post.id),
  ]);
  return json({ post: { id: post.id, gone: 'removed' }, topicGone: topic.meta.changes === 1 });
}

// Someone else's post, for a report or to hide its writer: the author's is
// neither reported nor hidden, as the talks are with him.
async function otherPost(context) {
  const body = await readJson(context.request);
  const who = await requireInsider(context);
  const post = await postNamed(who, body.post);
  if (post.user_id === who.userId) throw new ApiError(400, 'own', 'To Twój własny wpis.');
  if (roleOf(who.env, post) === 'admin') throw new ApiError(400, 'author', 'To wpis autora gry.');
  return { who, post };
}

// POST /api/insight/posts/report { post }: a report among the chat's, for the
// same moderators (chat.js, chatReports); enough of them take the post down
// until the decision, and an opening post its topic with it.
export async function reportPost(context) {
  const { who, post } = await otherPost(context);
  await reported(who.db, post.id, who.userId, who.now);
  return json({ text: t('Zgłoszono. Moderacja sprawdzi ten wpis.') });
}

// POST /api/insight/posts/hide { post }: „Ukryj tę osobę”: its writer among
// the ones the account hides in the chat, where it shows them again
// (POST /api/chat/unblock).
export async function hideWriter(context) {
  const { who, post } = await otherPost(context);
  await writerHidden(who.db, post, who.userId, who.now);
  return json({ hidden: post.name });
}

// POST /api/insight/posts/translate { id }: a post in the reader's language, as
// a message of the chat (chat.js, translateChat).
export async function translatePost(context) {
  const { id } = await readJson(context.request);
  const who = await requireInsider(context);
  if (!translationOn(who.env)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  return json(await translated(who, who.userId, await postNamed(who, id)));
}

// POST /api/insight/posts/moderate { messageId, action }: the chat's
// moderation, for a post. An address of its own, as the number is server 0's
// also where the page is on another server, with a chat of its own.
export function moderatePost(context) {
  requireInsight();
  return moderateChat(context);
}

// POST /api/insight/topics/close { topic, closed }: the author closes a topic
// to everyone else's answers, or opens it again.
export async function closeTopic(context) {
  const body = await readJson(context.request);
  const who = await requireInsider(context);
  authorOnly(who);
  const { meta } = await who.db.prepare('UPDATE insight_topics SET closed_at = ? WHERE id = ? AND hidden_at IS NULL').bind(body.closed === false ? null : who.now, whole(body.topic)).run();
  if (meta.changes !== 1) throw noTopic();
  return json({ closed: body.closed !== false });
}

// POST /api/insight/rules: the chat's rules accepted, which hold here too; one
// yes for both, also from a character below the chat's level.
export async function acceptTalkRules(context) {
  const { db, userId, now } = await requireInsider(context);
  await db.prepare('UPDATE users SET chat_rules_at = COALESCE(chat_rules_at, ?) WHERE id = ?').bind(now, userId).run();
  return json({ rulesAccepted: true });
}

// The English of an announcement, by the machine as of the entries of "Co
// nowego?" (news.js), kept as a translation of its message, so that one who
// plays in English reads it so from the start. Without it the page offers to
// translate it, as any post.
async function inEnglish({ db, env, now }, { id, postId, title, text }) {
  if (!englishOn()) return;
  try {
    const [titleEn, textEn] = [await translateText(env, title, 'pl', 'en'), await translateLines(env, text, 'pl', 'en')];
    if (!titleEn || !textEn) return;
    await db.batch([
      db.prepare('UPDATE insight_topics SET title_en = ? WHERE id = ? AND title = ?').bind(titleEn, id, title),
      db.prepare("INSERT OR REPLACE INTO chat_translations (message_id, language, text, created_at) SELECT id, 'en', ?, ? FROM chat_messages WHERE id = ? AND text = ?").bind(textEn, now, postId, text),
    ]);
  } catch (error) {
    console.error('insight english:', error);
  }
}
