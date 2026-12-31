// The narrator's quests of every profession and of the activities: the
// Szybkie and Błyskawiczne polowania, the wanted posters, the Arena's duels
// and the matches of cards (the author, 10.12.2026: „Na pewno wszystkie
// profesje powinny wchodzić w grę, można dodać na przykład pokonanie
// Poszukiwanego z Listu gończego […], zagranie partii w karty, walka na
// Arenie”). Each comes only once the character can do it, asks no more
// than the day's limits let it do before its period ends, and is moved by
// its own activity; in the engine and through the API. The Labirynt's
// quests (#401) have their own tests too (labyrinth-quests.test.js).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { addQuestProgress, autoDistribute, canUse, createRng, currentQuests, drawQuests, generateItem, QUEST_PERIODS, questKinds, questText } from '../src/engine/index.js';
import { contentIn } from '../src/server/content.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

// The quests of each profession: a profession added later without one
// fails here.
const PROFESSION_KINDS = {
  herbalism: ['gather', 'gatherAny'],
  alchemy: ['brew', 'brewAny'],
  crafting: ['make', 'makeAny'],
  mining: ['mineAny'],
  jewelcrafting: ['jewelAny'],
  fishing: ['fishAny'],
  farming: ['farmAny'],
  cooking: ['cookAny'],
};
const NEW_KINDS = ['fishAny', 'farmAny', 'cookAny', 'quickHunts', 'wanted', 'arena', 'cards'];
// The month's own, since January 2027 (the author, 31.12.2026: „poprawić
// zadania miesięczne by bylo ich wiecej i bardziej zrożnicowane”).
const MONTH_KINDS = ['rareAny', 'worldBoss', 'upgrade', 'residentGifts', 'cultivate'];
const ACTIVITIES = ['quick-hunts', 'wanted', 'arena', 'cards', 'labyrinth', 'world-boss', 'cultivation', 'anvil'];
const ACTIVITY_KINDS = content.quests.kinds.filter((kind) => kind.activity).map((kind) => kind.id);
const allProfessions = content.professions.map((profession) => profession.id);
const kindOf = (id) => content.quests.kinds.find((kind) => kind.id === id);

// What the server's questContext gives a character of `level` with the
// Osada, every profession open at it and every activity, unless changed.
const drawAt = (level, more = {}) => ({
  character: newCharacter('warrior', { level, classLevel: Math.min(level, 30) }),
  hasTable: true,
  hasProfessions: true,
  hasCrafting: true,
  hasSettlement: true,
  openProfessions: content.professions.filter((profession) => level >= (profession.unlockLevel ?? content.unlocksById.professions.level)).map((profession) => profession.id),
  activities: ACTIVITIES,
  ...more,
});

