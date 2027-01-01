// Companions (the Osada, part II): the Karczma's four candidates a week, the
// price the relation with the innkeeper sets, a companion in the fights of
// an exploration at its character's levels (1287 B), its wounds, which heal
// with the character's rest, hiring one through the API, its profession's
// gift of the week, the items it gets from the bag for every slot of the
// character's but the Rdzeń and their upgrades on the Kowadło, what an item
// would change in its numbers (1288), and "Zostań w kwaterze".

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import {
  areaOpenFor,
  candidateRedraw,
  companionAfterHunt,
  companionAt,
  companionBetterSlots,
  companionCombatant,
  companionForm,
  companionGift,
  companionGoes,
  companionPreview,
  companionReady,
  companionSkillLevel,
  companionStays,
  companionValues,
  companionVerdicts,
  companionWearBlock,
  canUse,
  createRng,
  drawCandidates,
  estimateThreat,
  explorationGold,
  generateItem,
  itemRoll,
  hireCost,
  longestHunt,
  ownStories,
  partyStayText,
  questPeriod,
  simulateHunt,
  staying,
  threatSamples,
  upgradedOnCompanion,
} from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';
import { meanwhile, posted } from './helpers/meanwhile.js';
import { readFeatures } from '../src/server/features.js';
import { dismissCompanion, equipCompanion, unequipCompanion } from '../src/server/settlement.js';

const NOW = Date.UTC(2026, 9, 30, 10, 0);
const WEEK = 7 * 86400000;
const character = newCharacter('warrior', { level: 25, classLevel: 25 });
const tuning = content.settlement.companions;

