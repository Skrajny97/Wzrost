// The FAQ (the author, 22.12.2026: „musisz dać propozycje gdzie można
// wrzucić sekcję FAQ w grze - bo wiele pytań się powtarza. Powinna tam być
// opcja łatwego dodawania z pozycji Panelu Autora kolejnych pytań i
// odpowiedzi”): questions with their answers, by topic, for every player,
// and the author's hand on them in the Panel autora: a new one, a
// correction, another order, hidden or deleted. The topics, the screens a
// button under an answer may lead to and the starting questions are in
// data/faq.json; the questions themselves are in the table `faq`
// (0208_faq.sql). A starting question shows the data's own words, in both
// languages, with the levels of the player's server in them (starters), until
// the author rewrites it. What the author wrote is translated by the machine,
// as the entries of "Co nowego?" are (news.js).
//
// The FAQ is one for the game's servers, on server 0. A page on another server
// asks here by the door (door.js), which says which one it is, and reads the
// same answers with that server's levels.

import faq from '../../data/faq.json' with { type: 'json' };
import { namedLevels, withLevels, withPace, xpToNext } from '../engine/index.js';
import { overlayTexts } from '../engine/overlay.js';
import { isAuthor } from './author.js';
import { OVERLAYS, dataIn as gameIn } from './content.js';
import { brotherhoodsOn, englishOn, guildDenOn, guildMapOn, guildTeamsOn, invasionsOn, serverPace, serversOpen, statsByHandOn } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { language } from './i18n.js';
import { forIos, iosApp } from './platform.js';
import { requireSession } from './sessions.js';
import { translateLines, translateText } from './translate.js';

const { limits } = faq;
// A question with the longest words there may be, each sign as long as JSON
// writes it at most (6 bytes), and room for the rest of the request.
const MAX_BODY = (limits.question + limits.answer) * 6 + 1024;
const dataIn = { pl: faq, en: overlayTexts(faq, OVERLAYS.en.faq) };
const byId = (list) => Object.fromEntries(list.map((one) => [one.id, one]));
// The starting questions by their ids, with the levels their answers name put
// in, those of the server `pace`: once for each and for each language.
const kept = new Map();
function starters(lang, pace = serverPace()) {
  const key = `${lang} ${pace}`;
  if (!kept.has(key)) {
    const { entries, levelOf } = dataIn[lang];
    const game = withPace(gameIn('pl'), pace);
    const of = levelOf[game.balance.progression.freeResetBelowClass === undefined ? 'character' : 'class'];
    const answer = (entry) => (entry.switch === 'servers' ? sideBySide(entry.answer) : entry.answer.replaceAll('{freeResetOf}', of));
    kept.set(key, byId(withLevels(entries, namedLevels(game)).map((entry) => ({ ...entry, answer: answer(entry) }))));
  }
  return kept.get(key);
}
// The server whose levels the one who asks reads.
const paceOf = ({ guest }) => guest?.server ?? serverPace();

// „Czym różnią się serwery?”, whichever of them the player is on:
// {hunts-8h@1} is the level that opens it on server 1, {slower:20} how many
// times the experience to level 20 there is that of server 0, {characters} how
// many an account has on each.
function sideBySide(answer) {
  const [first, second] = ['0', '1'].map((id) => withPace(gameIn('pl'), id));
  const upTo = (level, game) => Array.from({ length: level - 1 }, (_, before) => xpToNext(before + 1, game)).reduce((sum, xp) => sum + xp, 0);
  return answer
    .replace(/\{([\w-]+)@([01])\}/g, (_, unlock, id) => [first, second][id].unlocks.find((one) => one.id === unlock).level)
    .replace(/\{slower:(\d+)\}/g, (_, level) => String(Math.round(upTo(Number(level), second) / upTo(Number(level), first))))
    .replace('{characters}', first.balance.account.characters);
}
const screens = { pl: byId(dataIn.pl.screens), en: byId(dataIn.en.screens) };
const topicIds = faq.topics.map((topic) => topic.id);
// A question whose topic is no more in the data goes among the last ones.
const topicOf = (row) => (topicIds.includes(row.topic) ? row.topic : topicIds.at(-1));

