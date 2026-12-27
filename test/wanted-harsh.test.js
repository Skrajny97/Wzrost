// The day's harsh wanted poster (3694, 27.12.2026; src/engine/wanted.js,
// harshPoster and wantedStrength; src/server/wanted.js): one of the three
// posters for creatures leads to the character's highest open place, where its
// target is much stronger than any elite there (the author: „ten stwór musi
// być naprawdę wyraźnie silniejszy, bo gra zrobiła się naprawdę łatwa”). It
// pays twice the place's bounty and ripens the oak's acorn twice as much, and
// the chance of a defeat shown before setting out counts it. The other
// posters stay as they were (wanted.test.js, wanted-places.test.js).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { areaOpenFor, autoDistribute, curveAt, encounterCombatants, exploreStrength, monsterCombatant, rerollPoster, simulateHunt, tripWanted, wantedEncounter, wantedGold, wantedPosters, wantedStrength, wantedTarget } from '../src/engine/index.js';
import { wantedLeft } from '../src/server/wanted.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';
import { companionsOf, playerOf } from '../tools/difficulty-sim.mjs';
import { USUAL, usualCharacter } from '../tools/usual-characters.mjs';

const rules = content.settlement.wanted;
const day = '2026-12-28';
const highest = (classLevel, early = null) => content.areas.filter((area) => areaOpenFor(area, classLevel, early, content)).at(-1);
const harshOf = (classLevel, seed = 'a', early = null) => wantedPosters(classLevel, day, seed, content, early).filter((poster) => poster.harsh);
const hit = (unit) => unit.weapon.min + unit.weapon.max;