describe('companions in the engine', () => {
  test('four candidates a week, the same all week, each with a class, two or three traits, two skills and gear', () => {
    const candidates = drawCandidates({ character, seed: 's' }, NOW, content);
    assert.equal(candidates.length, tuning.candidates);
    assert.deepEqual(drawCandidates({ character, seed: 's' }, NOW + 3600000, content), candidates);
    assert.notDeepEqual(drawCandidates({ character, seed: 's' }, NOW + WEEK, content), candidates);
    assert.equal(new Set(candidates.map((candidate) => candidate.name)).size, candidates.length);
    for (const candidate of candidates) {
      // At the character's level (1287 B: it fights at the character's levels).
      assert.equal(candidate.level, character.level);
      assert.ok(candidate.traits.length === 2 || candidate.traits.length === 3);
      assert.equal(new Set(candidate.traits).size, candidate.traits.length);
      assert.equal(candidate.skills.length, 2);
      assert.ok(candidate.skills.every((id) => content.skillsById[id].classId === candidate.classId));
      assert.ok(candidate.gear.some((item) => item.slot === 'weapon'));
      assert.equal(hireCost(candidate, content, Infinity), candidate.level * tuning.goldPerLevel);
    }
    // A hired one no longer waits.
    assert.equal(drawCandidates({ character, seed: 's' }, NOW, content, [candidates[0].id]).length, candidates.length - 1);
  });

  test('any standing with the innkeeper may hire, a lower one for more gold', () => {
    // The author: "Nie uzależniaj mozliwosci a cene werbunku od stopnia
    // znajomości. Powinienem móc ale drożej niż na wyższym stopniu".
    const candidate = { level: 30 };
    const prices = content.settlement.standings.map((standing) => hireCost(candidate, content, standing.points));
    assert.ok(prices.every((price, index) => index === 0 || price <= prices[index - 1]), String(prices));
    assert.equal(prices[0], 30 * tuning.goldPerLevel * tuning.priceByStanding.stranger);
    assert.equal(prices.at(-1), 30 * tuning.goldPerLevel);
    assert.ok(prices[0] > prices.at(-1));
  });

  test('traits change the companion in a fight', () => {
    const [candidate] = drawCandidates({ character, seed: 's' }, NOW, content);
    const plain = companionCombatant({ ...candidate, traits: [] }, {}, content);
    const tough = companionCombatant({ ...candidate, traits: ['tough'] }, {}, content);
    assert.equal(tough.maxHp, Math.round(plain.maxHp * 1.1));
    assert.equal(tough.companion, true);
  });

  test('a companion fights beside the character, the same way for the same seed, and gains no XP of its own (1287 B)', () => {
    const candidates = drawCandidates({ character, seed: 's' }, NOW, content);
    const hunt = { character, equipped: [], name: 'Próba', areaId: 'boar-thicket', minutes: 60, seed: 'abc' };
    const party = simulateHunt({ ...hunt, companions: [candidates[0]] }, content);
    assert.deepEqual(simulateHunt({ ...hunt, companions: [candidates[0]] }, content), party);
    assert.equal(party.fights[0].allies.length, 2);
    assert.equal(party.fights[0].allies[1].name, candidates[0].name);
    assert.equal(party.companions[0].id, candidates[0].id);
    assert.equal(simulateHunt(hunt, content).companions, undefined);
    // The level it was stored with counts for nothing: it fights at the
    // character's levels.
    assert.deepEqual(simulateHunt({ ...hunt, companions: [{ ...candidates[0], level: 3 }] }, content), party);
    // Each companion along takes xpCost of the character's XP (235 B: 0.03):
    // none since 1.12.2026 (the author: „Towarzysze z Kwater niech też
    // przestaną zabierać doświadczenie”). With the old cost the same hunt
    // has the same fights and 3% less XP.
    assert.equal(tuning.xpCost, 0);
    const costly = { ...content, settlement: { ...content.settlement, companions: { ...tuning, xpCost: 0.03 } } };
    const paid = simulateHunt({ ...hunt, companions: [candidates[0]] }, costly);
    assert.ok(party.xp > 0);
    assert.deepEqual(paid.fights.map((fight) => fight.won), party.fights.map((fight) => fight.won));
    assert.ok(Math.abs(paid.xp - party.xp * 0.97) <= party.fights.length, `${party.xp} → ${paid.xp}`);
    // After it: the relation of the hour together, no XP and no level.
    const after = companionAfterHunt(candidates[0], { fainted: false, minutes: 60 }, content);
    assert.deepEqual([after.level, after.xp], [candidates[0].level, candidates[0].xp]);
    assert.equal(after.relation, content.settlement.companions.relation.perHour);
    assert.equal(after.wounded, undefined);
    // Fainted, it is wounded until the character has rested to full HP.
    const hurt = companionAfterHunt(candidates[0], { fainted: true }, content);
    assert.equal(hurt.wounded, true);
    assert.equal(companionReady(hurt, false), false);
    assert.equal(companionReady(hurt, true), true);
    assert.equal(companionReady(after, false), true);
  });

  test("a companion counts at its character's level and class level, whatever level it was hired at: its points, HP, form and skills (1287 B)", () => {
    const [candidate] = drawCandidates({ character, seed: 's' }, NOW, content);
    const owner = { level: 60, classLevel: 75 };
    assert.deepEqual(companionCombatant({ ...candidate, level: 10 }, owner, content), companionCombatant({ ...candidate, level: 59 }, owner, content));
    const at = companionAt({ ...candidate, level: 10 }, owner, content);
    assert.deepEqual([at.level, at.classLevel], [60, 75]);
    // More HP and a stronger blow at higher levels of its character.
    const low = companionValues(candidate, { level: 25, classLevel: 25 }, content);
    const high = companionValues(candidate, owner, content);
    assert.ok(high.maxHp > low.maxHp && high.damage > low.damage, `${low.maxHp} → ${high.maxHp}`);
    // Its form by the character's class level, along the path of its first skill.
    assert.equal(companionForm(companionAt(candidate, { level: 45, classLevel: 49 }, content), content), null);
    assert.equal(companionForm(companionAt(candidate, { level: 45, classLevel: 50 }, content), content).path, candidate.skills[0]);
    // Its skills one level more every 2 class levels (skillStep, 1287 B; 4 before).
    assert.equal(tuning.skillStep, 2);
    const skill = content.skillsById[candidate.skills[0]];
    assert.deepEqual(
      [skill.classLevel, skill.classLevel + 1, skill.classLevel + 2, skill.classLevel + 5].map((classLevel) => companionSkillLevel(skill.id, classLevel, content)),
      [1, 1, 2, 3],
    );
  });

  test("a form taking another class's gear wears its own: its worn weapon made into the form's, and the form's weapons put on from the bag (1289)", () => {
    const rng = createRng('regear');
    const path = content.evolutionsById.inquisitor.path;
    const other = content.skills.find((skill) => skill.classId === 'cleric' && !skill.evolution && skill.id !== path).id;
    const cleric = { id: 'c', name: 'Bogna', appearance: 'female', classId: 'cleric', traits: [], skills: [path, other], profession: 'gathering', story: 0, relation: 0 };
    const family = (id) => content.bases.find((base) => (base.family ?? base.id) === id);
    const aspergillum = generateItem({ baseId: family(content.classesById.cleric.weapons[0]).id, level: 100, rarityId: 'rare' }, rng, content);
    const sword = generateItem({ baseId: family('sword').id, level: 100, rarityId: 'rare' }, rng, content);
    const owner = { level: 100, classLevel: 120 };
    // Below class level 100 the Inkwizytor, with the Kleryk's kropidło.
    const before = companionAt({ ...cleric, gear: [{ ...aspergillum, upgrade: 5 }] }, { level: 85, classLevel: 99 }, content);
    assert.equal(companionForm(before, content).id, 'inquisitor');
    assert.equal(before.gear[0].base, aspergillum.base);
    // From 100 the Wielki Inkwizytor: the kropidło made into a miecz, its upgrade kept.
    const at = companionAt({ ...cleric, gear: [{ ...aspergillum, upgrade: 5 }] }, owner, content);
    assert.equal(companionForm(at, content).id, 'grand-inquisitor');
    assert.equal(content.basesById[at.gear[0].base].family ?? at.gear[0].base, 'sword');
    assert.deepEqual([at.gear[0].upgrade, at.gear[0].regeared.from], [5, aspergillum.base]);
    // It fights with it as with a miecz of its own, not at a share of its blow.
    const regeared = companionCombatant({ ...cleric, gear: [{ ...aspergillum, upgrade: 5 }] }, owner, content);
    const own = companionCombatant({ ...cleric, gear: [at.gear[0]] }, owner, content);
    assert.deepEqual([regeared.weapon.min, regeared.weapon.max], [own.weapon.min, own.weapon.max]);
    // The form's weapons go on from the bag, the kropidło no longer does.
    assert.equal(companionWearBlock(cleric, sword, content, owner), null);
    assert.equal(companionWearBlock(cleric, aspergillum, content, owner).code, 'wrong_class');
    assert.equal(companionWearBlock(cleric, sword, content, { level: 85, classLevel: 99 }).code, 'wrong_class');
  });

  // The author, 2.12.2026: „Niech na karcie towarzysza na magentowy kolor
  // podświetla się ikonka slotu nawet gdy ten ma coś założone w nim, ale
  // tylko wtedy gdy do założenia jest coś lepszego”.
  test('a worn slot is marked only when the bag has something better for it; an empty slot never', () => {
    const rng = createRng('better-slots');
    const cleric = { id: 'c', name: 'Bogna', appearance: 'female', classId: 'cleric', traits: [], skills: [], profession: 'gathering', story: 0, relation: 0 };
    const owner = { level: 60, classLevel: 60 };
    const weaponBase = content.bases.find((base) => (base.family ?? base.id) === content.classesById.cleric.weapons[0]).id;
    const weapon = (level, rarityId) => generateItem({ baseId: weaponBase, level, rarityId }, rng, content);
    const worn = { ...weapon(40, 'common'), slot: 'weapon' };
    const strong = weapon(60, 'epic');
    const weak = weapon(10, 'common');
    const wearing = { ...cleric, gear: [worn] };
    assert.deepEqual(companionBetterSlots(wearing, [strong], owner, content), ['weapon']);
    assert.deepEqual(companionBetterSlots(wearing, [weak], owner, content), []);
    assert.deepEqual(companionBetterSlots(wearing, [], owner, content), []);
    // Nothing worn there: the empty slot has its own mark, not this one.
    assert.deepEqual(companionBetterSlots({ ...cleric, gear: [] }, [strong], owner, content), []);
    // Each item's verdict at once, by its id, for the marks of its slot's
    // list (a player, 2.12.2026: „dopiero po rozwinięciu pokazuje się czy
    // dany przedmiot jest lepszy czy gorszy”); the slot's mark and an
    // unfolded item's preview say the same.
    const verdicts = companionVerdicts(wearing, [{ ...strong, id: 11 }, { ...weak, id: 12 }], owner, content);
    assert.equal(verdicts[11], 'better');
    assert.ok(['worse', 'mixed'].includes(verdicts[12]), verdicts[12]);
    assert.deepEqual(companionBetterSlots(wearing, [{ ...strong, id: 11 }, { ...weak, id: 12 }], owner, content, verdicts), ['weapon']);
    assert.deepEqual(companionBetterSlots(wearing, [{ ...weak, id: 12 }], owner, content, verdicts), []);
    assert.deepEqual(
      [companionPreview(wearing, owner, { item: strong }, content).verdict, companionPreview(wearing, owner, { item: weak }, content).verdict],
      [verdicts[11], verdicts[12]],
    );
    assert.deepEqual(companionVerdicts(wearing, [], owner, content), {});
    // Every attribute counts by what it gives in a fight (1713 A), so no
    // list of the class's attributes goes with the verdict any more.
    assert.equal('path' in companionPreview(wearing, owner, { item: strong }, content), false);
  });

  test('one told to stay in the Kwatery goes on no exploration, nor does any while the character is in a Drużyna', () => {
    const [candidate] = drawCandidates({ character, seed: 's' }, NOW, content);
    assert.deepEqual([companionStays(candidate), companionGoes(candidate, { rested: false })], [false, true]);
    const stays = staying(candidate, true);
    assert.deepEqual([stays.stays, companionStays(stays), companionGoes(stays, { rested: true })], [true, true, false]);
    // Told to go again, it is as it was.
    assert.deepEqual(staying(stays, false), candidate);
    // A Drużyna's trip takes no companion (the author: "wtedy nie poluje się
    // z towarzyszem, tylko samemu/z drużyną"): the engine's inParty says so
    // (the server leaves companions off the trip itself, hunts.js).
    assert.deepEqual([companionStays(candidate, true), companionGoes(candidate, { rested: true, inParty: true })], [true, false]);
    // A wounded one still waits for the character's rest.
    assert.deepEqual([companionGoes({ ...candidate, wounded: true }, { rested: false }), companionGoes({ ...candidate, wounded: true }, { rested: true })], [false, true]);
  });

  test("before a Drużyna, one question names the companions going on explorations, who skip the party's trips (828 B, 18.11)", () => {
    const [candidate] = drawCandidates({ character, seed: 's' }, NOW, content);
    const she = { ...candidate, name: 'Dobrosława', appearance: 'female' };
    const he = { ...candidate, name: 'Dobrogost', appearance: 'male' };
    const third = { ...candidate, name: 'Milena', appearance: 'female' };
    const one = 'nie pójdzie na wyprawy z przymierzem: idą na nie tylko echa sprzymierzeńców, bez towarzyszy z Kwater. Na Twoje własne wyprawy, do Labiryntu i Portali pójdzie z Tobą jak zawsze.';
    const many = 'nie pójdą na wyprawy z przymierzem: idą na nie tylko echa sprzymierzeńców, bez towarzyszy z Kwater. Na Twoje własne wyprawy, do Labiryntu i Portali pójdą z Tobą jak zawsze.';
    // None asked when no companion goes: none hired, or all told to stay.
    assert.equal(partyStayText([], content), null);
    assert.equal(partyStayText([staying(she, true), staying(he, true)], content), null);
    assert.equal(partyStayText([she], content), `Dobrosława ${one}`);
    assert.equal(partyStayText([he, staying(she, true)], content), `Dobrogost ${one}`);
    assert.equal(partyStayText([he, she], content), `Dobrogost i Dobrosława ${many}`);
    assert.equal(partyStayText([he, she, third], content), `Dobrogost, Dobrosława i Milena ${many}`);
    // The question leaves the player's own setting as it was.
    assert.deepEqual([he.stays, companionStays(he), companionStays(he, true)], [undefined, false, true]);
  });

  test('no paid training any more (1287 B): its data is gone', () => {
    assert.equal(tuning.training, undefined);
    assert.equal(tuning.xpShare, undefined);
    assert.equal(tuning.catchUp, undefined);
    assert.equal(tuning.levelSpread, undefined);
  });

  test("an upgrade on a companion changes only the item in its place: the level and the try's seed, or the item gone when it broke", () => {
    const [candidate] = drawCandidates({ character, seed: 's' }, NOW, content);
    const weapon = candidate.gear.find((item) => item.slot === 'weapon');
    const body = candidate.gear.find((item) => item.slot === 'chest');
    const up = upgradedOnCompanion(candidate, 'weapon', { result: 'success', upgrade: 1 }, 'r1');
    assert.deepEqual(up.gear.find((item) => item.slot === 'weapon'), { ...weapon, upgrade: 1, lastRoll: 'r1' });
    assert.deepEqual(up.gear.find((item) => item.slot === 'chest'), body);
    assert.deepEqual({ ...up, gear: candidate.gear }, candidate);
    const down = upgradedOnCompanion({ ...up, gear: [{ ...weapon, upgrade: 3 }, body] }, 'weapon', { result: 'failure', upgrade: 2 }, 'r2');
    assert.equal(down.gear.find((item) => item.slot === 'weapon').upgrade, 2);
    const broken = upgradedOnCompanion({ ...up, gear: [{ ...weapon, upgrade: 8 }, body] }, 'weapon', { result: 'broken', upgrade: 8 }, 'r3');
    assert.deepEqual(broken.gear, [body]);
  });
});

