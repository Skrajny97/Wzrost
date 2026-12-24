// Znak dnia (1583, 8.12.2026; src/engine/day-signs.js, DECISIONS.md): each
// Polish day one place of each land is under a sign, the same for everyone
// from midnight to midnight; an exploration that sets out there keeps its
// bonus (beginHunt's options.sign, however late it is claimed) and brings
// that much more gold and materials, with a line in its report. And „Co
// przyniesie wyprawa” (1578; src/engine/hunt-yield.js, GET
// /api/hunts/yield): what an exploration of a length brings on average.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { applyHunt, daySigns, huntReport, huntYield, questPeriod, signBonus, simulateHunt } from '../src/engine/index.js';
import { contentIn } from '../src/server/content.js';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
// 8.12.2026 at noon in Poland.
const NOON = Date.UTC(2026, 11, 8, 11);

describe('Znak dnia (engine)', () => {
  test('each land has one of its places under a sign for the whole Polish day, with an omen; the next day they change', () => {
    const signs = daySigns(NOON, content);
    const day = questPeriod('daily', NOON, content);
    assert.equal(signs.day, day.key);
    assert.equal(signs.endsAt, day.endsAt);
    assert.equal(signs.bonus, 0.3);
    const omens = new Set(content.daySigns.omens.map((omen) => omen.id));
    for (const region of content.regions) {
      const sign = signs.lands[region.id];
      assert.ok(region.areas.some((area) => area.id === sign.areaId), region.id);
      assert.ok(omens.has(sign.omen), sign.omen);
    }
    // The same at any moment of the day, for everyone.
    assert.deepEqual(daySigns(day.startsAt, content), signs);
    assert.deepEqual(daySigns(day.endsAt - 1, content), signs);
    // From midnight another day's.
    const next = daySigns(day.endsAt, content);
    assert.notEqual(next.day, signs.day);
    assert.ok(content.regions.some((region) => next.lands[region.id].areaId !== signs.lands[region.id].areaId));
    // Over a month each place of the first land has its day.
    const land = content.regions[0];
    const signed = new Set(Array.from({ length: 30 }, (_, index) => daySigns(day.startsAt + index * 24 * HOUR + HOUR, content).lands[land.id].areaId));
    assert.equal(signed.size, land.areas.length, [...signed].join(', '));
  });

  test("the bonus only at the sign's place, and none where the game has no signs", () => {
    const signs = daySigns(NOON, content);
    for (const region of content.regions) {
      for (const area of region.areas) assert.equal(signBonus(area.id, NOON, content), area.id === signs.lands[region.id].areaId ? 0.3 : 0, area.id);
    }
    assert.equal(signBonus('no-such-place', NOON, content), 0);
    const without = { ...content, daySigns: null };
    assert.equal(daySigns(NOON, without), null);
    assert.equal(signBonus(signs.lands[content.regions[0].id].areaId, NOON, without), 0);
  });

  test('an exploration under the sign brings about 30% more gold and materials, with a line in its report', () => {
    const { character, equipped } = typicalCharacter('warrior', 24, content);
    let gold = 0;
    let goldSigned = 0;
    let materials = 0;
    let materialsSigned = 0;
    const count = (hunt) => Object.values(hunt.materials).reduce((sum, one) => sum + one, 0);
    for (let index = 0; index < 60; index += 1) {
      const hunt = (sign) => simulateHunt({ character, equipped, hp: 99999, name: 'Mira', areaId: 'boar-thicket', minutes: 60, seed: `znak:${index}`, sign }, content);
      const plain = hunt(0);
      const signed = hunt(0.3);
      gold += plain.gold;
      goldSigned += signed.gold;
      materials += count(plain);
      materialsSigned += count(signed);
      assert.equal(plain.sign, undefined);
      assert.equal(signed.sign, 0.3);
    }
    const goldShare = goldSigned / gold;
    const materialShare = materialsSigned / materials;
    assert.ok(gold > 1000 && goldShare > 1.2 && goldShare < 1.4, `złoto ${gold} → ${goldSigned}`);
    assert.ok(materials > 50 && materialShare > 1.1 && materialShare < 1.5, `materiały ${materials} → ${materialsSigned}`);

    const report = (hunt, words) =>
      huntReport({ hunt, applied: applyHunt(character, hunt, words), character, areaId: 'boar-thicket', startedAt: 0, endsAt: 1 }, words).system;
    const signed = simulateHunt({ character, equipped, hp: 99999, name: 'Mira', areaId: 'boar-thicket', minutes: 60, seed: 'znak:raport', sign: 0.3 }, content);
    assert.ok(signed.gold > 0);
    assert.ok(report(signed, content).includes('Znak dnia: +30% złota i materiałów.'), report(signed, content).join(' | '));
    assert.ok(report(signed, contentIn('en')).includes('Sign of the day: +30% gold and materials.'), report(signed, contentIn('en')).join(' | '));
    const plain = simulateHunt({ character, equipped, hp: 99999, name: 'Mira', areaId: 'boar-thicket', minutes: 60, seed: 'znak:raport' }, content);
    assert.ok(!report(plain, content).some((line) => line.startsWith('Znak dnia')));
  });
});

