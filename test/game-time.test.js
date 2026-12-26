// Time Points and the narrator through the API: a part of the game's tests split out of
// game.test.js (1.12.2026), so the deploy's eight shards share the
// longest of them and the game reaches the players sooner.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { classXpToNext, createRng, generateItem, itemName, meetingChances, notificationsDue, questPeriod, simulateHunt, unknownCreatures, upgradeCost, xpToNext } from '../src/engine/index.js';
import { engineCharacter } from '../src/server/characters.js';
import { skipTime } from '../src/server/testing.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { call, db, signUp: account } = useServer();
// What a new character finds in the abandoned camp (data/balance.json).
const supply = content.balance.startingSupply;

async function signUp(login = 'karol') {
  const { cookie } = await account(login);
  return cookie;
}

// A chapter's words of skipping, whatever else it has (its name in the
// Samouczki, whether it may be told again: 1039).
const skipWords = ({ skipLabel, skippedText }) => ({ skipLabel, skippedText });

async function newCharacter(cookie, classId = 'warrior', name = 'Mira', appearance = 'female') {
  return call('POST', '/api/character', { cookie, body: { name, classId, appearance } });
}

// Moves the current hunt into the past, as if its time had passed. The seed is
// fixed, so the outcome is always the same: a random one now and then starts
// with the elite and brings no XP.
async function finishHunt() {
  await (await db())
    .prepare("UPDATE activities SET started_at = started_at - 86400000, ends_at = ?, seed = 'test-seed'")
    .bind(Date.now() - 1)
    .run();
}


