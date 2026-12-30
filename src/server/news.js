// "Co nowego?" (the author's answers 594 A + C and 595 A): the entries the
// author publishes in the Panel autora, each from a draft of data/news.json
// (one a version, as the game's changes go out) or written there from
// scratch, and nothing before "Opublikuj". "Nowości" by the title of the Czat
// lists the latest entries at any time, with a dot while one waits that was
// published after the account was made and after the newest one the account
// has seen (`news_seen`); no window opens by itself (the author, 4.11.2026).
// A player in English reads each entry in English (0.2.2): the draft's own
// English when the entry is the draft as written, else the machine's.
//
// A bigger change (`big`; the author's 3169–3172, 22.12.2026, after a
// player's „ankiet[y] […] które pozwalałyby ocenić graczom różne
// aktualizacje”) has a name and a picture, and the players' word on it: a
// thumb up or down, one an account, which it may change or take back
// (news_votes), and comments, a channel of the chat of its own (chat.js,
// newsChannel), both from the Społeczność's level. How many voted either way
// goes out only to one who voted (3171 A). Once, the day after it came, the
// game asks about it (`question`, latestNews). The author reads the votes by
// the players' levels, takes comments down and pins an answer over them.
//
// Every server of the game has these same entries: all of it is on server 0,
// and a page on another server gets there by the door (door.js), with the one
// vote and the marks of what was seen its account has anyway, and with its
// character there for the vote and the comments (insight-guests.js).

import news from '../../data/news.json' with { type: 'json' };
import { questPeriod } from '../engine/index.js';
import { isAuthor } from './author.js';
import { newsChannel, requireChatter } from './chat.js';
import { content, OVERLAYS } from './content.js';
import { englishOn, insightOn, newsCommentsOn } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { language } from './i18n.js';
import { serverOfGuest } from './insight-guests.js';
import { insightDot, waitsAsked } from './insight-news.js';
import { forIos, iosApp, titleForIos } from './platform.js';
import { requireSession } from './sessions.js';
import { translateLines, translateText } from './translate.js';

const { limits, arts, votes: tuning } = news;
// The most a request with a whole entry in it may weigh, its text at its longest.
const ENTRY_BYTES = limits.body * 6 + 2048;
const DAY = 24 * 3600000;
const draftsById = Object.fromEntries(news.drafts.map((draft) => [draft.id, draft]));

// An entry as a player reads it: in English where the player plays in it
// and the entry has its English.
const entryView = (row, lang = 'pl') => ({
  id: row.id,
  title: lang === 'en' && row.title_en ? row.title_en : row.title,
  body: lang === 'en' && row.body_en ? row.body_en : row.body,
  publishedAt: row.published_at,
  ...(row.edited_at !== null && row.edited_at !== undefined && { editedAt: row.edited_at }),
  ...(row.big === 1 && { name: worded(row, 'name', lang), art: row.art }),
});
// An entry as the reader's page may show it: in the iPhone app without the
// points on other shops and phones, and null when it says nothing else
// (platform.js). Every way a player reads an entry goes through here.
function shownHere(entry) {
  if (!iosApp()) return entry;
  const [title, body] = [titleForIos(entry.title), forIos(entry.body, { whole: true })];
  if (!title || !body) return null;
  return { ...entry, title, body, ...(entry.name && { name: forIos(entry.name) ?? title }) };
}
// A bigger change's name, question or answer in the reader's language.
const worded = (row, field, lang) => (lang === 'en' && row[`${field}_en`]) || (row[field] ?? null);

// The players' word on the entries listed, for one of them: its own vote
// and, once it voted, how many went either way.
const WAYS = { up: 1, down: -1, none: 0 };
const wayOf = (vote) => (vote === 1 ? 'up' : vote === -1 ? 'down' : null);
const wordOf = (row) => {
  const mine = wayOf(row?.mine ?? 0);
  return { mine, ...(mine && { up: row.up, down: row.down }) };
};
const VOTES = `SELECT v.news_id AS id, SUM(v.vote = 1) AS up, SUM(v.vote = -1) AS down, MAX(CASE WHEN v.user_id = ? THEN v.vote END) AS mine FROM news_votes v`;

