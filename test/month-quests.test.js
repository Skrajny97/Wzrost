// The narrator's monthly quests since January 2027 (the author, 31.12.2026:
// „poprawić zadania miesięczne by bylo ich wiecej i bardziej zrożnicowane by
// styczen wymagal troche wiecej od ludzi niz grudzien wymagał”): eight of them,
// from every part of the game the character has open before any gives a second
// one, and five kinds of the month's own; in the engine and through the API.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { addQuestProgress, currentQuests, drawQuests, questKinds, questText, rerolledQuest } from '../src/engine/index.js';
import { contentIn } from '../src/server/content.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const OWN = ['rareAny', 'worldBoss', 'upgrade', 'residentGifts', 'cultivate'];
const kindOf = (id) => content.quests.kinds.find((kind) => kind.id === id);
const familyOf = (quest) => kindOf(quest.kind).family;
const { count: COUNT } = content.quests.periods.monthly;

// What the server's questContext gives a character of `level` with everything
// open, unless changed.
const drawAt = (level, more = {}) => ({
  character: newCharacter('warrior', { level, classLevel: level }),
  hasTable: true,
  hasProfessions: true,
  hasCrafting: true,
  hasSettlement: true,
  openProfessions: content.professions.map((profession) => profession.id),
  activities: ['quick-hunts', 'wanted', 'arena', 'cards', 'labyrinth', 'world-boss', 'cultivation', 'anvil'],
  ...more,
});
const times = (list) => list.reduce((counts, one) => ({ ...counts, [one]: (counts[one] ?? 0) + 1 }), {});

