// Class evolutions (evolutions.js in the engine; DECISIONS.md, "Ewolucje:
// budowa", "Druga ewolucja klas" and "Trzecia ewolucja klas"): the choice
// at class level 50 of one of the two paths' evolutions, for good, at class
// level 100 the one form that evolution grows into, and at 200, where the
// deployment has the third forms on (features.js), the one third form of
// that; the same at 300 (the fourth forms) and 400 (the fifth), each where
// the deployment has them. On the test version "Testuj ewolucję" takes any evolution of the
// class, or the next form of the one the character has, at any class level
// and keeps the skills it had, so the test can be undone. Like skills, an
// evolution is taken only at home, and only if the character is as read
// (its version). After the first evolution the stat points can be reset
// once, for free, decided at once (decidePointsReset).
// Where the deployment has the evolutions off (features.js) there are none.

import { evolutionChoices, evolutionOf, evolutionView, evolveBlock, evolvedSkills, nextFormOf, spentPoints } from '../engine/index.js';
import { characterView, engineCharacter, loadPlayer, requireBuildPlayer, requireIdlePlayer } from './characters.js';
import { content } from './content.js';
import { evolutionsOn } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { pointsJson } from './stat-points.js';
import { evolutionTestsFor } from './test-mode.js';

const conflict = () => new ApiError(409, 'conflict', 'Postać zmieniła się w międzyczasie. Spróbuj ponownie.');