// The translator's calls one listing may spend on entries still without
// their English (an entry costs one for its title and one a line).
const TRANSLATIONS_PER_LIST = 8;

// "Wersja 0.1.39: Warownia": the version said by rule, the rest by the
// translator.
const VERSION_TITLE = /^Wersja (\d+(?:\.\d+)+)(?::\s*(.+))?$/;

// An entry's English, or null when it cannot be made now: the draft's own
// when the entry is its draft as written, else the translator's, line by
// line so that the list's "- " stays. `budget.calls` is what the
// translator may still be asked.
async function englishOf(env, row, budget) {
  const draft = row.draft ? draftsById[row.draft] : null;
  const own = draft ? OVERLAYS.en.news?.drafts?.[draft.id] : null;
  if (own?.title && own?.body && draft.title === row.title && draft.body === row.body) return { title: own.title, body: own.body };
  const lines = row.body.split('\n');
  if (budget.calls < 1 + lines.length) return null;
  budget.calls -= 1 + lines.length;
  const translate = (text) => translateText(env, text, 'pl', 'en');
  const version = row.title.match(VERSION_TITLE);
  const named = version ? (version[2] ? await translate(version[2]) : '') : await translate(row.title);
  if (named === null) return null;
  const title = version ? `Version ${version[1]}${named ? `: ${named}` : ''}` : named;
  const body = await translateLines(env, row.body, 'pl', 'en');
  return body === null ? null : { title, body };
}

// The English of a bigger change's name, question or answer: the draft's own
// for its name and question as written, else the translator's; null when it
// cannot be made now.
const BIG_TEXTS = ['name', 'question', 'answer'];
async function englishOfText(env, row, field, budget) {
  const text = row[field];
  const own = OVERLAYS.en.news?.drafts?.[row.draft]?.big?.[field];
  if (own && draftsById[row.draft]?.big?.[field] === text) return own;
  const calls = text.split('\n').length;
  if (budget.calls < calls) return null;
  budget.calls -= calls;
  return translateLines(env, text, 'pl', 'en');
}

// After the translator failed, players' listings leave it alone for a while
// (the page asks for the list every ten minutes); the author's "Opublikuj"
// and corrections always try.
const QUIET_MS = 10 * 60000;
let quietUntil = 0;

// Makes and keeps the English of the entries that have none yet, as far as
// `budget` lets the translator go. An entry corrected meanwhile keeps none
// (the UPDATE finds its text changed) and gets it from its correction.
async function fillEnglish(env, rows, budget, now) {
  if (!englishOn()) return;
  const made = async (make) => {
    if (Number.isFinite(budget.calls) && now < quietUntil) budget.calls = 0;
    const before = budget.calls;
    let english = null;
    try {
      english = await make();
    } catch (error) {
      console.error('news english:', error);
    }
    // The translator was asked and gave nothing.
    if (!english && budget.calls < before) quietUntil = now + QUIET_MS;
    return english;
  };
  for (const row of rows) {
    if (!row.title_en) {
      const english = await made(() => englishOf(env, row, budget));
      if (english) {
        row.title_en = english.title;
        row.body_en = english.body;
        await env.DB.prepare('UPDATE news SET title_en = ?, body_en = ? WHERE id = ? AND title = ? AND body = ?').bind(english.title, english.body, row.id, row.title, row.body).run();
      }
    }
    for (const field of row.big === 1 ? BIG_TEXTS : []) {
      if (!row[field] || row[`${field}_en`]) continue;
      const english = await made(() => englishOfText(env, row, field, budget));
      if (!english) continue;
      row[`${field}_en`] = english;
      await env.DB.prepare(`UPDATE news SET ${field}_en = ? WHERE id = ? AND ${field} = ?`).bind(english, row.id, row[field]).run();
    }
  }
}