describe('Time Points and the narrator', () => {
  let cookie;
  beforeEach(async () => {
    cookie = await signUp();
    await newCharacter(cookie, 'warrior');
  });

  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const skip = (target) => call('POST', '/api/time/skip', { cookie, body: { target } });
  const setPoints = async (points) => (await db()).prepare('UPDATE characters SET time_points = ?').bind(points).run();
  const start = content.balance.timePoints.start;

  test('a new character gets the Time Points of the narrator and the introduction', async () => {
    const view = await character();
    assert.equal(view.timePoints, start);
    assert.deepEqual(view.tutorial, []);
    const { data } = await call('GET', '/api/content');
    // Only the general parchments stand in the middle of the screen; the
    // others stand by the place they speak of.
    const cards = data.tutorial.lines.filter((line) => line.kind === 'card' && !line.chapter).map((line) => line.id);
    assert.deepEqual(cards, ['ask', 'intro', 'purpose', 'test', 'report', 'ending']);
    // The first card asks whether to go through the introduction.
    assert.deepEqual([data.tutorial.startLabel, data.tutorial.recommendedLabel, data.tutorial.skipLabel], ['Wprowadź mnie', 'zalecane', 'Pomiń wprowadzenie']);
    // The first card is the author's: signed so, with no narrator and no recording.
    const ask = data.tutorial.lines[0];
    assert.deepEqual([ask.id, ask.speaker, ask.voice ?? null, data.tutorial.authorLabel], ['ask', 'author', null, 'Autor']);
    assert.deepEqual([data.tutorial.hideLabel, data.tutorial.showLabel], ['Ukryj', 'Pokaż pergamin']);
    assert.equal(data.tutorial.startTimePoints, start);
    assert.equal(data.tutorial.$comment, undefined);
  });

  test('the points skip the whole exploration, and its report is the same as after waiting', async () => {
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    const skipped = await skip('activity');
    assert.equal(skipped.status, 200);
    assert.equal(skipped.data.spent, 30);
    assert.equal(skipped.data.character.timePoints, start - 30);
    assert.ok(skipped.data.character.activity.endsAt <= Date.now());
    assert.equal(skipped.data.character.activity.finished, true);
    const claim = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claim.status, 200);
    assert.equal(claim.data.character.timePoints, start - 30 + claim.data.report.summary.timePoints);
    assert.equal((await skip('activity')).data.error.code, 'nothing_to_skip');
  });

  test('fewer points than minutes make the wait that much shorter', async () => {
    await setPoints(10);
    const started = (await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } })).data.character;
    const skipped = await skip('activity');
    assert.equal(skipped.data.spent, 10);
    const activity = skipped.data.character.activity;
    assert.equal(started.activity.endsAt - activity.endsAt, 10 * 60000);
    assert.equal(activity.finished, false);
    assert.equal(skipped.data.character.timePoints, 0);
    assert.equal((await skip('activity')).data.error.code, 'no_time_points');
  });

  // The "Przewiń" slider (the author, 15.12.2026: „daj opcję używania ich
  // częściowo, zamiast przewijania całej aktywności”).
  test('the slider skips only the minutes chosen, of resting or of an exploration', async () => {
    const view = await character();
    const skipBy = (target, minutes) => call('POST', '/api/time/skip', { cookie, body: { target, minutes } });
    await (await db()).prepare('UPDATE characters SET hp = 1, hp_at = ?').bind(Date.now()).run();
    const rested = await skipBy('rest', 1);
    assert.equal(rested.status, 200);
    assert.equal(rested.data.spent, 1);
    assert.ok(rested.data.character.hp > 1 && rested.data.character.hp < view.maxHp);
    assert.equal(rested.data.character.timePoints, start - 1);
    await (await db()).prepare('UPDATE characters SET hp = ?, hp_at = ?').bind(view.maxHp, Date.now()).run();

    const started = (await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } })).data.character;
    for (const minutes of [0, -3, 1.5, '5', true]) {
      const refused = await skipBy('activity', minutes);
      assert.equal(refused.status, 400);
      assert.equal(refused.data.error.code, 'invalid_minutes');
    }
    const part = await skipBy('activity', 12);
    assert.equal(part.status, 200);
    assert.equal(part.data.spent, 12);
    assert.equal(started.activity.endsAt - part.data.character.activity.endsAt, 12 * 60000);
    assert.equal(part.data.character.activity.finished, false);
    assert.equal(part.data.character.timePoints, start - 13);
    // More minutes than are left skip to the end, paying only those left.
    const rest = await skipBy('activity', 500);
    assert.equal(rest.data.spent, 18);
    assert.equal(rest.data.character.activity.finished, true);
    assert.equal(rest.data.character.timePoints, start - 31);
  });

  test('the points skip resting and a camp upgrade', async () => {
    const view = await character();
    await (await db()).prepare('UPDATE characters SET hp = 1, hp_at = ?').bind(Date.now()).run();
    const rested = await skip('rest');
    assert.equal(rested.status, 200);
    assert.ok(rested.data.spent > 0 && rested.data.spent <= start);
    assert.equal(rested.data.character.hp, view.maxHp);
    assert.equal(rested.data.character.timePoints, start - rested.data.spent);
    assert.equal((await skip('rest')).data.error.code, 'nothing_to_skip');

    // Ognisko level 1 takes a minute, paid from the abandoned camp's supply.
    assert.equal((await call('POST', '/api/camp/build', { cookie, body: { buildingId: 'campfire' } })).status, 201);
    const built = await skip('build');
    assert.equal(built.data.spent, 1);
    assert.equal(built.data.character.camp.construction, null);
    assert.equal(built.data.character.camp.buildings.find((building) => building.id === 'campfire').level, 1);
    assert.equal((await skip('build')).data.error.code, 'nothing_to_skip');
    assert.equal((await skip('everything')).data.error.code, 'invalid_target');
  });

  test('a Punkt Czasu comes every half an hour by itself, also while away, and counts once', async () => {
    const view = await character();
    assert.equal(view.timePointsGain.minutes, 30);
    assert.ok(Math.abs(view.timePointsGain.since - Date.now()) < 60000);
    // 95 minutes away: three points, and the next one 25 minutes on. Two
    // requests at once add them once.
    const database = await db();
    const since = Date.now() - 95 * 60000;
    await database.prepare('UPDATE characters SET time_points_at = ?').bind(since).run();
    for (const seen of await Promise.all([character(), character()])) {
      assert.equal(seen.timePoints, start + 3);
      assert.equal(seen.timePointsGain.since, since + 90 * 60000);
    }
    assert.deepEqual(await database.prepare('SELECT time_points, time_points_at FROM characters').first(), {
      time_points: start + 3,
      time_points_at: since + 90 * 60000,
    });
    assert.equal((await character()).timePoints, start + 3);
  });

  test('a point that came while away can be spent at once', async () => {
    await setPoints(0);
    await (await db()).prepare('UPDATE characters SET time_points_at = ?').bind(Date.now() - 31 * 60000).run();
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    const skipped = await skip('activity');
    assert.equal(skipped.data.spent, 1);
    assert.equal(skipped.data.character.timePoints, 0);
  });

  test('characters made before the half-hour points start counting at the migration', async () => {
    const database = await db();
    await database.prepare('ALTER TABLE characters DROP COLUMN time_points_at').run();
    const migration = readFileSync('migrations/0016_time_points_clock.sql', 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    await database.batch(migration.map((statement) => database.prepare(statement)));
    const view = await character();
    assert.equal(view.timePoints, start);
    assert.ok(Math.abs(view.timePointsGain.since - Date.now()) < 5000);
  });

  test('resting cannot be skipped during an exploration', async () => {
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    assert.equal((await skip('rest')).data.error.code, 'busy');
  });

  test('"Pomiń wprowadzenie" plays the first steps for the player: the same start either way', async () => {
    const skipped = await call('POST', '/api/tutorial', { cookie, body: { skip: true } });
    assert.equal(skipped.status, 200);
    const view = skipped.data.character;
    const reports = (await call('GET', '/api/reports', { cookie })).data.reports;
    // The first exploration, as long as the start allows, in Skraj Wiatrołomów:
    // skipped with Time Points as the narrator asks, its report claimed.
    assert.equal(reports.length, 1);
    assert.equal(reports[0].areaName, 'Skraj Wiatrołomów');
    assert.equal(reports[0].minutes, 30);
    assert.equal(view.activity, null);
    assert.equal(view.timePoints, start - 30 + reports[0].timePoints);
    assert.equal(view.level, reports[0].levelAfter);
    // The first weapon is worn and the Ognisko is built.
    assert.ok(view.equipment.weapon);
    assert.equal(view.camp.buildings.find((building) => building.id === 'campfire').level, 1);
    assert.equal(view.camp.construction, null);
    // Skipped once more, nothing else happens.
    assert.equal((await call('POST', '/api/tutorial', { cookie, body: { skip: true } })).data.character.timePoints, view.timePoints);
    assert.equal((await call('GET', '/api/reports', { cookie })).data.reports.length, 1);
  });

  test('skipped halfway, only the first steps not done yet are played', async () => {
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    const view = (await call('POST', '/api/tutorial', { cookie, body: { skip: true } })).data.character;
    const reports = (await call('GET', '/api/reports', { cookie })).data.reports;
    // The exploration already under way is the first one: skipped and claimed.
    assert.equal(reports.length, 1);
    assert.equal(reports[0].minutes, 5);
    assert.equal(view.timePoints, start - 5 + reports[0].timePoints);
    assert.equal(view.camp.buildings.find((building) => building.id === 'campfire').level, 1);
  });

  // A player on the chat: „Czy można wprowadzić opcję pominięcia instrukcji
  // jak np. przy otwarciu osady? Aby każdą postacią nie trzeba było czytać
  // tego samego”. The switch is the account's, for all its characters.
  test('"Pomijaj objaśnienia narratora" is off at first and kept on the account, not the character', async () => {
    const me = async (as = cookie) => (await call('GET', '/api/me', { cookie: as })).data.user;
    const settings = (body, as = cookie) => call('POST', '/api/tutorial/settings', { cookie: as, body });
    assert.equal((await me()).skipTutorials, false);
    const on = await settings({ skip: true });
    assert.equal(on.status, 200);
    assert.deepEqual(on.data, { skip: true });
    assert.equal((await me()).skipTutorials, true);
    assert.equal(await (await db()).prepare('SELECT skip_tutorials FROM users').first('skip_tutorials'), 1);
    // Signing in on another device brings it along.
    assert.equal((await call('POST', '/api/auth/login', { body: { identifier: 'karol', password: 'tajnehaslo1' } })).data.user.skipTutorials, true);
    // It reads nothing for the character: the page passes each part when it comes.
    assert.deepEqual((await character()).tutorial, []);
    // Only true or false, and only for one's own account.
    assert.equal((await settings({ skip: 'tak' })).data.error.code, 'invalid_settings');
    assert.equal((await settings({ skip: false }, null)).status, 401);
    const other = await signUp('wera');
    assert.equal((await me(other)).skipTutorials, false);
    assert.deepEqual((await settings({ skip: false })).data, { skip: false });
    assert.equal((await me()).skipTutorials, false);
  });

  // "Objaśnij jeszcze raz" in the Samouczki (1039.2 B): a chapter whose
  // moment no state of the game has passed comes again, its lines unread;
  // the others, and a character from before the introduction, cannot.
  test('a chapter of the narrator told again from the Samouczki: its lines unread, only where the data allows', async () => {
    await character();
    const { tutorial } = (await call('GET', '/api/content')).data;
    // The lines kept once read: cards, pointed places and the "once" leads.
    const community = tutorial.lines.filter((line) => line.chapter === 'community' && (line.kind === 'card' || line.kind === 'point' || line.once)).map((line) => line.id);
    const database = await db();
    await database.prepare('UPDATE characters SET tutorial = ?').bind(JSON.stringify(['ending', ...community, 'skills-welcome'])).run();
    const replay = (chapter) => call('POST', '/api/tutorial/replay', { cookie, body: { chapter } });
    const told = await replay('community');
    assert.equal(told.status, 200);
    assert.deepEqual(told.data.character.tutorial, ['ending', 'skills-welcome']);
    assert.equal((await replay('skills')).data.error.code, 'invalid_chapter');
    assert.equal((await replay('nic')).data.error.code, 'invalid_chapter');
    await database.prepare('UPDATE characters SET tutorial = NULL').run();
    assert.equal((await replay('community')).data.error.code, 'no_tutorial');
  });

  test('with "Pomijaj objaśnienia narratora" on, a new character starts as after "Pomiń wprowadzenie"', async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const intro = tutorial.lines.filter((line) => (line.kind === 'card' || line.kind === 'point' || line.once) && !line.chapter).map((line) => line.id);
    const first = await character();
    await call('POST', '/api/tutorial/settings', { cookie, body: { skip: true } });
    const made = await newCharacter(cookie, 'mage', 'Wera');
    assert.equal(made.status, 201);
    const view = made.data.character;
    // The introduction is read, its first card too, and no chapter is.
    assert.deepEqual(view.tutorial, intro);
    assert.ok(view.tutorial.includes('ask'));
    // The first steps are played for the player, as by "Pomiń wprowadzenie":
    // the first exploration of 30 minutes in Skraj Wiatrołomów, skipped with
    // Time Points, its report claimed, the first weapon worn and the Ognisko
    // built.
    const reports = (await call('GET', '/api/reports', { cookie })).data.reports;
    assert.equal(reports.length, 1);
    assert.equal(reports[0].areaName, 'Skraj Wiatrołomów');
    assert.equal(reports[0].minutes, 30);
    assert.equal(view.activity, null);
    assert.equal(view.timePoints, start - 30 + reports[0].timePoints);
    assert.equal(view.level, reports[0].levelAfter);
    assert.ok(view.equipment.weapon);
    assert.equal(view.camp.buildings.find((building) => building.id === 'campfire').level, 1);
    assert.equal(view.camp.construction, null);
    assert.deepEqual((await character()).tutorial, intro);
    // The character made before keeps its own introduction as it was.
    const list = (await call('GET', '/api/characters', { cookie })).data.characters;
    await call('POST', '/api/characters/choose', { cookie, body: { id: list.find((one) => one.name === first.name).id } });
    assert.deepEqual((await character()).tutorial, []);
    // Turned off, the next new character has the introduction again.
    await call('POST', '/api/tutorial/settings', { cookie, body: { skip: false } });
    const next = (await newCharacter(cookie, 'archer', 'Jaga')).data.character;
    assert.deepEqual(next.tutorial, []);
    assert.equal(next.level, 1);
  });

  // With the switch on the page passes the parts due one after another,
  // without a tap in between, so the next may go before the server has
  // answered the one before (the code review of 0.1.77: a part was lost and
  // came again).
  test('parts skipped at the same moment all stay read, in the order of the data', async () => {
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const ids = (chapter) => tutorial.lines.filter((line) => kept(line) && line.chapter === chapter).map((line) => line.id);
    const intro = (await see({ skip: true })).data.character.tutorial;
    const skipped = await Promise.all(['skills', 'professions', 'community'].map((chapter) => see({ skip: true, chapter })));
    assert.deepEqual(skipped.map((answer) => answer.status), [200, 200, 200]);
    assert.deepEqual((await character()).tutorial, [...intro, ...ids('skills'), ...ids('professions'), ...ids('community')]);
  });

  test('the narrator remembers the cards and pointers read, and "Pomiń wprowadzenie" marks them all', async () => {
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    assert.deepEqual((await see({ card: 'intro' })).data.character.tutorial, ['intro']);
    assert.deepEqual((await see({ card: 'intro' })).data.character.tutorial, ['intro']);
    assert.deepEqual((await see({ card: 'purpose' })).data.character.tutorial, ['intro', 'purpose']);
    assert.deepEqual((await see({ card: 'report-summary' })).data.character.tutorial, ['intro', 'purpose', 'report-summary']);
    assert.equal((await see({ card: 'dragon' })).data.error.code, 'invalid_card');
    // A lead or a tap is done when the game moves on, so it is not kept.
    assert.equal((await see({ card: 'tap-region' })).data.error.code, 'invalid_card');
    assert.equal((await see({ card: 'lead-camp' })).data.error.code, 'invalid_card');
    // A lead marked once, whose tap changes no screen (the wallet), is kept.
    assert.deepEqual((await see({ card: 'wallet' })).data.character.tutorial, ['intro', 'purpose', 'report-summary', 'wallet']);
    const once = (await call('GET', '/api/content')).data.tutorial.lines.filter((line) => (line.kind === 'card' || line.kind === 'point' || line.once) && !line.chapter);
    assert.deepEqual((await see({ skip: true })).data.character.tutorial, once.map((line) => line.id));

    // A character from before the introduction never sees it.
    await (await db()).prepare('UPDATE characters SET tutorial = NULL').run();
    assert.equal((await character()).tutorial, null);
    assert.equal((await see({ card: 'intro' })).data.error.code, 'no_tutorial');
  });

  test('the Umiejętności chapter after the introduction keeps its lines apart', async () => {
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const intro = tutorial.lines.filter((line) => kept(line) && !line.chapter).map((line) => line.id);
    const chapter = tutorial.lines.filter((line) => kept(line) && line.chapter === 'skills').map((line) => line.id);
    assert.deepEqual(chapter, ['skills-welcome', 'skills-intro', 'skills-paths', 'skills-card', 'skills-choice', 'skills-points', 'skills-evolution', 'skills-ending']);
    // The chapter's lines come after the introduction's ending.
    assert.ok(tutorial.lines.findIndex((line) => line.chapter) > tutorial.lines.findIndex((line) => line.id === 'ending'));
    assert.deepEqual(skipWords(tutorial.chapters.skills), { skipLabel: 'Pomiń objaśnienie', skippedText: 'Objaśnienie pominięte. Umiejętności czekają w zakładce Postać.' });
    // Each class has its own words where the narrator speaks of the class.
    for (const id of ['skills-welcome', 'skills-paths']) {
      const line = tutorial.lines.find((candidate) => candidate.id === id);
      assert.deepEqual(Object.keys(line.classes).sort(), content.classes.map((cls) => cls.id).sort());
      assert.equal(line.text, undefined);
    }
    // "Pomiń wprowadzenie" leaves the chapter for its moment.
    assert.deepEqual((await see({ skip: true })).data.character.tutorial, intro);
    assert.deepEqual((await see({ card: 'skills-welcome' })).data.character.tutorial, [...intro, 'skills-welcome']);
    // A lead of the chapter is not kept.
    assert.equal((await see({ card: 'skills-lead' })).data.error.code, 'invalid_card');
    // The chapter's own "Pomiń" marks only its lines and plays nothing.
    const reports = (await call('GET', '/api/reports', { cookie })).data.reports.length;
    assert.deepEqual((await see({ skip: true, chapter: 'skills' })).data.character.tutorial, [...intro, ...chapter]);
    assert.equal((await call('GET', '/api/reports', { cookie })).data.reports.length, reports);
    // Skipped once more, the introduction keeps the chapter read.
    assert.deepEqual((await see({ skip: true })).data.character.tutorial, [...intro, ...chapter]);
    assert.equal((await see({ skip: true, chapter: 'dragons' })).data.error.code, 'invalid_chapter');
  });

  test('test mode starts the Umiejętności chapter again, with the skills forgotten', async () => {
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    const intro = (await see({ skip: true })).data.character.tutorial;
    await see({ skip: true, chapter: 'skills' });
    await (await db()).prepare(`UPDATE characters SET class_level = 12, skills = '{"power-strike":2}'`).run();
    const before = await character();
    assert.equal(before.skills.points, 1);
    const again = await call('POST', '/api/test/skills-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, intro);
    // The skill is forgotten and its points come back.
    assert.ok(again.data.character.skills.pools.every((pool) => pool.chosen.length === 0));
    assert.equal(again.data.character.skills.points, 3);
  });

  test('the Profesje chapter comes after the Umiejętności and keeps its lines apart', async () => {
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const ids = (chapter) => tutorial.lines.filter((line) => kept(line) && line.chapter === chapter).map((line) => line.id);
    const intro = tutorial.lines.filter((line) => kept(line) && !line.chapter).map((line) => line.id);
    const chapter = ids('professions');
    // The queue of orders (3144 A) after the chapter, on its own first look.
    assert.deepEqual(chapter, ['professions-welcome', 'professions-intro', 'professions-list', 'professions-ending', 'professions-queue']);
    // Its lines stand after those of the Umiejętności, which come first.
    const at = (id) => tutorial.lines.findIndex((line) => line.id === id);
    assert.ok(at('professions-welcome') > at('skills-ending'));
    assert.deepEqual(skipWords(tutorial.chapters.professions), { skipLabel: 'Pomiń objaśnienie', skippedText: 'Objaśnienie pominięte. Profesje czekają w zakładce Profesje.' });
    // The lead to the tab is not kept, and "Pomiń objaśnienie" marks only this chapter.
    await see({ skip: true });
    assert.equal((await see({ card: 'professions-lead' })).data.error.code, 'invalid_card');
    assert.deepEqual((await see({ skip: true, chapter: 'professions' })).data.character.tutorial, [...intro, ...chapter]);
    // The lines read keep the order of the data.
    assert.deepEqual((await see({ skip: true, chapter: 'skills' })).data.character.tutorial, [...intro, ...ids('skills'), ...chapter]);
  });

  test('test mode starts the Profesje chapter again, with the professions kept', async () => {
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    const intro = (await see({ skip: true })).data.character.tutorial;
    await see({ skip: true, chapter: 'skills' });
    const skills = (await see({ skip: true, chapter: 'professions' })).data.character.tutorial.filter((id) => !id.startsWith('professions-'));
    const professions = '{"herbalism":{"level":3,"xp":20}}';
    await (await db()).prepare('UPDATE characters SET level = 12, professions = ?').bind(professions).run();
    const again = await call('POST', '/api/test/professions-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, skills);
    assert.ok(skills.length > intro.length);
    // Only the narrator starts again: the levels stay.
    const row = await (await db()).prepare('SELECT professions FROM characters').first();
    assert.equal(row.professions, professions);
  });

  test('the Rzemiosło chapter comes after all the others, and test mode starts it again', async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const chapter = tutorial.lines.filter((line) => kept(line) && line.chapter === 'crafting').map((line) => line.id);
    assert.deepEqual(chapter, ['crafting-welcome', 'crafting-patterns', 'crafting-ending']);
    const at = (id) => tutorial.lines.findIndex((line) => line.id === id);
    assert.ok(at('crafting-welcome') > at('community-rules'));
    assert.deepEqual(skipWords(tutorial.chapters.crafting), { skipLabel: 'Pomiń objaśnienie', skippedText: 'Objaśnienie pominięte. Rzemiosło czeka w zakładce Profesje.' });
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    await see({ skip: true });
    const before = (await see({ skip: true, chapter: 'skills' })).data.character.tutorial;
    const read = (await see({ skip: true, chapter: 'crafting' })).data.character.tutorial;
    assert.deepEqual(read, [...before, ...chapter]);
    const again = await call('POST', '/api/test/crafting-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, before);
  });

  test('three lines of the introduction say it otherwise on a computer (519)', async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const line = (id) => tutorial.lines.find((one) => one.id === id);
    assert.deepEqual(line('tap-region').desktop.text, ['Kliknij Wiatrołomy.']);
    assert.deepEqual(line('tap-start').desktop.text, ['Suwak stoi na trzydziestu minutach. Kliknij „Wyrusz”.']);
    assert.match(line('wallet').desktop.text[0], /a tuż obok resztę zasobów wraz z Punktami Czasu\. Sam zobacz\.$/);
    assert.match(line('wallet').desktop.female.text[0], /Sama zobacz\.$/);
    // The phone keeps its own words.
    assert.deepEqual(line('tap-region').text, ['Stuknij Wiatrołomy.']);
  });

  test('the Wieże chapter (515) comes after the Ewolucja, and test mode starts it again', async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const lines = tutorial.lines.filter((line) => line.chapter === 'towers');
    assert.deepEqual(
      lines.map((line) => [line.id, line.kind]),
      [
        ['towers-welcome', 'card'],
        ['towers-lead', 'lead'],
        ['towers-entries', 'point'],
        ['towers-floor', 'point'],
        ['towers-party', 'point'],
        ['towers-ending', 'card'],
      ],
    );
    // The author's words, as approved: "515 wszystko OK".
    assert.equal(lines[0].text[0], 'Pięćdziesiąty poziom postaci… System otworzył przed Tobą Wieże.');
    // Without the daily limit since 0.5.93, its first sentence is gone (1389).
    assert.equal(lines.at(-1).text[0], 'Wieże pomogą Ci też uzupełnić dawne wpisy Bestiariusza.');
    const at = (id) => tutorial.lines.findIndex((line) => line.id === id);
    assert.ok(at('towers-welcome') > at('evolution-ending'));
    assert.deepEqual(skipWords(tutorial.chapters.towers), { skipLabel: 'Pomiń objaśnienie', skippedText: 'Objaśnienie pominięte. Wieże czekają w zakładce Walka.' });
    const chapter = lines.filter(kept).map((line) => line.id);
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    await see({ skip: true });
    const before = (await see({ skip: true, chapter: 'skills' })).data.character.tutorial;
    const read = (await see({ skip: true, chapter: 'towers' })).data.character.tutorial;
    assert.deepEqual(read, [...before, ...chapter]);
    const again = await call('POST', '/api/test/towers-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, before);
  });

  test('the Górnictwo and Jubilerstwo chapter (557) comes after the Wieże, and test mode starts it again', async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const lines = tutorial.lines.filter((line) => line.chapter === 'mining');
    assert.deepEqual(
      lines.map((line) => [line.id, line.kind]),
      [
        ['mining-welcome', 'card'],
        ['mining-lead', 'lead'],
        ['mining-dig', 'point'],
        ['mining-jewels', 'point'],
        ['mining-setting', 'point'],
        ['mining-more', 'card'],
        ['mining-ending', 'card'],
      ],
    );
    // The author's words, as approved (557, with 557.3 as the author wrote it), the first without the level it
    // named, which is another now (data/pace.json).
    assert.equal(lines[0].text[0], 'System otworzył przed Tobą Górnictwo i Jubilerstwo.');
    assert.equal(lines[2].text[0], 'W Kopalni wydobędziesz kamienie szlachetne i kruszce. Po drodze Twój kilof trafi też na żyły złota.');
    // Fishing, the field and the kitchen open at the same level (3054 A).
    assert.equal(lines.at(-2).text[0], 'To nie wszystko. Od dziś możesz też łowić ryby, uprawiać pole i gotować. Dobry posiłek przyda się na każdej wyprawie.');
    assert.equal(lines.at(-1).text[0], 'Rzadsze kamienie leżą głębiej. Każdy nowy poziom Górnictwa odsłoni Ci kolejne.');
    // The recording says the old level: the line stays silent until the author has heard a cut one.
    assert.deepEqual(lines.map((line) => line.voice), [undefined, ...lines.slice(1).map((line) => `audio/narration/${line.id}.mp3`)]);
    const at = (id) => tutorial.lines.findIndex((line) => line.id === id);
    assert.ok(at('mining-welcome') > at('towers-ending'));
    assert.deepEqual(skipWords(tutorial.chapters.mining), { skipLabel: 'Pomiń objaśnienie', skippedText: 'Objaśnienie pominięte. Górnictwo i Jubilerstwo czekają w zakładce Profesje.' });
    const chapter = lines.filter(kept).map((line) => line.id);
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    await see({ skip: true });
    const before = (await see({ skip: true, chapter: 'skills' })).data.character.tutorial;
    const read = (await see({ skip: true, chapter: 'mining' })).data.character.tutorial;
    assert.deepEqual(read, [...before, ...chapter]);
    const again = await call('POST', '/api/test/mining-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, before);
  });

  test('the Portale chapter (738) comes after the Górnictwo, as the author wrote it, and test mode starts it again', async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const lines = tutorial.lines.filter((line) => line.chapter === 'portals');
    assert.deepEqual(
      lines.map((line) => [line.id, line.kind]),
      [
        ['portals-welcome', 'card'],
        ['portals-lead', 'lead'],
        ['portals-lands', 'point'],
        ['portals-stages', 'point'],
        ['portals-sweep', 'card'],
      ],
    );
    // 738.1 and 738.2 as proposed, 738.3-738.5 as the author wrote them; the
    // portals open at the third level since 1630 A (10.12.2026).
    assert.equal(lines[0].text[0], 'Trzeci poziom postaci… System otworzył przed Tobą Portale.');
    assert.equal(lines[2].text[0], 'W każdym Portalu przeniesiesz się do innej krainy, która da Ci odpowiednie surowce.');
    assert.equal(lines.at(-1).text[0], 'Możesz czyścić również pokonany wcześniej stopień bez walki – dziesięć razy dziennie, zgarniając niezbędne zasoby.');
    // The takes the author accepted on the listening page (740), and the
    // card's new words (1630 A) with the take accepted for them (1638).
    assert.ok(lines.every((line) => line.voice === `audio/narration/${line.id}.mp3`));
    const at = (id) => tutorial.lines.findIndex((line) => line.id === id);
    assert.ok(at('portals-welcome') > at('mining-ending'));
    assert.deepEqual(skipWords(tutorial.chapters.portals), { skipLabel: 'Pomiń objaśnienie', skippedText: 'Objaśnienie pominięte. Portale czekają w zakładce Walka.' });
    const chapter = lines.filter(kept).map((line) => line.id);
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    await see({ skip: true });
    const before = (await see({ skip: true, chapter: 'skills' })).data.character.tutorial;
    const read = (await see({ skip: true, chapter: 'portals' })).data.character.tutorial;
    assert.deepEqual(read, [...before, ...chapter]);
    const again = await call('POST', '/api/test/portals-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, before);
  });

  test('the Labirynt chapter (878) comes after the Portale, as the author accepted it, and test mode starts it again', async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const lines = tutorial.lines.filter((line) => line.chapter === 'labyrinth');
    assert.deepEqual(
      lines.map((line) => [line.id, line.kind]),
      [
        ['labyrinth-welcome', 'card'],
        ['labyrinth-lead', 'lead'],
        ['labyrinth-map', 'point'],
        ['labyrinth-wounds', 'point'],
        ['labyrinth-levels', 'point'],
        ['labyrinth-guardians', 'point'],
      ],
    );
    // 878.1-878.6 as the author accepted them, the first without the level it named, which is another now
    // (data/pace.json).
    assert.equal(lines[0].text[0], 'System otworzył przed Tobą Labirynt.');
    assert.equal(lines.at(-1).text[0], 'Strażnicy strzegą Artefaktów. Pierwszy pokonany strażnik otworzy Ci Rdzeń.');
    // The takes the author accepted on the review page (880), but the first, which says the old level: the line
    // stays silent until he has heard a cut one.
    assert.deepEqual(lines.map((line) => line.voice), [undefined, ...lines.slice(1).map((line) => `audio/narration/${line.id}.mp3`)]);
    const at = (id) => tutorial.lines.findIndex((line) => line.id === id);
    assert.ok(at('labyrinth-welcome') > at('portals-sweep'));
    assert.deepEqual(skipWords(tutorial.chapters.labyrinth), { skipLabel: 'Pomiń objaśnienie', skippedText: 'Objaśnienie pominięte. Labirynt czeka w Osadzie, w Sali prób.' });
    const chapter = lines.filter(kept).map((line) => line.id);
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    await see({ skip: true });
    const before = (await see({ skip: true, chapter: 'skills' })).data.character.tutorial;
    const read = (await see({ skip: true, chapter: 'labyrinth' })).data.character.tutorial;
    assert.deepEqual(read, [...before, ...chapter]);
    const again = await call('POST', '/api/test/labyrinth-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, before);
  });

  test('test mode starts the Społeczność chapter again', async () => {
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    await see({ skip: true });
    const before = (await see({ skip: true, chapter: 'skills' })).data.character.tutorial;
    const read = (await see({ skip: true, chapter: 'community' })).data.character.tutorial;
    // Its rules end it: the Szybkie Polowanie has a chapter of its own (1630 A).
    assert.ok(read.includes('community-rules'));
    assert.ok(!read.includes('community-ending'));
    const again = await call('POST', '/api/test/community-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, before);
  });

  test('the Szybkie Polowanie chapter (1630 A) comes right after the introduction, and test mode starts it again', async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const lines = tutorial.lines.filter((line) => line.chapter === 'quick-hunts');
    assert.deepEqual(
      lines.map((line) => [line.id, line.kind]),
      [
        ['quick-hunts-welcome', 'card'],
        ['community-ending', 'point'],
      ],
    );
    assert.equal(lines[0].text[0], 'Drugi poziom postaci… System otworzył przed Tobą Szybkie Polowanie.');
    // The card with the take the author accepted for it (1637), and the
    // Społeczność's last line till now, with its take.
    assert.equal(lines[0].voice, 'audio/narration/quick-hunts-welcome.mp3');
    assert.equal(lines[1].voice, 'audio/narration/community-ending.mp3');
    const at = (id) => tutorial.lines.findIndex((line) => line.id === id);
    assert.ok(tutorial.lines.slice(0, at('quick-hunts-welcome')).every((line) => !line.chapter));
    assert.ok(at('quick-hunts-welcome') < at('skills-welcome'));
    assert.deepEqual(skipWords(tutorial.chapters['quick-hunts']), {
      skipLabel: 'Pomiń objaśnienie',
      skippedText: 'Objaśnienie pominięte. Szybkie Polowanie czeka w Walce, pod „Wyrusz”.',
    });
    const chapter = lines.filter(kept).map((line) => line.id);
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    const intro = (await see({ skip: true })).data.character.tutorial;
    const before = (await see({ skip: true, chapter: 'skills' })).data.character.tutorial;
    const read = (await see({ skip: true, chapter: 'quick-hunts' })).data.character.tutorial;
    // The lines read keep the order of the data: this chapter before the Umiejętności.
    assert.deepEqual(read, [...intro, ...chapter, ...before.slice(intro.length)]);
    const again = await call('POST', '/api/test/quick-hunts-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, before);
  });

  // "Testuj samouczki" has the lines of the places too: the Gildia's (its
  // tabs and its Wyprawa, 646) all together, the Warownia (647) and each
  // place of 6.11.2026 on its own (664).
  test('test mode tells the Gildia, the Warownia and the other places again', async () => {
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    await see({ skip: true });
    const before = (await see({ skip: true, chapter: 'skills' })).data.character.tutorial;
    for (const [chapter, lines] of [
      ['guild', ['guild-tabs', 'guild-court', 'guild-fame', 'guild-seat', 'guild-lab', 'guild-beast', 'guild-trials', 'guild-requests', 'guild-exchange', 'guild-expedition', 'guild-gate', 'guild-den', 'guild-map', 'guild-siege']],
      ['fortress', ['fortress-welcome']],
      ['party', ['party-intro']],
      ['cornerstone', ['fortress-stone']],
      ['hard-hunt', ['hard-hunt']],
      ['account-chest', ['account-chest']],
      ['invasions', ['invasions-rift', 'invasions-last-fight']],
      ['faint', ['faint-first']],
    ]) {
      const read = (await see({ skip: true, chapter })).data.character.tutorial;
      assert.deepEqual(read, [...before, ...lines], chapter);
      const again = await call('POST', `/api/test/${chapter}-tour`, { cookie });
      assert.equal(again.status, 200, chapter);
      assert.deepEqual(again.data.character.tutorial, before);
    }
  });

  // The author's lines of 6.11.2026, in his words, each with its recording
  // named after it: one more at the end of the introduction, the Gildia's
  // tabs before its Wyprawa, and each other place a part of its own.
  test("the narrator's lines of 6.11.2026 stand where they are told", async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const line = (id) => tutorial.lines.find((one) => one.id === id);
    const at = (id) => tutorial.lines.findIndex((one) => one.id === id);
    const fresh = ['shop-system', 'guild-tabs', 'guild-seat', 'guild-beast', 'guild-trials', 'guild-requests', 'guild-exchange', 'party-intro', 'fortress-stone', 'hard-hunt', 'account-chest', 'faint-first'];
    // The Przymierze's line (1296), recorded anew on 22.12.2026 (3104, 3112).
    for (const id of fresh) {
      assert.equal(line(id).kind, 'point', id);
      // The Trudna's says the level it opened at before (data/pace.json) and waits for a cut one.
      assert.equal(line(id).voice, id === 'hard-hunt' ? undefined : `audio/narration/${id}.mp3`, id);
    }
    // The introduction one line longer: the Sklep Systemu after the Encyklopedia.
    assert.equal(line('shop-system').chapter, undefined);
    assert.equal(at('shop-system'), at('encyclopedia') + 1);
    assert.equal(at('ending'), at('shop-system') + 1);
    assert.deepEqual(line('shop-system').text, ['Punkty Systemu wydasz w Sklepie Systemu. Kupisz w nim ozdoby, które zmieniają wygląd.']);
    // The Gildia: its tabs first (the court and its Fame strip after them
    // where the Gildia is a board, the author's 1443), the Siedziba (the
    // Laboratorium after it), the Wyprawa, and the Oblężenie last.
    const guild = tutorial.lines.filter((one) => one.chapter === 'guild').map((one) => one.id);
    assert.deepEqual(guild, ['guild-tabs', 'guild-court', 'guild-fame', 'guild-seat', 'guild-lab', 'guild-beast', 'guild-trials', 'guild-requests', 'guild-exchange', 'guild-expedition', 'guild-gate', 'guild-den', 'guild-map', 'guild-siege']);
    assert.deepEqual(skipWords(tutorial.chapters.guild), { skipLabel: 'Pomiń objaśnienie', skippedText: 'Objaśnienie pominięte. Gildia czeka w Społeczności, w zakładce Gildia.' });
    assert.deepEqual(line('guild-tabs').text, ['Każda zakładka to inna wspólna sprawa gildii. Kropka przy zakładce powie Ci, że coś tam na Ciebie czeka.']);
    assert.deepEqual(line('guild-exchange').text, ['Tu wymienisz zasoby z innymi członkami gildii, także na złoto.']);
    // The other places, each the only line of its part.
    for (const [chapter, id] of [
      ['party', 'party-intro'],
      ['cornerstone', 'fortress-stone'],
      ['hard-hunt', 'hard-hunt'],
      ['account-chest', 'account-chest'],
      ['faint', 'faint-first'],
    ]) {
      assert.deepEqual(tutorial.lines.filter((one) => one.chapter === chapter).map((one) => one.id), [id], chapter);
    }
    // The Zbieracz Systemu has no line since 0.2.26: the player finds him alone.
    assert.equal(line('system-collector'), undefined);
    assert.equal(tutorial.chapters['system-collector'], undefined);
    assert.deepEqual(line('party-intro').text, ['Przymierze to do trzech wędrowców. Każdy z was wyrusza, kiedy chce: zaznacz „Z przymierzem”, a System przywoła echa sprzymierzeńców. Ich poziomy klasy mogą się różnić od Twojego najwyżej o trzydzieści, a powyżej setnego poziomu o pięćdziesiąt.']);
    assert.deepEqual(line('faint-first').text, ['Po porażce nic z wyprawy nie zostaje, a System odbiera jeszcze część doświadczenia. Zanim znów wyruszysz, sprawdź zagrożenie i odpocznij.']);
    // The two cards changed (their recordings come anew).
    assert.match(line('professions-list').text[0], / Na pozostałe profesje przyjdzie jeszcze czas\.$/);
    assert.equal(line('skills-choice').text[1], 'Od jedenastego poziomu klasy możesz dobrać ścieżkę poboczną – za jeden Punkt Umiejętności. Trzecia ścieżka się wtedy zamknie.');
  });

  test('"Testuj samouczki": the character waits aside while a test character goes through the introduction', async () => {
    const own = (await call('GET', '/api/character', { cookie })).data.character;
    assert.equal((await call('GET', '/api/test/tutorials', { cookie })).data.parked, null);
    const parked = await call('POST', '/api/test/introduction', { cookie });
    assert.equal(parked.status, 200);
    assert.deepEqual(parked.data.parked, { name: own.name });
    assert.equal((await call('GET', '/api/character', { cookie })).data.error.code, 'no_character');
    // The test character may even have the same name, and starts the introduction.
    await newCharacter(cookie, 'mage', own.name);
    const test = (await call('GET', '/api/character', { cookie })).data.character;
    assert.equal(test.classId, 'mage');
    assert.deepEqual(test.tutorial, []);
    assert.equal((await call('POST', '/api/test/introduction', { cookie })).data.error.code, 'parked');
    const back = await call('POST', '/api/test/back', { cookie });
    assert.equal(back.status, 200);
    assert.equal(back.data.character.name, own.name);
    assert.equal(back.data.character.classId, own.classId);
    assert.equal((await call('GET', '/api/test/tutorials', { cookie })).data.parked, null);
    assert.equal((await call('POST', '/api/test/back', { cookie })).data.error.code, 'not_parked');
  });
});