describe("the month's quests in the engine", () => {
  test('eight, one from each part of the game before a second from any, and each kind once', () => {
    assert.equal(COUNT, 8);
    const families = [...new Set(content.quests.kinds.filter((kind) => kind.monthly).map((kind) => kind.family))];
    assert.equal(families.length, 6);
    for (let seed = 0; seed < 300; seed += 1) {
      const quests = drawQuests('monthly', { ...drawAt(80), seed: `m${seed}` }, content);
      assert.equal(quests.length, COUNT);
      assert.equal(new Set(quests.map((quest) => quest.kind)).size, COUNT);
      const counts = Object.values(times(quests.map(familyOf)));
      assert.equal(counts.length, families.length);
      assert.ok(counts.every((count) => count <= 2), JSON.stringify(counts));
    }
    // A day and a week draw from all their kinds, as before.
    const weeks = Array.from({ length: 300 }, (_, seed) => drawQuests('weekly', { ...drawAt(80), seed: `w${seed}` }, content));
    assert.ok(weeks.every((quests) => quests.length === content.quests.periods.weekly.count));
    assert.ok(weeks.some((quests) => Object.values(times(quests.map(familyOf))).some((count) => count > 2)));
  });

  test('a new character gets what it can do, and its own kinds only once they are open', () => {
    const fresh = { character: newCharacter('warrior', { level: 1, classLevel: 1 }), activities: ['quick-hunts', 'world-boss', 'cultivation'], seed: 'n' };
    assert.deepEqual(drawQuests('monthly', fresh, content).map((quest) => quest.kind), ['killAny', 'explore']);
    const kinds = (level, more) => questKinds('monthly', drawAt(level, more), content).filter((id) => OWN.includes(id));
    assert.deepEqual(kinds(60), OWN);
    // Elites and champions from level 30, the Postrach and the Kultywacja from their unlocks.
    assert.deepEqual([kindOf('rareAny').fromLevel, kinds(29).includes('rareAny'), kinds(30).includes('rareAny')], [30, false, true]);
    for (const [id, unlock] of [['worldBoss', 'world-boss'], ['cultivate', 'cultivation']]) {
      const { level } = content.unlocksById[unlock];
      assert.deepEqual([kinds(level - 1).includes(id), kinds(level).includes(id)], [false, true], id);
    }
    // The upgrades only with the Kowadło, the presents only with the Osada.
    assert.ok(!kinds(60, { activities: ['world-boss', 'cultivation'] }).includes('upgrade'));
    assert.ok(!kinds(60, { hasSettlement: false }).includes('residentGifts'));
    // None of them in a day or a week.
    for (const periodId of ['daily', 'weekly']) assert.ok(!questKinds(periodId, drawAt(60), content).some((id) => OWN.includes(id)), periodId);
  });

  test('each fits the days of the shortest month, and says what to do in Polish and English', () => {
    const { targetFactor } = content.quests.periods.monthly;
    const most = (id) => kindOf(id).monthly.count[1] * targetFactor;
    assert.ok(most('worldBoss') <= content.worldBosses.attacksPerDay * 28);
    assert.ok(most('residentGifts') <= content.settlement.gifts.residents.length * 28);
    assert.ok(most('explore') <= 28 * 24 * 60);
    const english = contentIn('en');
    const texts = (kind, count) => [questText({ kind, count }, content), questText({ kind, count }, english)];
    assert.deepEqual(texts('rareAny', 24), ['Pokonaj na wyprawach 24 elity lub czempionów.', 'Defeat 24 elites or champions on explorations.']);
    assert.deepEqual(texts('rareAny', 48), ['Pokonaj na wyprawach 48 elit lub czempionów.', 'Defeat 48 elites or champions on explorations.']);
    assert.deepEqual(texts('worldBoss', 40), ['Zaatakuj Postrach Krainy 40 razy.', 'Attack a World Boss 40 times.']);
    assert.deepEqual(texts('upgrade', 160), ['Ulepsz przedmioty na Kowadle 160 razy.', 'Upgrade items at the Anvil 160 times.']);
    assert.deepEqual(texts('residentGifts', 120), ['Daj mieszkańcom Osady 120 podarunków.', "Give the Settlement's residents 120 gifts."]);
    assert.deepEqual(texts('cultivate', 3600), ['Spędź na Kultywacji łącznie 3600 minut.', 'Spend 3600 minutes on Cultivation in total.']);
  });

  test('a quest drawn anew comes from a part of the game the others ask the least of', () => {
    const now = Date.UTC(2027, 0, 2, 12);
    for (let seed = 0; seed < 60; seed += 1) {
      const context = { ...drawAt(80), seed: `r${seed}`, createdAt: 0 };
      const quests = currentQuests({}, context, now, content);
      for (const index of [0, 5]) {
        const anew = rerolledQuest(quests, 'monthly', index, context, now, content).monthly.quests;
        assert.notEqual(anew[index].kind, quests.monthly.quests[index].kind);
        const counts = times(anew.map(familyOf));
        assert.ok(Object.values(counts).every((count) => count <= 3), JSON.stringify(counts));
        const others = times(anew.filter((_, at) => at !== index).map(familyOf));
        assert.ok((others[familyOf(anew[index])] ?? 0) <= 1, JSON.stringify([anew[index].kind, others]));
      }
    }
  });

  test('its own work moves each of them, and nothing else does', () => {
    const quests = { monthly: { period: 'm', chest: false, quests: OWN.map((kind) => ({ kind, count: 10, progress: 0, claimed: false })) } };
    const moved = addQuestProgress(quests, { rare: 1, bossHits: 2, upgrades: 3, gifts: 4, cultivated: 60 });
    assert.deepEqual(moved.monthly.quests.map((quest) => quest.progress), [1, 2, 3, 4, 10]);
    const other = addQuestProgress(quests, { kills: { wolf: 3 }, minutes: 60, quickHunts: 1, wanted: 1, duels: 1, cardGames: 1, orders: 1, labyrinthWins: 1, labyrinthLevels: 1, salvaged: 2 });
    assert.ok(other.monthly.quests.every((quest) => quest.progress === 0));
  });
});