// How many comments each of the entries has, by its id.
async function commentsOf(db, ids) {
  if (!newsCommentsOn() || ids.length === 0) return new Map();
  const { results } = await db
    .prepare(`SELECT channel, COUNT(*) AS count FROM chat_messages WHERE channel IN (${ids.map(() => '?').join(', ')}) AND hidden_at IS NULL GROUP BY channel`)
    .bind(...ids.map(newsChannel))
    .all();
  const counts = new Map(results.map((row) => [row.channel, row.count]));
  return new Map(ids.map((id) => [id, counts.get(newsChannel(id)) ?? 0]));
}

// GET /api/news: the latest entries, newest first, and the latest bigger
// changes (`big`), which stay longer, in the player's language, each bigger
// one with the account's vote, the number of its comments and, after the
// vote, how many voted either way; with what the account has seen and since
// when it plays, so the page knows which are new to it.
export async function listNews(context) {
  const session = await requireSession(context);
  const db = context.env.DB;
  const [{ results: latest }, { results: bigger }] = await db.batch([
    db.prepare('SELECT * FROM news ORDER BY id DESC LIMIT ?').bind(limits.shown),
    db.prepare('SELECT * FROM news WHERE big = 1 ORDER BY id DESC LIMIT ?').bind(limits.big),
  ]);
  const lang = language();
  const listed = new Map([...bigger, ...latest].map((row) => [row.id, row]));
  const rows = [...listed.values()].sort((a, b) => b.id - a.id);
  if (lang === 'en') await fillEnglish(context.env, rows, { calls: TRANSLATIONS_PER_LIST }, context.now);
  const rated = rows.filter((row) => row.big === 1).map((row) => row.id);
  const { results: words } = rated.length
    ? await db
        .prepare(`${VOTES} WHERE v.news_id IN (${rated.map(() => '?').join(', ')}) GROUP BY v.news_id`)
        .bind(session.userId, ...rated)
        .all()
    : { results: [] };
  const wordsById = new Map(words.map((row) => [row.id, row]));
  const comments = await commentsOf(db, rated);
  const view = (row) => shownHere({ ...entryView(row, lang), ...(row.big === 1 && { ...wordOf(wordsById.get(row.id)), ...(newsCommentsOn() && { comments: comments.get(row.id) }) }) });
  return json({
    entries: latest.map(view).filter(Boolean),
    big: bigger.map((row) => view(listed.get(row.id))).filter(Boolean),
    seen: session.newsSeen ?? 0,
    since: session.user.createdAt,
  });
}

// GET /api/news/entry?id=: one entry, a bigger change with the account's
// vote (and, after it, how many voted either way) and the author's answer.
// `talk`: whether it takes comments, which the chat gives (chat.js, the
// channel newsChannel).
export async function newsEntry(context) {
  const session = await requireSession(context);
  const asked = new URL(context.request.url).searchParams.get('id') ?? '';
  const id = entryId({ id: /^\d{1,9}$/.test(asked) ? Number(asked) : 0 });
  const db = context.env.DB;
  const [{ results }, { results: words }] = await db.batch([
    db.prepare('SELECT * FROM news WHERE id = ?').bind(id),
    db.prepare(`${VOTES} WHERE v.news_id = ? GROUP BY v.news_id`).bind(session.userId, id),
  ]);
  const [row] = results;
  if (!row) throw new ApiError(404, 'no_entry', 'Tego wpisu już nie ma.');
  const lang = language();
  if (lang === 'en') await fillEnglish(context.env, [row], { calls: TRANSLATIONS_PER_LIST }, context.now);
  const entry = shownHere(entryView(row, lang));
  if (!entry) throw new ApiError(404, 'no_entry', 'Tego wpisu już nie ma.');
  const answered = row.big === 1 ? worded(row, 'answer', lang) : null;
  const answer = answered && iosApp() ? forIos(answered) : answered;
  return json({
    entry: {
      ...entry,
      ...(row.big === 1 && { ...wordOf(words[0]), talk: newsCommentsOn() }),
      ...(answer && { answer, answeredAt: row.answered_at }),
    },
  });
}