// A starting question about a part of the game with a switch of its own
// (`switch`: "stats", STATS_BY_HAND; "brotherhoods", BROTHERHOODS;
// "guildDen", GUILD_DEN; "guildMap", GUILD_MAP without its teams;
// "guildTeams", those, GUILD_TEAMS; "invasions", INVASIONS;
// "servers", SERVERS; "oak", the oak in the Osada, where BROTHERHOODS is off)
// waits until the switch is on, and so does such a part's screen in the
// Panel autora.
const SWITCHES = { stats: statsByHandOn, brotherhoods: brotherhoodsOn, oak: () => !brotherhoodsOn(), guildDen: guildDenOn, guildMap: () => guildMapOn() && !guildTeamsOn(), guildTeams: guildTeamsOn, invasions: invasionsOn, servers: serversOpen };
const waits = (one) => Boolean(one?.switch) && !SWITCHES[one.switch]();

// The questions that are not deleted, in their order, as the table keeps
// them. A starting question the table does not know yet goes in first, at
// the end of its topic; two readers at once put it in once (`origin`).
async function readRows(db, now) {
  const read = async () => (await db.prepare('SELECT * FROM faq ORDER BY position, id').all()).results;
  let rows = await read();
  const known = new Set(rows.map((row) => row.origin));
  const missing = faq.entries.filter((entry) => !known.has(entry.id) && !waits(entry));
  if (missing.length > 0) {
    await db.batch(
      missing.map((entry) =>
        db
          .prepare('INSERT OR IGNORE INTO faq (origin, topic, position, screen, created_at) SELECT ?1, ?2, COALESCE(MAX(position), 0) + 1, ?3, ?4 FROM faq WHERE topic = ?2')
          .bind(entry.id, entry.topic, entry.screen ?? null, now),
      ),
    );
    rows = await read();
  }
  const starting = starters('pl');
  return rows.filter((row) => row.deleted_at === null && !waits(starting[row.origin]) && (row.question !== null || starting[row.origin]));
}

// The question and the answer in a language: the data's while the author has
// not rewritten a starting one, else the author's, in English once made.
function wordsOf(row, lang, pace) {
  if (row.question === null) {
    const { question, answer } = starters(lang, pace)[row.origin];
    return { question, answer };
  }
  return lang === 'en' && row.question_en ? { question: row.question_en, answer: row.answer_en } : { question: row.question, answer: row.answer };
}

// The translator's calls one listing may spend on questions still without
// their English (one for the question, one for each line of the answer), and
// how long the listings leave the translator alone after it gave nothing.
const TRANSLATIONS_PER_LIST = 8;
const QUIET_MS = 10 * 60000;
let quietUntil = 0;

// Makes and keeps the English of a question the author wrote. One rewritten
// meanwhile keeps none: the UPDATE finds its words changed.
async function makeEnglish(env, row) {
  const question = await translateText(env, row.question, 'pl', 'en');
  const answer = question && (await translateLines(env, row.answer, 'pl', 'en'));
  if (!answer) return false;
  await env.DB.prepare('UPDATE faq SET question_en = ?, answer_en = ? WHERE id = ? AND question = ? AND answer = ?').bind(question, answer, row.id, row.question, row.answer).run();
  Object.assign(row, { question_en: question, answer_en: answer });
  return true;
}

// The English still missing, made for a player's listing as far as its
// calls go.
async function fillEnglish(env, rows, now) {
  let calls = TRANSLATIONS_PER_LIST;
  for (const row of rows) {
    if (row.question === null || row.question_en) continue;
    const cost = 1 + row.answer.split('\n').length;
    if (now < quietUntil || calls < cost) return;
    calls -= cost;
    const made = await makeEnglish(env, row).catch(() => false);
    if (!made) quietUntil = now + QUIET_MS;
  }
}