describe('the quests of the professions and the activities in the engine', () => {
  test('every profession has its quests in every period once it is open', () => {
    assert.deepEqual(Object.keys(PROFESSION_KINDS).sort(), [...allProfessions].sort());
    for (const [professionId, ids] of Object.entries(PROFESSION_KINDS)) {
      for (const id of ids) assert.ok(kindOf(id)?.professions, `${id} is a profession's quest`);
    }
    const draw = drawAt(30);
    assert.deepEqual([...draw.openProfessions].sort(), [...allProfessions].sort());
    for (const periodId of QUEST_PERIODS) {
      const kinds = questKinds(periodId, draw, content);
      for (const [professionId, ids] of Object.entries(PROFESSION_KINDS)) assert.ok(ids.some((id) => kinds.includes(id)), `${professionId}: ${periodId}`);
    }
    // Rybołówstwo, Rolnictwo and Gotowanie only once open (level 25).
    for (const periodId of QUEST_PERIODS) {
      const closed = questKinds(periodId, drawAt(24), content);
      assert.ok(!['fishAny', 'farmAny', 'cookAny'].some((id) => closed.includes(id)), periodId);
      assert.ok(!questKinds(periodId, drawAt(30, { openProfessions: ['herbalism', 'alchemy', 'crafting', 'mining', 'jewelcrafting'] }), content).some((id) => ['fishAny', 'farmAny', 'cookAny'].includes(id)));
    }
  });

  test('every new kind is drawn in each period now and then, with its count and in Polish and English', () => {
    const english = contentIn('en');
    for (const periodId of QUEST_PERIODS) {
      const drawn = Array.from({ length: 200 }, (_, seed) => drawQuests(periodId, { ...drawAt(60), seed: `k${seed}` }, content)).flat();
      for (const id of NEW_KINDS) {
        const quests = drawn.filter((quest) => quest.kind === id);
        assert.ok(quests.length > 0, `${id}: ${periodId}`);
        const [least] = kindOf(id)[periodId].count;
        assert.ok(quests.every((quest) => quest.count >= 1 && quest.count <= least * (content.quests.periods[periodId].targetFactor ?? 1)), `${id}: ${periodId}`);
      }
    }
    const texts = (id, count) => [questText({ kind: id, count }, content), questText({ kind: id, count }, english)];
    assert.deepEqual(texts('fishAny', 12), ['Złów łącznie 12 ryb.', 'Catch 12 fish in total.']);
    assert.deepEqual(texts('farmAny', 2), ['Zbierz z pola łącznie 2 plony.', 'Harvest 2 crops in total.']);
    assert.deepEqual(texts('cookAny', 3), ['Ugotuj łącznie 3 potrawy.', 'Cook 3 dishes in total.']);
    assert.deepEqual(texts('quickHunts', 3), ['Wyrusz 3 razy na Szybkie albo Błyskawiczne polowanie.', 'Go on 3 Quick or Lightning Hunts.']);
    assert.deepEqual(texts('wanted', 1), ['Pokonaj 1 poszukiwanego z listów gończych.', 'Defeat 1 target from wanted posters.']);
    assert.deepEqual(texts('arena', 5), ['Stocz 5 pojedynków na Arenie.', 'Fight 5 duels in the Arena.']);
    assert.deepEqual(texts('cards', 2), ['Zagraj 2 partie kart o stawkę albo na Arenie.', 'Play 2 card matches for a stake or in the Arena.']);
  });

  test("an activity's quests come only with the activity, never below its unlock level", () => {
    assert.deepEqual([...ACTIVITY_KINDS].sort(), ['arena', 'cards', 'cultivate', 'labyrinthFights', 'labyrinthLevels', 'quickHunts', 'upgrade', 'wanted', 'worldBoss']);
    for (const periodId of QUEST_PERIODS) {
      // Without the activities (the server gives none): none of their quests.
      assert.ok(!questKinds(periodId, drawAt(60, { activities: [] }), content).some((id) => ACTIVITY_KINDS.includes(id)), periodId);
      // Without the Osada: the Szybkie polowania, and a month's Postrach,
      // Kowadło and Kultywacja.
      assert.deepEqual(
        questKinds(periodId, drawAt(60, { hasSettlement: false }), content).filter((id) => ACTIVITY_KINDS.includes(id)),
        ['quickHunts', ...(periodId === 'monthly' ? ['worldBoss', 'upgrade', 'cultivate'] : [])],
      );
    }
    for (const id of ACTIVITY_KINDS) {
      const kind = kindOf(id);
      const unlock = content.unlocksById[kind.activity]?.level ?? 1;
      for (const periodId of QUEST_PERIODS.filter((one) => kind[one])) {
        if (unlock > 1) assert.ok(!questKinds(periodId, drawAt(unlock - 1), content).includes(id), `${id}: ${periodId} below level ${unlock}`);
        assert.ok(questKinds(periodId, drawAt(Math.max(unlock, content.unlocksById.settlement.level)), content).includes(id), `${id}: ${periodId} at level ${unlock}`);
      }
    }
    // The Szybkie Polowanie from level 2 (1630 A), the Arena from 25.
    assert.deepEqual([content.unlocksById['quick-hunts'].level, content.unlocksById.arena.level], [2, 25]);
    assert.ok(!questKinds('daily', drawAt(1, { hasSettlement: false }), content).includes('quickHunts'));
    assert.ok(questKinds('daily', drawAt(2, { hasSettlement: false }), content).includes('quickHunts'));
    assert.ok(!questKinds('daily', drawAt(24), content).includes('arena'));
    assert.ok(questKinds('daily', drawAt(25), content).includes('arena'));
  });

  test("no quest asks for more than the day's limits still let the character do before the period ends", () => {
    // The limit of a kind: its activity's, or its own (`limit`: the
    // Labirynt's levels beside its fights).
    const left = (key, periodId, count) => ({ left: { [key]: { [periodId]: count } } });
    for (const id of ACTIVITY_KINDS) {
      const kind = kindOf(id);
      const key = kind.limit ?? kind.activity;
      if (kind.daily) {
        const [least] = kind.daily.count;
        assert.ok(!questKinds('daily', drawAt(60, left(key, 'daily', least - 1)), content).includes(id), id);
        assert.ok(questKinds('daily', drawAt(60, left(key, 'daily', least)), content).includes(id), id);
      }
      // A week or a month with nothing left: none either; with no limit
      // given, as many as the kind asks.
      for (const periodId of ['weekly', 'monthly'].filter((one) => kind[one])) {
        assert.ok(!questKinds(periodId, drawAt(60, left(key, periodId, 0)), content).includes(id), `${id}: ${periodId}`);
        assert.ok(questKinds(periodId, drawAt(60, left(key, 'daily', 0)), content).includes(id), `${id}: ${periodId}`);
      }
    }
    // Every period's least count fits the activity's whole days: the Arena's
    // five duels and the five Karty matches a day, four posters, ten matches
    // for a stake, the Labirynt's four levels of seven rooms each, the
    // Postrach's three attacks (a month of 28 days, a week of 7).
    const perDay = {
      arena: content.settlement.arena.fightsPerDay,
      wanted: content.settlement.wanted.creatures + 1,
      cards: content.cards.stakes.perDay,
      labyrinth: content.labyrinth.levels.length * (content.labyrinth.map.rows + 1),
      'labyrinth-levels': content.labyrinth.levels.length,
      'world-boss': content.worldBosses.attacksPerDay,
    };
    const days = { daily: 1, weekly: 7, monthly: 28 };
    for (const kind of content.quests.kinds.filter((one) => (one.limit ?? one.activity) in perDay)) {
      const most = perDay[kind.limit ?? kind.activity];
      for (const periodId of QUEST_PERIODS.filter((one) => kind[one])) assert.ok(kind[periodId].count[1] * (content.quests.periods[periodId].targetFactor ?? 1) <= most * days[periodId], `${kind.id}: ${periodId}`);
    }
  });

  test('the new work moves its own quests, each to its count, and nothing else does', () => {
    const quests = { daily: { period: 'd', chest: false, quests: NEW_KINDS.map((kind) => ({ kind, count: 3, progress: 0, claimed: false })) }, weekly: { period: 'w', chest: false, quests: [] } };
    const moved = addQuestProgress(quests, { fish: 2, crops: 5, dishes: 1, quickHunts: 1, wanted: 1, duels: 4, cardGames: 2 });
    assert.deepEqual(
      moved.daily.quests.map((quest) => [quest.kind, quest.progress]),
      [['fishAny', 2], ['farmAny', 3], ['cookAny', 1], ['quickHunts', 1], ['wanted', 1], ['arena', 3], ['cards', 2]],
    );
    const other = addQuestProgress(quests, { kills: { wolf: 3 }, minutes: 60, herbs: { nettle: 4 }, potions: { 'healing-potion': 2 }, made: 1, minerals: 5, jewels: 1, orders: 2, processed: 3, salvaged: 2 });
    assert.ok(other.daily.quests.every((quest) => quest.progress === 0));
  });

  test("a period's quests are the same for the same seed, every period, the activities' too", () => {
    const now = Date.UTC(2026, 11, 10, 12);
    const context = { ...drawAt(60), ordersLeft: { daily: 6, weekly: 60, monthly: 240 }, ordersReady: 3, seed: 42, createdAt: 0 };
    for (const periodId of QUEST_PERIODS) {
      assert.deepEqual(drawQuests(periodId, { ...context, seed: 'a' }, content), drawQuests(periodId, { ...context, seed: 'a' }, content));
      const many = new Set(Array.from({ length: 20 }, (_, seed) => JSON.stringify(drawQuests(periodId, { ...context, seed }, content))));
      assert.ok(many.size > 1, periodId);
    }
    const first = currentQuests({}, context, now, content);
    assert.deepEqual(currentQuests({}, context, now, content), first);
    assert.deepEqual(Object.keys(first).sort(), [...QUEST_PERIODS].sort());
    assert.ok(QUEST_PERIODS.every((periodId) => first[periodId].quests.length === content.quests.periods[periodId].count));
  });
});

