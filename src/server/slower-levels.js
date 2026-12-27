// The day the levels take longer (0.8.95; DECISIONS.md, „Dwa razy wolniejsze
// poziomy i ograniczenia poziomów na serwerze 0”): every character's bars are
// counted anew by the new curve, once, by the code that reads them by it. The
// migration 0351 only leaves a mark in server_settings, with what each level
// needed until then on this database (`was`, of the class `classWas`), and
// changes no bar: the version before, which goes on answering until the new
// one is out, would take a bar of the new curve for levels gained. The 0353
// does the same on server 1 alone, as it got the pace of the game.
//
// The game's own database says besides which pace of the data still has its
// old levels (`plays`). The new version plays by it for half an hour from its
// first request, as Cloudflare may serve both side by side for minutes
// (tools/smoke-test.mjs: once for half an hour), and only then counts and
// switches over. Each release begins the half an hour anew (`release`), so one
// taken back in it and sent out again waits as well. Server 1, whose old curve
// is nowhere else any more, counts at once.
//
// All of it in one batch, guarded by the mark it takes away: of two requests
// at once, wherever they are, the second finds no mark and changes nothing,
// and after a batch that failed everything is as it was, so the next request
// tries again. Once the game and server 1 have gone through it, this file has
// done its work.

import { classXpToNext, xpToNext } from '../engine/index.js';
import { contentIn } from './content.js';
import { holdPace, ownPace } from './features.js';

const KEY = 'slower_levels';
export const WAIT = 30 * 60000;
// What the requests begun by the old levels have to finish in, once the half
// an hour is over.
const REST = 2000;
let done = false;

/**
 * Whoever is to read a bar comes here first; free once the levels are the
 * server's own. It never stops anybody: where the question or the count fails,
 * the request goes on, and the next one asks again.
 * @param {{ DB: any, APP_VERSION?: string }} env
 * @param {number} now
 */
export async function levelsReady(env, now) {
  if (done) return;
  let by = null;
  try {
    by = await levelsOf(env, now);
  } catch (error) {
    console.error(error);
  }
  // Another request here may have switched over while this one asked.
  holdPace(done ? null : by);
}

// The pace to play by until the bars are counted, or null for the server's own
// levels: they have come, or nobody can tell. Then the new ones are the safe
// ones, as by them a bar of before gives nobody a level.
async function levelsOf({ DB: db, APP_VERSION: release = '' }, now) {
  let mark = await readMark(db);
  if (mark?.plays && mark.release !== release) {
    await db
      .prepare("UPDATE server_settings SET value = json_set(value, '$.since', ?1, '$.release', ?2) WHERE key = ?3 AND json_extract(value, '$.release') IS NOT ?2")
      .bind(now, release, KEY)
      .run();
    mark = await readMark(db);
  }
  if (mark?.plays) {
    if (now < mark.since + WAIT) return mark.plays;
    await new Promise((go) => setTimeout(go, Math.max(0, mark.since + WAIT + REST - now)));
  }
  if (mark) {
    await count(db, mark).catch((error) => console.error(error));
    // Whether it is done says the database, as an answer may get lost.
    mark = await readMark(db);
  }
  if (mark) return mark.plays ?? null;
  done = true;
  return null;
}

const readMark = async (db) => JSON.parse((await db.prepare('SELECT value FROM server_settings WHERE key = ?').bind(KEY).first('value')) ?? 'null');

// The XP toward the next level changes as many times as the need of that level
// does, so every bar stays filled by the same share, and so do the minutes of
// work toward the next level of each profession (`work`: in the game its levels
// take twice the work). In the game the level the character has now is kept in
// its small settings (`prefs`), so that whatever is open to it stays open for
// good (kept.js); on server 1 nothing opened earlier than now but the longer
// explorations. With `version`, so that a request which had read the character
// before writes nothing over this.
async function count(db, { plays, work = plays ? 2 : 1, was, classWas }) {
  const levels = contentIn('pl', ownPace());
  const list = (need) => JSON.stringify(was.map((_, index) => need(index + 1, levels)));
  const at = (name, level) => `COALESCE(json_extract(need.${name}, '$[' || (${level} - 1) || ']'), 1)`;
  return db.batch([
    db
      .prepare(
        `UPDATE characters SET
           xp = CAST(1.0 * xp * ${at('now', 'level')} / ${at('was', 'level')} AS INTEGER),
           class_xp = CAST(1.0 * class_xp * ${at('class_now', 'class_level')} / ${at('class_was', 'class_level')} AS INTEGER),
           professions = CASE WHEN json_valid(professions) AND NOT EXISTS (SELECT 1 FROM json_each(characters.professions) WHERE type <> 'object') THEN (
             SELECT json_group_object(key, json_set(value, '$.xp', CAST(COALESCE(json_extract(value, '$.xp'), 0) * ?6 AS INTEGER))) FROM json_each(characters.professions)
           ) ELSE professions END,${plays ? KEEP : ''}
           version = version + 1
         FROM (SELECT ?1 AS was, ?2 AS now, ?3 AS class_was, ?4 AS class_now) AS need
         WHERE EXISTS (SELECT 1 FROM server_settings WHERE key = ?5)`,
      )
      .bind(JSON.stringify(was), list(xpToNext), JSON.stringify(classWas), list(classXpToNext), KEY, work),
    db.prepare('DELETE FROM server_settings WHERE key = ?').bind(KEY),
  ]);
}
const KEEP = `
           prefs = json_set(CASE WHEN json_valid(prefs) THEN prefs ELSE '{}' END, '$.kept', level),`;