// GET /api/faq: the topics that have questions and the questions in their
// order, in the player's language, without the hidden ones. `screen`: the
// button under an answer, its label and the address it leads to (null: the
// Ustawienia).
export async function listFaq(context) {
  await requireSession(context);
  const lang = language() === 'en' ? 'en' : 'pl';
  const rows = (await readRows(context.env.DB, context.now)).filter((row) => row.hidden === 0);
  if (lang === 'en') await fillEnglish(context.env, rows, context.now);
  // In the iPhone app an answer comes without its sentences on other shops
  // and phones, and a question of nothing else not at all (platform.js).
  const said = (row) => {
    const words = wordsOf(row, lang, paceOf(context));
    return iosApp() ? { question: forIos(words.question), answer: forIos(words.answer) } : words;
  };
  const entries = rows
    .map((row) => {
      const screen = screens[lang][row.screen];
      return { id: row.id, topic: topicOf(row), ...said(row), ...(screen && { screen: { label: screen.label, hash: screen.hash ?? null } }) };
    })
    .filter((entry) => entry.question && entry.answer);
  return json({ topics: dataIn[lang].topics.filter((topic) => entries.some((entry) => entry.topic === topic.id)), entries });
}

// The author's account only; anyone else finds nothing here.
async function requireAuthor(context) {
  const session = await requireSession(context);
  if (!isAuthor(context.env, session.user)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
}

// What the Panel autora shows: every question that is not deleted, the
// hidden ones too, in Polish; `starter`: still in the data's words;
// `english`: whether a player in English reads it in English.
async function authorView(context) {
  const rows = await readRows(context.env.DB, context.now);
  return json({
    limits,
    topics: faq.topics,
    screens: faq.screens.filter((screen) => !waits(screen)),
    entries: rows.map((row) => ({
      id: row.id,
      topic: topicOf(row),
      ...wordsOf(row, 'pl', paceOf(context)),
      screen: screens.pl[row.screen] ? row.screen : null,
      hidden: row.hidden === 1,
      starter: row.question === null,
      english: row.question === null || Boolean(row.question_en),
    })),
  });
}

// GET /api/author/faq
export async function authorFaq(context) {
  await requireAuthor(context);
  return authorView(context);
}

// The number of the question a request names. Anything else is refused
// here, as D1 cannot bind it.
function entryId(id) {
  if (!Number.isSafeInteger(id) || id < 1) throw new ApiError(400, 'invalid_id', 'Nie ma takiego pytania.');
  return id;
}

async function requireRow(context, id) {
  const row = (await readRows(context.env.DB, context.now)).find((one) => one.id === entryId(id));
  if (!row) throw new ApiError(404, 'not_found', 'Nie ma takiego pytania.');
  return row;
}

// The signs that show nothing, but for a new line.
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]/g;

// A question and an answer as the author typed them: the question on one
// line, the answer with plain line ends, within the data's limits, with a
// topic and a screen (or none) of the data.
function written(body) {
  const question = typeof body.question === 'string' ? body.question.replace(/\s+/g, ' ').replace(CONTROL, '').trim() : '';
  const answer = typeof body.answer === 'string' ? body.answer.replace(/\r\n?/g, '\n').replace(CONTROL, '').trim() : '';
  if (!question || question.length > limits.question) throw new ApiError(400, 'invalid_question', `Pytanie musi mieć od 1 do ${limits.question} znaków.`);
  if (!answer || answer.length > limits.answer) throw new ApiError(400, 'invalid_answer', `Odpowiedź musi mieć od 1 do ${limits.answer} znaków.`);
  if (!topicIds.includes(body.topic)) throw new ApiError(400, 'invalid_topic', 'Wybierz temat pytania.');
  const screen = body.screen ?? null;
  if (screen !== null && (typeof screen !== 'string' || !Object.hasOwn(screens.pl, screen))) throw new ApiError(400, 'invalid_screen', 'Nie ma takiego ekranu.');
  return { question, answer, topic: body.topic, screen };
}

// The English at once, so that players in English read it from the start; a
// failure leaves it to the next listing.
async function englishAtOnce(context, id, question, answer) {
  if (!englishOn()) return;
  await makeEnglish(context.env, { id, question, answer }).catch((error) => console.error('faq english:', error));
}

