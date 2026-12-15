// Professions: Zielarstwo in the engine (levels, stats, herbs, the bag, the
// report, quests and notifications) and through the API, where the
// professions show only with PROFESSIONS on.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  addQuestProgress,
  applyWork,
  bagStacks,
  computeStats,
  drawQuests,
  weekShare,
  expectedHerbs,
  gatherHerbs,
  gatheringMinutes,
  gatheringReport,
  herbSlots,
  knownHerbs,
  notificationsDue,
  professionStats,
  professionXpToNext,
  questText,
  storeStacks,
  workProfession,
  workXp,
  xpPerHour,
  xpToNext,
} from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const herbalism = content.professionsById.herbalism;

// The hours of work from level 1 to `level`.
function hoursTo(level) {
  let state = { level: 1, xp: 0 };
  let minutes = 0;
  while (state.level < level) {
    const need = professionXpToNext(herbalism, state.level) - state.xp;
    minutes += need;
    state = workProfession(herbalism, state, need);
  }
  return minutes / 60;
}

describe('herbalism in the engine', () => {
  // Ten minutes more since 0.3.87 (1020.3: the levels three times faster);
  // half an hour more before.
  test('a level takes ten minutes more of work than the one before, up to 200 (825)', () => {
    // Every profession goes on to the 200th (the author: „Profesje zyskują sufit na 200 poziomie.”), the mastery staying at the 100th.
    assert.deepEqual(
      content.professions.map((profession) => [profession.maxLevel, profession.masteryLevel]),
      content.professions.map(() => [200, 100]),
    );
    assert.equal(professionXpToNext(herbalism, 1), 10);
    assert.equal(professionXpToNext(herbalism, 9), 90);
    assert.equal(professionXpToNext(herbalism, 150), 1500);
    assert.equal(hoursTo(3) * 60, 30);
    assert.equal(hoursTo(5) * 60, 100);
    assert.equal(hoursTo(10) * 60, 450);
    assert.equal(hoursTo(100), 825);
    assert.equal(hoursTo(200) * 60, 199000);
    // The 100th is no longer the top: its work counts towards the 101st.
    assert.deepEqual(workProfession(herbalism, { level: 100, xp: 0 }, 600), { level: 100, xp: 600, levels: 0 });
    assert.deepEqual(workProfession(herbalism, { level: 100, xp: 900 }, 600), { level: 101, xp: 500, levels: 1 });
    const top = workProfession(herbalism, { level: 200, xp: 0 }, 600);
    assert.deepEqual(top, { level: 200, xp: 0, levels: 0 });
    assert.deepEqual(workProfession(herbalism, { level: 199, xp: 0 }, 6000), { level: 200, xp: 0, levels: 1 });
  });

  test('level 1 gives no stats, each level after it its statPerLevel to Mądrość and Percepcja, and level 100 its maxLevelBonus more, kept to the 200th', () => {
    // Three times what they were until 0.1.61 (the author, 5.11.2026: „Zwiększmy też bonus ze statystyk z Profesji x3”),
    // and +5 a level since 20.11.2026 (the author: „zwiększamy bonusy statystyk ze wszystkich Profesji do +5 na poziom”), the mastery's reward kept.
    // +8 a level since 15.12.2026 (the author: „zwiększyć bonus statystyk z Profesji do +8 na poziom, żeby Profesje nadal były kuszące”).
    const { statPerLevel: per, maxLevelBonus: bonus } = herbalism;
    assert.deepEqual([per, bonus], [8, 153]);
    assert.equal(professionStats({}, content).wisdom, 0);
    const third = professionStats({ herbalism: { level: 3, xp: 0 } }, content);
    assert.equal(third.wisdom, 2 * per);
    assert.equal(third.perception, 2 * per);
    assert.equal(professionStats({ herbalism: { level: 99, xp: 0 } }, content).wisdom, 98 * per);
    const master = professionStats({ herbalism: { level: 100, xp: 0 } }, content);
    assert.deepEqual([master.wisdom, master.perception], [945, 945]);
    // The levels past the 100th (825) go on adding statPerLevel, the mastery's reward kept.
    const wisdomAt = (level) => professionStats({ herbalism: { level, xp: 0 } }, content).wisdom;
    assert.deepEqual([101, 150, 200].map(wisdomAt), [953, 1345, 1745]);
    const top = professionStats({ herbalism: { level: 200, xp: 0 } }, content);
    assert.deepEqual([top.wisdom, top.perception], [1745, 1745]);
    const character = newCharacter('warrior', { professions: { herbalism: { level: 4, xp: 0 } } });
    const { sources, totals } = computeStats(character, [], content);
    assert.equal(sources.perception.professions, 3 * per);
    assert.equal(totals.perception, computeStats(newCharacter('warrior'), [], content).totals.perception + 3 * per);
  });

  test('the System shows Żywokost first, Bylica from level 3 and Pokrzywa from 5', () => {
    const names = (level) => knownHerbs(level, content).map((herb) => herb.name);
    assert.deepEqual(names(1), ['Żywokost']);
    assert.deepEqual(names(3), ['Żywokost', 'Bylica']);
    assert.deepEqual(names(5), ['Żywokost', 'Bylica', 'Pokrzywa']);
    assert.deepEqual([1, 9, 10, 24, 25, 50].map((level) => herbSlots(level, content)), [1, 1, 2, 2, 3, 4]);
  });

  test('the slider goes from 10 minutes to 8 hours in steps of 10', () => {
    const minutes = gatheringMinutes(content);
    assert.equal(minutes[0], 10);
    assert.equal(minutes.at(-1), 480);
    assert.equal(minutes.length, 48);
  });

  test('about 6 Żywokost an hour at level 1, twice as many at 50, the time shared among the herbs', () => {
    assert.equal(expectedHerbs(['comfrey'], 60, 1, content).comfrey.expected, 6);
    assert.ok(Math.abs(expectedHerbs(['comfrey'], 60, 50, content).comfrey.expected - 11.88) < 1e-9);
    const shared = expectedHerbs(['comfrey', 'mugwort'], 60, 10, content);
    assert.ok(Math.abs(shared.comfrey.expected - 3.54) < 1e-9);
    assert.ok(Math.abs(shared.mugwort.expected - 2.95) < 1e-9);
    // The same seed gathers the same; the counts stay within the spread.
    const night = { herbIds: ['comfrey'], minutes: 480, level: 1, seed: 'noc' };
    assert.deepEqual(gatherHerbs(night, content), gatherHerbs(night, content));
    for (let index = 0; index < 50; index++) {
      const { comfrey } = gatherHerbs({ ...night, seed: `s${index}` }, content);
      assert.ok(comfrey >= 40 && comfrey <= 56, String(comfrey));
    }
    // Even ten minutes brings something.
    for (let index = 0; index < 50; index++) {
      const found = gatherHerbs({ herbIds: ['nettle'], minutes: 10, level: 5, seed: `k${index}` }, content);
      assert.ok(found.nettle >= 1);
    }
  });

  // Herbs take no places since 29.11.2026 (the author: „zioła muszą
  // przestać zajmować miejsce w plecaku”); the potions still stack.
  test('potions stack 20 to a place: a full bag keeps what fits and loses the rest', () => {
    assert.equal(bagStacks({}, content), 0);
    assert.equal(bagStacks({ 'lesser-healing': 20, 'lesser-mana': 21 }, content), 3);
    // 17 potions leave room for 3 in their stack, and one free place holds 20 more.
    const { after: potions, stored, lost } = storeStacks({ 'lesser-healing': 17 }, { 'lesser-healing': 10, 'lesser-mana': 25 }, 1, content);
    assert.deepEqual(potions, { 'lesser-healing': 27 });
    assert.deepEqual(stored, { 'lesser-healing': 10 });
    assert.deepEqual(lost, { 'lesser-mana': 25 });
    assert.deepEqual(storeStacks({}, { 'lesser-healing': 45 }, 2, content), { after: { 'lesser-healing': 40 }, stored: { 'lesser-healing': 40 }, lost: { 'lesser-healing': 5 } });
    assert.deepEqual(storeStacks({ 'lesser-healing': 20 }, { 'lesser-healing': 3 }, 0, content).lost, { 'lesser-healing': 3 });
  });

  test('work gives the character a small share of the XP of exploring, and a level heals', () => {
    // The author: the XP from a profession is a small bonus, so exploring stays the choice.
    assert.equal(workXp(10, 60, content), Math.round(xpPerHour(10, content) * 0.025));
    assert.ok(workXp(12, 480, content) < xpToNext(12, content));
    const character = newCharacter('archer', { level: 10, xp: xpToNext(10, content) - 100 });
    const work = applyWork(character, workXp(10, 480, content), content);
    assert.ok(work.level > 10);
    assert.ok(work.levelled);
    assert.equal(work.timePoints, content.balance.timePoints.perLevel * (work.level - 10));
    // The same lines as after an exploration, one gain to a line.
    assert.deepEqual(work.messages.slice(0, 4), [
      `Osiągnięto poziom: ${work.level}`,
      `Zdobyto wolne punkty statystyk: +${8 * (work.level - 10)}`,
      `Zdobyto Punkty Czasu: +${work.timePoints}`,
      'Awansowałeś. Twoje HP i Mana odnowiły się.',
    ]);
    assert.deepEqual(applyWork(character, 1, content).messages, []);
  });

  test('the report: a line of the grove, what was found, levels and the herbs revealed', () => {
    const character = newCharacter('mage', { level: 12, xp: 0 });
    const before = { level: 2, xp: 0 };
    // One level's work: from the 2nd to the 3rd.
    const after = workProfession(herbalism, before, 2 * herbalism.levelMinutes);
    const work = applyWork(character, 10, content);
    const report = gatheringReport(
      {
        minutes: 120,
        startedAt: 0,
        endsAt: 7200000,
        seed: 'r',
        found: { comfrey: 13 },
        before,
        after,
        character,
        xp: 10,
        work,
      },
      content,
    );
    assert.equal(report.kind, 'herbs');
    assert.equal(report.placeName, 'Systemowy Zagajnik');
    assert.ok(content.professionTexts.report.includes(report.line));
    assert.equal(report.gathered, 'Zebrano: 13 × Żywokost.');
    // All of it in the bag: herbs take no places (29.11.2026).
    assert.deepEqual(report.herbs, [{ id: 'comfrey', name: 'Żywokost', count: 13 }]);
    assert.equal(report.lost, undefined);
    assert.equal(after.level, 3);
    assert.deepEqual(report.revealed, ['mugwort']);
    assert.deepEqual(report.system, ['Osiągnięto poziom Zielarstwa: 3', `Zdobyto Mądrość: +${herbalism.statPerLevel}`, `Zdobyto Percepcję: +${herbalism.statPerLevel}`, 'System odsłania nowe zioło: Bylica']);
    // The 100th level brings the master's bonus with it; the next ones their statPerLevel alone, up to the 200th (825).
    const top = { level: 99, xp: 0 };
    const mastered = gatheringReport(
      { minutes: 480, startedAt: 0, endsAt: 1, seed: 'm', found: { comfrey: 1 }, before: top, after: workProfession(herbalism, top, 99 * herbalism.levelMinutes), character, xp: 0, work },
      content,
    );
    const last = herbalism.statPerLevel + herbalism.maxLevelBonus;
    assert.deepEqual(mastered.system.slice(0, 3), ['Osiągnięto poziom Zielarstwa: 100', `Zdobyto Mądrość: +${last}`, `Zdobyto Percepcję: +${last}`]);
    assert.ok(mastered.profession.xpToNext > 0);
    const past = (before) =>
      gatheringReport(
        { minutes: 480, startedAt: 0, endsAt: 1, seed: 'm', found: { comfrey: 1 }, before, after: workProfession(herbalism, before, before.level * herbalism.levelMinutes), character, xp: 0, work },
        content,
      );
    const per = herbalism.statPerLevel;
    assert.deepEqual(past({ level: 100, xp: 0 }).system.slice(0, 3), ['Osiągnięto poziom Zielarstwa: 101', `Zdobyto Mądrość: +${per}`, `Zdobyto Percepcję: +${per}`]);
    const ceiling = past({ level: 199, xp: 0 });
    assert.deepEqual(ceiling.system.slice(0, 3), ['Osiągnięto poziom Zielarstwa: 200', `Zdobyto Mądrość: +${per}`, `Zdobyto Percepcję: +${per}`]);
    assert.equal(ceiling.profession.xpToNext, 0);
  });

  test('herb quests come with the professions, name only known herbs and count what was gathered', () => {
    const character = newCharacter('warrior', { level: 12, classLevel: 14, professions: { herbalism: { level: 1, xp: 0 } } });
    const drawn = (hasProfessions, periodId) =>
      Array.from({ length: 40 }, (_, index) => drawQuests(periodId, { character, hasTable: true, hasProfessions, seed: `q${index}` }, content)).flat();
    assert.ok(!drawn(false, 'daily').some((quest) => quest.kind.startsWith('gather')));
    const daily = drawn(true, 'daily').filter((quest) => quest.kind === 'gather');
    assert.ok(daily.length > 0);
    assert.ok(daily.every((quest) => quest.target === 'comfrey' && quest.count === 12));
    assert.equal(questText(daily[0], content), 'Zbierz 12 sztuk Żywokostu.');
    // The week's 150 at level 12's share (weekly.curve).
    // …times the week's targetFactor, to the kind's step (761 C).
    const tuning = content.quests.kinds.find((kind) => kind.id === 'gatherAny').weekly;
    const step = tuning.step ?? 1;
    const factor = content.quests.periods.weekly.targetFactor ?? 1;
    const week = Math.max(step, Math.round((Math.round(150 * weekShare(12, 7, content)) * factor) / step) * step);
    const weekly = drawn(true, 'weekly').filter((quest) => quest.kind.startsWith('gather'));
    assert.ok(weekly.length > 0 && weekly.every((quest) => quest.kind === 'gatherAny' && quest.count === week));
    assert.equal(questText(weekly[0], content), `Zbierz łącznie ${week} ziół.`);
    const quests = {
      daily: { period: 'd', chest: false, quests: [{ kind: 'gather', target: 'comfrey', count: 12, progress: 5, claimed: false }] },
      weekly: { period: 'w', chest: false, quests: [{ kind: 'gatherAny', count: 60, progress: 0, claimed: false }] },
    };
    const moved = addQuestProgress(quests, { herbs: { comfrey: 9, mugwort: 4 } });
    assert.equal(moved.daily.quests[0].progress, 12);
    assert.equal(moved.weekly.quests[0].progress, 13);
  });

  test('the end of a gathering comes as a phone notification', () => {
    const activity = { kind: 'herbs', areaId: 'system-grove', endsAt: 2000 };
    const [due] = notificationsDue({ level: 12, activity, buildings: {}, queue: [] }, 1000, 3000, content);
    assert.equal(due.title, 'Koniec zbierania');
    assert.equal(due.body, 'Zbiór ziół zakończony: Systemowy Zagajnik. Raport czeka na odbiór.');
    assert.equal(due.url, '#/profesje/zielarstwo');
  });
});