// GET /api/news/latest: for the page's asking every ten minutes: the newest
// entry (its id and when it came), what the account has seen and since when
// it plays, and the question to ask in the game now (`ask`), or null: of a
// bigger change that came before today (Polish time) and at most
// tuning.askDays ago, after the account was made, not asked yet and not
// rated, the oldest first, one a day. With it what waits in „Autorski Wgląd”
// (`insight`, insight-news.js), for the dot of the Sklep Systemu, or null; on
// another server the subscription may be of that one.
export async function latestNews(context) {
  const session = await requireSession(context);
  const db = context.env.DB;
  const today = questPeriod('daily', context.now, content()).startsAt;
  const [{ results: newest }, { results: asked }, talks] = await db.batch([
    db.prepare('SELECT id, published_at FROM news ORDER BY id DESC LIMIT 1'),
    db
      .prepare(
        `SELECT n.* FROM news n JOIN users u ON u.id = ?
         WHERE n.big = 1 AND n.question IS NOT NULL AND n.id > u.news_asked AND n.published_at > u.created_at AND n.published_at < ? AND n.published_at >= ?
           AND (u.news_asked_at IS NULL OR u.news_asked_at < ?) AND NOT EXISTS (SELECT 1 FROM news_votes v WHERE v.news_id = n.id AND v.user_id = u.id)
         ORDER BY n.id LIMIT 1`,
      )
      .bind(session.userId, today, today - tuning.askDays * DAY, today),
    ...(insightOn() && !iosApp() ? [waitsAsked(db, session.userId, context.now)] : []),
  ]);
  const [entry] = asked;
  const question = entry ? worded(entry, 'question', language()) : null;
  const ask = question && shownHere(entryView(entry, language())) && (iosApp() ? forIos(question, { whole: true }) : question);
  // In the iPhone app the newest it shows, or its light would never go out.
  if (iosApp()) {
    const { results } = await db.prepare('SELECT * FROM news ORDER BY id DESC LIMIT ?').bind(limits.shown).all();
    newest.splice(0, newest.length, ...results.filter((row) => shownHere(entryView(row, language()))).slice(0, 1));
  }
  return json({
    newest: newest[0] ? { id: newest[0].id, publishedAt: newest[0].published_at } : null,
    seen: session.newsSeen ?? 0,
    since: session.user.createdAt,
    ask: ask ? { id: entry.id, question: ask, talk: newsCommentsOn() } : null,
    ...(talks && { insight: insightDot(talks.results[0], isAuthor(context.env, session.user), context.guest?.insight) }),
  });
}

// POST /api/news/asked { id }: the game has asked about this entry, so it
// never asks again, whatever the player did with the question.
export async function askedNews(context) {
  const session = await requireSession(context);
  const id = entryId(await readJson(context.request));
  await context.env.DB.prepare('UPDATE users SET news_asked = ?, news_asked_at = ? WHERE id = ? AND news_asked < ? AND EXISTS (SELECT 1 FROM news WHERE id = ?)')
    .bind(id, context.now, session.userId, id, id)
    .run();
  return json({ ok: true });
}

