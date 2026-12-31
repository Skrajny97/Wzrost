// The votes of „Autorski Wgląd” (insight.js; DECISIONS.md, „Autorski Wgląd”;
// the author, 26.12.2026: „branie udziału w głosowaniach przed wdrożeniem
// danych modułów”): before a new module the author asks those who have the
// subscription which way it should go. He makes a vote from the game: a title, a
// few words, a picture over it, two to five choices, each with a name, a
// few sentences and up to two of the game's pictures, or none, and its last day.
// The picture over it, and a few by each choice, may be his own, from his phone
// (insight-pictures.js).
//
// One vote an account, while its subscription works, which it may change until
// the end. How the others voted goes out only to one who voted, to the author,
// and to everyone who reads the talks once it is over. What the author wrote is
// put in English by the machine as he publishes it, as the entries of "Co
// nowego?" are (news.js). The numbers and the pictures to choose from are in
// data/insight-talks.json.

import data from '../../data/insight-talks.json' with { type: 'json' };
import { englishOn } from './features.js';
import { warsawDayEnd } from './gift-codes.js';
import { ApiError, json, readJson } from './http.js';
import { language } from './i18n.js';
import { waitsAsked, waitsOf } from './insight-news.js';
import { allHere, fromPhone, noPicture } from './insight-pictures.js';
import { authorOnly, lookedAt, newestAsked, readerView, requireActive, requireInsider, whole } from './insight-talks.js';
import { translateLines, translateText } from './translate.js';

const { votes: rules } = data;
const DAY = 24 * 3600000;
// The longest vote there may be, as JSON writes it at most.
const MAX_BODY = (rules.title.max + rules.words + rules.choices.max * (rules.name + rules.sentence)) * 6 + 2048;

const noVote = () => new ApiError(404, 'no_vote', 'Tego głosowania już nie ma.');
const ended = () => new ApiError(409, 'ended', 'To głosowanie już się skończyło.');

// Each choice's part of the votes in whole percents that make a hundred
// together: the ones cut short the most get what is left.
export function sharesOf(counts) {
  const all = counts.reduce((sum, count) => sum + count, 0);
  if (all === 0) return counts.map(() => 0);
  const exact = counts.map((count) => (100 * count) / all);
  const shares = exact.map(Math.floor);
  const left = 100 - shares.reduce((sum, share) => sum + share, 0);
  const cut = exact.map((share, index) => ({ index, rest: share - shares[index] })).sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of cut.slice(0, left)) shares[index] += 1;
  return shares;
}

// The author's words in the reader's language.
function wordsOf(row) {
  const choices = JSON.parse(row.choices);
  const english = language() === 'en' && row.english ? JSON.parse(row.english) : null;
  return {
    title: english?.title ?? row.title,
    words: english?.words ?? row.words,
    choices: choices.map((choice, index) => ({ name: english?.choices[index]?.name ?? choice.name, text: english?.choices[index]?.text ?? choice.text, art: choice.art })),
  };
}

// GET /api/insight/votes: the latest votes, the open ones first, the newest of
// each first: until when each goes on and which choice is the account's own. It
// is the account's look at them (insight-news.js). `make`, for the author:
// what a new one may have.
export async function listVotes(context) {
  const { DB } = context.env;
  const { now } = context;
  const who = await requireInsider(context, (userId) => [
    DB.prepare(
      `SELECT v.*, b.choice AS mine FROM insight_votes v LEFT JOIN insight_ballots b ON b.vote_id = v.id AND b.user_id = ?
       ORDER BY v.ends_at > ? DESC, v.id DESC LIMIT ?`,
    ).bind(userId, now, rules.shown),
    waitsAsked(DB, userId, now),
    newestAsked(DB),
  ]);
  const [votes, looks, newest] = who.read;
  const waits = waitsOf(looks.results[0]);
  if (!looks.results[0] || waits.votes) await lookedAt(DB, who.userId, 'votes', newest.results[0]).run();
  return json({
    votes: votes.results.map((row) => ({ id: row.id, title: wordsOf(row).title, scene: row.scene, endsAt: row.ends_at, open: row.ends_at > now, mine: row.mine })),
    waits: { ...waits, votes: false },
    me: readerView(who),
    ...(who.author && { make: rules }),
  });
}

const voteAsked = (db, id) => db.prepare('SELECT * FROM insight_votes WHERE id = ?').bind(id);
const ballotsAsked = (db, id) => db.prepare('SELECT choice, COUNT(*) AS count FROM insight_ballots WHERE vote_id = ? GROUP BY choice').bind(id);
const mineAsked = (db, id, userId) => db.prepare('SELECT choice FROM insight_ballots WHERE vote_id = ? AND user_id = ?').bind(id, userId);