describe('herbalism through the API', () => {
  const { server, call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'off' });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('zielarka'));
    await call('POST', '/api/character', { cookie, body: { name: 'Zielarka', classId: 'cleric', appearance: 'female' } });
  });

  const atLevel = async (level) => (await db()).prepare('UPDATE characters SET level = ?, xp = 0').bind(level).run();
  // Moves the current activity into the past, as if its time had passed.
  const finish = async () => (await db()).prepare('UPDATE activities SET started_at = started_at - 86400000, ends_at = ?').bind(Date.now() - 1).run();
  const gather = (body) => call('POST', '/api/professions/gather', { cookie, body });

  test('professions open at level 10', async () => {
    const before = await call('GET', '/api/character', { cookie });
    assert.equal(before.data.character.professions, null);
    assert.equal((await gather({ herbs: ['comfrey'], minutes: 60 })).status, 403);
    await atLevel(10);
    const { data } = await call('GET', '/api/character', { cookie });
    const { intro, list, gathering } = data.character.professions;
    // The System's words over the squares, which the narrator points at.
    assert.equal(intro, 'W czasie pracy postać nie wyrusza na wyprawy, a jej rany się goją. Każdy poziom profesji wzmacnia dwie statystyki. Rozwijać możesz wszystkie profesje, ale naraz pracujesz tylko w jednej.');
    assert.deepEqual(list.map((profession) => [profession.name, profession.level, profession.soon]), [
      ['Zielarstwo', 1, false],
      ['Alchemia', 1, false],
      ['Rzemiosło', 1, true],
      ['Górnictwo', 1, false],
      ['Jubilerstwo', 1, false],
      ['Rybołówstwo', 1, false],
      ['Rolnictwo', 1, false],
      ['Gotowanie', 1, false],
    ]);
    assert.equal(gathering.place.name, 'Systemowy Zagajnik');
    assert.equal(gathering.slots, 1);
    assert.deepEqual(gathering.herbs.map((herb) => herb.name ?? herb.hint), [
      'Żywokost',
      // The herbs of the mastery too (952.1), from the 100th level on.
      ...[3, 5, 8, 12, 16, 22, 28, 34, 40, 50, 65, 90, 100, 120, 140, 160, 180].map((level) => `Ukryte przez System do ${level}. poziomu Zielarstwa.`),
    ]);
  });

  // The code review (0.2.71): a body sent slowly gave the handler the time
  // of its first byte, so a gathering held from before an exploration ran
  // beside it, and a request held over midnight worked in the day gone.
  test('a request sent slowly works at the time it has come, not at its first byte', async () => {
    await atLevel(10);
    const encoder = new TextEncoder();
    let controller;
    const body = new ReadableStream({
      start(stream) {
        controller = stream;
        stream.enqueue(encoder.encode(' '));
      },
    });
    const held = server.fetch('/api/professions/gather', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body, duplex: 'half' });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const sent = Date.now();
    controller.enqueue(encoder.encode(JSON.stringify({ herbs: ['comfrey'], minutes: 60 })));
    controller.close();
    const answer = await held;
    assert.equal(answer.status, 201, await answer.clone().text());
    const { started_at: startedAt } = await (await db()).prepare('SELECT started_at FROM activities').first();
    assert.ok(startedAt >= sent - 100, `started ${sent - startedAt} ms before its body had come`);
  });

  test('a gathering checks the herbs and the time', async () => {
    await atLevel(10);
    assert.equal((await gather({ herbs: ['mugwort'], minutes: 60 })).data.error.code, 'unknown_herb');
    assert.equal((await gather({ herbs: ['comfrey', 'comfrey'], minutes: 60 })).data.error.code, 'invalid_herbs');
    await (await db()).prepare(`UPDATE characters SET professions = '{"herbalism":{"level":5,"xp":0}}'`).run();
    assert.equal((await gather({ herbs: ['comfrey', 'nettle'], minutes: 60 })).data.error.code, 'too_many_herbs');
    assert.equal((await gather({ herbs: ['nettle'], minutes: 45 })).data.error.code, 'invalid_duration');
    assert.equal((await gather({ herbs: ['nettle'], minutes: 490 })).data.error.code, 'invalid_duration');
    assert.equal((await gather({ herbs: ['nettle'], minutes: 480 })).status, 201);
  });

  // The code review, 13.11.2026: the start saved the HP rested so far with
  // no check that the character was still as read, so a healing potion
  // drunk at the same moment (or an Awatar's level that heals) was undone.
  // Here the potion lands right after the request read the character, at
  // its first write (the Encyklopedia's record, settleDiscoveries).
  test('a healing potion drunk while a gathering starts is not undone', async () => {
    await atLevel(10);
    const database = await db();
    // A herb in the bag the Encyklopedia has not written down yet: the
    // request writes it down first, before the start.
    await database.prepare(`UPDATE characters SET hp = 1, hp_at = ?, herbs = '{"comfrey":1}', discovered = '{}'`).bind(Date.now()).run();
    await database
      .prepare(
        `CREATE TRIGGER drunk_meanwhile AFTER UPDATE OF discovered ON characters
         BEGIN
           UPDATE characters SET hp = 40, version = version + 1 WHERE id = NEW.id;
         END`,
      )
      .run();
    try {
      const raced = await gather({ herbs: ['comfrey'], minutes: 60 });
      assert.equal(raced.status, 409, JSON.stringify(raced.data));
      assert.equal(raced.data.error.code, 'character_changed');
    } finally {
      await database.prepare('DROP TRIGGER IF EXISTS drunk_meanwhile').run();
    }
    assert.equal((await database.prepare('SELECT hp FROM characters').first()).hp, 40);
    assert.equal(await database.prepare('SELECT 1 FROM activities').first(), null);
    // Tried again, it starts, with the HP the potion gave.
    assert.equal((await gather({ herbs: ['comfrey'], minutes: 60 })).status, 201);
    assert.ok((await database.prepare('SELECT hp FROM characters').first()).hp >= 40);
  });

  test('while gathering the character rests, cannot explore, and the report brings herbs, XP and levels', async () => {
    await atLevel(10);
    await (await db()).prepare('UPDATE characters SET hp = 1').run();
    const started = await gather({ herbs: ['comfrey'], minutes: 150 });
    assert.equal(started.status, 201);
    const { character } = started.data;
    assert.equal(character.activity.kind, 'herbs');
    assert.equal(character.activity.placeName, 'Systemowy Zagajnik');
    assert.deepEqual(character.activity.herbs, [{ id: 'comfrey', name: 'Żywokost' }]);
    assert.ok(character.regen, 'HP keeps coming back while gathering');
    const hunt = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 1 } });
    assert.equal(hunt.status, 409);
    assert.equal(hunt.data.error.message, 'Postać zbiera zioła. Poczekaj na koniec zbierania.');

    // The hours of gathering pass for resting too.
    await finish();
    await (await db()).prepare('UPDATE characters SET hp_at = hp_at - 9000000').run();
    const claimed = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claimed.status, 200);
    const { report, character: after } = claimed.data;
    assert.equal(report.kind, 'herbs');
    const comfrey = report.herbs[0].count;
    assert.ok(comfrey >= 12 && comfrey <= 18, String(comfrey));
    // 150 minutes of work: L × levelMinutes a level (10 + 20 + 30 + 40 + 50 to the 6th since 0.3.87).
    const { level } = workProfession(herbalism, { level: 1, xp: 0 }, 150);
    assert.equal(report.profession.levelAfter, level);
    assert.deepEqual(report.revealed, content.herbs.filter((herb) => herb.level > 1 && herb.level <= level).map((herb) => herb.id));
    assert.ok(report.summary.xp > 0);
    assert.equal(after.activity, null);
    assert.deepEqual(after.herbs.map((herb) => [herb.name, herb.count]), [['Żywokost', comfrey]]);
    // Herbs take no places (29.11.2026).
    assert.equal(after.bagUsed, 0);
    assert.equal(after.professions.list[0].level, level);
    assert.equal(after.stats.find((stat) => stat.id === 'wisdom').sources.professions, (level - 1) * herbalism.statPerLevel);
    assert.ok(after.hp > 1);
    // The journal lists it with its summary.
    const { data } = await call('GET', '/api/reports', { cookie });
    assert.equal(data.reports[0].kind, 'herbs');
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).status, 409);
  });

  test('calling back early gives nothing, and Time Points skip the gathering', async () => {
    await atLevel(10);
    await gather({ herbs: ['comfrey'], minutes: 60 });
    assert.equal((await call('POST', '/api/hunts/cancel', { cookie })).status, 200);
    const { data } = await call('GET', '/api/character', { cookie });
    assert.equal(data.character.activity, null);
    assert.deepEqual(data.character.herbs, []);
    assert.equal(data.character.professions.list[0].xp, 0);

    await gather({ herbs: ['comfrey'], minutes: 10 });
    const skipped = await call('POST', '/api/time/skip', { cookie, body: { target: 'activity' } });
    assert.equal(skipped.status, 200);
    assert.equal(skipped.data.spent, 10);
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).data.report.kind, 'herbs');
  });

  // The author, 29.11.2026: „zioła muszą przestać zajmować miejsce w
  // plecaku”. Before, a full bag lost the herbs that did not fit.
  test('a bag full of items takes all that is gathered; herbs sell to the scrapper or go away', async () => {
    await atLevel(10);
    // Every place of the bag taken by items, and 15 Żywokost besides.
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    const { bagCapacity, bagUsed } = (await call('GET', '/api/character', { cookie })).data.character;
    for (let index = bagUsed; index < bagCapacity; index++) {
      await database
        .prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)')
        .bind(id, JSON.stringify({ base: 'ring', slot: 'ring', level: 1, rarity: 'common', affixes: [] }))
        .run();
    }
    await database.prepare(`UPDATE characters SET herbs = '{"comfrey":15}'`).run();
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.bagUsed, bagCapacity);
    await gather({ herbs: ['comfrey'], minutes: 480 });
    await finish();
    const { report, character } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    const found = report.herbs[0].count;
    assert.ok(found > 20, String(found));
    assert.equal(report.lost, undefined);
    assert.equal(report.herbs[0].lost, undefined);
    assert.equal(character.herbs[0].count, 15 + found);
    assert.equal(character.bagUsed, bagCapacity);

    const gold = character.gold;
    const sold = await call('POST', '/api/herbs/sell', { cookie, body: { herbId: 'comfrey', count: 5 } });
    assert.equal(sold.status, 200);
    assert.deepEqual(sold.data.sold, { count: 5, gold: 10 });
    assert.equal(sold.data.character.gold, gold + 10);
    assert.equal(sold.data.character.herbs[0].count, 10 + found);
    assert.equal((await call('POST', '/api/herbs/sell', { cookie, body: { herbId: 'comfrey', count: 11 + found } })).status, 400);
    const thrown = await call('POST', '/api/herbs/discard', { cookie, body: { herbId: 'comfrey', count: 10 + found } });
    assert.deepEqual(thrown.data.character.herbs, []);
    assert.equal(thrown.data.character.bagUsed, bagCapacity);
  });
});