// POST /api/news/vote { id, vote: 'up' | 'down' | 'none' }: the account's
// one vote on a bigger change, given, changed or taken back, from the
// Społeczność's level. The level kept with it is the character's now. The
// same vote again changes nothing; a different one waits tuning.everySeconds
// after the last, so nobody can flood the table with changes. Answers with
// the vote as it stands and, while there is one, how many went either way.
export async function voteNews(context) {
  const { session, character, db } = await requireChatter(context);
  const body = await readJson(context.request);
  const id = entryId(body);
  if (!Object.hasOwn(WAYS, body.vote)) throw new ApiError(400, 'invalid_vote', 'Nieprawidłowy głos.');
  const vote = WAYS[body.vote];
  const [, { results: there }, { results: words }] = await db.batch([
    db
      .prepare(
        `INSERT INTO news_votes (news_id, user_id, vote, level, voted_at)
         SELECT id, ?, ?, ?, ? FROM news WHERE id = ? AND big = 1
         ON CONFLICT (news_id, user_id) DO UPDATE SET vote = excluded.vote, level = excluded.level, voted_at = excluded.voted_at
           WHERE news_votes.vote != excluded.vote AND news_votes.voted_at <= excluded.voted_at - ?`,
      )
      .bind(session.userId, vote, character.level, context.now, id, tuning.everySeconds * 1000),
    db.prepare('SELECT 1 FROM news WHERE id = ? AND big = 1').bind(id),
    db.prepare(`${VOTES} WHERE v.news_id = ? GROUP BY v.news_id`).bind(session.userId, id),
  ]);
  if (there.length === 0) throw new ApiError(404, 'no_entry', 'Tego wpisu nie można już ocenić.');
  if ((words[0]?.mine ?? 0) !== vote) throw new ApiError(429, 'too_fast', 'Za szybko. Zmień głos za chwilę.');
  return json(wordOf(words[0]));
}

// The entry a request names by its number. Anything else is refused here,
// as D1 cannot bind it and the request would end in an error 500 (the
// code review: an edit or a deletion without a number).
function entryId(body) {
  if (!Number.isSafeInteger(body.id) || body.id < 1) throw new ApiError(400, 'invalid_id', 'Nie ma takiego wpisu.');
  return body.id;
}

// POST /api/news/seen { id }: the window was seen up to this entry.
export async function seeNews(context) {
  const session = await requireSession(context);
  const body = await readJson(context.request);
  const id = entryId(body);
  const db = context.env.DB;
  await db.prepare('UPDATE users SET news_seen = ? WHERE id = ? AND news_seen < ? AND EXISTS (SELECT 1 FROM news WHERE id = ?)').bind(id, session.userId, id, id).run();
  return json({ ok: true });
}

// The author's account only; anyone else finds nothing here.
async function requireAuthor(context) {
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  return session;
}

// A title and a text as the author typed them: trimmed, with Windows line
// ends made plain, within the data's limits.
function written(body) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const text = typeof body.body === 'string' ? body.body.replace(/\r\n?/g, '\n').trim() : '';
  if (!title || title.length > limits.title) throw new ApiError(400, 'invalid_title', `Tytuł musi mieć od 1 do ${limits.title} znaków.`);
  if (!text || text.length > limits.body) throw new ApiError(400, 'invalid_body', `Treść musi mieć od 1 do ${limits.body} znaków.`);
  return { title, text };
}

// What makes an entry a bigger change, as the author sent it: its name, a
// picture of `arts` and the question the game asks, or none ('' or null);
// null for a small change.
const line = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');
function bigger(big) {
  if (big === null || big === undefined || big === false) return null;
  const name = line(big.name);
  const question = line(big.question);
  if (!name || name.length > limits.name) throw new ApiError(400, 'invalid_name', `Nazwa zmiany musi mieć od 1 do ${limits.name} znaków.`);
  if (question.length > limits.question) throw new ApiError(400, 'invalid_question', `Pytanie może mieć najwyżej ${limits.question} znaków.`);
  if (!arts.includes(big.art)) throw new ApiError(400, 'invalid_art', 'Wybierz obrazek zmiany.');
  return { name, art: big.art, question: question || null };
}