describe('Co przyniesie wyprawa (engine)', () => {
  const { character, equipped } = typicalCharacter('warrior', 24, content);
  const input = { character, equipped, hp: 99999, name: 'Mira', areaId: 'boar-thicket', minutes: 60 };

  test("the averages of the samples that went as planned: the same for the same seed, the shares of XP on top, the materials' shares", () => {
    const found = huntYield(input, { seed: 'plon', samples: 8 }, content);
    assert.ok(found.trips > 0 && found.trips <= 8);
    assert.ok(found.xp > 0 && found.gold > 0, JSON.stringify(found));
    assert.equal(found.classXp, found.xp);
    // The usual span of one exploration's XP, around the average (#244).
    const [low, high] = found.xpRange;
    assert.ok(low > 0 && low <= found.xp && found.xp <= high, JSON.stringify(found.xpRange));
    assert.deepEqual(huntYield(input, { seed: 'plon', samples: 8 }, content), found);
    const materials = Object.values(found.materials);
    assert.ok(materials.length > 0 && materials.every((share) => share > 0), JSON.stringify(found.materials));
    // The Kultywacja's share more character XP, the guild's and the Plac
    // treningowy's more class XP.
    const more = huntYield(input, { seed: 'plon', samples: 8, xpShare: 0.1, classXpShare: 0.5 }, content);
    assert.equal(more.gold, found.gold);
    assert.ok(Math.abs(more.xp - found.xp * 1.1) <= 2, `${found.xp} → ${more.xp}`);
    assert.ok(more.xpRange.every((one, index) => Math.abs(one - found.xpRange[index] * 1.1) <= 2), `${found.xpRange} → ${more.xpRange}`);
    assert.ok(Math.abs(more.classXp - found.xp * 1.5) <= 2, `${found.xp} → ${more.classXp}`);
    // Under the Znak dnia, more gold.
    assert.ok(huntYield({ ...input, sign: 0.3 }, { seed: 'plon', samples: 8 }, content).gold > found.gold);
  });

  test('none where no sample went as planned', () => {
    const weak = typicalCharacter('warrior', 1, content);
    assert.equal(huntYield({ ...weak, hp: 1, name: 'Mira', areaId: 'boar-thicket', minutes: 240 }, { seed: 'plon', samples: 4 }, content), null);
  });
});