describe('the quests of the professions and the Szybkie polowania through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on' });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('zadaniowiec'));
    await call('POST', '/api/character', { cookie, body: { name: 'Zadaniowiec', classId: 'warrior', appearance: 'male' } });
    await (await db()).prepare('UPDATE characters SET level = 25, xp = 0, tutorial = NULL').run();
  });

  const set = async (sql) => (await db()).prepare(`UPDATE characters SET ${sql}`).run();
  const age = async (minutes) => (await db()).prepare('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?').bind(minutes * 60000, minutes * 60000).run();
  const claim = () => call('POST', '/api/hunts/claim', { cookie });
  const stored = async () => JSON.parse((await (await db()).prepare('SELECT quests FROM characters').first()).quests);
  // The day's quests, as drawn, replaced by one of each `kinds`.
  async function ask(...kinds) {
    await call('GET', '/api/character', { cookie });
    const quests = await stored();
    quests.daily.quests = kinds.map((kind) => ({ kind, count: 1000, progress: 0, reward: { kind: 'gold', amount: 5 }, claimed: false }));
    await (await db()).prepare('UPDATE characters SET quests = ?').bind(JSON.stringify(quests)).run();
  }
  const progress = async () => Object.fromEntries((await stored()).daily.quests.map((quest) => [quest.kind, quest.progress]));
  const sum = (goods) => goods.reduce((total, good) => total + good.count, 0);

  test('the fish caught, the crops harvested and the dishes cooked, a cooking called back too', async () => {
    await ask('fishAny', 'farmAny', 'cookAny');
    assert.equal((await call('POST', '/api/professions/fish', { cookie, body: { fish: ['roach'], minutes: 60 } })).status, 201);
    await age(60);
    const fished = await claim();
    assert.equal(fished.status, 200, JSON.stringify(fished.data).slice(0, 300));
    const fish = sum(fished.data.report.fish);
    assert.ok(fish > 0);
    assert.deepEqual(await progress(), { fishAny: fish, farmAny: 0, cookAny: 0 });
    // The quests in the character's view move with it.
    assert.equal(fished.data.character.quests.daily.quests.find((quest) => quest.kind === 'fishAny').progress, fish);
    assert.equal((await call('POST', '/api/professions/farm', { cookie, body: { plots: ['turnip', 'turnip'], minutes: 60 } })).status, 201);
    await age(60);
    const farmed = await claim();
    assert.equal(farmed.status, 200, JSON.stringify(farmed.data).slice(0, 300));
    const crops = sum(farmed.data.report.crops);
    assert.ok(crops > 0);
    assert.deepEqual(await progress(), { fishAny: fish, farmAny: crops, cookAny: 0 });
    await set(`pantry = '{"turnip":20}'`);
    assert.equal((await call('POST', '/api/professions/cook', { cookie, body: { recipe: 'baked-turnip', count: 2 } })).status, 201);
    await age(20);
    assert.equal((await claim()).status, 200);
    assert.equal((await progress()).cookAny, 2);
    // Called back after one dish of three: the one made counts.
    assert.equal((await call('POST', '/api/professions/cook', { cookie, body: { recipe: 'baked-turnip', count: 3 } })).status, 201);
    await age(12);
    const stopped = await call('POST', '/api/hunts/cancel', { cookie });
    assert.equal(stopped.data.report.dish.count, 1);
    assert.deepEqual(await progress(), { fishAny: fish, farmAny: crops, cookAny: 3 });
  });

  test('a Szybkie and a Błyskawiczne polowanie, each once', async () => {
    await ask('quickHunts', 'explore');
    for (const kind of ['quick', 'flash']) {
      // A fight lost on the Skraj Wiatrołomów, rare for this character, is a
      // faint, which counts neither the hunt nor its minutes (faintForfeit;
      // the report says so in its `result`): such a hunt goes again, with
      // the hunts given back, so each kind counts once (main run of 0.7.93:
      // one of the two fainted, and the test read a field no report has).
      for (let tries = 1; ; tries += 1) {
        const before = await progress();
        await set('hp = 99999, quick_hunts = NULL');
        const done = await call('POST', '/api/hunts/quick', { cookie, body: { areaId: 'windfalls-edge', ...(kind === 'flash' && { kind }) } });
        assert.equal(done.status, 200, JSON.stringify(done.data).slice(0, 300));
        if (done.data.report.result !== 'fainted') break;
        assert.deepEqual(await progress(), before);
        assert.ok(tries < 5, 'five faints in a row');
      }
    }
    const { quickHunts, explore } = await progress();
    assert.equal(quickHunts, 2);
    // Their minutes count for the exploring as before.
    assert.equal(explore, content.balance.quickHunt.minutes + content.balance.flashHunt.minutes);
    // A plain exploration is no Szybkie polowanie.
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } })).status, 201);
    await call('POST', '/api/test/skip-time', { cookie });
    assert.equal((await claim()).status, 200);
    assert.equal((await progress()).quickHunts, 2);
  });
});