// The level groups of the author's view, by the level kept with each vote:
// up to tuning.groups[0], up to tuning.groups[1], and above.
const GROUP = tuning.groups.reduceRight((rest, most, index) => `CASE WHEN level <= ${most} THEN ${index} ELSE ${rest} END`, String(tuning.groups.length));

// What the Panel autora shows: the drafts neither published nor deleted, as
// the data has them, and every published entry, newest first: a bigger
// change with its fields, its votes by the players' levels ([up, down] of
// each group), the number of its comments and of those reported; one whose
// draft the data calls a bigger change and the author has not marked yet
// with that offer (`offer`).
async function authorView(db) {
  const [{ results }, { results: dismissed }, { results: votes }, { results: reported }] = await db.batch([
    db.prepare('SELECT * FROM news ORDER BY id DESC'),
    db.prepare('SELECT draft FROM news_dismissed'),
    db.prepare(`SELECT news_id, ${GROUP} AS level_group, SUM(vote = 1) AS up, SUM(vote = -1) AS down FROM news_votes WHERE vote != 0 GROUP BY news_id, level_group`),
    db.prepare("SELECT m.channel, COUNT(DISTINCT m.id) AS count FROM chat_reports r JOIN chat_messages m ON m.id = r.message_id WHERE r.closed_at IS NULL AND m.channel LIKE 'news:%' GROUP BY m.channel"),
  ]);
  const hidden = new Set([...results.map((row) => row.draft).filter(Boolean), ...dismissed.map((row) => row.draft)]);
  const big = results.filter((row) => row.big === 1).map((row) => row.id);
  // D1 takes at most 100 values a statement: the counts of the newest ones.
  const comments = await commentsOf(db, big.slice(0, 90));
  const groupsOf = (id) => {
    const groups = Array.from({ length: tuning.groups.length + 1 }, () => [0, 0]);
    for (const row of votes) if (row.news_id === id) groups[row.level_group] = [row.up, row.down];
    return groups;
  };
  const reports = new Map(reported.map((row) => [row.channel, row.count]));
  return {
    limits: { title: limits.title, body: limits.body, name: limits.name, question: limits.question, answer: limits.answer },
    arts,
    groups: tuning.groups,
    talk: newsCommentsOn(),
    drafts: news.drafts.filter((draft) => !hidden.has(draft.id)),
    entries: results.map((row) => ({
      ...entryView(row),
      draft: row.draft ?? null,
      english: Boolean(row.title_en),
      big: row.big === 1 ? { name: row.name, art: row.art, question: row.question ?? '', votes: groupsOf(row.id), comments: comments.get(row.id) ?? 0, reported: reports.get(newsChannel(row.id)) ?? 0, answer: row.answer ?? '' } : null,
      ...(row.big !== 1 && draftsById[row.draft]?.big && { offer: draftsById[row.draft].big }),
    })),
  };
}

// GET /api/author/news
export async function authorNews(context) {
  await requireAuthor(context);
  return json(await authorView(context.env.DB));
}

// POST /api/author/news { draft?, title, body, big? }: "Opublikuj", a draft
// (once) with the author's corrections, or a new entry; `big` makes it a
// bigger change ({ name, art, question }).
export async function publishNews(context) {
  await requireAuthor(context);
  const body = await readJson(context.request, ENTRY_BYTES);
  const draft = body.draft ?? null;
  if (draft !== null && !Object.hasOwn(draftsById, draft)) throw new ApiError(400, 'invalid_draft', 'Nie ma takiego szkicu.');
  const { title, text } = written(body);
  const big = bigger(body.big);
  const db = context.env.DB;
  const result = await db
    .prepare('INSERT INTO news (draft, title, body, published_at, big, name, art, question) SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM news WHERE draft IS NOT NULL AND draft = ?)')
    .bind(draft, title, text, context.now, big ? 1 : 0, big?.name ?? null, big?.art ?? null, big?.question ?? null, draft)
    .run();
  if (result.meta.changes !== 1) throw new ApiError(409, 'published', 'Ten szkic jest już opublikowany.');
  // Its English at once, so that players in English read it from the start.
  await fillEnglish(context.env, [{ id: result.meta.last_row_id, draft, title, body: text, big: big ? 1 : 0, ...big }], { calls: Infinity }, context.now);
  return json(await authorView(db), 201);
}

