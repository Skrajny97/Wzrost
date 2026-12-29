// The mini-game at a work's report on server time (src/engine/minigame.js;
// 1006, accepted on 16.11.2026): "Odbierz raport" of a finished work begins
// its game here, once, its time kept with the work; the claim then brings
// the times of the taps, and the server finds the hits from the work's seed
// and that time. A work claimed without its game begun gets none.

import { MINIGAME_KINDS, minigameChallenge, minigameHits, minigameLine, minigameResult } from '../engine/index.js';
import { content } from './content.js';
import { avatarAsked, avatarWorkOf, requirePlayer, workOf } from './characters.js';
import { ApiError, json, readJson } from './http.js';
import { leafOf } from './oak.js';
import { endedWorks } from './work-queue.js';

// Whether a work has a mini-game: the works of MINIGAME_KINDS, but an order
// of scrolls in the Warsztat and the setting of a gem in the Szlifiernia,
// which have no rarity to raise.
function hasMinigame(activity) {
  if (!content().minigame || !activity || !MINIGAME_KINDS.includes(activity.kind)) return false;
  const options = JSON.parse(activity.options ?? '{}');
  return !(activity.kind === 'items' && options.scroll) && !(activity.kind === 'jewels' && options.set);
}

// The work whose mini-game counts for all the works collected at once
// (work-queue.js; 3141 A): the one whose game is begun already, else the
// first of them that has one; null when none does. `ended` as endedWorks
// gives them.
export const minigameWork = (ended) => {
  const played = ended.filter(({ activity }) => hasMinigame(activity));
  return played.find(({ activity }) => typeof begunAt(activity) === 'number') ?? played[0] ?? null;
};
const begunAt = (activity) => JSON.parse(activity.options ?? '{}').minigame?.at;
// The tries more its game began with (the oak's Czwarta próba, oak.js).
const moreTries = (activity) => JSON.parse(activity.options ?? '{}').minigame?.more ?? 0;

// POST /api/minigame { avatar? } or { all: true }: the mini-game of the work
// that ended, the character's or, with `avatar`, the Awatar's (true) or the
// second Awatar's (2, 1066), or with `all` the one for every work that ended
// (minigameWork), begun now, or as it began if
// it did already (one game for one work, its zones from the work's seed):
// the zones, the marker's period, when it began on the server's clock, and
// its words. `works`: how many it counts for, where there are several; a
// Kultywacja, a scroll and a setting have no game, so none counts for them.
export async function startMinigame(context) {
  const body = await readJson(context.request);
  const { player } = await requirePlayer(context);
  const all = body.all === true ? endedWorks(player, context.now) : null;
  const one = all && minigameWork(all);
  const avatar = all ? (one?.avatar ?? false) : avatarAsked(body);
  const activity = all ? one?.activity : avatar ? avatarWorkOf(player, avatar) : player.activity;
  const rules = content().minigame;
  if (!hasMinigame(activity)) throw new ApiError(409, 'no_minigame', 'Ta praca nie ma minigry.');
  if (activity.ends_at > context.now) throw new ApiError(409, 'not_finished', 'Praca jeszcze trwa.');
  const { table, same } = workOf(one?.order ? { ...player, order: one.order } : player, avatar);
  const db = context.env.DB;
  let at = begunAt(activity);
  let more = moreTries(activity);
  if (typeof at !== 'number') {
    // Two starts at once keep the first one's time.
    await db
      .prepare(`UPDATE ${table} SET options = json_set(COALESCE(options, '{}'), '$.minigame', json(?)) WHERE ${same} AND json_extract(COALESCE(options, '{}'), '$.minigame') IS NULL`)
      .bind(JSON.stringify({ at: context.now, ...(leafOf(player.row, 'fourth-try') > 0 && { more: leafOf(player.row, 'fourth-try') }) }), player.row.id, activity.started_at)
      .run();
    const stored = await db.prepare(`SELECT json_extract(options, '$.minigame.at') AS at, json_extract(options, '$.minigame.more') AS more FROM ${table} WHERE ${same}`).bind(player.row.id, activity.started_at).first();
    if (typeof stored?.at !== 'number') throw new ApiError(409, 'no_minigame', 'Ta praca nie ma minigry.');
    at = stored.at;
    more = stored.more ?? 0;
  }
  const own = rules.kinds[activity.kind];
  // One game for several works says so, and speaks of all they bring.
  const works = all?.filter((ended) => hasMinigame(ended.activity)).length;
  const words = works > 1 ? { ...own, ...content().orders.game, text: content().orders.game.text.replace('{button}', own.button) } : own;
  // With the oak's Czwarta próba they tell too what a hit more gives.
  const most = more > 0 ? minigameResult(works > 1 ? 'herbs' : activity.kind, rules.tries + more, content(), more) : null;
  const value = most && Math.round((most.share || most.luck) * 100);
  const text = value ? `${words.text} ${rules.texts.more[0].replace('{bonus}', words.bonus.replace('{value}', String(value)))}` : words.text;
  return json({ minigame: { kind: activity.kind, at, ...minigameChallenge(activity.seed, content(), more), pause: rules.pause, ...words, text, shares: rules.shares, rarity: rules.rarity, texts: rules.texts, ...(works > 1 && { works }) } });
}

// The hits of the claim's mini-game (`played`: { taps }, ms after the game
// began for each try, or { skip: true }) of the work `activity` as read:
// null while its game was never begun, skipped or claimed without it (from
// the Dziennik, the top bar).
export function minigameHitsOf(activity, played, now) {
  if (!hasMinigame(activity) || !played || typeof played !== 'object' || played.skip === true) return null;
  const at = begunAt(activity);
  if (typeof at !== 'number') return null;
  // A page from 0.3.93 on stands the marker still after each tap (1022)
  // and says so; one from before does not.
  const pause = played.pause === content().minigame.pause ? content().minigame.pause : 0;
  return minigameHits(played.taps, minigameChallenge(activity.seed, content(), moreTries(activity)), now - at, content(), pause);
}

// What those hits give a work: null without a game, or for a work that has
// none, else the hits, what they give (minigameResult) and the report's
// line; `game`: the work whose game it was, where one counts for several.
export function minigameOf(activity, hits, game = activity) {
  if (hits === null || !hasMinigame(activity)) return null;
  const result = minigameResult(activity.kind, hits, content(), moreTries(game));
  return { ...result, line: minigameLine(result, content()) };
}
export const minigameOutcome = (activity, played, now) => minigameOf(activity, minigameHitsOf(activity, played, now));

// A report with its mini-game: the game's line first among the System's.
export const withMinigame = (report, outcome) => (outcome ? { ...report, minigame: { hits: outcome.hits, tries: outcome.tries, bonus: outcome.bonus }, system: [outcome.line, ...(report.system ?? [])] } : report);
