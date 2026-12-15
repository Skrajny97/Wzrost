// Hunts and reports, and the Kowadło through the API: a part of the game's tests split out of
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


describe('hunts and reports', () => {
  let cookie;
  beforeEach(async () => {
    cookie = await signUp();
    await newCharacter(cookie, 'cleric');
  });

  test('options show a threat level for every open inner region and duration', async () => {
    // Without a choice: the inner region of each region that fits the level, if it is open.
    const { status, data } = await call('GET', '/api/hunts/options', { cookie });
    assert.equal(status, 200);
    assert.deepEqual(data.areas.map((area) => area.id), ['windfalls-edge']);
    // Each length the character may go on, no longer one (#335): at level 1
    // up to half an hour.
    const steps = Object.keys(data.areas[0].threat);
    assert.deepEqual(steps, ['1', '5', '10', '15', '20', '25', '30']);
    assert.equal(data.areas[0].threat['5'], 'low');

    const one = await call('GET', '/api/hunts/options?area=windfalls-edge', { cookie });
    assert.deepEqual(one.data.areas.map((area) => area.id), ['windfalls-edge']);
    assert.deepEqual(one.data.areas[0].threat, data.areas[0].threat);
    assert.equal((await call('GET', '/api/hunts/options?area=moon', { cookie })).status, 400);
    const locked = await call('GET', '/api/hunts/options?area=boar-thicket', { cookie });
    assert.equal(locked.status, 403);
    assert.equal(locked.data.error.code, 'area_locked');

    // The class level opens places above the character's level too.
    await (await db()).prepare('UPDATE characters SET class_level = 20').run();
    const far = await call('GET', '/api/hunts/options?area=boar-thicket', { cookie });
    assert.equal(far.data.areas[0].threat['1'], 'very-high');
  });

  test('inner regions open with the class level, lower ones stay open', async () => {
    const locked = await call('POST', '/api/hunts', { cookie, body: { areaId: 'fox-ravines', minutes: 5 } });
    assert.equal(locked.status, 403);
    assert.equal(locked.data.error.code, 'area_locked');
    assert.equal(locked.data.error.message, 'To miejsce odblokujesz na poziomie klasy 5.');
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'mossy-boulders', minutes: 5 } })).status, 403);

    // A level 20 character with class level 22 may go to the first place of all.
    await (await db()).prepare('UPDATE characters SET level = 20, class_level = 22').run();
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'mossy-boulders', minutes: 5 } })).status, 403);
    const easy = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    assert.equal(easy.status, 201);
    assert.equal(easy.data.character.activity.areaId, 'windfalls-edge');
  });

  test('a hunt runs on server time and pays out once, after it ends', async () => {
    const start = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    assert.equal(start.status, 201);
    const activity = start.data.character.activity;
    assert.deepEqual([activity.areaName, activity.regionName], ['Skraj Wiatrołomów', 'Wiatrołomy']);
    assert.equal(activity.endsAt - activity.startedAt, 30 * 60000);
    assert.equal(activity.finished, false);

    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } })).data.error.code, 'busy');
    assert.equal((await call('POST', '/api/character/points/auto', { cookie })).data.error.code, 'busy');
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).data.error.code, 'not_finished');

    await finishHunt();
    const [first, second] = await Promise.all([
      call('POST', '/api/hunts/claim', { cookie }),
      call('POST', '/api/hunts/claim', { cookie }),
    ]);
    const claims = [first, second].sort((a, b) => a.status - b.status);
    assert.equal(claims[0].status, 200);
    assert.equal(claims[1].status, 409);
    // The one that loses the race finds the report claimed, the exploration
    // gone, or the character changed under it (a 409 each way, no payout).
    assert.ok(['already_claimed', 'no_activity', 'character_changed'].includes(claims[1].data.error.code), claims[1].data.error.code);

    const { report, character } = claims[0].data;
    assert.deepEqual([report.areaId, report.areaName, report.regionName], ['windfalls-edge', 'Skraj Wiatrołomów', 'Wiatrołomy']);
    assert.ok(['success', 'escaped'].includes(report.result));
    assert.ok(report.summary.xp > 0);
    assert.equal(report.summary.classXp, report.summary.xp);
    assert.ok(report.fights[report.keyFight.index].events.length > 0);
    assert.ok(report.fights.every((fight) => fight.allies.length === 1 && fight.enemies.length >= 1));
    assert.equal(character.activity, null);
    assert.equal(character.gold, supply.gold + report.summary.gold);
    // Levels and class levels bring Time Points, on top of the narrator's.
    assert.equal(character.timePoints, content.balance.timePoints.start + report.summary.timePoints);
    // The first weapon goes straight into the empty slot, the rest into the bag.
    assert.ok(character.equipment.weapon);
    const worn = Object.values(character.equipment).filter(Boolean).length;
    assert.equal(character.bag.length + worn, report.items.length);
    assert.ok(report.system.some((line) => line.startsWith('Założono od razu: ')));
    assert.equal(character.level > 1 || character.xp === report.summary.xp, true);
    assert.equal(report.fights.length, report.summary.fights);

    const journal = await call('GET', '/api/reports', { cookie });
    assert.equal(journal.data.reports.length, 1);
    assert.equal(journal.data.reports[0].id, report.id);
    const again = await call('GET', `/api/reports/${report.id}`, { cookie });
    assert.deepEqual(again.data.report.summary, report.summary);
    assert.equal((await call('GET', '/api/reports/999999', { cookie })).status, 404);
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).data.error.code, 'no_activity');
  });

  test('the claim keeps only the 50 newest reports', async () => {
    const database = await db();
    await database
      .prepare(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 55)
         INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data)
         SELECT (SELECT id FROM characters), 'old:' || i, 'hunt', i, '{}', '{}' FROM n`,
      )
      .run();
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    await finishHunt();
    const { data } = await call('POST', '/api/hunts/claim', { cookie });
    const rows = await database.prepare('SELECT COUNT(*) AS count, MAX(id) AS newest, MIN(created_at) AS oldest FROM reports').first();
    assert.equal(rows.count, 50);
    assert.equal(rows.newest, data.report.id);
    // The 49 newest of the old ones stay: 7 to 55.
    assert.equal(rows.oldest, 7);
  });

  test('"Pomiń czas" in test mode ends the hunt at once, then the rest', async () => {
    assert.equal((await call('GET', '/api/me', { cookie })).data.user.testMode, true);
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    const skipped = await call('POST', '/api/test/skip-time', { cookie });
    assert.equal(skipped.status, 200);
    const activity = skipped.data.character.activity;
    assert.equal(activity.finished, true);
    assert.equal(activity.endsAt - activity.startedAt, 30 * 60000);
    const claim = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claim.status, 200);
    assert.equal(claim.data.report.minutes, 30);

    // Without a hunt it fills HP.
    await (await db()).prepare('UPDATE characters SET hp = 1, hp_at = ?').bind(Date.now()).run();
    const rested = await call('POST', '/api/test/skip-time', { cookie });
    assert.equal(rested.data.character.hp, rested.data.character.maxHp);
  });

  test('without test mode "Pomiń czas" does not exist', async () => {
    await assert.rejects(skipTime({ env: { TEST_MODE: 'off' } }), (error) => error.status === 404);
  });

  test('hunts last up to 30 minutes at first; longer ones open at levels 25, 35 and 50', async () => {
    const before = (await call('GET', '/api/character', { cookie })).data.character;
    assert.deepEqual([before.huntDurations[0], before.huntDurations[1], before.huntDurations.at(-1)], [1, 5, 30]);
    assert.deepEqual(before.huntNext, { level: 25, minutes: 60 });
    assert.deepEqual(before.features, []);
    const locked = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 35 } });
    assert.equal(locked.status, 403);
    assert.equal(locked.data.error.code, 'duration_locked');
    assert.match(locked.data.error.message, /30 minut.*poziomie postaci 25/);

    await (await db()).prepare('UPDATE characters SET level = 25').run();
    const after = (await call('GET', '/api/character', { cookie })).data.character;
    assert.equal(after.huntDurations.at(-1), 60);
    assert.deepEqual(after.huntNext, { level: 35, minutes: 120 });
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 60 } })).status, 201);
  });

  test('a hunt can be called off early, without rewards', async () => {
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    const cancel = await call('POST', '/api/hunts/cancel', { cookie });
    assert.equal(cancel.status, 200);
    assert.equal(cancel.data.character.activity, null);
    assert.equal(cancel.data.character.gold, supply.gold);
    assert.equal((await call('POST', '/api/hunts/cancel', { cookie })).data.error.code, 'no_activity');
  });

  test('a faint loses everything the exploration brought, and costs XP (651 C)', async () => {
    const database = await db();
    // Not the very first exploration, which goes one way.
    await database.prepare('UPDATE characters SET level = 6, class_level = 6, xp = 100').run();
    await database.prepare("INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) SELECT id, 'earlier', 'hunt', 0, '{}', '{}' FROM characters").run();
    const started = await call('POST', '/api/hunts', { cookie, body: { areaId: 'fox-ravines', minutes: 30 } });
    assert.equal(started.status, 201, JSON.stringify(started.data).slice(0, 300));
    // A seed whose exploration wins on the way and then faints, as the
    // claim will run it.
    const row = await database.prepare('SELECT * FROM characters').first();
    const activity = await database.prepare('SELECT * FROM activities').first();
    const options = JSON.parse(activity.options ?? '{}');
    const run = (seed, hp) =>
      simulateHunt(
        {
          character: engineCharacter(row),
          equipped: [],
          hp,
          name: row.name,
          areaId: 'fox-ravines',
          minutes: 30,
          seed,
          first: false,
          potions: options.potions ?? {},
          healBelow: options.healBelow,
          unknown: options.unknown ?? [],
          met: JSON.parse(row.met ?? '[]'),
          sign: options.sign ?? 0,
        },
        content,
      );
    let found = null;
    for (let i = 0; i < 400 && !found; i++) {
      for (const share of [1, 0.6, 0.35]) {
        const hp = Math.max(1, Math.round(activity.hp_at_start * share));
        const hunt = run(`faint:${i}`, hp);
        if (hunt.result === 'fainted' && hunt.xp > 0 && hunt.gold > 0) {
          found = { seed: `faint:${i}`, hp, hunt };
          break;
        }
      }
    }
    assert.ok(found, 'a seed that wins on the way and then faints');
    await database.prepare('UPDATE activities SET seed = ?, hp_at_start = ?, ends_at = ?').bind(found.seed, found.hp, Date.now() - 1).run();
    const claimed = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
    const { report, character } = claimed.data;
    assert.equal(report.result, 'fainted');
    assert.equal(report.fights.length, found.hunt.fights.length);
    assert.equal(report.summary.forfeit, content.texts.faintForfeit[0]);
    assert.deepEqual(
      [report.summary.xp, report.summary.classXp, report.summary.gold, report.summary.timePoints, report.summary.itemsFound, report.summary.bestFind],
      [0, 0, 0, 0, 0, null],
    );
    assert.deepEqual([report.items, report.summary.materials, report.summary.resources], [[], [], {}]);
    // Nothing of it reached the character: the gold, the camp's
    // resources, the materials, the bag and the Time Points are as before;
    // the penalty took its XP.
    assert.ok(report.summary.penalty > 0);
    assert.deepEqual([character.level, character.xp, character.classLevel], [6, 100 - report.summary.penalty, 6]);
    assert.equal(character.gold, supply.gold);
    assert.equal(character.timePoints, row.time_points);
    assert.equal(character.bag.length, 0);
    const after = await database.prepare('SELECT * FROM characters').first();
    assert.deepEqual([after.resources, after.materials, after.class_xp], [row.resources, row.materials, row.class_xp]);
    // The narrator's quests count neither its creatures nor its minutes.
    const quests = Object.values(JSON.parse(after.quests)).flatMap((period) => period.quests);
    assert.ok(quests.length > 0);
    assert.ok(quests.every((quest) => quest.progress === 0), JSON.stringify(quests.filter((quest) => quest.progress > 0)));
    // The Dziennik says so too.
    const journal = (await call('GET', '/api/reports', { cookie })).data.reports[0];
    assert.deepEqual([journal.forfeit, journal.xp, journal.gold, journal.penalty], [true, 0, 0, report.summary.penalty]);
  });

  test('an exploration can avoid the elite and the champion, or seek them, each with its own threat', async () => {
    const options = await call('GET', '/api/hunts/options?area=windfalls-edge', { cookie });
    const { threat, threatAvoiding, threatSeeking } = options.data.areas[0];
    assert.deepEqual(Object.keys(threatAvoiding), Object.keys(threat));
    assert.deepEqual(Object.keys(threatSeeking), Object.keys(threat));
    const wrong = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, avoidRare: 'tak' } });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.data.error.code, 'invalid_avoid');
    const started = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, avoidRare: true } });
    assert.equal(started.status, 201);
    assert.equal(started.data.character.activity.avoidRare, true);
    const row = await (await db()).prepare('SELECT avoid_rare FROM activities').first();
    assert.equal(row.avoid_rare, 1);
    await call('POST', '/api/test/skip-time', { cookie });
    const claim = await call('POST', '/api/hunts/claim', { cookie });
    assert.ok(claim.data.report.fights.every((fight) => !fight.elite && !fight.champion));
    // Seeking them instead ("Trop elity i czempiony"); not both at once.
    const both = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, avoidRare: true, seekRare: true } });
    assert.equal(both.status, 400);
    assert.equal(both.data.error.code, 'invalid_rare');
    const odd = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, seekRare: 1 } });
    assert.equal(odd.data.error.code, 'invalid_seek');
    const seeking = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, seekRare: true } });
    assert.equal(seeking.status, 201);
    assert.equal(seeking.data.character.activity.seekRare, true);
    assert.equal(seeking.data.character.activity.avoidRare, false);
    assert.equal((await (await db()).prepare('SELECT seek_rare FROM activities').first()).seek_rare, 1);
    await call('POST', '/api/test/skip-time', { cookie });
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).status, 200);
    // Without the choice the exploration goes as before.
    const plain = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    assert.equal(plain.data.character.activity.avoidRare, false);
    assert.equal(plain.data.character.activity.seekRare, false);
  });

  test('an exploration can track the creatures of the quests', async () => {
    const quest = (target, progress = 0) => ({ kind: 'kill', target, count: 2, progress, reward: { kind: 'gold', amount: 5 }, claimed: false });
    const stored = JSON.parse((await (await db()).prepare('SELECT quests FROM characters').first()).quests);
    // A class that opens Lisie Jary, so a quest for foxes stays as it is.
    await (await db()).prepare('UPDATE characters SET class_level = 6').run();
    stored.daily.quests = [quest('badger'), quest('wolf', 2), quest('fox')];
    stored.weekly.quests = [];
    await (await db()).prepare('UPDATE characters SET quests = ?').bind(JSON.stringify(stored)).run();
    const wrong = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, trackQuests: 'tak' } });
    assert.equal(wrong.data.error.code, 'invalid_track');
    // Only the badger: the wolves are beaten already and no fox lives on the edge.
    const started = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, trackQuests: true } });
    assert.equal(started.status, 201);
    assert.equal(started.data.character.activity.tracksQuests, true);
    assert.equal((await (await db()).prepare('SELECT tracked FROM activities').first()).tracked, '["badger"]');
    await call('POST', '/api/test/skip-time', { cookie });
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).status, 200);
    // With no quest creature living there, nothing is tracked.
    stored.daily.quests = [quest('fox')];
    await (await db()).prepare('UPDATE characters SET quests = ?').bind(JSON.stringify(stored)).run();
    const none = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, trackQuests: true } });
    assert.equal(none.data.character.activity.tracksQuests, false);
    assert.equal((await (await db()).prepare('SELECT tracked FROM activities').first()).tracked, null);
  });

  test('an exploration can track the creatures not met yet', async () => {
    const wrong = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, trackUnknown: 'tak' } });
    assert.equal(wrong.data.error.code, 'invalid_track_unknown');
    await (await db()).prepare(`UPDATE characters SET met = '["badger","wolf"]'`).run();
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, trackUnknown: true } })).status, 201);
    const { unknown } = JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options);
    assert.deepEqual(unknown, unknownCreatures(content.areasById['windfalls-edge'], ['badger', 'wolf']));
    assert.ok(unknown.length > 0 && !unknown.includes('badger'));
    await call('POST', '/api/test/skip-time', { cookie });
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).status, 200);
  });

  test('the report keeps the choices the exploration set out with, for "Wyrusz ponownie" (#359)', async () => {
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, seekRare: true, trackQuests: true, pact: false } })).status, 201);
    await call('POST', '/api/test/skip-time', { cookie });
    const claim = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claim.status, 200);
    assert.deepEqual(claim.data.report.again, { avoidRare: false, seekRare: true, trackQuests: true, trackUnknown: false, pact: false });
    // A pick that is not true or false is not kept.
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, avoidRare: true, pact: 'tak' } })).status, 201);
    await call('POST', '/api/test/skip-time', { cookie });
    const next = await call('POST', '/api/hunts/claim', { cookie });
    assert.deepEqual(next.data.report.again, { avoidRare: true, seekRare: false, trackQuests: false, trackUnknown: false });
  });

  test('checks the place and the duration', async () => {
    const place = await call('POST', '/api/hunts', { cookie, body: { areaId: 'moon', minutes: 60 } });
    assert.equal(place.data.error.code, 'invalid_area');
    // Only steps of the slider: 5, 10, 15… up to 8 hours (#335).
    for (const minutes of [7, 0, 485, '30']) {
      const wrong = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes } });
      assert.equal(wrong.data.error.code, 'invalid_duration');
    }
    // A step the character's level has not opened yet.
    const locked = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 480 } });
    assert.deepEqual([locked.status, locked.data.error.code], [403, 'duration_locked']);
  });

  test('an exploration from before inner regions finishes in the inner region for the level', async () => {
    // "Wyrusz ponownie" from an old report sends the whole region.
    const start = await call('POST', '/api/hunts', { cookie, body: { regionId: 'windfalls', minutes: 5 } });
    assert.equal(start.data.character.activity.areaId, 'windfalls-edge');
    // The previous version stored the whole region with the activity.
    await (await db()).prepare("UPDATE activities SET region_id = 'windfalls'").run();
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.activity.areaName, 'Skraj Wiatrołomów');
    await finishHunt();
    const { report } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    assert.equal(report.areaId, 'windfalls-edge');
  });

  test('HP lost on a hunt comes back with time', async () => {
    await (await db()).prepare('UPDATE characters SET hp = 1, hp_at = ?').bind(Date.now()).run();
    const wounded = (await call('GET', '/api/character', { cookie })).data.character;
    assert.equal(wounded.hp, 1);
    assert.ok(wounded.regen.perMinute > 0);
    await (await db()).prepare('UPDATE characters SET hp_at = ?').bind(Date.now() - 600000).run();
    const rested = (await call('GET', '/api/character', { cookie })).data.character;
    assert.ok(rested.hp > 1 + 9 * wounded.regen.perMinute);
  });
});

describe('upgrades on the Kowadło', () => {
  let cookie;
  let itemId;
  beforeEach(async () => {
    cookie = await signUp();
    await newCharacter(cookie, 'warrior');
    const database = await db();
    const item = { base: 'chainmail', slot: 'chest', level: 5, rarity: 'common', affixes: [], armor: 15 };
    itemId = (
      await database
        .prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters')
        .bind(JSON.stringify(item))
        .run()
    ).meta.last_row_id;
  });

  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const stock = async (gold, resources) =>
    (await db()).prepare('UPDATE characters SET gold = ?, resources = ?').bind(gold, JSON.stringify(resources)).run();
  const upgrade = () => call('POST', `/api/items/${itemId}/upgrade`, { cookie });
  const anvilAt = async (level) =>
    (await db())
      .prepare(
        'INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, ?, ?, 0, 1 FROM characters WHERE true ON CONFLICT (character_id, building_id) DO UPDATE SET level = excluded.level',
      )
      .bind('anvil', level)
      .run();

  test('without the Kowadło an item cannot be upgraded', async () => {
    const bag = (await character()).bag;
    assert.deepEqual(bag[0].anvil, { level: 0, cap: 0, max: 10, next: null });
    const { status, data } = await upgrade();
    assert.equal(status, 409);
    assert.equal(data.error.code, 'anvil_level');
  });

  test('a try is paid in gold and iron ore, and moves the item a level up or keeps it at +0', async () => {
    await anvilAt(2);
    await stock(100, { wood: 0, stone: 0, 'iron-ore': 10 });
    const { status, data } = await upgrade();
    assert.equal(status, 200);
    assert.deepEqual(data.upgrade.cost, { gold: 8, 'iron-ore': 2 });
    assert.equal(data.character.gold, 92);
    assert.equal(data.character.resources['iron-ore'], 8);
    const item = data.character.bag.find((candidate) => candidate.id === itemId);
    if (data.upgrade.result === 'success') {
      assert.equal(item.upgrade, 1);
      assert.equal(item.name, 'Kolczuga');
      // Its own Odporność na magię too (#203): 80% of its Pancerz for a
      // chainmail since 0.7.23 (1686 A; an eighth until then).
      assert.deepEqual(item.properties, ['Pancerz: +16', 'Odporność na magię: +13']);
    } else {
      assert.equal(data.upgrade.result, 'failure');
      assert.equal(item.upgrade, 0);
    }
  });

  test('the Kowadło caps the upgrade at its level, and the price must be there', async () => {
    await anvilAt(1);
    await (await db()).prepare("UPDATE items SET data = json_set(data, '$.upgrade', 1)").run();
    await stock(1000, { wood: 0, stone: 0, 'iron-ore': 100 });
    const capped = await upgrade();
    assert.equal(capped.data.error.code, 'anvil_level');
    assert.match(capped.data.error.message, /\+1/);
    await anvilAt(5);
    await stock(1, { wood: 0, stone: 0, 'iron-ore': 0 });
    assert.equal((await upgrade()).data.error.code, 'not_enough');
  });

  test("from +5 on a try takes the material of the item's rarity too (#295: the universal one): 1 at +5 and one more each level", async () => {
    await anvilAt(10);
    const at = (level) => db().then((database) => database.prepare("UPDATE items SET data = json_set(data, '$.upgrade', ?)").bind(level).run());
    const materials = async () => JSON.parse((await (await db()).prepare('SELECT materials FROM characters').first()).materials);
    await at(3);
    await stock(100000, { wood: 0, stone: 0, 'iron-ore': 1000 });
    assert.equal((await character()).bag[0].anvil.next.materials, null);
    await at(4);
    assert.deepEqual((await character()).bag[0].anvil.next.materials, { rarity: 'common', count: 1, have: 0, takes: null });
    const none = await upgrade();
    assert.equal(none.status, 409);
    assert.equal(none.data.error.code, 'no_material');
    assert.equal(none.data.error.message, 'Brakuje 1 szt. materiałów tej samej rzadkości co przedmiot (pospolity).');
    // A rare material is not for a common item.
    await (await db()).prepare('UPDATE characters SET materials = ?').bind(JSON.stringify({ 'material:rare': 9, 'material:common': 3 })).run();
    const first = await upgrade();
    assert.equal(first.status, 200);
    assert.deepEqual(first.data.upgrade.materials, { 'material:common': 1 });
    assert.deepEqual(await materials(), { 'material:rare': 9, 'material:common': 2 });
    // At +6 two pieces; a material an older page names (a creature's own,
    // of before #295) changes nothing, and the last of a stack leaves no
    // trace.
    await at(5);
    assert.deepEqual((await character()).bag[0].anvil.next.materials.takes, [{ key: 'material:common', materialId: 'material', label: 'materiał pospolity', count: 2 }]);
    const second = await call('POST', `/api/items/${itemId}/upgrade`, { cookie, body: { material: 'wolf-pelt:common' } });
    assert.deepEqual(second.data.upgrade.materials, { 'material:common': 2 });
    assert.deepEqual(await materials(), { 'material:rare': 9 });
    await at(5);
    assert.equal((await upgrade()).data.error.code, 'no_material');
    // A failure takes the materials as it takes the gold and the ore.
    assert.ok(['success', 'failure'].includes(second.data.upgrade.result));
  });

  test("the universal material of the item's rarity pays (#295; 481 B added up the creatures' own): +6 takes two pieces, too few take nothing, and a row from before #295 counts summed", async () => {
    await anvilAt(10);
    const database = await db();
    await database.prepare("UPDATE items SET data = json_set(data, '$.upgrade', 5, '$.rarity', 'unique')").run();
    await stock(100000, { wood: 0, stone: 0, 'iron-ore': 1000 });
    const materials = async () => JSON.parse((await database.prepare('SELECT materials FROM characters').first()).materials);
    const setMaterials = (held) => database.prepare('UPDATE characters SET materials = ?').bind(JSON.stringify(held)).run();
    // One unique piece and plenty of others is one short of two.
    await setMaterials({ 'material:unique': 1, 'material:common': 40, 'material:rare': 5 });
    assert.deepEqual((await character()).bag[0].anvil.next.materials, { rarity: 'unique', count: 2, have: 1, takes: null });
    const short = await upgrade();
    assert.equal(short.status, 409);
    assert.equal(short.data.error.code, 'no_material');
    assert.equal(short.data.error.message, 'Brakuje 1 szt. materiałów tej samej rzadkości co przedmiot (unikalny).');
    assert.deepEqual(await materials(), { 'material:unique': 1, 'material:common': 40, 'material:rare': 5 });
    assert.equal((await character()).gold, 100000);
    // Two unique pieces are what +6 asks for.
    await setMaterials({ 'material:unique': 2, 'material:common': 40 });
    assert.deepEqual(
      (await character()).bag[0].anvil.next.materials.takes.map((one) => [one.key, one.count]),
      [['material:unique', 2]],
    );
    const done = await upgrade();
    assert.equal(done.status, 200, JSON.stringify(done.data));
    assert.deepEqual(done.data.upgrade.materials, { 'material:unique': 2 });
    assert.deepEqual(await materials(), { 'material:common': 40 });
    // The creatures' own materials of a row from before #295 count as the
    // universal one of their rarity, summed (canonicalCounts).
    await database.prepare("UPDATE items SET data = json_set(data, '$.upgrade', 6)").run();
    await setMaterials({ 'spider-silk:unique': 2, 'lynx-fur:unique': 1, 'eel-skin:unique': 4 });
    const third = await upgrade();
    assert.equal(third.status, 200, JSON.stringify(third.data));
    assert.deepEqual(third.data.upgrade.materials, { 'material:unique': 3 });
    assert.deepEqual(await materials(), { 'material:unique': 4 });
  });

  test('two items upgraded at once share the pieces of one stack: one try is paid, the other takes nothing', async () => {
    await anvilAt(10);
    const database = await db();
    const mail = { base: 'chainmail', slot: 'chest', level: 5, rarity: 'common', affixes: [], armor: 15, upgrade: 5 };
    const other = (await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(mail)).run()).meta.last_row_id;
    await database.prepare("UPDATE items SET data = json_set(data, '$.upgrade', 5)").run();
    await stock(100000, { wood: 0, stone: 0, 'iron-ore': 1000 });
    // Enough for one try at +6.
    await database.prepare('UPDATE characters SET materials = ?').bind(JSON.stringify({ 'material:common': 2 })).run();
    const taps = await Promise.all([upgrade(), call('POST', `/api/items/${other}/upgrade`, { cookie })]);
    assert.deepEqual(
      taps.map((tap) => tap.status).sort(),
      [200, 409],
    );
    const made = taps.find((tap) => tap.status === 200).data;
    assert.deepEqual(made.upgrade.materials, { 'material:common': 2 });
    assert.ok(['item_changed', 'no_material'].includes(taps.find((tap) => tap.status === 409).data.error.code));
    const row = await database.prepare('SELECT gold, materials FROM characters').first();
    assert.equal(row.gold, 100000 - made.upgrade.cost.gold);
    assert.deepEqual(JSON.parse(row.materials), {});
    // Only the paid try is on an item.
    const rolls = (await database.prepare("SELECT json_extract(data, '$.lastRoll') AS roll FROM items ORDER BY id").all()).results.map((one) => one.roll);
    assert.equal(rolls.filter(Boolean).length, 1);
  });

  test('during an exploration a worn item waits, one in the bag is upgraded; the scrapper does not sell upgraded items by the handful', async () => {
    await anvilAt(3);
    await (await db()).prepare("UPDATE items SET data = json_set(data, '$.upgrade', 2)").run();
    const sale = await call('POST', '/api/items/sell', { cookie, body: { maxRarity: 'divine' } });
    assert.equal(sale.data.sold.count, 0);
    await stock(100000, { wood: 0, stone: 0, 'iron-ore': 1000 });
    const helmet = { base: 'helmet', slot: 'head', level: 5, rarity: 'common', affixes: [], armor: 8 };
    const { meta } = await (await db()).prepare("INSERT INTO items (character_id, slot, data, created_at) SELECT id, 'head', ?, 0 FROM characters").bind(JSON.stringify(helmet)).run();
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    // The bag stays at hand (the author: "Niech nie pozwala tylko na
    // zakładanie i zmianę ekwipunku").
    assert.equal((await upgrade()).status, 200);
    assert.equal((await call('POST', `/api/items/${meta.last_row_id}/upgrade`, { cookie })).data.error.code, 'busy');
  });

  test('the scrapper buys one item from its card, an upgraded one too, but not a worn one', async () => {
    const plain = (await character()).bag.find((item) => item.id === itemId).price;
    await (await db()).prepare("UPDATE items SET data = json_set(data, '$.upgrade', 2)").run();
    await stock(10, { wood: 0, stone: 0, 'iron-ore': 0 });
    const before = await character();
    const price = before.bag.find((item) => item.id === itemId).price;
    // Half the gold its upgrades cost comes on top.
    assert.ok(price > plain);
    const sold = await call('POST', `/api/items/${itemId}/sell`, { cookie });
    assert.equal(sold.status, 200);
    assert.deepEqual(sold.data.sold, { count: 1, gold: price });
    assert.equal(sold.data.character.gold, 10 + price);
    assert.deepEqual(sold.data.character.bag, []);
    assert.equal((await call('POST', `/api/items/${itemId}/sell`, { cookie })).data.error.code, 'item_not_found');
    // A worn item stays on.
    const mail = { base: 'chainmail', slot: 'chest', level: 5, rarity: 'common', affixes: [], armor: 15 };
    await (await db()).prepare("INSERT INTO items (character_id, slot, data, created_at) SELECT id, 'chest', ?, 0 FROM characters").bind(JSON.stringify(mail)).run();
    const worn = (await character()).equipment.chest;
    assert.equal((await call('POST', `/api/items/${worn.id}/sell`, { cookie })).data.error.code, 'equipped');
  });
});