// POST /api/author/news/dismiss { draft }: "Usuń" by a draft (the author,
// 6.11.2026). It leaves the drafts for good; a draft is in the game's data,
// so the deletion is kept apart (news_dismissed). An entry already published
// from it stays, and deleting that entry no longer brings the draft back.
export async function dismissDraft(context) {
  await requireAuthor(context);
  const body = await readJson(context.request);
  if (!Object.hasOwn(draftsById, body.draft)) throw new ApiError(400, 'invalid_draft', 'Nie ma takiego szkicu.');
  const db = context.env.DB;
  await db.prepare('INSERT OR IGNORE INTO news_dismissed (draft, dismissed_at) VALUES (?, ?)').bind(body.draft, context.now).run();
  return json(await authorView(db));
}

// POST /api/author/news/edit { id, title, body, big? }: a published entry
// corrected. Players who saw it do not get it again. `big` makes it a bigger
// change, or, as null, a small one again: its votes and comments wait for it
// to be a bigger one once more. Without `big` that stays as it is.
export async function editNews(context) {
  await requireAuthor(context);
  const body = await readJson(context.request, ENTRY_BYTES);
  const id = entryId(body);
  const { title, text } = written(body);
  const db = context.env.DB;
  const marks = body.big === undefined ? [] : [marked(db, id, bigger(body.big))];
  const answers = await db.batch([
    ...marks,
    db.prepare('UPDATE news SET title = ?, body = ?, edited_at = ?, title_en = NULL, body_en = NULL WHERE id = ? RETURNING *').bind(title, text, context.now, id),
  ]);
  const rows = answers.at(-1).results;
  if (rows.length !== 1) throw new ApiError(404, 'not_found', 'Nie ma takiego wpisu.');
  // The correction in English too.
  await fillEnglish(context.env, rows, { calls: Infinity }, context.now);
  return json(await authorView(db));
}

// The entry made a bigger change with `big` (bigger), or a small one (null).
// The English of what did not change stays.
const marked = (db, id, big) =>
  big
    ? db
        .prepare(
          `UPDATE news SET big = 1, name_en = CASE WHEN name = ?2 THEN name_en END, question_en = CASE WHEN question = ?4 THEN question_en END, name = ?2, art = ?3, question = ?4
           WHERE id = ?1`,
        )
        .bind(id, big.name, big.art, big.question)
    : db.prepare('UPDATE news SET big = 0 WHERE id = ?').bind(id);

// POST /api/author/news/big { id, big }: "Oznacz jako większą zmianę" by a
// published entry, its text left alone: with what the data offers for its
// draft, in one tap, or with what the author wrote; null makes it small.
export async function markNews(context) {
  await requireAuthor(context);
  const body = await readJson(context.request);
  const id = entryId(body);
  const db = context.env.DB;
  const row = await db.prepare('SELECT draft FROM news WHERE id = ?').bind(id).first();
  if (!row) throw new ApiError(404, 'not_found', 'Nie ma takiego wpisu.');
  await marked(db, id, bigger(body.big === undefined ? draftsById[row.draft]?.big : body.big)).run();
  const { results } = await db.prepare('SELECT * FROM news WHERE id = ?').bind(id).all();
  await fillEnglish(context.env, results, { calls: Infinity }, context.now);
  return json(await authorView(db));
}

