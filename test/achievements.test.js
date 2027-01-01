// Osiągnięcia z tytułami (1030; 1036.1–1036.2 accepted, the title only in
// the profile and the Ranking: 1036.3 B): the window's counts from what the
// character has; each achievement reached waits with its reward for
// "Odbierz", claimed once, alone or all together ("Odbierz wszystkie"), its
// title to wear once claimed (the author, 3.12.2026: „Niech Achievementy też
// się świecą żółtą kropką a nagrody będą ręcznie do odebrania”); how many
// wait, for the yellow dot; and the counts kept from the version that
// brought them.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import achievementsData from '../data/achievements.json' with { type: 'json' };
import englishAchievements from '../data/en/achievements.json' with { type: 'json' };
import professionsData from '../data/professions.json' with { type: 'json' };
import { achievementFact } from '../src/engine/achievements.js';
import { cardHomes } from '../src/engine/index.js';
import { featGains } from '../src/server/achievements.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const byId = Object.fromEntries(achievementsData.groups.flatMap((group) => group.list).map((one) => [one.id, one]));
// The rewards of the achievements `ids` together, of one kind.
const rewards = (ids, kind) => ids.reduce((sum, id) => sum + (byId[id].reward?.[kind] ?? 0), 0);

describe('the achievements (1036)', () => {
  // The fourth and fifth forms on, as in the game, for their achievements.
  const { call, db, signUp } = useServer({ FOURTH_EVOLUTION: 'on', FIFTH_EVOLUTION: 'on' });
  let cookie;
  const all = (view) => view.groups.flatMap((group) => group.list);
  // Without the Niebo życzeń's, which comes beside them on 31.12.2026 and stays
  // (newyear.test.js), so that they are as many on any day.
  const standing = (achievements) => all(achievements).filter((one) => one.id !== 'newyear-sky');
  const find = (view, id) => all(view).find((one) => one.id === id);
  const look = async () => (await call('GET', '/api/achievements', { cookie })).data;
  // Those waiting for "Odbierz", in the window's order.
  const ready = (view) => all(view).filter((one) => one.ready).map((one) => one.id);
  const claim = (id) => call('POST', '/api/achievements/claim', { cookie, body: { id } });
  const claimAll = () => call('POST', '/api/achievements/claim-all', { cookie, body: {} });
  const set = async (sql, ...values) => {
    const statement = (await db()).prepare(`UPDATE characters SET ${sql} WHERE name = 'Wytrwała'`);
    await (values.length > 0 ? statement.bind(...values) : statement).run();
  };
  const wallet = async () => {
    const row = await (await db()).prepare("SELECT time_points, system_points FROM characters WHERE name = 'Wytrwała'").first();
    return { timePoints: row.time_points, systemPoints: row.system_points };
  };
  // How many wait, as the dot reads it: from the character and its check.
  const dot = async () => [(await call('GET', '/api/character', { cookie })).data.achievementsWaiting, (await call('GET', '/api/achievements/waiting', { cookie })).data.achievementsWaiting];

  beforeEach(async () => {
    ({ cookie } = await signUp('osiagi'));
    await call('POST', '/api/character', { cookie, body: { name: 'Wytrwała', classId: 'mage', appearance: 'female' } });
  });

  test('twelve groups, none of their goals reached at first, with the words of the counts that begin now', async () => {
    const { achievements, achievementsWaiting } = await look();
    // All the data has but the retired and those of the parts of the game that
    // are off here (the Chata, the Mapa za Bramą).
    const off = achievementsData.groups.flatMap((group) => group.list).filter((one) => one.retired || one.switch);
    assert.equal(standing(achievements).length, Object.keys(byId).length - off.length);
    assert.ok(standing(achievements).length > 180);
    assert.deepEqual(achievements.groups.map((group) => group.id), achievementsData.groups.map((group) => group.id));
    assert.equal(find(achievements, 'league-warrior'), undefined);
    assert.equal(achievements.groups.find((group) => group.id === 'professions').list.length, 22);
    assert.ok(all(achievements).every((one) => !one.done && !one.ready));
    assert.deepEqual([achievements.waiting, achievementsWaiting], [0, 0]);
    assert.match(achievements.groups.find((group) => group.id === 'goods').since, /19\.12\.2026/);
    assert.equal(achievements.groups.find((group) => group.id === 'character').since, undefined);
    // While the sieges are there, its line says since when their orders count.
    const { since, sinceWith } = achievementsData.groups.find((group) => group.id === 'guild');
    assert.equal(achievements.groups.find((group) => group.id === 'guild').since, sinceWith.sieges);
    assert.ok(since.length > 20 && !since.includes('Oblężeni'));
    assert.equal(find(achievements, 'veteran').title, 'Weteranka');
    assert.equal(find(achievements, 'first-blood').since, true);
    assert.equal(find(achievements, 'veteran').since, false);
    // The steps of one chain, for the window to show the next of each: those of
    // one count, the forms, the lands, and as many professions at each level.
    assert.deepEqual(
      ['first-blood', 'one-million', 'first-form', 'apotheosis', 'bog-explorer', 'gods-threshold', 'many-hands', 'hands-of-gods', 'herbalist', 'miner'].map((id) => find(achievements, id).chain),
      ['monsters', 'monsters', 'form', 'form', 'land', 'land', 'professionsAt', 'professionsAt', 'professionLevel:herbalism', 'professionLevel:mining'],
    );
  });

  test('reached from what the character has, each waits for „Odbierz”: nothing given at a look, each reward once', async () => {
    await set('level = 201, class_level = 200, professions = ?', JSON.stringify({ mining: { level: 120, xp: 0 }, fishing: { level: 60, xp: 0 } }));
    const before = await wallet();
    const first = await look();
    // Górnictwo at 120 and Rybołówstwo at 60: the best profession's four,
    // the Górnik's and the Rybak's; the levels from the 10th to the 200th; the
    // lands up to the Łysogóry, with every place of the first three.
    const reached = [
      ...['apprentice', 'bald-explorer', 'bog-explorer', 'craftsman', 'dry-feet', 'every-tree', 'first-steps', 'fisher', 'hero', 'journeyman'],
      ...['master-craft', 'miner', 'old-hand', 'own-feet', 'pine-explorer', 'seasoned', 'veteran', 'wanderer'],
    ];
    assert.deepEqual(ready(first.achievements).sort(), reached);
    assert.ok(all(first.achievements).every((one) => !one.done));
    assert.deepEqual([first.achievements.waiting, first.achievementsWaiting], [18, 18]);
    // A goal reached shows its bar full until its claim.
    assert.deepEqual([find(first.achievements, 'veteran').count, find(first.achievements, 'veteran').target], [100, 100]);
    // Nothing given at a look, however often.
    await look();
    assert.deepEqual(await wallet(), before);
    // One claimed: its reward, its title to wear; the others still wait.
    const one = await claim('bald-explorer');
    assert.equal(one.status, 200);
    assert.deepEqual(one.data.claimed, [{ id: 'bald-explorer', name: 'Odkrywca Łysogór', title: 'Odkrywczyni Łysogór', reward: byId['bald-explorer'].reward }]);
    assert.deepEqual(one.data.reward, { timePoints: 100, systemPoints: 10 });
    assert.deepEqual(await wallet(), { timePoints: before.timePoints + 100, systemPoints: before.systemPoints + 10 });
    assert.deepEqual([find(one.data.achievements, 'bald-explorer').done, find(one.data.achievements, 'bald-explorer').ready], [true, false]);
    assert.deepEqual([one.data.achievements.waiting, one.data.achievementsWaiting], [17, 17]);
    assert.equal(one.data.character.name, 'Wytrwała');
    // Claimed once: again refused, and nothing more given.
    const again = await claim('bald-explorer');
    assert.deepEqual([again.status, again.data.error.code], [409, 'claimed']);
    assert.deepEqual(await wallet(), { timePoints: before.timePoints + 100, systemPoints: before.systemPoints + 10 });
    // One not reached, or none such, refused.
    const early = await claim('gladiator');
    assert.deepEqual([early.status, early.data.error.code], [409, 'not_reached']);
    const none = await claim('no-such-achievement');
    assert.deepEqual([none.status, none.data.error.code], [404, 'no_achievement']);
    assert.equal((await claim(7)).data.error.code, 'no_achievement');
    // All the rest at once, then nothing left to claim.
    const rest = await claimAll();
    assert.equal(rest.status, 200);
    const others = reached.filter((id) => id !== 'bald-explorer');
    assert.deepEqual(rest.data.claimed.map((each) => each.id).sort(), others);
    assert.deepEqual(rest.data.reward, { timePoints: rewards(others, 'timePoints'), systemPoints: rewards(others, 'systemPoints') });
    assert.deepEqual(await wallet(), { timePoints: before.timePoints + rewards(reached, 'timePoints'), systemPoints: before.systemPoints + 10 });
    assert.deepEqual([rest.data.achievements.waiting, rest.data.achievementsWaiting], [0, 0]);
    assert.deepEqual(all(rest.data.achievements).filter((each) => each.done).map((each) => each.id).sort(), reached);
    const empty = await claimAll();
    assert.deepEqual([empty.status, empty.data.error.code], [409, 'nothing_to_claim']);
    assert.deepEqual(await wallet(), { timePoints: before.timePoints + rewards(reached, 'timePoints'), systemPoints: before.systemPoints + 10 });
  });

  test('a title to wear only once its reward is claimed, in the profile and the Ranking', async () => {
    await set('level = 201');
    assert.deepEqual(ready((await look()).achievements), ['first-steps', 'own-feet', 'seasoned', 'veteran', 'old-hand', 'hero']);
    // Reached, not claimed: not yet a title.
    assert.equal((await call('POST', '/api/achievements/title', { cookie, body: { id: 'veteran' } })).data.error.code, 'invalid_title');
    assert.equal((await call('POST', '/api/achievements/title', { cookie, body: { id: 'gladiator' } })).data.error.code, 'invalid_title');
    await claim('veteran');
    const worn = await call('POST', '/api/achievements/title', { cookie, body: { id: 'veteran' } });
    assert.deepEqual([worn.data.achievements.worn, worn.data.achievements.wornId], ['Weteranka', 'veteran']);
    assert.equal((await call('GET', '/api/profile/Wytrwała', { cookie })).data.profile.title, 'Weteranka');
    const row = (await call('GET', '/api/ranking', { cookie })).data.rows.find((one) => one.name === 'Wytrwała');
    assert.equal(row.title, 'Weteranka');
    // And taken off.
    assert.equal((await call('POST', '/api/achievements/title', { cookie, body: { id: null } })).data.achievements.worn, null);
    assert.equal((await call('GET', '/api/profile/Wytrwała', { cookie })).data.profile.title, null);
  });

  // Before 3.12.2026 a look at the window gave the rewards: those given then
  // stay claimed, their titles still worn, and nothing is given again; the
  // new ones of the same count (0.6.26) wait as any other.
  test('those given at a look before stay claimed', async () => {
    await set("level = 201, achievements = ?, title = 'veteran'", JSON.stringify({ veteran: 1763000000000 }));
    const before = await wallet();
    const { achievements, achievementsWaiting } = await look();
    assert.deepEqual([find(achievements, 'veteran').done, find(achievements, 'veteran').ready], [true, false]);
    assert.deepEqual([achievements.waiting, achievementsWaiting, achievements.worn], [5, 5, 'Weteranka']);
    assert.equal((await claim('veteran')).data.error.code, 'claimed');
    const rest = await claimAll();
    const others = ['first-steps', 'own-feet', 'seasoned', 'old-hand', 'hero'];
    assert.deepEqual(rest.data.claimed.map((one) => one.id), others);
    assert.deepEqual(await wallet(), { ...before, timePoints: before.timePoints + rewards(others, 'timePoints') });
    assert.equal((await claimAll()).data.error.code, 'nothing_to_claim');
  });

  // „Wojownik ligi” retired on 3.12.2026, since the Oblężenia took the
  // league's place (the author: „to wywal zatem to osiągnięcie”): gone from
  // the window of one who never claimed it, its count reached or not; kept,
  // ticked, with its title, by one who did.
  test('a retired achievement: gone where never claimed, kept with its title where claimed', async () => {
    await set('feats = ?', JSON.stringify({ leagueWins: 30 }));
    const gone = await look();
    const before = standing(gone.achievements).length;
    assert.equal(find(gone.achievements, 'league-warrior'), undefined);
    assert.deepEqual([gone.achievements.waiting, gone.achievementsWaiting], [0, 0]);
    assert.equal((await claim('league-warrior')).data.error.code, 'not_reached');
    assert.equal((await claimAll()).data.error.code, 'nothing_to_claim');
    assert.equal((await call('POST', '/api/achievements/title', { cookie, body: { id: 'league-warrior' } })).data.error.code, 'invalid_title');
    await set("achievements = ?, title = 'league-warrior'", JSON.stringify({ 'league-warrior': 1763000000000 }));
    const kept = await look();
    assert.equal(standing(kept.achievements).length, before + 1);
    assert.deepEqual([find(kept.achievements, 'league-warrior').done, kept.achievements.worn, kept.achievements.wornId], [true, 'Wojowniczka Ligi', 'league-warrior']);
    assert.equal((await call('GET', '/api/profile/Wytrwała', { cookie })).data.profile.title, 'Wojowniczka Ligi');
    assert.equal((await claim('league-warrior')).data.error.code, 'claimed');
    // Taken off, worn again.
    await call('POST', '/api/achievements/title', { cookie, body: { id: null } });
    assert.equal((await call('POST', '/api/achievements/title', { cookie, body: { id: 'league-warrior' } })).data.achievements.worn, 'Wojowniczka Ligi');
  });

  // The yellow dot on Postać and its "Osiągnięcia": how many wait, told by
  // GET /api/character and by the light check of GET
  // /api/achievements/waiting, out once all are claimed.
  test('how many wait, for the dot: on while one waits, out once all are claimed', async () => {
    assert.deepEqual(await dot(), [0, 0]);
    await set('level = 201, professions = ?', JSON.stringify({ mining: { level: 30, xp: 0 } }));
    // The six of its level, Terminator, Czeladnik and the Górnik's.
    assert.deepEqual(await dot(), [9, 9]);
    await claim('veteran');
    assert.deepEqual(await dot(), [8, 8]);
    await claimAll();
    assert.deepEqual(await dot(), [0, 0]);
    // A new goal reached lights it again.
    await set('professions = ?', JSON.stringify({ mining: { level: 50, xp: 0 } }));
    assert.deepEqual(await dot(), [1, 1]);
  });

  // Two taps at once, or on two devices: the reward given once, the other
  // tap refused.
  test('two claims at once give the reward once', async () => {
    await set('level = 201');
    const before = await wallet();
    const answers = await Promise.all([claim('veteran'), claim('veteran')]);
    assert.deepEqual(answers.map((answer) => answer.status).sort(), [200, 409]);
    assert.deepEqual(await wallet(), { ...before, timePoints: before.timePoints + byId.veteran.reward.timePoints });
    // The rest of its level's by two "Odbierz wszystkie" at once: given once.
    const twice = await Promise.all([claimAll(), claimAll()]);
    assert.deepEqual(twice.map((answer) => answer.status).sort(), [200, 409]);
    const together = rewards(['first-steps', 'own-feet', 'seasoned', 'veteran', 'old-hand', 'hero'], 'timePoints');
    assert.deepEqual(await wallet(), { ...before, timePoints: before.timePoints + together });
    const both = await Promise.all([claimAll(), claim('veteran')]);
    assert.ok(both.every((answer) => answer.status === 409));
    assert.deepEqual(await wallet(), { ...before, timePoints: before.timePoints + together });
  });

  // Two achievements of one count, each of its own land, reached as an
  // exploration opens it: by the class level, not the character's
  // (moderator (poz. 263), 3.12.2026). Below the 275th class level the
  // Łysogóry's explorer only, from it Nawia's too.
  test('the explorers of the Łysogóry and of Nawia each count their own land, opened by the class level', async () => {
    const levelsTo = (level, classLevel) => set('level = ?, class_level = ?', level, classLevel);
    const explorers = (view) => ['bald-explorer', 'nav-explorer'].map((id) => [id, find(view.achievements, id).ready || find(view.achievements, id).done]);
    // The character's level alone opens no land.
    await levelsTo(400, 199);
    assert.deepEqual(explorers(await look()), [['bald-explorer', false], ['nav-explorer', false]]);
    await levelsTo(200, 274);
    assert.deepEqual(explorers(await look()), [['bald-explorer', true], ['nav-explorer', false]]);
    // A goal reached and lost again before its claim (the class level here,
    // the Arena's rating in the game) waits for its goal again.
    await levelsTo(400, 199);
    assert.deepEqual(explorers(await look()), [['bald-explorer', false], ['nav-explorer', false]]);
    await levelsTo(200, 274);
    await claim('bald-explorer');
    await levelsTo(200, 275);
    const reached = await look();
    assert.deepEqual(explorers(reached), [['bald-explorer', true], ['nav-explorer', true]]);
    assert.deepEqual(ready(reached.achievements).filter((id) => ['bald-explorer', 'nav-explorer'].includes(id)), ['nav-explorer']);
    assert.equal(find(reached.achievements, 'nav-explorer').title, 'Odkrywczyni Nawii');
    // Claimed, it stays so whatever comes after.
    await levelsTo(400, 199);
    assert.deepEqual(explorers(await look()), [['bald-explorer', true], ['nav-explorer', false]]);
  });

  // A place opened early in the Sala prób is open as on an exploration: the
  // first of the Drzewo Świata's, a class level before it.
  test('a land whose first place the Sala prób opened early is reached', async () => {
    const tree = (view) => find(view.achievements, 'tree-explorer').ready;
    await set('class_level = 349');
    assert.equal(tree(await look()), false);
    await set('trial_hall = ?', JSON.stringify({ early: 'rocky-cape' }));
    assert.equal(tree(await look()), true);
  });

  test('the counts kept from now on: creatures, champions, gold and the rest add up', async () => {
    const database = await db();
    const { id } = await database.prepare("SELECT id FROM characters WHERE name = 'Wytrwała'").first();
    for (const statement of featGains(database, id, { monsters: 60, champions: 2, gold: 900 })) await statement.run();
    for (const statement of featGains(database, id, { monsters: 45, gold: 0 })) await statement.run();
    const { achievements } = await look();
    assert.equal(find(achievements, 'beast-slayer').count, 105);
    assert.equal(find(achievements, 'champion-slayer').count, 2);
    assert.equal(find(achievements, 'rich').count, 900);
    assert.deepEqual(ready(achievements), ['first-blood', 'first-champion']);
    assert.equal((await claim('first-blood')).data.claimed[0].name, 'Pierwsza krew');
    assert.equal(find((await look()).achievements, 'first-blood').done, true);
  });

  // The smaller achievements of the Profesje (20.11.2026): the best
  // profession at 10, 25 and 50, many professions at 10 and 25, and each
  // profession at 25, each counting its own (professionLevel).
  test('the smaller ones of the Profesje: their counts, each claimed once with its reward', async () => {
    const timePoints = async () => (await wallet()).timePoints;
    const professionsAre = (levels) => set('professions = ?', JSON.stringify(levels));
    const profession = (view) => view.achievements.groups.find((group) => group.id === 'professions').list;
    const counts = (view) => Object.fromEntries(profession(view).map((one) => [one.id, [one.count, one.ready]]));
    await professionsAre({ herbalism: { level: 10, xp: 0 }, alchemy: { level: 10, xp: 0 }, crafting: { level: 25, xp: 40 }, mining: { level: 9, xp: 0 }, jewelcrafting: { level: 30, xp: 0 } });
    const before = await timePoints();
    const first = await look();
    assert.deepEqual(counts(first), {
      apprentice: [10, true],
      journeyman: [25, true],
      craftsman: [30, false],
      'master-craft': [30, false],
      grandmaster: [30, false],
      'nothing-left-to-learn': [30, false],
      'many-hands': [4, true],
      'little-of-everything': [4, false],
      'many-trades': [2, false],
      handy: [0, false],
      'eight-talents': [0, false],
      versatile: [0, false],
      'eight-times-master': [0, false],
      'hands-of-gods': [0, false],
      herbalist: [10, false],
      alchemist: [10, false],
      artisan: [25, true],
      miner: [9, false],
      jeweller: [25, true],
      fisher: [0, false],
      farmer: [0, false],
      cook: [0, false],
    });
    const claimed = (await claimAll()).data.claimed;
    assert.deepEqual(claimed.map((one) => one.name), ['Terminator', 'Czeladnik', 'Na wiele rąk', 'Rzemieślnik', 'Jubiler']);
    assert.deepEqual(claimed.map((one) => one.title), ['Terminatorka', 'Czeladniczka', 'Zaradna', 'Rzemieślniczka', 'Jubilerka']);
    assert.equal((await timePoints()) - before, 10 + 20 + 15 + 15 + 15);
    // Claimed once.
    assert.equal((await claimAll()).data.error.code, 'nothing_to_claim');
    assert.equal((await timePoints()) - before, 75);
    // Every profession at 25: the rest of those at 10 and 25, and each
    // profession's own; the best one is still below 50.
    await professionsAre(Object.fromEntries(['herbalism', 'alchemy', 'crafting', 'mining', 'jewelcrafting', 'fishing', 'farming', 'cooking'].map((id) => [id, { level: 25, xp: 0 }])));
    const second = await claimAll();
    assert.deepEqual(second.data.claimed.map((one) => one.name), ['Wszystkiego po trochu', 'Wiele fachów', 'Zielarz', 'Alchemik', 'Górnik', 'Rybak', 'Rolnik', 'Kucharz']);
    assert.equal((await timePoints()) - before, 75 + 25 + 40 + 6 * 15);
    assert.deepEqual(
      profession(second.data).filter((one) => !one.done).map((one) => one.id),
      ['craftsman', 'master-craft', 'grandmaster', 'nothing-left-to-learn', 'handy', 'eight-talents', 'versatile', 'eight-times-master', 'hands-of-gods'],
    );
    // A title of one, worn.
    const worn = await call('POST', '/api/achievements/title', { cookie, body: { id: 'cook' } });
    assert.equal(worn.data.achievements.worn, 'Kucharka');
  });

  // The forms of the class (0.6.26): each reached by the form chosen or any
  // after it, so the Przebudzenie (the third) is not lost with the fourth.
  test('the forms: each reached by its own stage or any after it', async () => {
    const forms = ['first-form', 'second-skin', 'awakening', 'ascension', 'apotheosis'];
    const reached = async () => {
      const { achievements } = await look();
      return forms.filter((id) => find(achievements, id).ready);
    };
    assert.deepEqual(await reached(), []);
    // The mage's first form, its second, its third, its fifth.
    await set("evolution = 'elementalist'");
    assert.deepEqual(await reached(), ['first-form']);
    await set("evolution = 'archmage'");
    assert.deepEqual(await reached(), ['first-form', 'second-skin']);
    await set("evolution = 'elemental-avatar'");
    assert.deepEqual(await reached(), ['first-form', 'second-skin', 'awakening']);
    await set("evolution = 'demiurge'");
    assert.deepEqual(await reached(), forms);
    assert.equal(find((await look()).achievements, 'apotheosis').title, 'Półbogini');
  });

  // The Kultywacja's level, the Bestiariusz's creatures met and a week of the
  // Arena ended on its podium (0.6.26).
  test('the Kultywacja, the Bestiariusz and the podium of the Arena', async () => {
    const database = await db();
    const { id } = await database.prepare("SELECT id FROM characters WHERE name = 'Wytrwała'").first();
    const met = Array.from({ length: 99 }, (_, index) => `creature-${index}`);
    await set('cultivation_level = 9, met = ?', JSON.stringify(met));
    await database.prepare("INSERT INTO arena_weeks (character_id, week, place, rating) VALUES (?, '2026-W40', 4, 1100)").bind(id).run();
    const ids = ['focus', 'observer', 'podium'];
    const counts = (view) => ids.map((one) => [find(view.achievements, one).count, find(view.achievements, one).ready]);
    assert.deepEqual(counts(await look()), [[9, false], [99, false], [0, false]]);
    await set('cultivation_level = 10, met = ?', JSON.stringify([...met, 'creature-99']));
    await database.prepare("INSERT INTO arena_weeks (character_id, week, place, rating) VALUES (?, '2026-W41', 2, 1180)").bind(id).run();
    assert.deepEqual(counts(await look()), [[10, true], [100, true], [1, true]]);
    const claimed = (await claimAll()).data.claimed;
    assert.deepEqual(claimed.map((one) => one.title), ['Ciekawska', 'Obserwatorka', 'Skupiona', 'Medalistka']);
  });

  // The goals of 0.8.114 (the author, 31.12.2026: „Można tych osiągnięć i w
  // ogole wielu innnych zrobić więcej.”): what the character has already
  // counts at once, from its Osada, its camp and its Najazdy.
  test('the Osada, the Warownia, the hours on explorations and the Najazdy count from what the character has', async () => {
    const database = await db();
    const { id } = await database.prepare("SELECT id FROM characters WHERE name = 'Wytrwała'").first();
    const ids = ['better-together', 'in-the-saddle', 'choice-for-life', 'one-of-us', 'half-settlement', 'first-acorn', 'under-the-crown', 'stone-walls', 'hundred-hours', 'uninvited-guest', 'not-this-time'];
    const counts = async () => Object.fromEntries((({ achievements }) => ids.map((one) => [one, find(achievements, one).count]))(await look()));
    assert.deepEqual(await counts(), Object.fromEntries(ids.map((one) => [one, 0])));
    // A friend at 1400 points, one short of it, a horse, one companion and two
    // privileges; the Warownia still on its way counts not yet.
    const settlement = { relations: { smith: 1400, tanner: 2100, groom: 1399 }, mount: 2, companions: [{ id: 'c1' }], oak: { leaves: ['a', 'b'] } };
    await set('settlement = ?, feats = ?', JSON.stringify(settlement), JSON.stringify({ huntMinutes: 5999 }));
    const now = Date.now();
    await database.prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, 'fortress', 1, ?, ?)").bind(id, now - 1000, now + 3600000).run();
    await database.prepare('INSERT INTO rifts (character_id, open, chosen_at, won, defended) VALUES (?, 1, ?, 12, 7)').bind(id, now).run();
    const first = await counts();
    assert.deepEqual(first, { 'better-together': 1, 'in-the-saddle': 2, 'choice-for-life': 2, 'one-of-us': 1, 'half-settlement': 2, 'first-acorn': 1, 'under-the-crown': 2, 'stone-walls': 0, 'hundred-hours': 99, 'uninvited-guest': 10, 'not-this-time': 7 });
    // The Rumak, any of the specialized ones (each the fourth), and the
    // Warownia standing.
    await set('settlement = ?, feats = ?', JSON.stringify({ ...settlement, mount: 6 }), JSON.stringify({ huntMinutes: 6000 }));
    await database.prepare('UPDATE buildings SET ends_at = ? WHERE character_id = ?').bind(now - 1, id).run();
    const { achievements } = await look();
    assert.deepEqual(['in-the-saddle', 'choice-for-life', 'stone-walls', 'hundred-hours', 'uninvited-guest'].map((one) => find(achievements, one).ready), [true, true, true, true, true]);
  });

  // Whole lands of cards, counted together (landsOfCards) and at least one
  // (landCards).
  test('the lands with every card count one by one', async () => {
    const database = await db();
    const { id } = await database.prepare("SELECT id FROM characters WHERE name = 'Wytrwała'").first();
    const homes = [...cardHomes(content)];
    const landOf = (name) => homes.filter(([, home]) => home.landName === name).map(([monster]) => monster);
    const give = async (list) => {
      for (const monster of list) await database.prepare('INSERT OR IGNORE INTO cards (character_id, monster_id, copies, created_at) VALUES (?, ?, 1, 0)').bind(id, monster).run();
    };
    await give(landOf('Skraj Puszczy'));
    await give(landOf('Torfowiska').slice(1));
    const one = (await look()).achievements;
    assert.deepEqual([find(one, 'card-sage').ready, find(one, 'three-lands').count], [true, 1]);
    await give(landOf('Torfowiska'));
    assert.equal(find((await look()).achievements, 'three-lands').count, 2);
  });

  // A count kept only when its condition holds: the last blow on Postrach
  // Krainy counts only for the one whose attack felled it.
  test('a count kept on a condition adds only when it holds', async () => {
    const database = await db();
    const { id } = await database.prepare("SELECT id FROM characters WHERE name = 'Wytrwała'").first();
    for (const statement of featGains(database, id, { bossFells: 1 }, { sql: 'name = ?', binds: ['Nikt'] })) await statement.run();
    assert.equal(find((await look()).achievements, 'final-blow').count, 0);
    for (const statement of featGains(database, id, { bossFells: 1 }, { sql: 'name = ?', binds: ['Wytrwała'] })) await statement.run();
    assert.deepEqual([find((await look()).achievements, 'final-blow').count, find((await look()).achievements, 'final-blow').ready], [1, true]);
  });
});

// The data: ids and titles of their own in both languages, and each
// profession's achievement at 25 counting its own profession.
describe('the achievements in the data', () => {
  test('ids and titles of their own, Polish and English; one at 25 for each profession', () => {
    const polish = achievementsData.groups.flatMap((group) => group.list);
    const english = Object.values(englishAchievements.groups).flatMap((group) => Object.entries(group.list).map(([id, one]) => ({ id, ...one })));
    assert.equal(new Set(polish.map((one) => one.id)).size, polish.length);
    assert.deepEqual(english.map((one) => one.id).sort(), polish.map((one) => one.id).sort());
    for (const list of [polish, english]) {
      const titles = list.flatMap((one) => [...new Set(one.title)]);
      assert.equal(new Set(titles).size, titles.length);
    }
    const single = polish.filter((one) => one.count === 'professionLevel');
    assert.deepEqual(
      single.map((one) => [one.profession, one.target, one.reward.timePoints]),
      professionsData.professions.map((one) => [one.id, 25, 15]),
    );
    assert.deepEqual(single.map(achievementFact), professionsData.professions.map((one) => `professionLevel:${one.id}`));
  });
});