describe('new candidates for gold (890 B)', () => {
  const owner = { character: newCharacter('warrior', { level: 50 }), seed: 'nowi' };
  const now = Date.UTC(2026, 10, 12, 12);

  test('each paid draw gives four others, with ids of its own; the week\'s first draw is as before', () => {
    const first = drawCandidates(owner, now, content);
    const second = drawCandidates(owner, now, content, [], 1);
    assert.deepEqual(drawCandidates(owner, now, content, [], 0), first);
    assert.equal(second.length, content.settlement.companions.candidates);
    const week = questPeriod('weekly', now, content).key;
    assert.deepEqual(
      second.map((one) => one.id),
      second.map((_, index) => `${week}:1:${index}`),
    );
    assert.notDeepEqual(
      second.map((one) => [one.name, one.classId]),
      first.map((one) => [one.name, one.classId]),
    );
    // A companion hired from the first draw hides no one of the second.
    assert.equal(drawCandidates(owner, now, content, [first[0].id], 1).length, second.length);
  });

  test('three draws a week, the gold of 2, 4 and 6 hours of exploring at the character\'s level', () => {
    const hour = explorationGold(50, content);
    assert.deepEqual(candidateRedraw(50, 0, content), { gold: Math.round(hour * 2), left: 3, perWeek: 3 });
    assert.deepEqual(candidateRedraw(50, 1, content), { gold: Math.round(hour * 4), left: 2, perWeek: 3 });
    assert.deepEqual(candidateRedraw(50, 2, content), { gold: Math.round(hour * 6), left: 1, perWeek: 3 });
    assert.equal(candidateRedraw(50, 3, content), null);
    assert.ok(candidateRedraw(100, 0, content).gold > candidateRedraw(50, 0, content).gold);
  });
});

// #318 (the author, 13.12.2026: „Porozmawiaj ze wszystkimi” „nie zapisuje
// odpowiednich rozmów towarzyszom z Kwater”): each candidate drew its story
// by itself, so two hired could tell the same story word for word.
describe('each companion with a story of its own (#318)', () => {
  const stories = content.settlement.companions.talks.stories.length;

  test('the week\'s candidates each have a story of their own, none of the hired companions\'; hiring one changes no other\'s', () => {
    for (let index = 0; index < 60; index++) {
      const owner = { character, seed: `historia-${index}` };
      const candidates = drawCandidates(owner, NOW, content);
      const own = candidates.map((one) => one.story % stories);
      assert.equal(new Set(own).size, own.length, own.join());
      const busy = [own[0], (own[0] + 5) % stories];
      const others = drawCandidates(owner, NOW, content, [candidates[0].id], 0, busy);
      assert.ok(others.every((one) => !busy.includes(one.story % stories)), JSON.stringify(others.map((one) => one.story)));
      // The others keep their names, traits and gear.
      assert.deepEqual(
        others.map(({ name, traits, gear }) => ({ name, traits, gear })),
        candidates.slice(1).map(({ name, traits, gear }) => ({ name, traits, gear })),
      );
      // A hired one's story goes to none of the others, which keep theirs.
      const hired = candidates[1];
      assert.deepEqual(
        drawCandidates(owner, NOW, content, [hired.id], 0, [hired.story]).map((one) => one.story),
        candidates.filter((one) => one !== hired).map((one) => one.story),
      );
    }
  });

  test('of two hired with one story, the later takes the next one free and tells it from its first piece; the same list when all differ', () => {
    const first = { id: 'a', story: 15, told: 3, errand: 'together', recalled: true };
    const second = { id: 'b', story: 15, told: 2, errand: 'together', recalled: true, relation: 900 };
    const third = { id: 'c', story: 0, told: 1, relation: 60 };
    const own = ownStories(/** @type {any} */ ([first, second, third]), content);
    assert.equal(own[0], first);
    assert.deepEqual(own[1], { id: 'b', story: 0, relation: 900 });
    // The third had the story the second took: it moves on too.
    assert.deepEqual(own[2], { id: 'c', story: 1, relation: 60 });
    const apart = /** @type {any} */ ([first, { ...second, story: 3 }, third]);
    assert.equal(ownStories(apart, content), apart);
    assert.deepEqual(ownStories([], content), []);
    // Ones without a story stay as they are.
    const storyless = /** @type {any} */ ([{ id: 'x' }, { id: 'y' }, first]);
    assert.equal(ownStories(storyless, content), storyless);
  });
});

describe('a companion\'s gift of the week', () => {
  test('its profession brings goods the character knows, the same all week, once a week', () => {
    const kinds = Object.fromEntries(tuning.professions.map((profession) => [profession.id, profession.goods]));
    for (const profession of tuning.professions) {
      const companion = { id: 'w:1', profession: profession.id };
      const gift = companionGift(companion, { character, seed: 's' }, NOW, content);
      assert.equal(gift.kind, kinds[profession.id]);
      assert.ok(gift.count >= tuning.gifts[gift.kind].min);
      const goods = { herb: content.herbsById, potion: content.potionsById, part: content.partsById }[gift.kind];
      assert.ok(goods[gift.key], `${gift.kind} ${gift.key}`);
      assert.deepEqual(companionGift(companion, { character, seed: 's' }, NOW + 3600000, content), gift);
      assert.equal(companionGift({ ...companion, giftWeek: gift.week }, { character, seed: 's' }, NOW, content), null);
      assert.notEqual(companionGift({ ...companion, giftWeek: gift.week }, { character, seed: 's' }, NOW + WEEK, content), null);
    }
  });
});