describe("the month's own quests through the API", () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on' });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('miesiecznik'));
    await call('POST', '/api/character', { cookie, body: { name: 'Miesięcznik', classId: 'warrior', appearance: 'male' } });
    await (await db()).prepare('UPDATE characters SET level = 80, class_level = 80, gold = 900000, tutorial = NULL').run();
    // The month's quests, as drawn, replaced by one of each of its own kinds.
    await call('GET', '/api/character', { cookie });
    const quests = await stored();
    quests.monthly.quests = OWN.map((kind) => ({ kind, count: 1000, progress: 0, reward: { kind: 'gold', amount: 5 }, claimed: false }));
    await (await db()).prepare('UPDATE characters SET quests = ?').bind(JSON.stringify(quests)).run();
  });

  const stored = async () => JSON.parse((await (await db()).prepare('SELECT quests FROM characters').first()).quests);
  const progress = async () => Object.fromEntries((await stored()).monthly.quests.filter((quest) => quest.progress > 0).map((quest) => [quest.kind, quest.progress]));
  const age = async (minutes) => (await db()).prepare('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?').bind(minutes * 60000, minutes * 60000).run();

  test("an attack on the Postrach, a present for a resident and an hour of the Kultywacja, each its own", async () => {
    const attack = await call('POST', '/api/world-boss/attack', { cookie });
    assert.equal(attack.status, 200, JSON.stringify(attack.data).slice(0, 300));
    assert.deepEqual(await progress(), { worldBoss: 1 });
    // Gold for the headman, a herb for Jagna.
    await (await db()).prepare('UPDATE characters SET herbs = ?').bind(JSON.stringify({ comfrey: 2 })).run();
    const gold = await call('POST', '/api/settlement/residents/gift', { cookie, body: { resident: 'headman' } });
    assert.equal(gold.status, 200, JSON.stringify(gold.data).slice(0, 300));
    assert.deepEqual(await progress(), { worldBoss: 1, residentGifts: 1 });
    const herb = await call('POST', '/api/settlement/residents/gift', { cookie, body: { resident: 'herbalist', key: 'comfrey' } });
    assert.equal(herb.status, 200, JSON.stringify(herb.data).slice(0, 300));
    // A second one the same day is refused, and counts nothing.
    assert.equal((await call('POST', '/api/settlement/residents/gift', { cookie, body: { resident: 'herbalist', key: 'comfrey' } })).status, 409);
    assert.deepEqual(await progress(), { worldBoss: 1, residentGifts: 2 });
    assert.equal((await call('POST', '/api/cultivation', { cookie, body: { minutes: 60 } })).status, 201);
    await age(60);
    const claimed = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
    assert.deepEqual(await progress(), { worldBoss: 1, residentGifts: 2, cultivate: 60 });
    assert.equal(claimed.data.character.quests.monthly.quests.find((quest) => quest.kind === 'cultivate').progress, 60);
  });

  test('an upgrade that came off, not a try that failed', async () => {
    const database = await db();
    await database.prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'anvil', 10, 0, 1 FROM characters WHERE true ON CONFLICT (character_id, building_id) DO UPDATE SET level = excluded.level").run();
    const item = { base: 'chainmail', slot: 'chest', level: 5, rarity: 'common', affixes: [], armor: 15 };
    const itemId = (await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(item)).run()).meta.last_row_id;
    let came = 0;
    let failed = 0;
    for (let tries = 0; tries < 60 && (came === 0 || failed === 0); tries += 1) {
      await database.prepare("UPDATE items SET data = json_set(data, '$.upgrade', 3) WHERE id = ?").bind(itemId).run();
      await database.prepare(`UPDATE characters SET gold = 900000, resources = '{"wood":9999,"stone":9999,"iron-ore":9999}'`).run();
      const { status, data } = await call('POST', `/api/items/${itemId}/upgrade`, { cookie });
      assert.equal(status, 200, JSON.stringify(data).slice(0, 300));
      if (data.upgrade.result === 'success') came += 1;
      else failed += 1;
      assert.deepEqual(await progress(), came > 0 ? { upgrade: came } : {});
    }
    assert.ok(came > 0 && failed > 0, JSON.stringify([came, failed]));
  });

  test('the elites and champions beaten on an exploration, as many as the achievements count', async () => {
    const rare = async () => JSON.parse((await (await db()).prepare('SELECT feats FROM characters').first()).feats ?? '{}').rare ?? 0;
    for (let tries = 0; tries < 6 && (await rare()) === 0; tries += 1) {
      await (await db()).prepare('UPDATE characters SET hp = 99999').run();
      const hunt = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 480 } });
      assert.equal(hunt.status, 201, JSON.stringify(hunt.data).slice(0, 300));
      await age(480);
      assert.equal((await call('POST', '/api/hunts/claim', { cookie })).status, 200);
    }
    assert.ok((await rare()) > 0);
    assert.deepEqual(await progress(), { rareAny: await rare() });
  });
});