describe('the quests of the Osada\'s activities through the API', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on', ARENA: 'on', CARDS: 'on' });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();

  // A player with a character of `classId` at `level`, online, with
  // Szczęsny's starter deck and gold for the stakes.
  async function player(login, name, { classId = 'warrior', level = 30, deck = true } = {}) {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name, classId, appearance: 'female' } });
    await run('UPDATE characters SET level = ?, class_level = ?, gold = 100000, tutorial = NULL WHERE name = ?', level, Math.min(level, 30), name);
    if (deck) assert.equal((await call('POST', '/api/cards/starter', { cookie })).status, 200);
    await call('GET', '/api/chat/latest', { cookie });
    const { id } = await first('SELECT id FROM characters WHERE name = ?', name);
    return { cookie, id };
  }
  const stored = async (who) => JSON.parse((await first('SELECT quests FROM characters WHERE id = ?', who.id)).quests);
  // The day's quests, as drawn, replaced by one of each `kinds`.
  async function ask(who, ...kinds) {
    await call('GET', '/api/character', { cookie: who.cookie });
    const quests = await stored(who);
    quests.daily.quests = kinds.map((kind) => ({ kind, count: 50, progress: 0, reward: { kind: 'gold', amount: 5 }, claimed: false }));
    await run('UPDATE characters SET quests = ? WHERE id = ?', JSON.stringify(quests), who.id);
  }
  const progress = async (who) => Object.fromEntries((await stored(who)).daily.quests.map((quest) => [quest.kind, quest.progress]));

  test("the Arena's duels, whatever their result, the attacker's only", async () => {
    const ala = await player('arenaala', 'Ala');
    const bolek = await player('arenabolek', 'Bolek', { classId: 'mage' });
    await ask(ala, 'arena', 'cards');
    await ask(bolek, 'arena');
    await call('GET', '/api/settlement/arena', { cookie: ala.cookie });
    for (let fight = 1; fight <= 2; fight += 1) {
      const fought = await call('POST', '/api/settlement/arena/fight', { cookie: ala.cookie, body: { rivalId: bolek.id } });
      assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
      assert.deepEqual(await progress(ala), { arena: fight, cards: 0 });
    }
    // Defending is no duel fought.
    assert.deepEqual(await progress(bolek), { arena: 0 });
  });

  test('the matches of cards for a stake, at Szczęsny\'s, on the Arena and with another player; never those without one', async () => {
    const ala = await player('kartyala', 'Ala');
    const bolek = await player('kartybolek', 'Bolek', { classId: 'mage' });
    await ask(ala, 'cards', 'arena');
    await ask(bolek, 'cards');
    // Szczęsny's training: nothing; for a stake, given up: one.
    assert.equal((await call('POST', '/api/cards/match', { cookie: ala.cookie, body: { tier: 1, staked: false } })).status, 200);
    assert.equal((await call('POST', '/api/cards/surrender', { cookie: ala.cookie })).status, 200);
    assert.deepEqual(await progress(ala), { cards: 0, arena: 0 });
    assert.equal((await call('POST', '/api/cards/match', { cookie: ala.cookie, body: { tier: 1, staked: true } })).status, 200);
    const given = await call('POST', '/api/cards/surrender', { cookie: ala.cookie });
    assert.equal(given.data.end.result, 'lost');
    assert.deepEqual(await progress(ala), { cards: 1, arena: 0 });
    // The Karty of the Arena: one more, and no duel of the Arena.
    await call('GET', '/api/cards/arena', { cookie: ala.cookie });
    const played = await call('POST', '/api/cards/arena/match', { cookie: ala.cookie, body: { rivalId: bolek.id } });
    assert.equal(played.status, 200, JSON.stringify(played.data).slice(0, 300));
    assert.equal((await call('POST', '/api/cards/arena/surrender', { cookie: ala.cookie })).status, 200);
    assert.deepEqual(await progress(ala), { cards: 2, arena: 0 });
    assert.deepEqual(await progress(bolek), { cards: 0 });
    // A match with another player for gold: one for each; without a stake,
    // nothing.
    const duel = async (stake) => {
      const sent = await call('POST', '/api/cards/duel/challenge', { cookie: ala.cookie, body: { id: bolek.id, stake } });
      assert.equal(sent.status, 200, JSON.stringify(sent.data).slice(0, 300));
      const accepted = await call('POST', '/api/cards/duel/answer', { cookie: bolek.cookie, body: { id: sent.data.duel.id, accept: true } });
      assert.equal(accepted.data.duel.state, 'playing', JSON.stringify(accepted.data).slice(0, 300));
      const surrendered = await call('POST', '/api/cards/duel/surrender', { cookie: bolek.cookie, body: { id: sent.data.duel.id } });
      assert.equal(surrendered.status, 200, JSON.stringify(surrendered.data).slice(0, 300));
    };
    await duel(100);
    assert.deepEqual([await progress(ala), await progress(bolek)], [{ cards: 3, arena: 0 }, { cards: 1 }]);
    await duel(0);
    assert.deepEqual([await progress(ala), await progress(bolek)], [{ cards: 3, arena: 0 }, { cards: 1 }]);
  });

  test("a wanted poster's target beaten on an exploration", async () => {
    const rules = content.settlement.wanted;
    const hunter = await player('lowczyni', 'Łowczyni', { level: 80, deck: false });
    // Strong enough for any target: its points spent and a legendary item
    // in every slot its class can fill (wanted.test.js).
    const shape = newCharacter('warrior', { level: 120, classLevel: 30 });
    await run('UPDATE characters SET level = 120, points = ?, hp = 100000, hp_at = ? WHERE id = ?', JSON.stringify(autoDistribute(shape, content)), Date.now(), hunter.id);
    const rng = createRng('arms');
    for (const { id: slot } of content.slots) {
      const base = content.bases.find((one) => one.slot === slot && !one.family && canUse(one.id, 'warrior', content));
      if (!base) continue;
      const item = generateItem({ baseId: base.id, level: 60, rarityId: 'legendary' }, rng, content);
      await run('DELETE FROM items WHERE slot = ? AND character_id = ?', slot, hunter.id);
      await run('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 0)', hunter.id, slot, JSON.stringify(item));
    }
    const { wanted } = (await call('GET', '/api/settlement', { cookie: hunter.cookie })).data.settlement;
    const poster = wanted.posters.find((one) => one.kind === 'outlaw');
    assert.equal((await call('POST', '/api/settlement/wanted', { cookie: hunter.cookie, body: { posterId: poster.id } })).status, 200);
    assert.equal((await call('POST', '/api/hunts', { cookie: hunter.cookie, body: { areaId: poster.areaId, minutes: 60 } })).status, 201);
    // Not the very first exploration, and a seed meeting the target at once.
    await run("INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) VALUES (?, 'earlier', 'hunt', 0, '{}', '{}')", hunter.id);
    let seed = 0;
    while (!createRng(`s${seed}:wanted`).chance(rules.chance)) seed += 1;
    await run('UPDATE activities SET seed = ? WHERE character_id = ?', `s${seed}`, hunter.id);
    await call('POST', '/api/test/skip-time', { cookie: hunter.cookie });
    await ask(hunter, 'wanted', 'arena');
    const claimed = await call('POST', '/api/hunts/claim', { cookie: hunter.cookie });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
    assert.equal(claimed.data.report.fights.find((one) => one.wanted)?.won, true, 'the target met and beaten');
    assert.deepEqual(await progress(hunter), { wanted: 1, arena: 0 });
  });
});
