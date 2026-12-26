// A companion sent away by mistake can be called back (23.12.2026; a player
// took the button that sends one away, then „Odpraw”, for the one that
// sends it on an exploration): the Osada keeps those sent away whole for a
// week, the last few, and the Kwatery give one back, free, to a free bed.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createRng, departing, drawCandidates, generateItem, recallable, recallUntil } from '../src/engine/index.js';
import { readFeatures } from '../src/server/features.js';
import { recallCompanion } from '../src/server/settlement.js';
import { content, newCharacter } from './helpers/content.js';
import { meanwhile, posted } from './helpers/meanwhile.js';
import { useServer } from './helpers/server.js';

// A Wednesday, noon in Poland.
const NOW = Date.UTC(2026, 10, 18, 11, 0);
const DAY = 86400000;
const { recall } = content.balance.companions;

describe('the companions sent away, in the engine', () => {
  const character = newCharacter('warrior', { level: 25, classLevel: 25 });
  const [one, ...others] = drawCandidates({ character, seed: 'recall' }, NOW, content);

  test('one can be called back until the midnight after the seventh day, by the Polish clock', () => {
    assert.equal(recall.days, 7);
    // The midnight after 25 November: 23:00 UTC in winter.
    assert.equal(recallUntil(NOW, content), Date.UTC(2026, 10, 25, 23, 0));
    // Across the change of the clocks (25 October 2026) still a midnight.
    assert.equal(recallUntil(Date.UTC(2026, 9, 14, 11, 0), content), Date.UTC(2026, 9, 21, 22, 0));
    assert.equal(recallUntil(Date.UTC(2026, 9, 20, 11, 0), content), Date.UTC(2026, 9, 27, 23, 0));
  });

  test('it is kept whole but for the items it got from the bag, which it gives back', () => {
    const given = { ...generateItem({ baseId: 'boots', level: 25 }, createRng('g'), content), given: true, bound: true };
    const companion = { ...one, relation: 240, told: 2, talkedOn: '2026-11-18', giftWeek: '2026-11-16', errand: 'together', wounded: true, gear: [...one.gear, given] };
    const [kept] = departing([], companion, NOW, content);
    assert.deepEqual(kept, { until: recallUntil(NOW, content), companion: { ...companion, gear: one.gear } });
  });

  test('the last few are kept, and those whose week is over go', () => {
    let departed = [];
    const many = [one, ...others, { ...one, id: 'fifth' }];
    assert.ok(many.length > recall.most);
    many.forEach((companion, index) => (departed = departing(departed, companion, NOW + index, content)));
    assert.deepEqual(departed.map((kept) => kept.companion.id), many.slice(-recall.most).map((companion) => companion.id));
    const { until } = departed[0];
    assert.equal(recallable(departed, until - 1).length, recall.most);
    assert.deepEqual(recallable(departed, until), []);
    assert.deepEqual(departing(departed, one, until, content).map((kept) => kept.companion.id), [one.id]);
  });
});