describe('companions through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on' });
  let cookie;

  // The camp's Kwatery at a level: a bed for a companion on each.
  const quarters = async (level) => {
    const database = await db();
    await database.prepare("DELETE FROM buildings WHERE building_id = 'quarters'").run();
    if (level > 0) await database.prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'quarters', ?, 0, 0 FROM characters").bind(level).run();
  };

  beforeEach(async () => {
    ({ cookie } = await signUp('karczmarka'));
    await call('POST', '/api/character', { cookie, body: { name: 'Karczmarka', classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare(`UPDATE characters SET level = 25, class_level = 25, gold = 100000`).run();
    await quarters(2);
  });

  const settlement = async () => (await call('GET', '/api/settlement', { cookie })).data.settlement;
  const relation = (points) =>
    (async () => (await db()).prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify({ relations: { [content.settlement.tavern.resident]: points } })).run())();

  test('new candidates for gold, three times a week, each dearer; the companions hired stay (890 B)', async () => {
    const before = await settlement();
    const [first] = before.companions.candidates;
    assert.equal((await call('POST', '/api/settlement/hire', { cookie, body: { candidateId: first.id } })).status, 200);
    const view = (await settlement()).companions;
    assert.deepEqual([view.redraw.left, view.redraw.perWeek], [3, 3]);
    const gold = async () => (await call('GET', '/api/character', { cookie })).data.character.gold;
    const prices = [];
    for (let draw = 1; draw <= 3; draw += 1) {
      const had = await gold();
      const price = (await settlement()).companions.redraw.gold;
      const answer = await call('POST', '/api/settlement/redraw', { cookie, body: {} });
      assert.equal(answer.status, 200, JSON.stringify(answer.data));
      prices.push(price);
      assert.equal(await gold(), had - price);
      const now = answer.data.settlement.companions;
      assert.deepEqual(
        [now.hired.length, now.candidates.length, now.candidates.every((one) => one.id.split(':')[1] === String(draw))],
        [draw === 1 ? 1 : 2, content.settlement.companions.candidates, true],
      );
      // A candidate of the new four can be hired.
      if (draw === 1) assert.equal((await call('POST', '/api/settlement/hire', { cookie, body: { candidateId: now.candidates[0].id } })).status, 200);
    }
    assert.ok(prices[0] < prices[1] && prices[1] < prices[2]);
    assert.deepEqual((await settlement()).companions.redraw, { gold: null, left: 0, perWeek: 3 });
    assert.equal((await call('POST', '/api/settlement/redraw', { cookie, body: {} })).data.error.code, 'no_redraws');
  });

  test('new candidates ask for their gold', async () => {
    await (await db()).prepare('UPDATE characters SET gold = 10').run();
    const answer = await call('POST', '/api/settlement/redraw', { cookie, body: {} });
    assert.equal(answer.data.error.code, 'not_enough_gold');
  });

  test('each companion needs a bed in the camp\'s Kwatery, a level of them for each (104 A)', async () => {
    await quarters(0);
    const camp = (await call('GET', '/api/character', { cookie })).data.character.camp.buildings.find((building) => building.id === 'quarters');
    assert.deepEqual([camp.level, camp.maxLevel, camp.look, camp.next.effect], [0, 3, 1, 'Miejsca dla towarzyszy: 1']);
    let view = (await settlement()).companions;
    assert.deepEqual([view.places, view.moreBeds], [0, true]);
    const [first, second] = view.candidates;
    assert.equal((await call('POST', '/api/settlement/hire', { cookie, body: { candidateId: first.id } })).data.error.code, 'no_bed');
    await quarters(1);
    assert.equal((await call('POST', '/api/settlement/hire', { cookie, body: { candidateId: first.id } })).status, 200);
    assert.equal((await call('POST', '/api/settlement/hire', { cookie, body: { candidateId: second.id } })).data.error.code, 'no_bed');
    await quarters(2);
    view = (await call('POST', '/api/settlement/hire', { cookie, body: { candidateId: second.id } })).data.settlement.companions;
    assert.deepEqual([view.hired.length, view.places], [2, 2]);
    // The second look of the Kwatery stands at their second level.
    const built = (await call('GET', '/api/character', { cookie })).data.character.camp.buildings.find((building) => building.id === 'quarters');
    assert.deepEqual([built.level, built.look, built.effect], [2, 2, 'Miejsca dla towarzyszy: 2']);
  });

  test('the third bed of the Kwatery\'s 3rd level takes a reserve: at most two go on the explorations (author, 10.11.2026)', async () => {
    await quarters(3);
    const built = (await call('GET', '/api/character', { cookie })).data.character.camp.buildings.find((building) => building.id === 'quarters');
    assert.deepEqual([built.level, built.look, built.effect], [3, 3, 'Miejsca dla towarzyszy: 3']);
    const [first, second, third] = (await settlement()).companions.candidates;
    for (const one of [first, second]) {
      const answer = await call('POST', '/api/settlement/hire', { cookie, body: { candidateId: one.id } });
      assert.deepEqual([answer.status, answer.data.text], [200, undefined]);
    }
    // The third, hired while two go, waits in the Kwatery as the reserve.
    const hired = await call('POST', '/api/settlement/hire', { cookie, body: { candidateId: third.id } });
    assert.equal(hired.status, 200);
    assert.ok(hired.data.text.startsWith(`${third.name} zamieszka w Kwaterach jako rezerwow`));
    const view = (id, companions) => companions.hired.find((companion) => companion.id === id).stay;
    let companions = hired.data.settlement.companions;
    assert.deepEqual([companions.places, companions.moreBeds], [3, false]);
    assert.deepEqual([view(first.id, companions).stays, view(second.id, companions).stays], [false, false]);
    assert.deepEqual([view(third.id, companions).stays, view(third.id, companions).reserve, view(third.id, companions).action], [true, true, null]);
    // A third may not go while two go.
    const refused = await call('POST', '/api/settlement/companion-stay', { cookie, body: { companionId: third.id, stays: false } });
    assert.deepEqual([refused.status, refused.data.error.code], [409, 'full_going']);
    // An exploration takes the two who go.
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    const options = JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options);
    assert.deepEqual(options.companions.map((companion) => companion.id).sort(), [first.id, second.id].sort());
    await (await db()).prepare('DELETE FROM activities').run();
    // One of them left in the Kwatery, the reserve may go in its place.
    await call('POST', '/api/settlement/companion-stay', { cookie, body: { companionId: first.id, stays: true } });
    companions = (await settlement()).companions;
    assert.deepEqual([view(third.id, companions).reserve, view(third.id, companions).action.stays], [undefined, false]);
    const goes = await call('POST', '/api/settlement/companion-stay', { cookie, body: { companionId: third.id, stays: false } });
    assert.equal(goes.status, 200);
    companions = goes.data.settlement.companions;
    assert.deepEqual([view(first.id, companions).reserve, view(second.id, companions).stays, view(third.id, companions).stays], [true, false, false]);
  });

  test('candidates wait in the Karczma, and a stranger to the innkeeper hires one too, for more gold', async () => {
    // A friend of Zbylut pays the plain price.
    await relation(content.settlement.standings.at(-1).points);
    const friendly = (await settlement()).companions;
    assert.deepEqual(
      friendly.candidates.map((candidate) => candidate.price),
      friendly.candidates.map((candidate) => candidate.level * tuning.goldPerLevel),
    );
    assert.equal(friendly.cheaper, false);
    // A stranger pays more, and may hire all the same.
    await relation(0);
    let view = (await settlement()).companions;
    assert.deepEqual([view.places, view.cheaper], [2, true]);
    assert.equal(view.candidates.length, tuning.candidates);
    const [first] = view.candidates;
    assert.equal(first.price, Math.round(first.level * tuning.goldPerLevel * tuning.priceByStanding.stranger));
    const hired = await call('POST', '/api/settlement/hire', { cookie, body: { candidateId: first.id } });
    assert.equal(hired.status, 200);
    assert.equal(hired.data.character.gold, 100000 - first.price);
    view = hired.data.settlement.companions;
    assert.deepEqual(view.hired.map((companion) => companion.id), [first.id]);
    assert.equal(view.candidates.length, tuning.candidates - 1);
    // It goes on the next exploration and gains the relation of the time
    // together from it, no XP: it fights at the character's levels (1287 B).
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    const options = JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options);
    assert.deepEqual(options.companions.map((companion) => companion.id), [first.id]);
    await (await db()).prepare('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?').bind(300000, 300000).run();
    const claimed = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claimed.status, 200);
    const after = (await settlement()).companions.hired[0];
    assert.deepEqual([after.level, after.classLevel, after.xp], [25, 25, undefined]);
    assert.ok(after.bond.points > 0);
    // Dismissed, it leaves and does not come back as a candidate this week.
    const dismissed = await call('POST', '/api/settlement/dismiss', { cookie, body: { companionId: first.id } });
    assert.equal(dismissed.data.settlement.companions.hired.length, 0);
    assert.ok(!dismissed.data.settlement.companions.candidates.some((candidate) => candidate.id === first.id));
  });

  test('a wounded companion heals with the character: it stays behind until the character has rested to full HP', async () => {
    const [candidate] = (await settlement()).companions.candidates;
    await call('POST', '/api/settlement/hire', { cookie, body: { candidateId: candidate.id } });
    const database = await db();
    const stored = JSON.parse((await database.prepare('SELECT settlement FROM characters').first()).settlement);
    stored.companions[0].wounded = true;
    await database.prepare('UPDATE characters SET settlement = ?, hp = 1, hp_at = ?').bind(JSON.stringify(stored), Date.now()).run();
    const hurt = (await settlement()).companions.hired[0];
    assert.equal(hurt.wounded, true);
    assert.ok(hurt.healsAt > Date.now());
    // Not yet rested: an exploration goes without it.
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    const alone = JSON.parse((await database.prepare('SELECT options FROM activities').first()).options);
    assert.equal(alone.companions, undefined);
    await call('POST', '/api/hunts/cancel', { cookie });
    // Rested to full HP: healed, and it goes along.
    await database.prepare('UPDATE characters SET hp = 100000, hp_at = ?').bind(Date.now()).run();
    assert.equal((await settlement()).companions.hired[0].wounded, undefined);
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    const options = JSON.parse((await database.prepare('SELECT options FROM activities').first()).options);
    assert.deepEqual(options.companions.map((companion) => companion.id), [candidate.id]);
    const after = JSON.parse((await database.prepare('SELECT settlement FROM characters').first()).settlement);
    assert.equal(after.companions[0].wounded, undefined);
  });

  test('the gift of the week goes to the character\'s goods once a week, at home', async () => {
    const [candidate] = (await settlement()).companions.candidates;
    const hired = await call('POST', '/api/settlement/hire', { cookie, body: { candidateId: candidate.id } });
    const { gift } = hired.data.settlement.companions.hired[0];
    assert.ok(gift.count > 0 && gift.name);
    // The Kwatery on the camp's board have a dot for as long as it waits there.
    const waits = (answer) => answer.data.character.camp.buildings.find((one) => one.id === 'quarters').gift;
    assert.equal(waits(hired), true);
    const column = { herb: 'herbs', potion: 'potions', part: 'parts' }[gift.kind];
    const database = await db();
    const before = JSON.parse((await database.prepare(`SELECT ${column} AS goods FROM characters`).first()).goods)[gift.key] ?? 0;
    const taken = await call('POST', '/api/settlement/gift', { cookie, body: { companionId: candidate.id } });
    assert.equal(taken.status, 200);
    assert.deepEqual(taken.data.gift, { name: gift.name, count: gift.count });
    assert.equal(taken.data.settlement.companions.hired[0].gift, null);
    assert.equal(waits(taken), undefined);
    const after = JSON.parse((await database.prepare(`SELECT ${column} AS goods FROM characters`).first()).goods)[gift.key];
    assert.equal(after, before + gift.count);
    assert.equal((await call('POST', '/api/settlement/gift', { cookie, body: { companionId: candidate.id } })).data.error.code, 'gift_taken');
  });

  // Herbs take no places since 29.11.2026 (the author: „zioła muszą
  // przestać zajmować miejsce w plecaku”); before, a gift of herbs waited
  // for room (the code review).
  test('a gift of herbs goes even into a bag full of items: herbs take no places', async () => {
    const [candidate] = (await settlement()).companions.candidates;
    await call('POST', '/api/settlement/hire', { cookie, body: { candidateId: candidate.id } });
    // The companion turns herbalist: its gift is herbs.
    const database = await db();
    const herbalist = content.settlement.companions.professions.find((one) => one.goods === 'herb').id;
    const stored = JSON.parse((await database.prepare('SELECT settlement FROM characters').first()).settlement);
    stored.companions[0].profession = herbalist;
    await database.prepare("UPDATE characters SET settlement = ?, herbs = '{}', potions = '{}'").bind(JSON.stringify(stored)).run();
    const { gift } = (await settlement()).companions.hired[0];
    assert.equal(gift.kind, 'herb');
    // Every place of the bag taken by items.
    const { bagUsed, bagCapacity } = (await call('GET', '/api/character', { cookie })).data.character;
    const filler = JSON.stringify(generateItem({ baseId: content.bases.find((base) => base.slot === 'chest').id, level: 1 }, createRng('filler'), content));
    await database
      .prepare('WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?) INSERT INTO items (character_id, slot, data, created_at) SELECT characters.id, NULL, ?, 0 FROM characters, n')
      .bind(bagCapacity - bagUsed, filler)
      .run();
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.bagUsed, bagCapacity);
    const taken = await call('POST', '/api/settlement/gift', { cookie, body: { companionId: candidate.id } });
    assert.equal(taken.status, 200, JSON.stringify(taken.data));
    assert.equal(JSON.parse((await database.prepare('SELECT herbs FROM characters').first()).herbs)[gift.key], gift.count);
    assert.equal(taken.data.character.bagUsed, bagCapacity);
  });

  test("items for every slot of the character's but the Rdzeń go on the companion from the bag, by the character's rules at its levels; what it wore goes back, and it gives them back when dismissed (1287 B)", async () => {
    const [candidate] = (await settlement()).companions.candidates;
    await call('POST', '/api/settlement/hire', { cookie, body: { candidateId: candidate.id } });
    const database = await db();
    const rng = createRng('gear');
    const cls = content.classesById[candidate.classId];
    const familyBase = (family) => content.bases.find((base) => (base.family ?? base.id) === family && !(base.classLevel > 25));
    const other = content.bases.find((base) => base.slot === 'weapon' && !cls.weapons.includes(base.family ?? base.id));
    const put = async (base, level = 25) => {
      const item = generateItem({ baseId: base.id, level }, rng, content);
      const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(item)).run();
      return meta.last_row_id;
    };
    const weapon = await put(familyBase(cls.weapons.at(-1)));
    const [talisman, amulet, ring] = await Promise.all(['talisman', 'amulet', 'ring'].map((slot) => put(content.bases.find((base) => base.slot === slot))));
    const boots = await put(content.basesById.boots);
    const wrong = await put(other);
    // Above the level lock of the character's levels (25): not yet.
    const high = await put(familyBase(cls.weapons[0]), 120);
    const bagCount = async () => (await database.prepare('SELECT COUNT(*) AS n FROM items WHERE slot IS NULL').first()).n;
    let hired = (await settlement()).companions.hired[0];
    const slots = content.slots.filter((slot) => !slot.locked);
    assert.deepEqual(hired.wear.map((place) => place.slot), slots.map((slot) => slot.id));
    assert.deepEqual(hired.wear.map((place) => place.slotName), slots.map((slot) => slot.name));
    assert.deepEqual(hired.wear.filter((place) => place.item).map((place) => place.slot).sort(), ['chest', 'weapon']);
    assert.ok([weapon, talisman, amulet, ring, boots].every((id) => hired.wearable.includes(id)) && !hired.wearable.includes(wrong) && !hired.wearable.includes(high));
    assert.deepEqual([hired.later.find((one) => one.id === wrong)?.block, hired.later.find((one) => one.id === high)?.block], ['wrong_class', 'item_level']);
    assert.equal((await call('POST', '/api/settlement/equip', { cookie, body: { companionId: candidate.id, itemId: wrong } })).data.error.code, 'wrong_class');
    assert.equal((await call('POST', '/api/settlement/equip', { cookie, body: { companionId: candidate.id, itemId: high } })).data.error.code, 'item_level');
    // What the boots would change (1288), as its numbers then are.
    const preview = await call('GET', `/api/settlement/companion-preview?companionId=${encodeURIComponent(candidate.id)}&itemId=${boots}`, { cookie });
    assert.equal(preview.status, 200, JSON.stringify(preview.data));
    assert.deepEqual(preview.data.now, hired.stats);
    assert.ok(Object.keys(preview.data.changes).length > 0 && ['better', 'mixed'].includes(preview.data.verdict), JSON.stringify(preview.data.changes));
    // What it wears in that slot now, for a bag item's card (a player's
    // idea, 11.12.2026): nothing on its feet yet, its own weapon where the
    // bag's would go.
    assert.equal(preview.data.worn, null);
    const instead = await call('GET', `/api/settlement/companion-preview?companionId=${encodeURIComponent(candidate.id)}&itemId=${weapon}`, { cookie });
    assert.equal(instead.data.worn.name, hired.wear.find((place) => place.slot === 'weapon').item.name);
    // And its Tier, which that card names after its level (a player, 26.12.2026).
    assert.equal(instead.data.worn.tier, hired.wear.find((place) => place.slot === 'weapon').item.tier);
    assert.ok(instead.data.worn.tier);
    // "Bez ulepszeń i kamieni" on its page (a player through the author,
    // 15.12.2026): the weapon at +10 with a Szmaragd counts as at +0 and
    // without it, as if it had neither.
    const { data: kept } = await database.prepare('SELECT data FROM items WHERE id = ?').bind(weapon).first();
    await database.prepare("UPDATE items SET data = json_set(data, '$.upgrade', 10, '$.gem', 'emerald') WHERE id = ?").bind(weapon).run();
    const ask = async (off) => (await call('GET', `/api/settlement/companion-preview?companionId=${encodeURIComponent(candidate.id)}&itemId=${weapon}${off ? '&upgrades=off' : ''}`, { cookie })).data;
    const [upgraded, bare] = [await ask(false), await ask(true)];
    assert.deepEqual(bare.changes, instead.data.changes);
    assert.notDeepEqual(upgraded.changes, bare.changes);
    assert.ok(upgraded.after.damage > bare.after.damage, JSON.stringify([upgraded.after.damage, bare.after.damage]));
    await database.prepare('UPDATE items SET data = ? WHERE id = ?').bind(kept, weapon).run();
    // The list's mark of each item it can put on now, from the start, and
    // the same as its preview's (a player, 2.12.2026).
    assert.deepEqual(Object.keys(hired.verdicts).map(Number).sort(), [...hired.wearable].sort());
    assert.equal(hired.verdicts[boots], preview.data.verdict);
    // The weapon takes the old one's place, and the old one goes to the bag.
    const before = await bagCount();
    const armed = await call('POST', '/api/settlement/equip', { cookie, body: { companionId: candidate.id, itemId: weapon } });
    assert.equal(armed.status, 200);
    assert.equal(await bagCount(), before);
    hired = armed.data.settlement.companions.hired[0];
    assert.equal(hired.wear.find((place) => place.slot === 'weapon').item.given, true);
    assert.equal(await database.prepare('SELECT id FROM items WHERE id = ?').bind(weapon).first(), null);
    // The talisman, the amulet, the ring and the boots each fill a slot of their own.
    for (const id of [talisman, amulet, ring, boots]) assert.equal((await call('POST', '/api/settlement/equip', { cookie, body: { companionId: candidate.id, itemId: id } })).status, 200);
    assert.equal(await bagCount(), before - 4);
    hired = (await settlement()).companions.hired[0];
    assert.deepEqual(hired.wear.filter((place) => place.item).map((place) => place.slot).sort(), ['amulet', 'chest', 'feet', 'ring', 'talisman', 'weapon']);
    const worn = JSON.parse((await database.prepare('SELECT settlement FROM characters').first()).settlement).companions[0].gear;
    assert.deepEqual(worn.map((item) => item.slot).sort(), ['amulet', 'chest', 'feet', 'ring', 'talisman', 'weapon']);
    // Dismissed, it gives back the five items from the bag and keeps its own armour.
    const dismissed = await call('POST', '/api/settlement/dismiss', { cookie, body: { companionId: candidate.id } });
    assert.equal(dismissed.status, 200);
    assert.equal(await bagCount(), before + 1);
    const back = (await database.prepare('SELECT data FROM items WHERE slot IS NULL').all()).results.map((row) => JSON.parse(row.data));
    assert.ok(['talisman', 'amulet', 'ring', 'feet'].every((slot) => back.some((item) => item.slot === slot && !item.given)));
  });

  test('a companion of a form with another class\'s gear has its worn weapon made into the form\'s once the character\'s class level brings it there, kept so at the next save (1289)', async () => {
    const database = await db();
    const rng = createRng('regear-api');
    const path = content.evolutionsById.inquisitor.path;
    const other = content.skills.find((skill) => skill.classId === 'cleric' && !skill.evolution && skill.id !== path).id;
    const family = (id) => content.bases.find((base) => (base.family ?? base.id) === id);
    const aspergillum = { ...generateItem({ baseId: family(content.classesById.cleric.weapons[0]).id, level: 90, rarityId: 'rare' }, rng, content), upgrade: 4 };
    const companion = { id: 'cleric-1', name: 'Bogna', appearance: 'female', classId: 'cleric', level: 40, xp: 10, traits: ['tough'], skills: [path, other], profession: 'gathering', story: 0, gear: [aspergillum] };
    await database.prepare('UPDATE characters SET settlement = ?, level = 100, class_level = 120').bind(JSON.stringify({ companions: [companion] })).run();
    const hired = (await settlement()).companions.hired[0];
    assert.equal(hired.className, 'Wielka Inkwizytorka');
    const weapon = hired.wear.find((place) => place.slot === 'weapon').item;
    assert.deepEqual([weapon.family, weapon.upgrade], ['sword', 4]);
    // Kept so with the next save of the Osada: a talk.
    assert.equal((await call('POST', '/api/settlement/talk', { cookie, body: { companionId: 'cleric-1' } })).status, 200);
    const stored = JSON.parse((await database.prepare('SELECT settlement FROM characters').first()).settlement).companions[0];
    assert.equal(content.basesById[stored.gear[0].base].family ?? stored.gear[0].base, 'sword');
    assert.deepEqual([stored.gear[0].upgrade, stored.gear[0].regeared.from], [4, aspergillum.base]);
  });

  // The camp's Kowadło at a level, and the character's gold and iron ore.
  const anvil = async (level) =>
    (await db())
      .prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'anvil', ?, 0, 0 FROM characters WHERE true ON CONFLICT (character_id, building_id) DO UPDATE SET level = excluded.level")
      .bind(level)
      .run();
  const stock = async (gold, ore) => (await db()).prepare('UPDATE characters SET gold = ?, resources = ?').bind(gold, JSON.stringify({ wood: 0, stone: 0, 'iron-ore': ore })).run();
  // The Osada as stored, and the item the first companion wears in a place.
  const stored = async () => JSON.parse((await (await db()).prepare('SELECT settlement FROM characters').first()).settlement);
  const storedItem = async (slot) => (await stored()).companions[0].gear.find((item) => item.slot === slot);
  const hireFirst = async () => {
    const [candidate] = (await settlement()).companions.candidates;
    await call('POST', '/api/settlement/hire', { cookie, body: { candidateId: candidate.id } });
    return candidate;
  };
  const upgrade = (companionId, slot, body = {}) => call('POST', '/api/settlement/companion-upgrade', { cookie, body: { companionId, slot, ...body } });
  const placeOf = (view, slot) => view.companions.hired[0].wear.find((place) => place.slot === slot);

  test('a companion who put on several pieces of jewellery keeps the last; the others go back to the bag (migration 0088)', async () => {
    const candidate = await hireFirst();
    const database = await db();
    const rng = createRng('jewellery');
    const piece = (slot) => ({ ...generateItem({ baseId: content.bases.find((base) => base.slot === slot).id, level: 5 }, rng, content), given: true });
    const [talisman, amulet, ring] = ['talisman', 'amulet', 'ring'].map(piece);
    const osada = await stored();
    const [first] = osada.companions;
    // Since 0.1.71 one could wear all three; another wears one, as now
    // (with a story of its own, as each has since #318).
    osada.companions = [
      { ...first, gear: [...first.gear, talisman, amulet, ring] },
      { ...first, id: 'second', story: (first.story + 1) % content.settlement.companions.stories.length, gear: [...first.gear, { ...talisman }] },
    ];
    await database.prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify(osada)).run();
    const { version } = await database.prepare('SELECT version FROM characters').first();
    const migrate = async () => {
      const sql = readFileSync(new URL('../migrations/0088_companion_jewelry.sql', import.meta.url), 'utf8').replace(/^--.*$/gm, '');
      for (const statement of sql.split(';').map((one) => one.trim()).filter(Boolean)) await database.prepare(statement).run();
    };
    await migrate();
    const after = await stored();
    assert.deepEqual(after.companions[0].gear, [...first.gear, ring]);
    assert.deepEqual(after.companions[1], osada.companions[1]);
    assert.deepEqual({ ...after, companions: null }, { ...osada, companions: null });
    const bag = (await database.prepare('SELECT data FROM items WHERE slot IS NULL ORDER BY id').all()).results.map((row) => JSON.parse(row.data));
    const { given: _t, ...plainTalisman } = talisman;
    const { given: _a, ...plainAmulet } = amulet;
    assert.deepEqual(bag.slice(-2), [plainTalisman, plainAmulet]);
    assert.equal((await database.prepare('SELECT version FROM characters').first()).version, version + 1);
    // The Kwatery show the ring in its place; a second run changes nothing.
    assert.equal(placeOf(await settlement(), 'ring').item.slot, 'ring');
    await migrate();
    assert.deepEqual(await stored(), after);
    assert.equal((await database.prepare('SELECT COUNT(*) AS n FROM items WHERE slot IS NULL').first()).n, bag.length);
    assert.equal(candidate.id, first.id);
  });

  test("an item the companion wears is upgraded as on the Kowadło, paid from the character's own gold, ore and materials", async () => {
    const candidate = await hireFirst();
    // Without the Kowadło, the card says so and there is no try.
    assert.deepEqual(placeOf(await settlement(), 'weapon').item.anvil, { level: 0, cap: 0, max: 10, next: null });
    assert.equal((await upgrade(candidate.id, 'weapon')).data.error.code, 'anvil_level');
    await anvil(10);
    await stock(100000, 1000);
    const { next } = placeOf(await settlement(), 'weapon').item.anvil;
    assert.equal(next.level, 1);
    const bagBefore = (await call('GET', '/api/character', { cookie })).data.character.bag.length;
    const chest = await storedItem('chest');
    const tried = await upgrade(candidate.id, 'weapon');
    assert.equal(tried.status, 200, JSON.stringify(tried.data));
    assert.deepEqual([tried.data.upgrade.companionId, tried.data.upgrade.slot, tried.data.upgrade.from], [candidate.id, 'weapon', 0]);
    assert.deepEqual(tried.data.upgrade.cost, next.cost);
    assert.ok(['success', 'failure'].includes(tried.data.upgrade.result));
    // The character pays; only the companion's item changes.
    assert.equal(tried.data.character.gold, 100000 - next.cost.gold);
    assert.equal(tried.data.character.resources['iron-ore'], 1000 - next.cost['iron-ore']);
    assert.equal(tried.data.character.bag.length, bagBefore);
    assert.equal(placeOf(tried.data.settlement, 'weapon').item.upgrade, tried.data.upgrade.to);
    assert.equal((await storedItem('weapon')).upgrade, tried.data.upgrade.to);
    assert.deepEqual(await storedItem('chest'), chest);
    // From +5 on, a material of the item's rarity, from the character's own.
    const database = await db();
    const osada = await stored();
    osada.companions[0].gear = osada.companions[0].gear.map((item) => (item.slot === 'weapon' ? { ...item, upgrade: 4 } : item));
    await database.prepare("UPDATE characters SET settlement = ?, materials = '{}'").bind(JSON.stringify(osada)).run();
    const rarity = (await storedItem('weapon')).rarity;
    assert.deepEqual(placeOf(await settlement(), 'weapon').item.anvil.next.materials, { rarity, count: 1, have: 0, takes: null });
    assert.equal((await upgrade(candidate.id, 'weapon')).data.error.code, 'no_material');
    // Since #295 the universal material of that rarity (another rarity
    // does not count).
    const own = `material:${rarity}`;
    const other = rarity === 'common' ? 'material:rare' : 'material:common';
    await database.prepare('UPDATE characters SET materials = ?').bind(JSON.stringify({ [own]: 3, [other]: 1 })).run();
    // The card names the pieces the try takes, from the character's stock.
    assert.deepEqual(
      placeOf(await settlement(), 'weapon').item.anvil.next.materials.takes.map((one) => [one.key, one.count]),
      [[own, 1]],
    );
    const fifth = await upgrade(candidate.id, 'weapon');
    assert.equal(fifth.status, 200, JSON.stringify(fifth.data));
    assert.deepEqual(fifth.data.upgrade.materials, { [own]: 1 });
    assert.deepEqual(JSON.parse((await database.prepare('SELECT materials FROM characters').first()).materials), { [own]: 2, [other]: 1 });
    // At +6, two pieces.
    const sixth = JSON.parse((await database.prepare('SELECT settlement FROM characters').first()).settlement);
    sixth.companions[0].gear = sixth.companions[0].gear.map((item) => (item.slot === 'weapon' ? { ...item, upgrade: 5 } : item));
    await database.prepare('UPDATE characters SET settlement = ?, materials = ?').bind(JSON.stringify(sixth), JSON.stringify({ [own]: 2 })).run();
    const both = await upgrade(candidate.id, 'weapon');
    assert.equal(both.status, 200, JSON.stringify(both.data));
    assert.deepEqual(both.data.upgrade.materials, { [own]: 2 });
    assert.deepEqual(JSON.parse((await database.prepare('SELECT materials FROM characters').first()).materials), {});
    // A place with nothing in it has nothing to upgrade.
    const empty = await upgrade(candidate.id, 'talisman');
    assert.deepEqual([empty.status, empty.data.error.code], [404, 'item_not_found']);
  });

  test('an item it wears says its „Jakość” on its page, tried on the Kowadło or not', async () => {
    const candidate = await hireFirst();
    await anvil(3);
    await stock(100000, 1000);
    const base = content.bases.find((one) => one.slot === 'weapon' && one.bonus && canUse(one.id, candidate.classId, content));
    const item = generateItem({ baseId: base.id, level: 20, rarityId: 'rare' }, createRng('quality'), content);
    const database = await db();
    const stored = JSON.parse((await database.prepare('SELECT settlement FROM characters').first()).settlement);
    stored.companions[0].gear = [...stored.companions[0].gear.filter((one) => one.slot !== 'weapon'), item];
    await database.prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify(stored)).run();
    const said = Math.round(itemRoll(item, content) * 100) / 100;
    assert.equal(placeOf(await settlement(), 'weapon').item.roll, said);
    assert.equal(placeOf((await upgrade(candidate.id, 'weapon', { roll: '' })).data.settlement, 'weapon').item.roll, said);
  });

  test('two quick taps on "Ulepsz" make and pay one try', async () => {
    const candidate = await hireFirst();
    await anvil(3);
    await stock(100000, 1000);
    // Both taps of the same card name the item's last try as it showed it.
    const { lastRoll: roll } = placeOf(await settlement(), 'weapon').item;
    assert.equal(roll, '');
    const taps = await Promise.all([upgrade(candidate.id, 'weapon', { roll }), upgrade(candidate.id, 'weapon', { roll })]);
    assert.deepEqual(
      taps.map((tap) => tap.status).sort(),
      [200, 409],
    );
    const made = taps.find((tap) => tap.status === 200).data;
    assert.equal(taps.find((tap) => tap.status === 409).data.error.code, 'item_changed');
    const row = await (await db()).prepare('SELECT gold, resources FROM characters').first();
    assert.equal(row.gold, 100000 - made.upgrade.cost.gold);
    assert.equal(JSON.parse(row.resources)['iron-ore'], 1000 - made.upgrade.cost['iron-ore']);
    assert.equal((await storedItem('weapon')).upgrade, made.upgrade.to);
    // The card after the try names it, and the next tap is a try again.
    const next = placeOf(made.settlement, 'weapon').item.lastRoll;
    assert.equal(next, (await storedItem('weapon')).lastRoll);
    assert.equal((await upgrade(candidate.id, 'weapon', { roll: next })).status, 200);
  });

  test('"Zostań w kwaterze": a companion who stays goes on no exploration and gains nothing from it, and its gear is at hand meanwhile', async () => {
    const candidate = await hireFirst();
    await anvil(3);
    await stock(100000, 1000);
    const database = await db();
    const options = async () => JSON.parse((await database.prepare('SELECT options FROM activities').first()).options);
    let hired = (await settlement()).companions.hired[0];
    assert.deepEqual([hired.stay.stays, hired.stay.action.label, hired.away], [false, 'Zostań w kwaterze', null]);
    // Out on an exploration with the character: its gear waits.
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    assert.deepEqual((await options()).companions.map((companion) => companion.id), [candidate.id]);
    hired = (await settlement()).companions.hired[0];
    assert.match(hired.away, /na wyprawie/);
    assert.equal((await upgrade(candidate.id, 'weapon')).data.error.code, 'busy');
    await call('POST', '/api/hunts/cancel', { cookie });
    // Told to stay, it stays home while the character explores alone.
    const told = await call('POST', '/api/settlement/companion-stay', { cookie, body: { companionId: candidate.id, stays: true } });
    assert.equal(told.status, 200, JSON.stringify(told.data));
    assert.equal(told.data.text, `${candidate.name} zostaje w kwaterze.`);
    hired = told.data.settlement.companions.hired[0];
    assert.deepEqual([hired.stay.stays, hired.stay.action.label], [true, 'Idź na wyprawy']);
    assert.equal((await stored()).companions[0].stays, true);
    const before = (await stored()).companions[0];
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    assert.equal((await options()).companions, undefined);
    // At home meanwhile: its item is upgraded.
    assert.equal((await settlement()).companions.hired[0].away, null);
    assert.equal((await upgrade(candidate.id, 'weapon')).status, 200);
    // The report brings it no XP and no relation.
    await database.prepare('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?').bind(300000, 300000).run();
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).status, 200);
    const after = (await stored()).companions[0];
    assert.deepEqual([after.level, after.xp ?? 0, after.relation ?? 0], [before.level, before.xp ?? 0, before.relation ?? 0]);
    // Talks go on as ever.
    assert.equal((await call('POST', '/api/settlement/talk', { cookie, body: { companionId: candidate.id } })).status, 200);
    // "Idź na wyprawy": it goes along again.
    const back = await call('POST', '/api/settlement/companion-stay', { cookie, body: { companionId: candidate.id, stays: false } });
    assert.equal(back.data.text, `${candidate.name} chodzi teraz z postacią na wyprawy.`);
    assert.equal((await stored()).companions[0].stays, undefined);
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    assert.deepEqual((await options()).companions.map((companion) => companion.id), [candidate.id]);
    assert.equal((await call('POST', '/api/settlement/companion-stay', { cookie, body: { companionId: candidate.id } })).data.error.code, 'invalid_stay');
  });

  test('a companion goes on a Szybkie Polowanie and a Błyskawiczne polowanie too, and gains from them as from an exploration (711 A)', async () => {
    const candidate = await hireFirst();
    const gains = (companion) => [companion.level, companion.xp ?? 0, companion.relation ?? 0];
    for (const kind of ['quick', 'flash']) {
      const before = (await stored()).companions[0];
      const done = await call('POST', '/api/hunts/quick', { cookie, body: { areaId: 'windfalls-edge', ...(kind === 'flash' && { kind }) } });
      assert.equal(done.status, 200, JSON.stringify(done.data).slice(0, 300));
      const after = (await stored()).companions[0];
      assert.equal(after.id, candidate.id);
      assert.notDeepEqual(gains(after), gains(before), kind);
    }
  });

  test('"Zdejmij": what a companion wears goes to the bag and its place stays empty, at home, with room in the bag; it fights without it (author, 6.11.2026)', async () => {
    const candidate = await hireFirst();
    const database = await db();
    const bagCount = async () => (await database.prepare('SELECT COUNT(*) AS n FROM items WHERE slot IS NULL').first()).n;
    const takeOff = (slot, companionId = candidate.id) => call('POST', '/api/settlement/unequip', { cookie, body: { companionId, slot } });
    const own = await storedItem('weapon');
    assert.ok(own, 'a hired companion comes with a weapon of its own');
    // Away on an exploration with the character: the item waits.
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    assert.equal((await takeOff('weapon')).data.error.code, 'busy');
    await call('POST', '/api/hunts/cancel', { cookie });
    // No room in the bag: nothing is taken off.
    const filler = JSON.stringify(generateItem({ baseId: content.bases.find((base) => base.slot === 'chest').id, level: 1 }, createRng('filler'), content));
    await database
      .prepare('WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?) INSERT INTO items (character_id, slot, data, created_at) SELECT characters.id, NULL, ?, 0 FROM characters, n')
      .bind(content.balance.items.bagSlots - (await bagCount()), filler)
      .run();
    const full = await takeOff('weapon');
    assert.equal(full.data.error.code, 'bag_full');
    assert.ok(await storedItem('weapon'));
    await database.prepare('DELETE FROM items WHERE slot IS NULL AND data = ?').bind(filler).run();
    // At home, with room: the weapon goes to the bag, and the place is empty.
    const before = await bagCount();
    const done = await takeOff('weapon');
    assert.equal(done.status, 200, JSON.stringify(done.data).slice(0, 300));
    assert.equal(await bagCount(), before + 1);
    assert.equal(placeOf(done.data.settlement, 'weapon').item, null);
    assert.equal(await storedItem('weapon'), undefined);
    const rows = (await database.prepare('SELECT id, data FROM items WHERE slot IS NULL').all()).results.map((row) => ({ id: row.id, ...JSON.parse(row.data) }));
    const back = rows.find((item) => item.slot === 'weapon');
    assert.deepEqual([back.baseId, back.level, back.given], [own.baseId, own.level, undefined]);
    assert.ok(done.data.character.bag.some((item) => item.id === back.id));
    // An empty place, a place it has no such thing in, or no such companion.
    assert.equal((await takeOff('weapon')).data.error.code, 'item_not_found');
    assert.equal((await takeOff('jewelry')).data.error.code, 'item_not_found');
    assert.equal((await takeOff('chest', 'nobody')).data.error.code, 'no_companion');
    // Bare-handed, it still goes and fights.
    const quick = await call('POST', '/api/hunts/quick', { cookie, body: { areaId: 'windfalls-edge' } });
    assert.equal(quick.status, 200, JSON.stringify(quick.data).slice(0, 300));
    // And the weapon goes back on from the bag.
    const again = await call('POST', '/api/settlement/equip', { cookie, body: { companionId: candidate.id, itemId: back.id } });
    assert.equal(again.status, 200, JSON.stringify(again.data).slice(0, 300));
    assert.equal((await storedItem('weapon')).baseId, own.baseId);
  });

  // Another tap's request let in between this tap's read and its save
  // (#444's search, 17.12.2026): the late tap read the companion as before
  // and gave its item back to the bag a second time, as the guard of its
  // insert asked only for the Osada as both taps saved it.
  test('a second tap on "Zdejmij", "Załóż" or "Odpraw" at the same moment gives no item back twice', async () => {
    readFeatures({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on', PACE: 'data' });
    const candidate = await hireFirst();
    const database = await db();
    const bagCount = async () => (await database.prepare('SELECT COUNT(*) AS n FROM items WHERE slot IS NULL').first()).n;
    const save = /^UPDATE characters SET settlement = \?, version = version \+ 1 WHERE id = \? AND version = \?/;
    const twice = async (handler, path, body) => {
      const racing = meanwhile(database, save, () => call('POST', path, { cookie, body }));
      await assert.rejects(handler({ request: posted(path, cookie, body), env: { DB: racing }, now: Date.now(), params: {} }), (error) => error.status === 409);
      assert.ok(racing.done);
    };
    // "Zdejmij": its weapon comes back to the bag once.
    const before = await bagCount();
    await twice(unequipCompanion, '/api/settlement/unequip', { companionId: candidate.id, slot: 'weapon' });
    assert.equal(await bagCount(), before + 1);
    // "Załóż": it wears that weapon again, then another one goes on in its
    // place, and the first comes back once.
    const [back] = (await database.prepare('SELECT id, data FROM items WHERE slot IS NULL').all()).results;
    assert.equal((await call('POST', '/api/settlement/equip', { cookie, body: { companionId: candidate.id, itemId: back.id } })).status, 200);
    const own = JSON.parse(back.data);
    const other = generateItem({ baseId: own.base, level: own.level }, createRng('second weapon'), content);
    const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(other)).run();
    const middle = await bagCount();
    await twice(equipCompanion, '/api/settlement/equip', { companionId: candidate.id, itemId: meta.last_row_id });
    assert.equal(await bagCount(), middle);
    // "Odpraw": the weapon it got from the bag comes back once.
    await twice(dismissCompanion, '/api/settlement/dismiss', { companionId: candidate.id });
    assert.equal(await bagCount(), middle + 1);
  });

  test('the companions who went walk beside the character on the Walka screen, in their looks; one who stays in the Kwatery does not (640 A, 648)', async () => {
    const [first, second] = (await settlement()).companions.candidates;
    for (const candidate of [first, second]) assert.equal((await call('POST', '/api/settlement/hire', { cookie, body: { candidateId: candidate.id } })).status, 200);
    const activity = async () => (await call('GET', '/api/character', { cookie })).data.character.activity;
    const look = ({ name, classId, appearance, form }) => ({ name, classId, appearance, form });
    // Both go: the page gets their names, classes and looks (their forms'
    // too, #371), in the order they set out, and nothing else of them.
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    assert.deepEqual((await activity()).companions, [look(first), look(second)]);
    await call('POST', '/api/hunts/cancel', { cookie });
    // The first stays in the Kwatery: only the second walks.
    assert.equal((await call('POST', '/api/settlement/companion-stay', { cookie, body: { companionId: first.id, stays: true } })).status, 200);
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    assert.deepEqual((await activity()).companions, [look(second)]);
    await call('POST', '/api/hunts/cancel', { cookie });
    // Both stay: the character walks alone, as without companions.
    assert.equal((await call('POST', '/api/settlement/companion-stay', { cookie, body: { companionId: second.id, stays: true } })).status, 200);
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    const alone = await activity();
    assert.equal(alone.kind, 'hunt');
    assert.ok(!('companions' in alone));
  });

  test('no "Trenuj" any more (1287 B): a companion is always at the character\'s levels', async () => {
    await hireFirst();
    assert.equal((await call('POST', '/api/settlement/companion-train', { cookie, body: {} })).status, 404);
    const hired = (await settlement()).companions.hired[0];
    assert.equal(hired.training, undefined);
    await (await db()).prepare('UPDATE characters SET level = 70, class_level = 80').run();
    const later = (await settlement()).companions.hired[0];
    assert.deepEqual([later.level, later.classLevel], [70, 80]);
  });

  // The code review, 13.11.2026: the server keeps the threat's sample fights
  // while the build stays the same, and a companion's relation is part of
  // it (its standing gives the companion more HP and damage, 296 A): a
  // closer bond shows its own threat, not the one of before.
  test('the threat follows a companion\'s relation standing', async () => {
    const database = await db();
    const [drawn] = drawCandidates({ character, seed: 'bond' }, NOW, content);
    const companion = { ...drawn, id: 'bond-test', level: 25 };
    const close = { ...companion, relation: content.settlement.standings.at(-1).points };
    const write = (one) => database.prepare('UPDATE characters SET settlement = ?, hp = 100000, hp_at = ?').bind(JSON.stringify({ companions: [one] }), Date.now()).run();
    const row = await database.prepare('SELECT * FROM characters').first();
    assert.equal((await database.prepare('SELECT COUNT(*) AS count FROM items').first()).count, 0);
    const hero = { classId: row.class_id, level: row.level, xp: row.xp, classLevel: row.class_level, classXp: row.class_xp, points: JSON.parse(row.points), position: row.position, appearance: row.appearance, skills: JSON.parse(row.skills ?? '{}'), evolution: null, professions: {} };
    // As the server asks: up to the character's longest exploration (#335).
    const longest = longestHunt(hero.level, content);
    const threatIn = ({ areaId, hard, avoidRare }, one) => {
      const samples = threatSamples({ character: hero, equipped: [], areaId, companions: [one], hard, longest }, content);
      return estimateThreat({ character: hero, equipped: [], areaId, longest, avoidRare }, content, samples);
    };
    // The highest place open to it, the difficulty there and the elites met or
    // avoided, where the bond changes the threat of some lengths (which one
    // moves with the strength of the creatures).
    const ways = content.areas
      .filter((area) => areaOpenFor(area, hero.classLevel, null, content))
      .reverse()
      .flatMap((area) => ['hell', true, false].flatMap((hard) => [true, false].map((avoidRare) => ({ areaId: area.id, hard, avoidRare }))));
    const way = ways.find((one) => JSON.stringify(threatIn(one, close)) !== JSON.stringify(threatIn(one, companion)));
    assert.ok(way, 'a place where the bond counts');
    const expected = (one) => threatIn(way, one);
    const chosen = way.hard === 'hell' ? '&hell=1' : way.hard ? '&hard=1' : '';
    const options = async () => (await call('GET', `/api/hunts/options?area=${way.areaId}${chosen}`, { cookie })).data.areas[0][way.avoidRare ? 'threatAvoiding' : 'threat'];
    await write(companion);
    assert.deepEqual(await options(), expected(companion));
    await write(close);
    assert.deepEqual(await options(), expected(close));
  });
});