describe('Znak dnia and „Co przyniesie wyprawa” through the API', () => {
  const { call, db, signUp } = useServer({ TEST_CLOCK: 'on' });
  const clock = NOON;
  let cookie;
  const as = (method, path, body) => call(method, path, { cookie, body, now: clock });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const signs = daySigns(NOON, content);
  // A land's place under the sign and another without it.
  const land = content.regionsById.windfalls;
  const signedPlace = signs.lands[land.id].areaId;
  const plainPlace = land.areas.find((area) => area.id !== signedPlace).id;

  beforeEach(async () => {
    ({ cookie } = await signUp('znak'));
    await call('POST', '/api/character', { cookie, body: { name: 'Znak', classId: 'warrior', appearance: 'female' } });
    await run(`UPDATE characters SET level = 30, class_level = 30, points = '{"strength":40,"vitality":40}', tutorial = '["skip","ending"]'`);
  });

  test("the day's signs come with the character, and the content tells their texts", async () => {
    const answer = await as('GET', '/api/character');
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.data.daySigns, signs);
    const shown = (await as('GET', '/api/content')).data.daySigns;
    assert.equal(shown.bonusPercent, 30);
    assert.equal(shown.texts.chip, 'Znak dnia: +{bonus}%');
    assert.equal(shown.omens.length, content.daySigns.omens.length);
  });

  test('an exploration set out under the sign keeps its bonus to the report; one elsewhere none', async () => {
    const options = async () => JSON.parse((await first("SELECT options FROM activities WHERE character_id = (SELECT id FROM characters WHERE name = 'Znak')")).options);
    assert.equal((await as('POST', '/api/hunts', { areaId: plainPlace, minutes: 5 })).status, 201);
    assert.equal((await options()).sign, undefined);
    await as('POST', '/api/test/skip-time');
    const plain = await as('POST', '/api/hunts/claim');
    assert.equal(plain.status, 200, JSON.stringify(plain.data).slice(0, 300));
    assert.ok(!plain.data.report.system.some((line) => line.startsWith('Znak dnia')));

    assert.equal((await as('POST', '/api/hunts', { areaId: signedPlace, minutes: 60 })).status, 201);
    assert.equal((await options()).sign, 0.3);
    await as('POST', '/api/test/skip-time');
    const signed = await as('POST', '/api/hunts/claim');
    assert.equal(signed.status, 200, JSON.stringify(signed.data).slice(0, 300));
    assert.ok(signed.data.report.summary.gold > 0, JSON.stringify(signed.data.report.summary));
    assert.ok(signed.data.report.system.includes('Znak dnia: +30% złota i materiałów.'), signed.data.report.system.join(' | '));
  });

  test("„Co przyniesie wyprawa”: the averages of a place and a length, with the materials' names and rarities; the wrong place or length refused", async () => {
    const answer = await as('GET', `/api/hunts/yield?area=${plainPlace}&minutes=15`);
    assert.equal(answer.status, 200, JSON.stringify(answer.data).slice(0, 300));
    assert.equal(answer.data.area, plainPlace);
    assert.equal(answer.data.minutes, 15);
    const found = answer.data.yield;
    assert.ok(found.xp > 0 && found.gold > 0 && found.classXp === found.xp, JSON.stringify(found));
    assert.ok(found.xpRange[0] <= found.xp && found.xp <= found.xpRange[1], JSON.stringify(found.xpRange));
    assert.ok(found.materials.length > 0 && found.materials.length <= 8);
    for (const material of found.materials) {
      assert.ok(content.materials.some((one) => one.id === material.materialId), material.materialId);
      assert.ok(material.label && material.rarityName && material.color && material.share > 0, JSON.stringify(material));
    }
    // The same answer again; under the sign more gold than elsewhere at the
    // same length.
    assert.deepEqual((await as('GET', `/api/hunts/yield?area=${plainPlace}&minutes=15`)).data, answer.data);
    assert.equal((await as('GET', `/api/hunts/yield?area=${signedPlace}&minutes=15`)).status, 200);
    assert.equal((await as('GET', '/api/hunts/yield?area=no-such-place&minutes=15')).status, 400);
    assert.equal((await as('GET', `/api/hunts/yield?area=${plainPlace}&minutes=7`)).status, 400);
    assert.equal((await as('GET', `/api/hunts/yield?area=${plainPlace}&minutes=15&hard=1&meal=no-such-dish`)).status, 200);
  });

  // The author, 22.12.2026: the threat low with the potions chosen, and the
  // window „Łupy” empty, as every sample went without them and fainted.
  test('an exploration that only potions carry to its end brings its loot, as its threat counts them', async () => {
    // No gear on and most points in Mądrość: the first with HP enough to come
    // back with the potions, and not without them.
    // (On a Trudna wyprawa, at the first level that fits: which one moves
    // with the strength of the characters and creatures.)
    const asked = 'area=boar-thicket&minutes=60&hard=1';
    let alone = null;
    let found = null;
    for (const level of [34, 32, 30, 28, 26, 25]) {
      const pool = 14 * (level - 1);
      for (let vitality = 0; vitality <= pool && !found; vitality += 28) {
        await run(`UPDATE characters SET level = ${level}, class_level = ${level}, potions = '{"healing":99}', points = '{"wisdom":${pool - vitality},"vitality":${vitality}}' WHERE name = 'Znak'`);
        const answer = await as('GET', `/api/hunts/yield?${asked}`);
        assert.equal(answer.status, 200);
        alone = answer.data.yield;
        if (alone) break;
        found = (await as('GET', `/api/hunts/yield?${asked}&heal=60&below=0.6&kind=healing`)).data.yield;
      }
      if (found) break;
    }
    assert.equal(alone, null);
    assert.ok(found?.xp > 0 && found.gold > 0, JSON.stringify(found));
  });
});