describe('a companion called back, through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on', TEST_CLOCK: 'on' });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('przywolany'));
    await call('POST', '/api/character', { cookie, body: { name: 'Przywolany', classId: 'warrior', appearance: 'male' }, now: NOW });
    await (await db()).prepare('UPDATE characters SET level = 25, class_level = 25, gold = 100000').run();
    await quarters(2);
  });

  const quarters = async (level) =>
    (await db())
      .prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'quarters', ?, 0, 0 FROM characters WHERE true ON CONFLICT (character_id, building_id) DO UPDATE SET level = excluded.level")
      .bind(level)
      .run();
  const post = (path, body, now = NOW) => call('POST', `/api/settlement/${path}`, { cookie, body, now });
  const view = async (now = NOW) => (await call('GET', '/api/settlement', { cookie, now })).data.settlement.companions;
  const row = async () => (await db()).prepare('SELECT * FROM characters').first();
  const stored = async () => JSON.parse((await row()).settlement);
  const hire = async (candidate, now) => {
    const answer = await post('hire', { candidateId: candidate.id }, now);
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    return candidate;
  };
  const ids = (companions) => companions.map((companion) => companion.id);

  test('it comes back whole and free, with its relation, talks and own gear; what it gave back stays in the bag, and its gift of the week is not given twice', async () => {
    const companion = await hire((await view()).candidates[0]);
    assert.equal((await post('talk', { companionId: companion.id })).status, 200);
    assert.equal((await post('gift', { companionId: companion.id })).status, 200);
    // Boots from the bag on it, and a relation well on.
    const boots = generateItem({ baseId: 'boots', level: 25 }, createRng('boots'), content);
    const database = await db();
    const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(boots)).run();
    assert.equal((await post('equip', { companionId: companion.id, itemId: meta.last_row_id })).status, 200);
    const osada = await stored();
    osada.companions[0].relation = content.settlement.standings[2].points + 5;
    await database.prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify(osada)).run();
    const before = (await view()).hired[0];
    const [kept] = (await stored()).companions;

    const left = await post('dismiss', { companionId: companion.id });
    assert.equal(left.status, 200);
    let companions = left.data.settlement.companions;
    assert.deepEqual([companions.hired, companions.recallUntil], [[], recallUntil(NOW, content)]);
    assert.deepEqual(companions.departed, [
      { id: companion.id, name: companion.name, appearance: companion.appearance, classId: companion.classId, form: null, className: companion.className, until: recallUntil(NOW, content) },
    ]);
    // In the list it is no candidate too.
    assert.ok(!ids(companions.candidates).includes(companion.id));
    const bag = async () => (await database.prepare('SELECT COUNT(*) AS n FROM items WHERE slot IS NULL').first()).n;
    const inBag = await bag();

    // Six days later, for nothing.
    const later = NOW + 6 * DAY;
    // The day's own changes first (Punkty Czasu, new quests).
    await call('GET', '/api/character', { cookie, now: later });
    await view(later);
    const was = await row();
    const back = await post('recall', { companionId: companion.id }, later);
    assert.equal(back.status, 200, JSON.stringify(back.data));
    // Its own words come from the page, as for one hired.
    assert.equal(back.data.text, undefined);
    companions = back.data.settlement.companions;
    assert.deepEqual([ids(companions.hired), companions.departed], [[companion.id], []]);
    const [now] = companions.hired;
    assert.deepEqual([now.bond.standing, now.bond.points, now.bond.told], [before.bond.standing, before.bond.points, before.bond.told]);
    assert.deepEqual([now.skills, now.traits, now.story, now.profession], [before.skills, before.traits, before.story, before.profession]);
    const [again] = (await stored()).companions;
    assert.deepEqual(again, { ...kept, gear: kept.gear.filter((item) => !item.given) });
    assert.equal(await bag(), inBag);
    // Nothing of the character but the Osada changed: no gold, no quest, no
    // achievement counts it as hired again.
    const is = await row();
    const changed = Object.keys(is).filter((column) => is[column] !== was[column]);
    assert.deepEqual(changed.filter((column) => !['settlement', 'version'].includes(column)), []);

    // Sent away and called back in the week of its gift: no other gift.
    const same = await hire((await view(later)).candidates[0], later);
    assert.equal((await post('gift', { companionId: same.id }, later)).status, 200);
    assert.equal((await post('dismiss', { companionId: same.id }, later)).status, 200);
    companions = (await post('recall', { companionId: same.id }, later)).data.settlement.companions;
    assert.equal(companions.hired.find((one) => one.id === same.id).gift, null);
    assert.notEqual((await post('gift', { companionId: same.id }, later)).status, 200);
  });

  test('without a free bed it waits; with one it comes back, as the reserve while two already go', async () => {
    const [first, second, third] = (await view()).candidates;
    await hire(first);
    await post('dismiss', { companionId: first.id });
    await hire(second);
    await hire(third);
    const full = await post('recall', { companionId: first.id });
    assert.deepEqual([full.status, full.data.error.code], [409, 'no_bed']);
    assert.deepEqual(ids((await view()).departed), [first.id]);
    await quarters(3);
    const back = await post('recall', { companionId: first.id });
    assert.equal(back.status, 200);
    assert.ok(back.data.text.startsWith(`${first.name} zamieszka w Kwaterach jako rezerwow`), back.data.text);
    const { hired, places } = back.data.settlement.companions;
    assert.deepEqual([ids(hired), places, hired[2].stay.reserve], [[second.id, third.id, first.id], 3, true]);
  });

  test('two taps at once give one companion back', async () => {
    readFeatures({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on', PACE: 'data' });
    const companion = await hire((await view()).candidates[0]);
    await post('dismiss', { companionId: companion.id });
    const body = { companionId: companion.id };
    const save = /^UPDATE characters SET settlement = \?, version = version \+ 1 WHERE id = \? AND version = \?/;
    const racing = meanwhile(await db(), save, () => post('recall', body));
    await assert.rejects(recallCompanion({ request: posted('/api/settlement/recall', cookie, body), env: { DB: racing }, now: NOW, params: {} }), (error) => error.status === 409);
    assert.ok(racing.done);
    assert.deepEqual(ids((await stored()).companions), [companion.id]);
    // A tap after it finds nobody to call.
    const late = await post('recall', body);
    assert.deepEqual([late.status, late.data.error.code], [404, 'not_departed']);
  });

  test('after its week it is gone for good', async () => {
    const companion = await hire((await view()).candidates[0]);
    await post('dismiss', { companionId: companion.id });
    const until = recallUntil(NOW, content);
    assert.deepEqual(ids((await view(until - 1)).departed), [companion.id]);
    assert.deepEqual((await view(until)).departed, []);
    const late = await post('recall', { companionId: companion.id }, until);
    assert.deepEqual([late.status, late.data.error.code], [404, 'not_departed']);
    assert.equal(late.data.error.message, 'Tego towarzysza nie można już zawołać z powrotem.');
  });

  test('the last few sent away wait, the last first; the oldest over them is gone and is not drawn again', async () => {
    const sent = [];
    for (let done = 0; done < recall.most + 1; done += 1) {
      let { candidates } = await view();
      if (candidates.length === 0) ({ candidates } = (await post('redraw', {})).data.settlement.companions);
      sent.push((await hire(candidates[0])).id);
      await post('dismiss', { companionId: sent.at(-1) });
    }
    const companions = await view();
    assert.deepEqual(ids(companions.departed), sent.slice(1).reverse());
    assert.ok(companions.candidates.every((candidate) => !sent.includes(candidate.id)));
    assert.equal((await post('recall', { companionId: sent[0] })).data.error.code, 'not_departed');
    // One called back, the oldest still does not come up in its place.
    const after = (await post('recall', { companionId: sent[1] })).data.settlement.companions;
    assert.deepEqual(ids(after.departed), sent.slice(2).reverse());
  });

  test('a new candidate does not take the story of one who may be called back, so nobody loses what they told (#318)', async () => {
    const companion = await hire((await view()).candidates[0]);
    await post('talk', { companionId: companion.id });
    await post('dismiss', { companionId: companion.id });
    const { story } = (await stored()).departed[0].companion;
    const text = content.settlement.companions.stories[story % content.settlement.companions.stories.length];
    assert.ok((await view()).candidates.every((candidate) => candidate.story !== text));
  });
});
