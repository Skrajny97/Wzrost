// Alchemia: brewing in the engine (recipes, time, lucky potions, price,
// report, quests and notifications) and through the API, where the
// professions show only with PROFESSIONS on. Since 1.12.2026 some recipes
// take beside the herbs an ingredient, a fish, a crop or a part, in place of
// the creatures' materials, the catalysts (DECISIONS.md, „Mikstury bez
// katalizatorów”).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  addQuestProgress,
  brewMinutes,
  brewPotions,
  brewingReport,
  drawQuests,
  weekShare,
  knownPotions,
  workProfession,
  mostPotions,
  notificationsDue,
  potionMinutes,
  potionIngredients,
  potionPrice,
  potionsDone,
  questText,
} from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const healing = content.potionsById['lesser-healing'];

describe('brewing in the engine', () => {
  test('a potion takes 10 minutes at level 1, each level 1% less, at most down to half', () => {
    assert.equal(potionMinutes(1, content), 10);
    assert.equal(potionMinutes(11, content), 9);
    assert.equal(potionMinutes(51, content), 5);
    assert.equal(potionMinutes(100, content), 5);
    // Alchemia goes on to the 200th (825), still at half the time.
    assert.equal(content.professionsById[content.brewing.profession].maxLevel, 200);
    assert.equal(potionMinutes(150, content), 5);
    assert.equal(potionMinutes(200, content), 5);
    assert.equal(brewMinutes(10, 2, content), 99);
    assert.equal(brewMinutes(1, 2, content), 10);
    assert.equal(brewMinutes(48, 1, content), 480);
    assert.equal(brewMinutes(72, 1, content), 720);
  });

  test('the recipes show with the level, and a brewing takes what the herbs and 12 hours allow', () => {
    assert.deepEqual(knownPotions(1, content).map((potion) => potion.id), ['lesser-healing']);
    assert.deepEqual(knownPotions(5, content).map((potion) => potion.id), ['lesser-healing', 'lesser-mana', 'lesser-speed']);
    assert.equal(mostPotions(healing, 1, { comfrey: 2 }, content), 0);
    assert.equal(mostPotions(healing, 1, { comfrey: 31 }, content), 10);
    assert.equal(mostPotions(healing, 1, { comfrey: 300 }, content), 72);
    assert.equal(mostPotions(healing, 51, { comfrey: 300 }, content), 100);
    assert.equal(mostPotions(healing, 51, { comfrey: 999 }, content), 144);
    for (const level of [2, 7, 33]) assert.ok(brewMinutes(mostPotions(healing, level, { comfrey: 999 }, content), level, content) <= 720);
  });

  test('potions come one after another, and each has 5% of a second one, the same for the first potions of a longer brewing', () => {
    assert.equal(potionsDone(12, 120, 0), 0);
    assert.equal(potionsDone(12, 120, 10 * 60000), 1);
    assert.equal(potionsDone(12, 120, 59 * 60000), 5);
    assert.equal(potionsDone(12, 120, 200 * 60000), 12);
    const runs = Array.from({ length: 200 }, (_, index) => brewPotions({ count: 40, seed: `b${index}` }, content));
    const share = runs.reduce((sum, run) => sum + run.bonus, 0) / (200 * 40);
    assert.ok(share > 0.03 && share < 0.07, String(share));
    assert.ok(runs.every((run) => run.count === 40 + run.bonus));
    for (let index = 0; index < 20; index++) {
      const short = brewPotions({ count: 10, seed: `c${index}` }, content).bonus;
      assert.ok(short <= brewPotions({ count: 30, seed: `c${index}` }, content).bonus);
    }
  });

  // The author, 1.12.2026: „Trzeba usunąć katalizatory z mikstur w miarę
  // sprawnie a najlepiej zastąpić je tak, by wymagać użycia części albo ryb
  // albo upraw”.
  test('the 18 recipes that took a creature\'s material take a fish, a crop or a part instead, a piece a potion', () => {
    assert.deepEqual(Object.fromEntries(content.potions.filter((potion) => potion.ingredients).map((potion) => [potion.id, potion.ingredients])), {
      antidote: { onion: 1 },
      speed: { eel: 1 },
      'stoneskin-brew': { scraps: 1 },
      'strength-brew': { rye: 1 },
      'focus-draught': { zander: 1 },
      'owl-draught': { trout: 1 },
      'bearskin-brew': { straps: 1 },
      'wolf-strength-brew': { wheat: 1 },
      'aconite-oil': { catfish: 1 },
      'burn-brew': { cabbage: 1 },
      'mistletoe-elixir': { fittings: 1 },
      'evil-eye-brew': { shards: 1 },
      'bison-hide-brew': { sturgeon: 1 },
      'aurochs-strength-brew': { buckwheat: 1 },
      'falcon-eye-draught': { salmon: 1 },
      'halny-wind-draught': { 'golden-carp': 1 },
      'henbane-oil': { 'water-catfish': 1 },
      'springwort-elixir': { amber: 1 },
    });
    assert.ok(content.potions.every((potion) => !('catalyst' in potion)));
    assert.ok(!('catalystStep' in content.brewing));
    // As many as the herbs and the ingredient allow, and the 12 hours.
    const antidote = content.potionsById.antidote;
    assert.equal(mostPotions(antidote, 18, { calamus: 30 }, content), 0);
    assert.equal(mostPotions(antidote, 18, { calamus: 30, onion: 4 }, content), 4);
    assert.equal(mostPotions(antidote, 18, { calamus: 30, onion: 400 }, content), 10);
    assert.equal(mostPotions(antidote, 18, { calamus: 3000, onion: 400 }, content), 86);
    assert.equal(mostPotions(antidote, 18, { onion: 400 }, content), 0);
    assert.deepEqual(potionIngredients(antidote, 4), { onion: 4 });
    assert.deepEqual(potionIngredients(healing, 4), {});
    // The scrapper's price is still the herbs' alone.
    assert.equal(potionPrice(antidote, content), 1.5 * 3 * content.herbsById.calamus.price);
  });

  test('a brewing begun with a rarer catalyst before 1.12.2026 keeps its share more of a potion\'s chance of one more', () => {
    const runs = Array.from({ length: 200 }, (_, index) => brewPotions({ count: 40, seed: `k${index}`, extraChance: 0.15 }, content));
    const share = runs.reduce((sum, run) => sum + run.bonus, 0) / (200 * 40);
    assert.ok(share > 0.17 && share < 0.23, String(share));
    assert.equal(brewPotions({ count: 10, seed: 'all', extraChance: 2 }, content).bonus, 10);
  });

  test('the scrapper pays 1.5 times the herbs of a potion', () => {
    assert.equal(potionPrice(healing, content), 9);
    assert.equal(potionPrice(content.potionsById['lesser-mana'], content), 13.5);
    assert.equal(potionPrice(content.potionsById['lesser-speed'], content), 18);
  });

  test('the report names the potions, the lucky ones and the recipes revealed', () => {
    const character = newCharacter('cleric', { level: 12 });
    const work = { level: 12, xp: 0, timePoints: 0, messages: [] };
    const report = brewingReport(
      {
        potion: healing,
        minutes: 120,
        startedAt: 0,
        endsAt: 7200000,
        seed: 's',
        made: { count: 13, bonus: 1 },
        stopped: false,
        before: { level: 2, xp: 50 },
        after: { level: 4, xp: 20 },
        character,
        xp: 30,
        work,
      },
      content,
    );
    assert.equal(report.kind, 'potions');
    assert.ok(content.brewing.texts.report.includes(report.line));
    assert.equal(report.brewed, 'Uwarzono: 13 × Mniejsza mikstura leczenia.');
    assert.equal(report.lucky, 'Szczęśliwe warzenie, dodatkowo: 1 × Mniejsza mikstura leczenia.');
    assert.equal(report.lost, undefined);
    assert.equal(report.stopped, null);
    assert.deepEqual(report.potion, { id: 'lesser-healing', name: 'Mniejsza mikstura leczenia', count: 13, bonus: 1 });
    assert.deepEqual(report.revealed, ['lesser-mana']);
    assert.deepEqual(report.system, [
      'Osiągnięto poziom Alchemii: 4',
      `Zdobyto Intelekt: +${2 * content.professionsById[content.brewing.profession].statPerLevel}`,
      `Zdobyto Mądrość: +${2 * content.professionsById[content.brewing.profession].statPerLevel}`,
      'System odsłania nowy przepis: Mniejsza mikstura many',
    ]);
  });

  test('a quest names a recipe only once the character can get its ingredient: a fish or a crop from level 25 (1.12.2026)', () => {
    const professions = { [content.brewing.profession]: { level: 60, xp: 0 } };
    const targets = (level) =>
      new Set(
        Array.from({ length: 60 }, (_, index) => drawQuests('daily', { character: { ...newCharacter('cleric', { level }), professions }, hasTable: true, hasProfessions: true, seed: `ing${index}` }, content))
          .flat()
          .filter((quest) => quest.kind === 'brew')
          .map((quest) => quest.target),
      );
    const fromLand = (id) => Boolean(content.fishById[id] || content.cropsById[id]);
    const needsLand = (id) => Object.keys(content.potionsById[id].ingredients ?? {}).some(fromLand);
    const young = targets(20);
    assert.ok(young.size > 0);
    assert.ok([...young].every((id) => !needsLand(id)), [...young].join(', '));
    // From level 25 Rybołówstwo and Rolnictwo are open, so their recipes come too.
    assert.ok([...targets(30)].some(needsLand));
  });

  test('narrator quests ask for known potions with professions only, and brewing moves them', () => {
    const character = newCharacter('cleric', { level: 12 });
    const drawn = (hasProfessions, periodId) =>
      Array.from({ length: 40 }, (_, index) => drawQuests(periodId, { character, hasTable: true, hasProfessions, seed: `q${index}` }, content)).flat();
    assert.ok(!drawn(false, 'daily').some((quest) => quest.kind.startsWith('brew')));
    const daily = drawn(true, 'daily').filter((quest) => quest.kind === 'brew');
    assert.ok(daily.length > 0);
    assert.ok(daily.every((quest) => quest.target === 'lesser-healing' && quest.count === 3));
    assert.equal(questText(daily[0], content), 'Uwarz 3 Mniejsze mikstury leczenia.');
    assert.equal(questText({ ...daily[0], count: 1 }, content), 'Uwarz 1 Mniejszą miksturę leczenia.');
    // The week's 40 at level 12's share (weekly.curve).
    // …times the week's targetFactor, to the kind's step (761 C).
    const tuning = content.quests.kinds.find((kind) => kind.id === 'brewAny').weekly;
    const step = tuning.step ?? 1;
    const factor = content.quests.periods.weekly.targetFactor ?? 1;
    const week = Math.max(step, Math.round((Math.round(40 * weekShare(12, 7, content)) * factor) / step) * step);
    const weekly = drawn(true, 'weekly').filter((quest) => quest.kind.startsWith('brew'));
    assert.ok(weekly.length > 0 && weekly.every((quest) => quest.kind === 'brewAny' && quest.count === week));
    assert.equal(questText(weekly[0], content), `Uwarz łącznie ${week} mikstur.`);
    const quests = {
      daily: { period: 'd', chest: false, quests: [{ kind: 'brew', target: 'lesser-healing', count: 3, progress: 1, claimed: false }] },
      weekly: { period: 'w', chest: false, quests: [{ kind: 'brewAny', count: 15, progress: 0, claimed: false }] },
    };
    const moved = addQuestProgress(quests, { potions: { 'lesser-healing': 4 } });
    assert.equal(moved.daily.quests[0].progress, 3);
    assert.equal(moved.weekly.quests[0].progress, 4);
  });

  test('the end of a brewing comes as a phone notification', () => {
    const activity = { kind: 'potions', areaId: 'system-workshop', endsAt: 2000 };
    const [due] = notificationsDue({ level: 12, activity, buildings: {}, queue: [] }, 1000, 3000, content);
    assert.equal(due.title, 'Koniec warzenia');
    assert.equal(due.body, 'Mikstury gotowe: Systemowa Pracownia. Raport czeka na odbiór.');
    assert.equal(due.url, '#/profesje/alchemia');
  });
});