// POST /api/author/faq { question, answer, topic, screen? }: a new question,
// the last one of its topic.
export async function addFaq(context) {
  await requireAuthor(context);
  const { question, answer, topic, screen } = written(await readJson(context.request, MAX_BODY));
  const db = context.env.DB;
  // The starting ones first, so that they keep their places before it.
  const rows = await readRows(db, context.now);
  if (rows.length >= limits.entries) throw new ApiError(409, 'faq_full', `FAQ mieści ${limits.entries} pytań. Usuń któreś, żeby dodać nowe.`);
  const result = await db
    .prepare('INSERT INTO faq (topic, position, question, answer, screen, created_at) SELECT ?1, COALESCE(MAX(position), 0) + 1, ?2, ?3, ?4, ?5 FROM faq WHERE topic = ?1')
    .bind(topic, question, answer, screen, context.now)
    .run();
  await englishAtOnce(context, result.meta.last_row_id, question, answer);
  return authorView(context);
}

// POST /api/author/faq/edit { id, question, answer, topic, screen? }: a
// question corrected; in another topic it goes to that topic's end. A
// starting one left in its own words stays the data's.
export async function editFaq(context) {
  await requireAuthor(context);
  const body = await readJson(context.request, MAX_BODY);
  const row = await requireRow(context, body.id);
  const { question, answer, topic, screen } = written(body);
  const starter = starters('pl', paceOf(context))[row.origin];
  const own = !(starter && question === starter.question && answer === starter.answer);
  const same = row.question === question && row.answer === answer;
  await context.env.DB.prepare(
    `UPDATE faq SET question = ?1, answer = ?2, question_en = CASE WHEN ?3 THEN question_en END, answer_en = CASE WHEN ?3 THEN answer_en END, screen = ?4, edited_at = ?5, topic = ?6,
       position = CASE WHEN topic = ?6 THEN position ELSE (SELECT COALESCE(MAX(position), 0) + 1 FROM faq WHERE topic = ?6) END
     WHERE id = ?7 AND deleted_at IS NULL`,
  )
    .bind(own ? question : null, own ? answer : null, own && same ? 1 : 0, screen, context.now, topic, row.id)
    .run();
  if (own && !(same && row.question_en)) await englishAtOnce(context, row.id, question, answer);
  return authorView(context);
}

// POST /api/author/faq/move { id, before }: the question goes before
// another of its topic, or to its end (null).
export async function moveFaq(context) {
  await requireAuthor(context);
  const body = await readJson(context.request);
  const row = await requireRow(context, body.id);
  const db = context.env.DB;
  const topic = (await readRows(db, context.now)).filter((one) => topicOf(one) === topicOf(row));
  const others = topic.filter((one) => one.id !== row.id);
  const before = body.before ?? null;
  const at = before === null ? others.length : others.findIndex((one) => one.id === before);
  if (at < 0) throw new ApiError(400, 'invalid_place', 'Pytanie można przesunąć tylko w jego temacie.');
  others.splice(at, 0, row);
  await db.batch(others.map((one, index) => db.prepare('UPDATE faq SET position = ? WHERE id = ?').bind(index + 1, one.id)));
  return authorView(context);
}

// POST /api/author/faq/hide { id, hidden }: hidden from the players, or
// shown again.
export async function hideFaq(context) {
  await requireAuthor(context);
  const body = await readJson(context.request);
  const row = await requireRow(context, body.id);
  await context.env.DB.prepare('UPDATE faq SET hidden = ? WHERE id = ?').bind(body.hidden === true ? 1 : 0, row.id).run();
  return authorView(context);
}

// POST /api/author/faq/delete { id }: the question gone for good; its mark
// keeps a starting one from coming back.
export async function deleteFaq(context) {
  await requireAuthor(context);
  const body = await readJson(context.request);
  const row = await requireRow(context, body.id);
  await context.env.DB.prepare('UPDATE faq SET deleted_at = ? WHERE id = ?').bind(context.now, row.id).run();
  return authorView(context);
}