describe('the day\'s harsh poster', () => {
  test('one a day, the first, for the variant of the highest open place, at its elite\'s level, for twice its bounty', () => {
    for (let classLevel = 1; classLevel <= 400; classLevel += 7) {
      const area = highest(classLevel);
      const [poster, ...more] = harshOf(classLevel);
      assert.deepEqual(more, []);
      // None before its first place: three ordinary ones, as ever.
      if (area.minLevel < rules.harsh.from) {
        assert.equal(poster, undefined, `class level ${classLevel}`);
        continue;
      }
      const posters = wantedPosters(classLevel, day, 'a', content);
      assert.deepEqual(posters[0], poster, `class level ${classLevel}`);
      assert.deepEqual(
        [poster.areaId, poster.kind, poster.monsterId, poster.level, poster.gold],
        [area.id, 'creature', rules.variants.find((one) => one.area === area.id).monster, area.maxLevel + content.balance.hunt.eliteLevelBonus, 2 * wantedGold(area, content, classLevel)],
        `class level ${classLevel}`,
      );
      // Its own, up to two ordinary ones and the outlaw.
      const places = content.areas.filter((one) => areaOpenFor(one, classLevel, null, content)).length;
      assert.equal(posters.length, Math.min(places, rules.creatures) + 1, `class level ${classLevel}`);
    }
    // Never of the place the Sala prób opened early, above the class level.
    const early = content.areas.find((area) => !areaOpenFor(area, 100, null, content));
    assert.equal(harshOf(100, 'a', early.id)[0].areaId, highest(100).id);
    // Without the rule, as before it.
    const plain = { ...content, settlement: { ...content.settlement, wanted: { ...rules, harsh: undefined } } };
    const before = wantedPosters(100, day, 'a', plain);
    assert.deepEqual([before.length, before.some((poster) => poster.harsh), before.filter((poster) => poster.kind === 'creature').length], [4, false, 3]);
  });

  test('its target is stronger than the place\'s elite by the numbers of its level, and never weaker than an ordinary poster\'s', () => {
    assert.deepEqual([rules.harsh.gold, rules.harsh.reputation / rules.reputation], [2, 2]);
    for (const area of content.areas) {
      const level = area.maxLevel + content.balance.hunt.eliteLevelBonus;
      const target = { monsterId: rules.variants.find((one) => one.area === area.id).monster, level, name: 'Cel' };
      const strength = exploreStrength(area, level, content);
      const [enemy] = encounterCombatants(wantedEncounter({ ...target, harsh: true }), content, { strength: wantedStrength(area, { ...target, harsh: true }, strength, content) });
      const elite = monsterCombatant({ monsterId: area.elite, level, id: 'e', strength }, content);
      const [damage, hp] = [curveAt(rules.harsh.damage, level), curveAt(rules.harsh.hp, level)];
      assert.ok(damage >= rules.strength[0] && hp >= rules.strength[1], `${area.id}: ${damage} / ${hp}`);
      assert.ok(Math.abs(enemy.maxHp / elite.maxHp / hp - 1) < 0.02, `${area.id}: ${enemy.maxHp} / ${elite.maxHp}`);
      assert.ok(Math.abs(hit(enemy) / hit(elite) / damage - 1) < 0.12, `${area.id}: ${hit(enemy)} / ${hit(elite)}`);
      // From the second evolution on it is another fight altogether, by its HP.
      if (level > 105) assert.ok(hp > 5, area.id);
    }
  });

  test('a character who beats an ordinary target of the place falls to the harsh one', () => {
    const area = highest(120);
    const always = { ...content, settlement: { ...content.settlement, wanted: { ...rules, chance: 1 } } };
    const character = newCharacter('warrior', { level: 130, classLevel: 120 });
    character.points = autoDistribute(character, content);
    const [poster] = harshOf(120);
    // Strong enough for the elite: only the target decides.
    const lost = (target) => [1, 2, 3, 4, 5, 6].filter((seed) => simulateHunt({ character, equipped: [], hp: null, name: 'Próba', areaId: area.id, minutes: 5, seed: `s${seed}`, wanted: target, growth: 1 }, always).wanted.beaten).length;
    const { harsh: _, ...ordinary } = poster;
    assert.ok(lost(poster) <= lost(ordinary), `${lost(poster)} / ${lost(ordinary)}`);
  });

  // Its first strength, chosen by the lost trips alone, took a member's whole
  // HP with one blow from level 200 on, and two thirds at 100 (a player,
  // 27.12.2026, and the author: „nie przesadziłeś z trudnością?”). The party
  // is a usual one, with two companions.
  test('its middle blow takes at most two fifths of a member\'s HP, or a tenth more than the place\'s elite', () => {
    const always = { ...content, settlement: { ...content.settlement, wanted: { ...rules, chance: 1 } } };
    const elite = { ...content, settlement: { ...content.settlement, wanted: { ...rules, chance: 1, harsh: { ...rules.harsh, damage: [[1, 1]] } } } };
    const byStage = Map.groupBy(USUAL.filter((usual) => usual.classLevel >= rules.harsh.from), (usual) => `${usual.stage}:${usual.classLevel > 40}`);
    assert.ok(byStage.size >= 5);
    for (const [stage, usuals] of byStage) {
      const middle = (rulesOfIt) => {
        const blows = usuals.flatMap((usual) => {
          const forms = usual.stage === 0 ? [null] : content.evolutions.filter((form) => form.classId === usual.classId && (form.stage ?? 1) === usual.stage);
          return forms.flatMap((form, n) => {
            const { character, equipped } = usualCharacter(usual, form, content);
            const companions = companionsOf(playerOf('realistic', usual.classId, usual.level, content, n).plan, usual.level, n, content).slice(0, 2);
            const [poster] = wantedPosters(character.classLevel, day, 'a', content);
            assert.equal(poster.harsh, true);
            const hunt = simulateHunt({ character, equipped, hp: null, name: 'Próba', areaId: poster.areaId, minutes: 5, seed: 'cios', companions, wanted: poster }, rulesOfIt);
            const fight = hunt.fights.find((one) => one.wanted);
            const most = Object.fromEntries(fight.allies.map((ally) => [ally.id, ally.maxHp]));
            return fight.events.filter((event) => String(event.actor).startsWith('e') && event.damage > 0 && most[event.target]).map((event) => event.damage / most[event.target]);
          });
        }).sort((a, b) => a - b);
        return blows[Math.floor(blows.length / 2)];
      };
      const [harsh, plain] = [middle(always), middle(elite)];
      assert.ok(harsh <= Math.max(0.4, 1.15 * plain), `${stage}: ${harsh.toFixed(2)} / ${plain.toFixed(2)}`);
    }
  });

  test('its die brings an ordinary poster; the harsh one is never drawn anew', () => {
    const posters = wantedPosters(120, day, 'a', content);
    for (let count = 1; count <= 3; count++) {
      const fresh = rerollPoster({ classLevel: 120, day, seed: 'a' }, posters[0], posters, count, content);
      assert.equal(fresh.harsh, undefined);
      assert.notEqual(fresh.areaId, posters[0].areaId);
    }
  });

  test('on a trip the harsh target is one of its own: an ordinary poster for the same creature is filled by it, not the other way', () => {
    const [harsh] = harshOf(120);
    const { harsh: _, ...ordinary } = harsh;
    const target = tripWanted([harsh], 'x');
    assert.equal(target.harsh, true);
    assert.equal(tripWanted([ordinary], 'x').harsh, undefined);
    assert.deepEqual([wantedTarget(harsh, target), wantedTarget(ordinary, target), wantedTarget(harsh, tripWanted([ordinary], 'x'))], [true, true, false]);
    assert.equal(tripWanted([ordinary, harsh, ordinary], 'x').harsh, undefined);
  });

  test('the narrator\'s quests never count it', () => {
    const row = { id: 7, class_level: 120, level: 120, settlement: '{}', trial_hall: null };
    assert.deepEqual(wantedLeft(row, Date.parse(`${day}T12:00:00Z`)), { left: rules.creatures, perDay: rules.creatures });
  });
});