// One vote for the reader. The shares and how many voted only once it has voted
// itself, once the vote is over, and to the author, who has besides it what he
// wrote, to correct it (`edit`), with whether somebody has voted.
function voteView([votes, ballots, own], who) {
  const [row] = votes.results;
  if (!row) throw noVote();
  const mine = own.results[0]?.choice ?? null;
  const open = row.ends_at > who.now;
  const { choices, ...words } = wordsOf(row);
  const counts = choices.map((_, index) => ballots.results.find((one) => one.choice === index)?.count ?? 0);
  const cast = counts.reduce((sum, count) => sum + count, 0);
  const shares = mine !== null || !open || who.author ? sharesOf(counts) : null;
  return {
    vote: {
      id: row.id,
      ...words,
      scene: row.scene,
      endsAt: row.ends_at,
      open,
      mine,
      choices: choices.map((choice, index) => ({ ...choice, ...(shares && { share: shares[index] }) })),
      ...(shares && { votes: cast }),
      ...(who.author && { edit: { title: row.title, words: row.words, choices: JSON.parse(row.choices), voted: cast > 0 } }),
    },
    me: readerView(who),
    ...(who.author && { make: rules }),
  };
}
const viewAsked = (db, id, userId) => [voteAsked(db, id), ballotsAsked(db, id), mineAsked(db, id, userId)];
const viewNow = async (who, id) => json(voteView(await who.db.batch(viewAsked(who.db, id, who.userId)), who));

// GET /api/insight/vote?id=<id>
export async function readVote(context) {
  const id = whole(new URL(context.request.url).searchParams.get('id'));
  const who = await requireInsider(context, (userId) => viewAsked(context.env.DB, id, userId));
  return json(voteView(who.read, who));
}

// POST /api/insight/vote { id, choice }: the account's vote, given or changed,
// until the vote's end. Its end and its choices are looked at by the write
// itself. Silenced in the chat, one votes all the same.
export async function castVote(context) {
  const body = await readJson(context.request);
  const id = whole(body.id);
  const who = await requireInsider(context);
  requireActive(who);
  const { db, userId, now } = who;
  const { choice } = body;
  if (!Number.isInteger(choice) || choice < 0 || choice >= rules.choices.max) throw new ApiError(400, 'invalid_choice', 'Nie ma takiej odpowiedzi.');
  const [cast, ...view] = await db.batch([
    db
      .prepare(
        `INSERT INTO insight_ballots (vote_id, user_id, choice, voted_at)
         SELECT id, ?, ?, ? FROM insight_votes WHERE id = ? AND ends_at > ? AND json_array_length(choices) > ?
         ON CONFLICT (vote_id, user_id) DO UPDATE SET choice = excluded.choice, voted_at = excluded.voted_at`,
      )
      .bind(userId, choice, now, id, now, choice),
    ...viewAsked(db, id, userId),
  ]);
  const answer = voteView(view, who);
  if (!answer.vote.open) throw ended();
  if (cast.meta.changes !== 1) throw new ApiError(400, 'invalid_choice', 'Nie ma takiej odpowiedzi.');
  return json(answer);
}

// --- The author's hand -------------------------------------------------------

const line = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

// A vote as the author sent it, within data/insight-talks.json. `until`: its
// last day ("2027-01-04"), which it goes on through, Polish time.
function written(body, now) {
  const title = line(body.title);
  const words = typeof body.words === 'string' ? body.words.replace(/\r\n?/g, '\n').trim() : '';
  const { min, max } = rules.title;
  if (title.length < min || title.length > max) throw new ApiError(400, 'invalid_title', `Tytuł musi mieć od ${min} do ${max} znaków.`);
  if (words.length > rules.words) throw new ApiError(400, 'invalid_words', `Kilka słów może mieć najwyżej ${rules.words} znaków.`);
  const scene = body.scene ?? rules.scenes[0];
  if (!rules.scenes.includes(scene) && !fromPhone(scene)) throw new ApiError(400, 'invalid_scene', 'Wybierz obrazek głosowania.');
  const sent = Array.isArray(body.choices) ? body.choices : [];
  if (sent.length < rules.choices.min || sent.length > rules.choices.max) throw new ApiError(400, 'invalid_choices', `Głosowanie ma od ${rules.choices.min} do ${rules.choices.max} odpowiedzi.`);
  const choices = sent.map((one) => {
    const [name, text] = [line(one?.name), line(one?.text)];
    if (!name || name.length > rules.name) throw new ApiError(400, 'invalid_name', `Nazwa odpowiedzi musi mieć od 1 do ${rules.name} znaków.`);
    if (text.length > rules.sentence) throw new ApiError(400, 'invalid_text', `Opis odpowiedzi może mieć najwyżej ${rules.sentence} znaków.`);
    const art = one.art ?? [];
    if (!Array.isArray(art) || !art.every((picture) => rules.pictures.includes(picture) || fromPhone(picture))) throw noPicture();
    const own = art.filter(fromPhone).length;
    if (own > rules.phonePictures || art.length - own > rules.picturesPerChoice) throw noPicture();
    return { name, text, art };
  });
  const until = /^\d{4}-\d{2}-\d{2}$/.test(String(body.until ?? '')) ? warsawDayEnd(body.until) : 0;
  if (!(until > now) || until > now + (rules.days + 1) * DAY) throw new ApiError(400, 'invalid_until', `Wybierz ostatni dzień głosowania: od dziś do ${rules.days} dni naprzód.`);
  return { title, words, scene, choices, until };
}

