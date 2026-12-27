// What waits for an account in the talks with the author and in the votes
// (insight-talks.js, insight-votes.js): the numbers of the two squares on the
// page of „Autorski Wgląd”, and what lights the dot of the Sklep Systemu. All
// of it is counted from what the account saw at its last look at each list
// (insight_looks) and in each topic (insight_reads), by the ids of the chat's
// messages, which only grow. The talks are server 0's for every server
// (insight-guests.js), so another one asks it what waits there.

import data from '../../data/insight-talks.json' with { type: 'json' };
import { tell } from './door.js';
import { thisServer } from './features.js';
import { talkChannel } from './insight-topics.js';
import { insightOf } from './insight.js';

const { newsMost } = data.talks;
// How long the page of the subscription, or the game's own look every ten
// minutes, waits for server 0 on another one.
const WAIT_MS = 2000;

// A post (`m`) of someone else's, and in the ideas not one the account hides:
// the announcements are the author's alone, whom nobody hides here.
const OTHERS = { news: 'm.user_id != l.user_id', ideas: 'm.user_id != l.user_id AND m.user_id NOT IN (SELECT blocked_id FROM chat_blocks WHERE user_id = l.user_id)' };
// How far the account has read the topic `t`.
const READ = 'LEFT JOIN insight_reads r ON r.user_id = l.user_id AND r.topic_id = t.id';
// The newest post of a topic of `section` was written after the account's last
// look at that list, by someone else, and not read in the topic itself since.
const freshIn = (section) =>
  `EXISTS (SELECT 1 FROM insight_topics t JOIN chat_messages m ON m.id = t.last_id ${READ}
     WHERE t.section = '${section}' AND t.hidden_at IS NULL AND t.last_id > l.${section} AND t.last_id > COALESCE(r.post_id, 0) AND ${OTHERS[section]})`;

// What waits, as one row (waitsOf, insightDot): for an account that has ever
// looked, and at the cost of one look into an index for everyone else.
export const waitsAsked = (db, userId, now) =>
  db
    .prepare(
      `SELECT l.*, ${freshIn('ideas')} AS ideas_wait, ${freshIn('news')} AS news_wait,
         EXISTS (SELECT 1 FROM insight_votes v WHERE v.ends_at > ?2 AND v.id > l.votes) AS votes_wait,
         EXISTS (SELECT 1 FROM insight_topics t ${READ} WHERE t.user_id = l.user_id AND t.hidden_at IS NULL AND t.answered_id > COALESCE(r.post_id, 0)) AS answered,
         EXISTS (SELECT 1 FROM insight_members i WHERE i.user_id = l.user_id AND i.paid_until > ?2) AS active
       FROM insight_looks l WHERE l.user_id = ?1`,
    )
    .bind(userId, now);
// What waits on each list, for the dots of the tabs.
export const waitsOf = (row) => ({ ideas: row?.ideas_wait === 1, news: row?.news_wait === 1, votes: row?.votes_wait === 1 });

// What the Sklep Systemu's dot is lit for, or null: the author's answer in a
// topic of one's own not read yet, a new vote or a new announcement while the
// subscription works, and for the author (`author`) a new post of anyone's.
export function insightDot(row, author = false) {
  if (!row) return null;
  if (row.answered === 1) return 'answer';
  if (row.active === 1 && row.votes_wait === 1) return 'vote';
  if (row.active === 1 && row.news_wait === 1) return 'news';
  return author && row.ideas_wait === 1 ? 'ideas' : null;
}

/**
 * The two numbers of the squares „Rozmowy z autorem” („3 nowe odpowiedzi”) and
 * „Głosowania” („1 otwarte”): `answers`, how many answers of the others came
 * since the account last looked at the talks, at most talks.newsMost, without
 * those of the players it hides; `votes`, how many votes are open. And their
 * dots: `talks` while anything there is new (an answer, a topic, an
 * announcement, the author's word in one's own topic), `toVote` while an open
 * vote waits for the account's own.
 */
export async function insightNews(db, userId, now) {
  const [waits, answers, votes] = await db.batch([
    waitsAsked(db, userId, now),
    db
      .prepare(
        `SELECT COUNT(*) AS count FROM (
           SELECT 1 FROM insight_looks l JOIN insight_topics t ON t.section = 'ideas' AND t.hidden_at IS NULL AND t.last_id > l.ideas ${READ}
             JOIN chat_messages m ON m.channel = '${talkChannel('')}' || t.id AND m.id > MAX(l.ideas, COALESCE(r.post_id, 0))
           WHERE l.user_id = ?1 AND m.id != t.first_id AND m.hidden_at IS NULL AND ${OTHERS.ideas}
           LIMIT ?2)`,
      )
      .bind(userId, newsMost),
    db
      .prepare('SELECT COUNT(*) AS count, COALESCE(SUM(NOT EXISTS (SELECT 1 FROM insight_ballots b WHERE b.vote_id = v.id AND b.user_id = ?1)), 0) AS mine FROM insight_votes v WHERE v.ends_at > ?2')
      .bind(userId, now),
  ]);
  const [row] = waits.results;
  const { ideas, news } = waitsOf(row);
  return { answers: answers.results[0].count, votes: votes.results[0].count, talks: ideas || news || row?.answered === 1, toVote: votes.results[0].mine > 0 };
}

const NOTHING_NEW = { answers: 0, votes: 0, talks: false, toVote: false };

// The numbers of the squares (insightNews) and the dot of the shop
// (insightDot; `row`: waitsAsked, as read here) for an account on its server.
// On another server than 0 they come from there, for one who has or had the
// subscription, and for the author; nothing waits while it does not answer.
export const squaresNews = async (env, userId, now) => (thisServer() === '0' ? insightNews(env.DB, userId, now) : (await fromHome(env, userId, now)).news);
export const shopDot = async (env, userId, now, author, row) => (thisServer() === '0' ? insightDot(row, author) : (await fromHome(env, userId, now, author)).dot);

async function fromHome(env, userId, now, author = false) {
  const { member, active } = await insightOf(env.DB, userId, now);
  if (env.S0 && (member || author)) {
    try {
      return await tell(env.S0, 'insight-news', { id: userId, active, author }, WAIT_MS);
    } catch (error) {
      console.error(error);
    }
  }
  return { news: NOTHING_NEW, dot: null };
}

// The same, as another server asks it (behind-door.js): `active`, the
// subscription works there.
export async function newsThere({ DB: db }, { id, active, author }, now) {
  const row = await waitsAsked(db, id, now).first();
  return { news: await insightNews(db, id, now), dot: insightDot(row && { ...row, active: active ? 1 : row.active }, author) };
}