function requireEvolutions() {
  if (!evolutionsOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
}

function requireTests(context, session) {
  if (!evolutionTestsFor(context.env, session.user.login)) throw new ApiError(403, 'no_tests', 'Test ewolucji działa tylko na wersji testowej.');
}

// POST /api/evolution { evolutionId, test }: take an evolution, or the
// next form of the one the character has (the second, then the third);
// `test` only on the test version. With stat points spent, the first
// evolution's free reset waits for the player's decision; a later form
// keeps the points as they are (a reset still waiting stays). A test keeps
// the skills from before the first test, so "Cofnij ewolucję" goes back to
// them. Every evolution taken for good, the first, the second and the
// third, brings a Zwój Niepamięci from the System (the author, 15.11.2026:
// „Niech zwój niepamięci przysługuje darmo od systemu każdemu po każdej
// ewolucji postaci”); a test, which can be undone, brings none.
export async function takeEvolution(context) {
  requireEvolutions();
  const { session, player } = await requireBuildPlayer(context);
  const body = await readJson(context.request);
  const test = body.test === true;
  if (test) requireTests(context, session);
  const evolutionId = typeof body.evolutionId === 'string' ? body.evolutionId : '';
  const character = engineCharacter(player.row);
  const block = evolveBlock(character, evolutionId, content(), { test });
  if (block) throw new ApiError(block.code === 'unknown_evolution' ? 400 : 409, block.code, block.message);
  const target = content().evolutionsById[evolutionId];
  const reset = target.from ? (player.row.evolution_reset ?? 0) : spentPoints(character) > 0 ? 1 : 0;
  const db = context.env.DB;
  const result = await db
    .prepare(
      `UPDATE characters SET evolution = ?, skills = ?, evolution_undo = CASE WHEN ? THEN COALESCE(evolution_undo, skills) ELSE evolution_undo END,
         evolution_reset = ?, oblivion_scrolls = oblivion_scrolls + ?, version = version + 1
       WHERE id = ? AND version = ? AND evolution IS ?`,
    )
    .bind(evolutionId, JSON.stringify(evolvedSkills(evolutionId, content())), test ? 1 : 0, reset, test ? 0 : 1, player.row.id, player.row.version, target.from ?? null)
    .run();
  if (result.meta.changes !== 1) throw conflict();
  const fresh = await loadPlayer(db, session.userId);
  return json({ evolution: evolutionView(target, content(), character), oblivionScroll: !test, character: characterView(fresh, context.now) });
}

// GET /api/evolution/tree?class=<id>&look=<appearance>: the Drzewko
// ewolucji (#540, the author, 21.12.2026: „interaktywne drzewko ewolucji”,
// „wybrać klasę i zobaczyć każdą z jej kolejnych ewolucji wraz z
// umiejętnościami i wizerunkiem”): the class's paths, each its first
// evolution and the forms it grows into, as the Ewolucja tab's cards tell
// them (in the look's names), each with the class level it comes at. Only
// the forms the deployment has on. Without a character too: the
// character's creation shows it.
export function evolutionTree(context) {
  requireEvolutions();
  const asked = new URL(context.request.url).searchParams;
  const game = content();
  const classId = asked.get('class') ?? '';
  if (!Object.hasOwn(game.classesById, classId)) throw new ApiError(400, 'unknown_class', 'Nie ma takiej klasy.');
  const appearance = asked.get('look') === 'female' ? 'female' : 'male';
  const levels = game.balance.progression.classEvolutionLevels;
  const paths = game.evolutions
    .filter((evolution) => evolution.classId === classId && !evolution.from)
    .map((root) => {
      const forms = [];
      for (let form = root; form; form = game.evolutions.find((next) => next.from === form.id)) forms.push(form);
      return {
        id: root.path,
        name: game.skillsById[root.path]?.name ?? null,
        forms: forms.map((form) => ({ ...evolutionView(form, game, { appearance }), level: levels[(form.stage ?? 1) - 1] ?? null })),
      };
    });
  return json({ classId, appearance, paths });
}

// GET /api/evolution/test: every evolution of the class to try, or the
// next form of the one the character has (test version).
export async function testEvolutions(context) {
  requireEvolutions();
  const { session, player } = await requireIdlePlayer(context);
  requireTests(context, session);
  const character = engineCharacter(player.row);
  const current = evolutionOf(character, content());
  const list = current ? [nextFormOf(current, content())].filter(Boolean) : evolutionChoices(character, content(), { all: true });
  return json({ evolutions: list.map((evolution) => evolutionView(evolution, content(), character)) });
}

// POST /api/evolution/points { reset }: the free reset of the stat points
// after an evolution (the author: "darmowe jednorazowo"): all the points
// back in the pool, or kept as they are; either way the offer is gone.
// Asked again (from another device, say), nothing changes. On the test
// version the points before the reset wait for "Cofnij ewolucję".
export async function decidePointsReset(context) {
  requireEvolutions();
  const { session, player } = await requireBuildPlayer(context);
  const body = await readJson(context.request);
  const row = player.row;
  if (!row.evolution_reset) return json({ reset: false, character: characterView(player, context.now) });
  const reset = body.reset === true;
  const db = context.env.DB;
  const result = await db
    .prepare('UPDATE characters SET points = ?, points_undo = ?, evolution_reset = 0, version = version + 1 WHERE id = ? AND version = ?')
    .bind(reset ? pointsJson(row, {}) : row.points, reset && row.evolution_undo ? row.points : null, row.id, row.version)
    .run();
  if (result.meta.changes !== 1) throw conflict();
  const fresh = await loadPlayer(db, session.userId);
  return json({ reset, character: characterView(fresh, context.now) });
}

// Where "Cofnij ewolucję" goes back to: the evolution whose skills were
// kept before the test (a form taken for good, before a test of the next
// one), or the class.
function evolutionBefore(kept) {
  const skills = JSON.parse(kept ?? '{}');
  return Object.keys(skills).map((id) => content().skillsById[id]?.evolution).find(Boolean) ?? null;
}

// POST /api/evolution/test-level: on the test version the character at the
// first evolution's class level at once (the author: "Zmień moją postać na
// testowym by miała 50 poziom klasy, bo nie chce mi się przeklikiwać
// tego"); a test evolution is undone first, so the evolution is then chosen
// as in the game. A character that took one for good stays as it is. With
// ?level=100 (the second evolution's level), a character with a first
// evolution, taken for good or tried, gets that class level and keeps it,
// so its second form is then taken as in the game; with ?level=200 (the
// third's) the same for a character with a second form, where the third
// forms are on, with ?level=300 (the fourth's) for a character with a
// third form, where the fourth forms are on, and with ?level=400 (the
// fifth's) for a character with a fourth form, where the fifth forms are on.
export async function testClassLevel(context) {
  requireEvolutions();
  const { session, player } = await requireIdlePlayer(context);
  requireTests(context, session);
  const row = player.row;
  const levels = content().balance.progression.classEvolutionLevels;
  const db = context.env.DB;
  const asked = Number(new URL(context.request.url).searchParams.get('level'));
  const stage = levels.indexOf(asked);
  if (stage >= 1 && stage <= 4) {
    const current = evolutionOf(engineCharacter(row), content());
    if (stage === 1 && (!current || current.from)) throw new ApiError(409, 'not_first', 'Najpierw potrzebna jest pierwsza ewolucja, bez drugiej.');
    if (stage === 2 && (current?.stage !== 2 || !nextFormOf(current, content()))) throw new ApiError(409, 'not_second', 'Najpierw potrzebna jest druga ewolucja, bez trzeciej.');
    if (stage === 3 && (current?.stage !== 3 || !nextFormOf(current, content()))) throw new ApiError(409, 'not_third', 'Najpierw potrzebna jest trzecia ewolucja, bez czwartej.');
    if (stage === 4 && (current?.stage !== 4 || !nextFormOf(current, content()))) throw new ApiError(409, 'not_fourth', 'Najpierw potrzebna jest czwarta ewolucja, bez piątej.');
    const raised = await db
      .prepare('UPDATE characters SET class_level = MAX(class_level, ?), class_xp = 0, version = version + 1 WHERE id = ? AND version = ?')
      .bind(asked, row.id, row.version)
      .run();
    if (raised.meta.changes !== 1) throw conflict();
    const fresh = await loadPlayer(db, session.userId);
    return json({ character: characterView(fresh, context.now) });
  }
  // What stays once the tests are undone: an evolution taken for good stays.
  if (row.evolution_undo ? evolutionBefore(row.evolution_undo) : row.evolution) throw new ApiError(409, 'evolved', 'Ta postać przeszła już ewolucję.');
  const result = await db
    .prepare(
      `UPDATE characters SET class_level = MAX(class_level, ?), class_xp = 0,
         evolution = CASE WHEN evolution_undo IS NULL THEN evolution END, skills = COALESCE(evolution_undo, skills), evolution_undo = NULL,
         points = COALESCE(points_undo, points), points_undo = NULL, evolution_reset = CASE WHEN evolution_undo IS NULL THEN evolution_reset ELSE 0 END,
         version = version + 1
       WHERE id = ? AND version = ?`,
    )
    .bind(levels[0], row.id, row.version)
    .run();
  if (result.meta.changes !== 1) throw conflict();
  const fresh = await loadPlayer(db, session.userId);
  return json({ character: characterView(fresh, context.now) });
}

// POST /api/evolution/undo: back to where the test started, the class or
// the first evolution taken for good, with the skills it had then, and the
// stat points if they were reset (test version). Back at a first
// evolution taken for good, its free reset of the stat points, if still
// waiting, waits on.
export async function undoEvolution(context) {
  requireEvolutions();
  const { session, player } = await requireBuildPlayer(context);
  requireTests(context, session);
  if (!player.row.evolution_undo) throw new ApiError(409, 'no_test_evolution', 'Cofnąć można tylko ewolucję z testu.');
  const back = evolutionBefore(player.row.evolution_undo);
  const db = context.env.DB;
  const result = await db
    .prepare(
      'UPDATE characters SET evolution = ?, skills = evolution_undo, evolution_undo = NULL, points = COALESCE(points_undo, points), points_undo = NULL, evolution_reset = ?, version = version + 1 WHERE id = ? AND version = ?',
    )
    .bind(back, back ? (player.row.evolution_reset ?? 0) : 0, player.row.id, player.row.version)
    .run();
  if (result.meta.changes !== 1) throw conflict();
  const fresh = await loadPlayer(db, session.userId);
  return json({ character: characterView(fresh, context.now) });
}