describe('brewing through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on' });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('alchemiczka'));
    await call('POST', '/api/character', { cookie, body: { name: 'Alchemiczka', classId: 'mage', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 10, xp = 0').run();
  });

  const set = async (sql) => (await db()).prepare(`UPDATE characters SET ${sql}`).run();
  // Moves the current activity `minutes` into the past.
  const age = async (minutes) =>
    (await db()).prepare('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?').bind(minutes * 60000, minutes * 60000).run();
  const brew = (body) => call('POST', '/api/professions/brew', { cookie, body });
  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;

  test('the workshop shows the known recipe with its herbs, and the others hidden', async () => {
    await set(`herbs = '{"comfrey":31}'`);
    const { brewing } = (await character()).professions;
    assert.equal(brewing.place.name, 'Systemowa Pracownia');
    assert.equal(brewing.potionMinutes, 10);
    const [known, ...hidden] = brewing.recipes;
    assert.equal(known.name, 'Mniejsza mikstura leczenia');
    assert.deepEqual(known.herbs, [{ id: 'comfrey', name: 'Żywokost', need: 3, have: 31 }]);
    assert.equal(known.most, 10);
    // The System's recipes wait for their level, Jagna's rare ones for her
    // to teach them at a standing of the relation with her or of the
    // Bractwo Zielarzy's reputation (121 A, 682 A and C).
    const jagna = { 40: 'Zaufany', 44: 'Zaufany', 50: 'Zaufany', 60: 'Przyjaciel', 70: 'Przyjaciel', 75: 'Przyjaciel' };
    assert.deepEqual(
      hidden.map((recipe) => recipe.hint),
      // The recipes of the mastery too (952.2), from the 100th level on.
      [3, 5, 10, 14, 18, 24, 26, 32, 36, 40, 44, 45, 48, 50, 52, 55, 60, 65, 70, 75, 90, 100, 105, 110, 120, 130, 140, 150, 165, 180].map((level) =>
        jagna[level]
          ? `Rzadki przepis Jagny: od stopnia ${jagna[level]} w relacji z Jagną albo w reputacji Bractwa Zielarzy, i od ${level}. poziomu Alchemii.`
          : `Ukryte przez System do ${level}. poziomu Alchemii.`,
      ),
    );
  });

  test('a brewing checks the recipe, the herbs and the count, and takes the herbs at the start', async () => {
    assert.equal((await brew({ recipe: 'lesser-healing', count: 1 })).data.error.code, 'no_herbs');
    await set(`herbs = '{"comfrey":31,"mugwort":9}'`);
    assert.equal((await brew({ recipe: 'lesser-mana', count: 1 })).data.error.code, 'unknown_recipe');
    assert.equal((await brew({ recipe: 'lesser-healing', count: 0 })).data.error.code, 'invalid_count');
    assert.equal((await brew({ recipe: 'lesser-healing', count: 11 })).data.error.code, 'invalid_count');
    await set('hp = 1');
    const started = await brew({ recipe: 'lesser-healing', count: 10 });
    assert.equal(started.status, 201);
    const { activity, herbs, regen } = started.data.character;
    assert.equal(activity.kind, 'potions');
    assert.equal(activity.placeName, 'Systemowa Pracownia');
    assert.deepEqual(activity.potion, { id: 'lesser-healing', name: 'Mniejsza mikstura leczenia' });
    assert.equal(activity.count, 10);
    assert.equal(activity.minutes, 100);
    assert.deepEqual(herbs.map((herb) => [herb.id, herb.count]), [['comfrey', 1], ['mugwort', 9]]);
    assert.ok(regen, 'HP keeps coming back while brewing');
    const hunt = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 1 } });
    assert.equal(hunt.data.error.message, 'Postać warzy mikstury. Poczekaj na koniec warzenia.');
    assert.equal((await brew({ recipe: 'lesser-healing', count: 1 })).status, 409);
    // The bag stays at hand during the work (the author: "Niech system
    // pozwala na Wymianę i różne działania na przedmiotach w czasie zbierania
    // ziół itp."): the herbs left can be sold.
    assert.equal((await call('POST', '/api/herbs/sell', { cookie, body: { herbId: 'mugwort', count: 1 } })).status, 200);
  });

  // 1272 (26.11.2026): using a potion takes only the character's level,
  // brewing it still the potion's level of Alchemia.
  test('brewing still needs Alchemia at the potion’s level, though the character may already drink the potion', async () => {
    await set(`herbs = '{"comfrey":4,"plantain":4}', potions = '{"healing":1}', hp = 1, hp_at = ${Date.now()}`);
    assert.equal((await brew({ recipe: 'healing', count: 1 })).data.error.code, 'unknown_recipe');
    assert.equal((await call('POST', '/api/potions/drink', { cookie, body: { potionId: 'healing' } })).status, 200);
    await set(`professions = '{"alchemy":{"level":10,"xp":0}}'`);
    assert.equal((await brew({ recipe: 'healing', count: 1 })).status, 201);
  });

  test('the report brings the potions, the profession\'s levels and the character\'s XP', async () => {
    await set(`herbs = '{"comfrey":36}'`);
    await brew({ recipe: 'lesser-healing', count: 12 });
    await age(120);
    const claimed = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claimed.status, 200);
    const { report, character: after } = claimed.data;
    assert.equal(report.kind, 'potions');
    assert.equal(report.minutes, 120);
    assert.equal(report.potion.count, 12 + report.potion.bonus);
    assert.equal(report.stopped, null);
    // Two hours of Alchemia from its first level (L × levelMinutes a level).
    const alchemy = workProfession(content.professionsById.alchemy, { level: 1, xp: 0 }, 120);
    assert.equal(report.profession.levelAfter, alchemy.level);
    assert.deepEqual(report.revealed, knownPotions(alchemy.level, content).map((potion) => potion.id).filter((id) => id !== 'lesser-healing'));
    assert.ok(report.summary.xp > 0);
    assert.equal(after.activity, null);
    assert.deepEqual(after.herbs, []);
    assert.deepEqual(after.potions.map((potion) => [potion.name, potion.count, potion.price]), [['Mniejsza mikstura leczenia', report.potion.count, 9]]);
    // Potions take no places since 15.12.2026.
    assert.equal(after.bagUsed, 0);
    assert.equal(after.professions.list[1].level, alchemy.level);
    assert.equal(after.stats.find((stat) => stat.id === 'intellect').sources.professions, (alchemy.level - 1) * content.professionsById[content.brewing.profession].statPerLevel);
    const { data } = await call('GET', '/api/reports', { cookie });
    assert.equal(data.reports[0].kind, 'potions');
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).status, 409);
  });

  test('called back early, the character keeps the potions done and gets the herbs for the rest', async () => {
    await set(`herbs = '{"comfrey":40}'`);
    await brew({ recipe: 'lesser-healing', count: 2 });
    const none = await call('POST', '/api/hunts/cancel', { cookie });
    assert.equal(none.status, 200);
    assert.equal(none.data.report, null);
    assert.deepEqual(none.data.character.herbs.map((herb) => herb.count), [40]);
    assert.equal(none.data.character.professions.list[1].xp, 0);

    await brew({ recipe: 'lesser-healing', count: 12 });
    await age(35);
    const stopped = await call('POST', '/api/hunts/cancel', { cookie });
    const { report, character: after } = stopped.data;
    assert.equal(report.kind, 'potions');
    assert.equal(report.minutes, 35);
    assert.equal(report.potion.count, 3 + report.potion.bonus);
    assert.equal(report.stopped, 'Warzenie przerwane. Składniki na resztę mikstur wróciły na swoje miejsce.');
    assert.equal(report.profession.xp, 35);
    assert.equal(after.activity, null);
    assert.deepEqual(after.herbs.map((herb) => herb.count), [40 - 9]);
    assert.equal(after.potions[0].count, report.potion.count);
    assert.equal((await call('GET', '/api/reports', { cookie })).data.reports[0].kind, 'potions');
  });

  // The author, 29.11.2026: „zioła muszą przestać zajmować miejsce w
  // plecaku”. "Przerwij warzenie" with a bag full of items gives the herbs
  // for the rest back at once (before, it waited for room, 927 A).
  test('stopped with a bag full of items, the herbs for the rest come back: they take no places', async () => {
    await set(`herbs = '{"comfrey":6}'`);
    assert.equal((await brew({ recipe: 'lesser-healing', count: 2 })).status, 201);
    const view = await character();
    assert.deepEqual(view.herbs, []);
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    for (let left = view.bagCapacity - view.bagUsed; left > 0; left--) {
      await database
        .prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)')
        .bind(id, JSON.stringify({ base: 'ring', slot: 'ring', level: 1, rarity: 'common', affixes: [] }))
        .run();
    }
    assert.equal((await character()).bagUsed, view.bagCapacity);
    const stopped = await call('POST', '/api/hunts/cancel', { cookie });
    assert.equal(stopped.status, 200, JSON.stringify(stopped.data));
    assert.equal(stopped.data.report, null);
    assert.equal(stopped.data.character.activity, null);
    assert.deepEqual(stopped.data.character.herbs.map((herb) => herb.count), [6]);
    assert.equal(stopped.data.character.bagUsed, stopped.data.character.bagCapacity);
  });

  // The ingredient beside the herbs (1.12.2026): a crop of the Spiżarnia.
  test('a recipe with an ingredient shows it like the herbs, takes a piece a potion at the start, refuses too few and gives back the rest when stopped', async () => {
    await set(`professions = '{"alchemy":{"level":18,"xp":0}}', herbs = '{"calamus":60}', pantry = '{"onion":5,"turnip":2}'`);
    const stored = async (column) => JSON.parse((await (await db()).prepare(`SELECT ${column} FROM characters`).first())[column]);
    const recipe = async () => (await character()).professions.brewing.recipes.find((one) => one.id === 'antidote');
    const shown = await recipe();
    assert.deepEqual(shown.herbs, [{ id: 'calamus', name: 'Tatarak', need: 3, have: 60 }]);
    assert.deepEqual(shown.ingredients, [{ id: 'onion', name: 'Cebula', need: 1, have: 5, group: 'crop' }]);
    assert.equal(shown.most, 5);
    assert.ok(!('catalyst' in shown));
    // A recipe of herbs alone has none.
    assert.deepEqual((await character()).professions.brewing.recipes.find((one) => one.id === 'lesser-healing').ingredients, []);
    assert.equal((await brew({ recipe: 'antidote', count: 6 })).data.error.code, 'invalid_count');

    // Without the ingredient, a clear refusal, the herbs first.
    await set(`pantry = '{"turnip":2}'`);
    assert.equal((await recipe()).most, 0);
    const refused = await brew({ recipe: 'antidote', count: 1 });
    assert.deepEqual([refused.status, refused.data.error.code, refused.data.error.message], [409, 'no_ingredient', 'Brakuje składnika na tę miksturę: Cebula.']);
    await set(`herbs = '{"calamus":2}'`);
    assert.equal((await brew({ recipe: 'antidote', count: 1 })).data.error.code, 'no_herbs');

    // All the pieces at the start, and all back when stopped before the first potion.
    await set(`herbs = '{"calamus":60}', pantry = '{"onion":5,"turnip":2}'`);
    const started = await brew({ recipe: 'antidote', count: 4 });
    assert.equal(started.status, 201, JSON.stringify(started.data));
    assert.deepEqual(await stored('pantry'), { onion: 1, turnip: 2 });
    assert.deepEqual(await stored('herbs'), { calamus: 48 });
    const back = await call('POST', '/api/hunts/cancel', { cookie });
    assert.equal(back.data.report, null);
    assert.deepEqual(await stored('pantry'), { onion: 5, turnip: 2 });
    assert.deepEqual(await stored('herbs'), { calamus: 60 });

    // Stopped halfway, the pieces for the potions not brewed come back:
    // 4 potions of 8.3 minutes at the 18th level, 2 done after 17 minutes.
    await brew({ recipe: 'antidote', count: 4 });
    await age(17);
    const half = await call('POST', '/api/hunts/cancel', { cookie });
    assert.equal(half.data.report.potion.count, 2 + half.data.report.potion.bonus);
    assert.equal(half.data.report.stopped, 'Warzenie przerwane. Składniki na resztę mikstur wróciły na swoje miejsce.');
    assert.deepEqual(await stored('pantry'), { onion: 3, turnip: 2 });
    assert.deepEqual(await stored('herbs'), { calamus: 54 });

    // A whole brewing uses a piece a potion.
    await brew({ recipe: 'antidote', count: 3 });
    await age(600);
    const claimed = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claimed.data.report.potion.count, 3 + claimed.data.report.potion.bonus);
    assert.deepEqual(await stored('pantry'), { turnip: 2 });
    assert.deepEqual(await stored('herbs'), { calamus: 45 });
  });

  test('a part of the Warsztat as the ingredient comes from the parts and goes back to them', async () => {
    await set(`professions = '{"alchemy":{"level":26,"xp":0}}', herbs = '{"arnica":30}', parts = '{"scraps":3,"straps":2}'`);
    const parts = async () => JSON.parse((await (await db()).prepare('SELECT parts FROM characters').first()).parts);
    const shown = (await character()).professions.brewing.recipes.find((one) => one.id === 'stoneskin-brew');
    assert.deepEqual(shown.ingredients, [{ id: 'scraps', name: 'Ścinki', need: 1, have: 3, group: 'part' }]);
    assert.equal(shown.most, 3);
    assert.equal((await brew({ recipe: 'stoneskin-brew', count: 4 })).data.error.code, 'invalid_count');
    assert.equal((await brew({ recipe: 'stoneskin-brew', count: 3 })).status, 201);
    assert.deepEqual(await parts(), { straps: 2 });
    assert.equal((await brew({ recipe: 'stoneskin-brew', count: 1 })).status, 409);
    await call('POST', '/api/hunts/cancel', { cookie });
    assert.deepEqual(await parts(), { straps: 2, scraps: 3 });
    await set(`parts = '{"straps":2}'`);
    const refused = await brew({ recipe: 'stoneskin-brew', count: 1 });
    assert.deepEqual([refused.data.error.code, refused.data.error.message], ['no_ingredient', 'Brakuje składnika na tę miksturę: Ścinki.']);
  });

  test('the Awatar Systemu takes a fish from the Spiżarnia as the character does, and gives back what it did not use', async () => {
    await set(`gold = 10000, professions = '{"alchemy":{"level":24,"xp":0}}', herbs = '{"nettle":20,"arnica":10}', pantry = '{"eel":3,"roach":2}'`);
    assert.equal((await call('POST', '/api/avatar/buy', { cookie })).status, 200);
    const pantry = async () => JSON.parse((await (await db()).prepare('SELECT pantry FROM characters').first()).pantry);
    assert.deepEqual((await character()).professions.brewing.recipes.find((one) => one.id === 'speed').ingredients, [{ id: 'eel', name: 'Węgorz', need: 1, have: 3, group: 'fish' }]);
    const started = await brew({ recipe: 'speed', count: 3, avatar: true });
    assert.equal(started.status, 201, JSON.stringify(started.data));
    assert.equal(started.data.character.professions.avatar.activity.kind, 'potions');
    assert.deepEqual(await pantry(), { roach: 2 });
    // Nothing left for the character's own brewing.
    assert.equal((await brew({ recipe: 'speed', count: 1 })).data.error.code, 'no_ingredient');
    const back = await call('POST', '/api/avatar/cancel', { cookie });
    assert.equal(back.data.report, null);
    assert.deepEqual(await pantry(), { roach: 2, eel: 3 });
    await brew({ recipe: 'speed', count: 2, avatar: true });
    await (await db()).prepare('UPDATE avatar_activities SET started_at = started_at - ?, ends_at = ends_at - ?').bind(600 * 60000, 600 * 60000).run();
    const claimed = await call('POST', '/api/avatar/claim', { cookie });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data));
    assert.equal(claimed.data.report.avatar, true);
    assert.equal(claimed.data.report.potion.count, 2 + claimed.data.report.potion.bonus);
    assert.deepEqual(await pantry(), { roach: 2, eel: 1 });
  });

  // A brewing begun with a catalyst before 1.12.2026 (its options as they
  // were saved then: the catalyst's key and count, no ingredients) finishes
  // as it would have: its catalysts not used back among the materials, and
  // its grade's chance more of an extra potion. Since #295 the catalyst of
  // a creature's own material comes back as the universal material of its
  // rarity, as the stack in the bag does.
  test('a brewing begun with a catalyst before the change finishes as it would have', async () => {
    await set(`professions = '{"alchemy":{"level":18,"xp":0}}', herbs = '{"calamus":120}', pantry = '{"onion":40}'`);
    const materials = async () => JSON.parse((await (await db()).prepare('SELECT materials FROM characters').first()).materials);
    // As the old start left it: the catalyst taken, the onions not.
    const legacy = async (count) => {
      assert.equal((await brew({ recipe: 'antidote', count })).status, 201);
      await (await db())
        .prepare(`UPDATE activities SET seed = 'dawny', options = json_set(json_remove(options, '$.ingredients'), '$.catalyst', json(?))`)
        .bind(JSON.stringify({ key: 'viper-scales:epic', count }))
        .run();
      await set(`pantry = '{"onion":40}', materials = '{"viper-scales:epic":1}'`);
    };
    // Stopped before the first potion: all its catalysts back.
    await legacy(20);
    assert.equal((await call('POST', '/api/hunts/cancel', { cookie })).data.report, null);
    assert.deepEqual(await materials(), { 'material:epic': 21 });
    assert.deepEqual(JSON.parse((await (await db()).prepare('SELECT pantry FROM characters').first()).pantry), { onion: 40 });

    // Stopped halfway: 10 of 20 potions of 8.3 minutes after 83 minutes,
    // drawn with 3 grades × 15% more chance of one more, and the catalysts
    // of the other 10 back.
    await legacy(20);
    await age(83);
    const { report } = (await call('POST', '/api/hunts/cancel', { cookie })).data;
    const expected = brewPotions({ count: 10, seed: 'dawny', extraChance: 0.45, level: 18 }, content);
    assert.notEqual(expected.bonus, brewPotions({ count: 10, seed: 'dawny', level: 18 }, content).bonus);
    assert.deepEqual([report.potion.count, report.potion.bonus], [expected.count, expected.bonus]);
    assert.deepEqual(await materials(), { 'material:epic': 11 });
  });

  test('Time Points skip a brewing', async () => {
    await set(`herbs = '{"comfrey":3}'`);
    await brew({ recipe: 'lesser-healing', count: 1 });
    const skipped = await call('POST', '/api/time/skip', { cookie, body: { target: 'activity' } });
    assert.equal(skipped.status, 200);
    assert.equal(skipped.data.spent, 10);
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).data.report.kind, 'potions');
  });

  // Potions take no places since 15.12.2026 (the author: „nie będą liczone
  // do pojemności plecaka”), so a bag full of items keeps every potion brewed.
  test('a bag full of items keeps every potion; potions sell to the scrapper or go away', async () => {
    const view = await character();
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    for (let left = view.bagCapacity - view.bagUsed; left > 0; left--) {
      await database
        .prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)')
        .bind(id, JSON.stringify({ base: 'ring', slot: 'ring', level: 1, rarity: 'common', affixes: [] }))
        .run();
    }
    await set(`herbs = '{"comfrey":30}', potions = '{"lesser-healing":20}'`);
    assert.equal((await character()).bagUsed, view.bagCapacity);
    await brew({ recipe: 'lesser-healing', count: 1 });
    await age(10);
    const { report, character: after } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    assert.ok(report.potion.count > 0);
    assert.equal(report.lost, undefined);
    assert.equal(after.potions[0].count, 20 + report.potion.count);
    assert.equal(after.bagUsed, view.bagCapacity);

    const gold = after.gold;
    const sold = await call('POST', '/api/potions/sell', { cookie, body: { potionId: 'lesser-healing', count: 5 } });
    assert.equal(sold.status, 200);
    assert.deepEqual(sold.data.sold, { count: 5, gold: 45 });
    assert.equal(sold.data.character.gold, gold + 45);
    const left = 20 + report.potion.count - 5;
    assert.equal(sold.data.character.potions[0].count, left);
    assert.equal((await call('POST', '/api/potions/sell', { cookie, body: { potionId: 'lesser-healing', count: left + 1 } })).status, 400);
    assert.equal((await call('POST', '/api/potions/sell', { cookie, body: { potionId: 'lesser-mana', count: 1 } })).status, 404);
    const thrown = await call('POST', '/api/potions/discard', { cookie, body: { potionId: 'lesser-healing', count: left } });
    assert.deepEqual(thrown.data.character.potions, []);
    assert.equal(thrown.data.character.bagUsed, view.bagCapacity);
  });
});