// POST /api/author/news/answer { id, text }: the author's answer pinned over
// the comments of a bigger change, in place of the one before; an empty text
// takes it off.
export async function answerNews(context) {
  await requireAuthor(context);
  const body = await readJson(context.request, limits.answer * 6 + 1024);
  const id = entryId(body);
  const text = typeof body.text === 'string' ? body.text.replace(/\r\n?/g, '\n').trim() : '';
  if (text.length > limits.answer) throw new ApiError(400, 'invalid_answer', `Odpowiedź może mieć najwyżej ${limits.answer} znaków.`);
  const db = context.env.DB;
  const { results } = await db
    .prepare('UPDATE news SET answer = ?, answer_en = NULL, answered_at = ? WHERE id = ? AND big = 1 RETURNING *')
    .bind(text || null, text ? context.now : null, id)
    .all();
  if (results.length !== 1) throw new ApiError(404, 'not_found', 'Nie ma takiego wpisu.');
  await fillEnglish(context.env, results, { calls: Infinity }, context.now);
  return json(await authorView(db));
}

// GET /api/author/news/comments?id=: the comments under a bigger change,
// newest first, each with its writer's vote (null without one) and its
// reports not decided yet; those taken down only while they wait for the
// decision; one written on another server says on which (`server`). The
// decisions are the chat's (moderateChat).
export async function newsComments(context) {
  await requireAuthor(context);
  const asked = new URL(context.request.url).searchParams.get('id') ?? '';
  const id = entryId({ id: /^\d{1,9}$/.test(asked) ? Number(asked) : 0 });
  const { results } = await context.env.DB.prepare(
    `SELECT m.id, m.guest, m.name, COALESCE(c.level, m.level) AS level, m.class_id, m.text, m.created_at, m.hidden_at, v.vote,
       (SELECT COUNT(*) FROM chat_reports r WHERE r.message_id = m.id AND r.closed_at IS NULL) AS reports
     FROM chat_messages m LEFT JOIN characters c ON c.id = m.character_id AND m.guest IS NULL LEFT JOIN news_votes v ON v.news_id = ? AND v.user_id = m.user_id
     WHERE m.channel = ? AND m.deleted_at IS NULL AND (m.hidden_at IS NULL OR EXISTS (SELECT 1 FROM chat_reports r WHERE r.message_id = m.id AND r.closed_at IS NULL))
     ORDER BY m.id DESC LIMIT ?`,
  )
    .bind(id, newsChannel(id), content().chat.rules.keep)
    .all();
  return json({
    comments: results.map((row) => ({
      id: row.id,
      name: row.name,
      ...(row.guest && { server: serverOfGuest(row.guest) }),
      level: row.level,
      classId: row.class_id,
      text: row.text,
      createdAt: row.created_at,
      vote: wayOf(row.vote ?? 0),
      reports: row.reports,
      hidden: row.hidden_at !== null,
    })),
  });
}

// POST /api/author/news/delete { id }: an entry taken down, with its votes
// and its comments (their reports, tags and translations too); a draft it
// came from waits in the drafts again, unless the author deleted that draft.
export async function deleteNews(context) {
  await requireAuthor(context);
  const body = await readJson(context.request);
  const id = entryId(body);
  const db = context.env.DB;
  const channel = newsChannel(id);
  const written = 'SELECT id FROM chat_messages WHERE channel = ?';
  const answers = await db.batch([
    ...['chat_reports', 'chat_mentions', 'chat_translations'].map((table) => db.prepare(`DELETE FROM ${table} WHERE message_id IN (${written})`).bind(channel)),
    db.prepare('DELETE FROM chat_messages WHERE channel = ?').bind(channel),
    db.prepare('DELETE FROM news_votes WHERE news_id = ?').bind(id),
    db.prepare('DELETE FROM news WHERE id = ?').bind(id),
  ]);
  if (answers.at(-1).meta.changes !== 1) throw new ApiError(404, 'not_found', 'Nie ma takiego wpisu.');
  return json(await authorView(db));
}