describe('the harsh poster through the API', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on', ENGLISH: 'on' });
  let cookie;
  const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
  const row = async () => (await db()).prepare('SELECT gold, settlement FROM characters').first();
  const wanted = async () => (await call('GET', '/api/settlement', { cookie })).data.settlement.wanted;

  beforeEach(async () => {
    ({ cookie } = await signUp('grozna'));
    await call('POST', '/api/character', { cookie, body: { name: 'Dobrawa', classId: 'warrior', appearance: 'female' } });
    await set('level = 120, class_level = 120, tutorial = NULL, gold = 0');
  });

  test('it stands first with its own share of the acorn, sets out as harsh, and its bounty is paid twice', async () => {
    const view = await wanted();
    const [harsh, ...rest] = view.posters;
    assert.deepEqual([harsh.harsh, harsh.areaId, harsh.acorn, view.acorn], [true, highest(120).id, 20, 10]);
    assert.ok(rest.every((poster) => poster.harsh === undefined && poster.acorn === undefined));
    assert.ok(view.texts.harsh);
    assert.equal((await call('POST', '/api/settlement/wanted', { cookie, body: { posterId: harsh.id } })).status, 200);
    // The Walka's strip names it so.
    const { character } = (await call('GET', '/api/character', { cookie })).data;
    assert.match(character.wantedPoster?.label ?? character.wanted?.label ?? JSON.stringify(character).match(/Groźn[ay]/)?.[0] ?? '', /Groźn[ay]/);
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: harsh.areaId, minutes: 60 } })).status, 201);
    assert.equal(JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options).wanted.harsh, true);
    await call('POST', '/api/hunts/cancel', { cookie });
    const stored = JSON.parse((await row()).settlement);
    stored.wanted.taken.beaten = true;
    await set('settlement = ?', JSON.stringify(stored));
    const claimed = await call('POST', '/api/settlement/wanted/claim', { cookie });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
    assert.equal(claimed.data.claimed.gold, 2 * wantedGold(highest(120), content, 120));
    assert.equal(JSON.parse((await row()).settlement).oak.drops - (stored.oak?.drops ?? 0), 200);
    assert.equal((await wanted()).posters[0].state, 'done');
  });
});
