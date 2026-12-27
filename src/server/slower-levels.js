// The day the levels take longer (0.8.94; DECISIONS.md, „Dwa razy wolniejsze
// poziomy i ograniczenia poziomów na serwerze 0”): every character's bars are
// counted anew by the new curve, once, by the code that reads them by it. The
// migration 0351 only leaves a mark in server_settings, with what each level
// needed until then on this database (`was`, of the class `classWas`), and
// changes no bar: the version before, which goes on answering until the new
// one is out, would take a bar of the new curve for levels gained.
//
// The game's own database says besides which pace of the data still has its
// old levels (`plays`). The new version plays by it for half an hour from its
// first request, as Cloudflare may serve both side by side for minutes
// (tools/smoke-test.mjs: once for half an hour), and only then counts and
// switches over. Each release begins the half an hour anew (`release`), so one
// taken back in it and sent out again waits as well. The test version and
// server 1, whose old curves are nowhere else any more, count at once.
//
// All of it in one batch, guarded by the mark it takes away: of two requests
// at once, wherever they are, the second finds no mark and changes nothing,
// and after a batch that failed everything is as it was, so the next request
// tries again. Once the game, the test version and server 1 have gone through
// it, this file has done its work.

import { classXpToNext, xpToNext } from '../engine/index.js';
import { contentIn } from './content.js';
import { holdPace, ownPace } from './features.js';

const KEY = 'slower_levels';
export const WAIT = 30 * 60000;
// What the requests begun by the old levels have to finish in, once the half
// an hour is over.
const REST = 2000;
let done = false;

/** Whoever comes in waits here first, so nothing reads a bar by the wrong levels. Free once the levels are the server's own. */
export async function levelsReady({ DB: db, APP_VERSION: release = '' }, now) {
  if (done) return;
  let mark = await readMark(db);
  if (mark?.plays && mark.release !== release) {
    await db
      .prepare("UPDATE server_settings SET value = json_set(value, '$.since', ?1, '$.release', ?2) WHERE key = ?3 AND json_extract(value, '$.release') IS NOT ?2")
      .bind(now, release, KEY)
      .run();
    mark = await readMark(db);
  }
  if (mark?.plays) {
    if (now < mark.since + WAIT) return playBy(mark.plays);
    await new Promise((go) => setTimeout(go, Math.max(0, mark.since + WAIT + REST - now)));
  }
  if (mark) {
    try {
      await count(db, mark);
    } catch (error) {
      if (!mark.plays) throw error;
      console.error(error);
      return playBy(mark.plays);
    }
  }
  done = true;
  holdPace(null);
}

const readMark = async (db) => JSON.parse((await db.prepare('SELECT value FROM server_settings WHERE key = ?').bind(KEY).first('value')) ?? 'null');

// Another request here may have switched over while this one asked.
const playBy = (pace) => {
  if (!done) holdPace(pace);
};

// The XP toward the next level changes as many times as the need of that level
// does, so every bar stays filled by the same share. In the game the minutes
// of work toward the next level of each profession double too, as its levels
// take twice the work, and the level the character has now is kept in its
// small settings (`prefs`), so that whatever is open to it stays open for good
// (kept.js). With `version`, so that a request which had read the character
// before writes nothing over this.
function count(db, { plays, was, classWas }) {
  const levels = contentIn('pl', ownPace());
  const list = (need) => JSON.stringify(was.map((_, index) => need(index + 1, levels)));
  const at = (name, level) => `COALESCE(json_extract(need.${name}, '$[' || (${level} - 1) || ']'), 1)`;
  return db.batch([
    db
      .prepare(
        `UPDATE characters SET
           xp = CAST(1.0 * xp * ${at('now', 'level')} / ${at('was', 'level')} AS INTEGER),
           class_xp = CAST(1.0 * class_xp * ${at('class_now', 'class_level')} / ${at('class_was', 'class_level')} AS INTEGER),${plays ? WITH_IT : ''}
           version = version + 1
         FROM (SELECT ?1 AS was, ?2 AS now, ?3 AS class_was, ?4 AS class_now) AS need
         WHERE EXISTS (SELECT 1 FROM server_settings WHERE key = ?5)`,
      )
      .bind(JSON.stringify(was), list(xpToNext), JSON.stringify(classWas), list(classXpToNext), KEY),
    db.prepare('DELETE FROM server_settings WHERE key = ?').bind(KEY),
  ]);
}
const WITH_IT = `
           professions = CASE WHEN json_valid(professions) AND NOT EXISTS (SELECT 1 FROM json_each(characters.professions) WHERE type <> 'object') THEN (
             SELECT json_group_object(key, json_set(value, '$.xp', COALESCE(json_extract(value, '$.xp'), 0) * 2)) FROM json_each(characters.professions)
           ) ELSE professions END,
           prefs = json_set(CASE WHEN json_valid(prefs) THEN prefs ELSE '{}' END, '$.kept', level),`;