// The author's words in English, or null where the machine gives nothing: the
// vote then shows in Polish until he corrects it.
async function englishOf(env, { title, words, choices }) {
  if (!englishOn()) return null;
  try {
    const said = async (text) => (text ? translateText(env, text, 'pl', 'en') : '');
    const [titleEn, wordsEn, ...choicesEn] = await Promise.all([said(title), words && translateLines(env, words, 'pl', 'en'), ...choices.flatMap(({ name, text }) => [said(name), said(text)])]);
    if ([titleEn, wordsEn, ...choicesEn].includes(null)) return null;
    return JSON.stringify({ title: titleEn, words: wordsEn, choices: choices.map((_, index) => ({ name: choicesEn[2 * index], text: choicesEn[2 * index + 1] })) });
  } catch (error) {
    console.error('insight vote english:', error);
    return null;
  }
}

// The pictures of a vote that are the author's own.
const ownOf = ({ scene, choices }) => [scene, ...choices.flatMap(({ art }) => art)].filter(fromPhone);

async function requireAuthorHere(context) {
  const body = await readJson(context.request, MAX_BODY);
  const who = await requireInsider(context);
  authorOnly(who);
  return { body, who };
}

// POST /api/insight/votes { title, words, scene, choices, until }: a new vote,
// open at once.
export async function makeVote(context) {
  const { body, who } = await requireAuthorHere(context);
  const { db, env, now } = who;
  const { title, words, scene, choices, until } = written(body, now);
  await allHere(db, ownOf({ scene, choices }));
  const { meta } = await db
    .prepare('INSERT INTO insight_votes (title, words, scene, choices, english, created_at, ends_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(title, words, scene, JSON.stringify(choices), await englishOf(env, { title, words, choices }), now, until)
    .run();
  return json({ id: meta.last_row_id }, 201);
}

// POST /api/insight/votes/edit { id, … }: a vote corrected, its last day moved
// too, also of one that is over, which goes on then. Once somebody has voted
// it keeps as many choices as it had, so that nobody's vote goes to another.
export async function editVote(context) {
  const { body, who } = await requireAuthorHere(context);
  const { db, env, now } = who;
  const id = whole(body.id);
  const { title, words, scene, choices, until } = written(body, now);
  await allHere(db, ownOf({ scene, choices }));
  const { meta } = await db
    .prepare(
      `UPDATE insight_votes SET title = ?, words = ?, scene = ?, choices = ?, english = ?, ends_at = ?
       WHERE id = ? AND (json_array_length(choices) = ? OR NOT EXISTS (SELECT 1 FROM insight_ballots WHERE vote_id = insight_votes.id))`,
    )
    .bind(title, words, scene, JSON.stringify(choices), await englishOf(env, { title, words, choices }), until, id, choices.length)
    .run();
  if (meta.changes !== 1) {
    if (!(await voteAsked(db, id).first())) throw noVote();
    throw new ApiError(409, 'voted', 'Ktoś już zagłosował, więc liczby odpowiedzi nie można zmienić.');
  }
  return viewNow(who, id);
}

// POST /api/insight/votes/end { id }: the vote ends now, and everyone sees how
// it went.
export async function endVote(context) {
  const { body, who } = await requireAuthorHere(context);
  const id = whole(body.id);
  const { meta } = await who.db.prepare('UPDATE insight_votes SET ends_at = ?1 WHERE id = ?2 AND ends_at > ?1').bind(who.now, id).run();
  if (meta.changes !== 1) throw (await voteAsked(who.db, id).first()) ? ended() : noVote();
  return viewNow(who, id);
}

// POST /api/insight/votes/delete { id }: the vote gone with everyone's votes.
export async function deleteVote(context) {
  const { body, who } = await requireAuthorHere(context);
  const id = whole(body.id);
  const [, gone] = await who.db.batch([who.db.prepare('DELETE FROM insight_ballots WHERE vote_id = ?').bind(id), who.db.prepare('DELETE FROM insight_votes WHERE id = ?').bind(id)]);
  if (gone.meta.changes !== 1) throw noVote();
  return json({ deleted: id });
}
