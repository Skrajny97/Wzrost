// The teams of the Brama Wypraw (src/engine/guild-teams.js; data/guilds.json
// `map.teams`; DECISIONS.md, „Mapa za Bramą: drużyny z rolami, dowódcą i własną
// wyprawą”): the seats and who may sit in them, the road of the week, the trips
// and how often the usual team wins them, and the common boss of Sunday.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  createRng,
  guildLacks,
  heartFight,
  heartOutcome,
  heartPart,
  heartReward,
  heartShare,
  heartStrikesAt,
  heartWeakened,
  landGuards,
  levelsFit,
  questPeriod,
  rewardRarities,
  seatFor,
  teamChance,
  teamLacks,
  teamRoad,
  teamsLeaveAt,
  teamSeats,
  teamTrip,
  trialDay,
  wholePercents,
} from '../src/engine/index.js';
import { allChampions, allGuards, rosterAt, teamOf } from '../tools/guild-teams-sim.mjs';
import { content } from './helpers/content.js';

const rules = content.guilds.map.teams;
const HOUR = 3600000;

describe('the seats', () => {
  test('the first Wojownik guards, the first Kleryk heals, the others strike in the order they came', () => {
    assert.deepEqual(teamSeats([], content), [null, null, null, null, null]);
    assert.deepEqual(teamSeats(['mage', 'cleric', 'warrior', 'cleric', 'warrior'], content), [2, 1, 0, 3, 4]);
    assert.deepEqual(teamSeats(['mage', 'shadow'], content), [null, null, 0, 1, null]);
    // Six, or four who strike, do not fit.
    assert.equal(teamSeats(['mage', 'mage', 'mage', 'mage'], content), null);
    assert.equal(teamSeats(['warrior', 'warrior', 'warrior', 'warrior', 'warrior'], content), null);
    // The Kleryk who struck heals once the other one is gone.
    assert.deepEqual(teamSeats(['warrior', 'cleric'], content), [0, 1, null, null, null]);
  });

  test('a seat for one more, and what a team lacks', () => {
    assert.equal(seatFor(['warrior'], 'cleric', content), 1);
    assert.equal(seatFor(['warrior', 'cleric'], 'cleric', content), 2);
    assert.equal(seatFor(['warrior', 'mage', 'mage', 'mage'], 'archer', content), -1);
    assert.equal(seatFor(['warrior', 'mage', 'mage', 'mage'], 'cleric', content), 1);
    assert.deepEqual(teamLacks([], content), ['guard', 'healer']);
    assert.deepEqual(teamLacks(['cleric', 'mage'], content), ['guard']);
    assert.deepEqual(teamLacks(['cleric', 'warrior'], content), []);
  });

  test('levels as near as in a band of the Mapa', () => {
    const { spread, highSpread } = content.guilds.map.band;
    assert.ok(levelsFit([], content) && levelsFit([40], content));
    assert.ok(levelsFit([40, 40 + spread], content));
    assert.ok(!levelsFit([40, 41 + spread], content));
    assert.ok(levelsFit([highSpread.above + 1, highSpread.above + 1 + highSpread.spread], content));
    assert.ok(!levelsFit([highSpread.above + 1, highSpread.above + 2 + highSpread.spread], content));
  });

  test('what keeps a guild from any team', () => {
    const one = (classId, classLevel) => ({ classId, classLevel });
    assert.deepEqual(guildLacks([one('mage', 40)], content), { roles: ['guard', 'healer'], apart: false });
    assert.deepEqual(guildLacks([one('warrior', 40), one('mage', 40)], content), { roles: ['healer'], apart: false });
    assert.deepEqual(guildLacks([one('warrior', 40), one('cleric', 180)], content), { roles: [], apart: true });
    assert.equal(guildLacks([one('warrior', 40), one('cleric', 180), one('warrior', 150)], content), null);
  });
});

describe('the road of the week', () => {
  test('in every land, on any day it starts: other kinds, other guards, none of the too strong, and the champion', () => {
    const lands = content.regions.filter((land) => land.areas.some((area) => area.champion));
    assert.ok(lands.length > 10);
    for (const land of lands) {
      for (let days = 0; days <= 6; days++) {
        const road = teamRoad({ seed: `7:${land.id}`, landId: land.id, days }, content);
        assert.equal(road.places.length, rules.places[days]);
        assert.equal(new Set(road.places.map((place) => place.kind)).size, road.places.length, land.id);
        assert.equal(new Set(road.places.map((place) => place.monsterId)).size, road.places.length, land.id);
        assert.ok(road.places.every((place) => rules.guards[place.monsterId] !== 0 && land.areas.some((area) => area.id === place.areaId)), land.id);
        assert.equal(road.boss.monsterId, land.areas.find((area) => area.champion).champion);
        assert.deepEqual(teamRoad({ seed: `7:${land.id}`, landId: land.id, days }, content), road);
      }
      // Enough of them, so that two weeks in a land are not the same.
      assert.ok(landGuards(land.id, content).filter((guard) => rules.guards[guard.monsterId] !== 0).length >= 6, land.id);
    }
    // A shorter road leaves a day or more to spare for a lost trip.
    assert.ok(rules.places.every((places, days) => places <= days + 1 && places < 10));
    assert.deepEqual(rules.places.slice(2).every((places, days) => places <= days + 2), true);
  });

  test('the table of guards names creatures that guard something, and every champion can be met', () => {
    const met = new Set([...allGuards(content), ...allChampions(content)].map((guard) => guard.monsterId));
    for (const id of Object.keys(rules.guards)) assert.ok(met.has(id), id);
    for (const { monsterId } of allChampions(content)) assert.ok(rules.guards[monsterId] !== 0, monsterId);
  });

  test('every champion is spoken of in its own gender', () => {
    // The men whose names end as a woman's; a new land's champion joins one list or the other.
    const men = ['nyja', 'rokita', 'moon-eater'];
    for (const { monsterId } of allChampions(content)) {
      const { name } = content.monstersById[monsterId];
      const [word] = name.split(' ');
      const gender = men.includes(monsterId) ? undefined : /a$/.test(word) ? 'f' : /[eo]$/.test(word) ? 'n' : undefined;
      assert.equal(rules.genders[monsterId], gender, name);
    }
  });

  test('the hours: teams leave by the end of the day, on Sunday in time for the Serce, also as the clocks change', () => {
    for (const day of [Date.UTC(2027, 0, 17, 12), Date.UTC(2027, 2, 28, 12), Date.UTC(2026, 9, 25, 12)]) {
      const date = { day: trialDay(day, content), ...questPeriod('daily', day, content) };
      assert.equal(date.day, 6);
      const hour = (ms) => new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
      const leaves = teamsLeaveAt(date, content);
      const strikes = heartStrikesAt(date.endsAt, content);
      assert.deepEqual([hour(leaves), hour(strikes)], [`${rules.lastHour}:00`, `${rules.heart.hour}:00`]);
      assert.ok(leaves + content.guilds.map.hours * HOUR <= strikes);
      assert.equal(teamsLeaveAt({ ...date, day: 5 }, content), date.endsAt);
    }
  });
});

const roster = (level) => rosterAt(level, content);
const usual = (level, count, seed = 'usual') => teamOf(createRng(`${seed}:${level}:${count}`), roster(level), { count });

describe('a trip', () => {
  const [guard] = allGuards(content).filter((one) => rules.guards[one.monsterId] === undefined);

  test('the same for the same seed, with and without its playback, each fight from what the last one left', () => {
    const fighters = usual(64, 5);
    const trip = teamTrip({ fighters, guard, seed: 'a' }, content);
    assert.deepEqual(teamTrip({ fighters, guard, seed: 'a' }, content), trip);
    const shown = teamTrip({ fighters, guard, seed: 'a', record: true }, content);
    assert.deepEqual([shown.won, shown.fights.map((fight) => fight.hpAfter)], [trip.won, trip.fights.map((fight) => fight.hpAfter)]);
    assert.ok(shown.fights[0].events.length > 0 && shown.fights[0].allies.length === 5);
    for (const [index, fight] of trip.fights.entries()) if (index > 0) assert.ok(fight.hpBefore.every((hp, at) => hp >= trip.fights[index - 1].hpAfter[at] && hp > 0));
    assert.equal(trip.won, trip.fights.length === rules.fights.length && trip.fights.every((fight) => fight.won));
  });

  test('its creatures come from the levels alone, not from the gear, and are weaker for fewer', () => {
    const foes = (fighters) => teamTrip({ fighters, guard, seed: 'b', record: true }, content).fights[0].enemies;
    const five = usual(64, 5);
    const bare = five.map((one) => ({ ...one, equipped: [] }));
    assert.deepEqual(foes(bare).map((one) => one.maxHp), foes(five).map((one) => one.maxHp));
    const pair = foes(five.slice(0, 2));
    assert.equal(pair.length, rules.groups[1]);
    assert.ok(pair[0].maxHp < foes(five)[0].maxHp);
    assert.equal(foes(five).length, rules.groups[4]);
  });

  test('the usual team wins about seven of ten, before and after each evolution', () => {
    for (const level of [31, 64, 118, 225]) {
      const rng = createRng(`wins:${level}`);
      const all = roster(level);
      const guards = allGuards(content).filter((one) => rules.guards[one.monsterId] !== 0).filter((_, index) => index % 23 === 0);
      let won = 0;
      const trips = 80;
      for (let trip = 0; trip < trips; trip++) won += teamTrip({ fighters: teamOf(rng, all), guard: guards[trip % guards.length], seed: `wins:${level}:${trip}` }, content).won ? 1 : 0;
      assert.ok(won / trips > rules.aims.place - 0.2 && won / trips < rules.aims.place + 0.2, `${level}: ${won} z ${trips}`);
    }
  });

  test('the chance is told in steps, never none and never all', () => {
    const five = usual(118, 5);
    const bare = five.map((one) => ({ ...one, equipped: [] }));
    const chance = (fighters) => teamChance({ fighters, guard, seed: 'c' }, content);
    assert.equal(chance(bare), rules.chance.step);
    assert.equal(chance(five) % rules.chance.step, 0);
    assert.equal(chance(five), chance(five));
  });
});

describe('the Serce', () => {
  test('the deeds take HP off the boss, fewer of it for more teams, and never all', () => {
    assert.equal(heartWeakened({ deeds: 0, teams: 1 }, content), 0);
    assert.equal(heartWeakened({ deeds: 2, teams: 1 }, content), 0.18);
    assert.ok(Math.abs(heartWeakened({ deeds: 6, teams: 3 }, content) - 0.18) < 1e-9);
    assert.equal(heartWeakened({ deeds: 40, teams: 1 }, content), rules.heart.weaker);
    // Every place of a full road done for the guild takes the most there is.
    assert.ok(Math.abs(heartWeakened({ deeds: rules.places[6], teams: 1 }, content) - rules.heart.weaker) < 1e-9);
    assert.equal(heartWeakened({ deeds: 0, teams: 0 }, content), 0);
  });

  test('each team strikes the whole bar at its own level, and what it took is a part of it', () => {
    const [boss] = allChampions(content);
    const fighters = usual(64, 5);
    const people = fighters.map(({ character }) => ({ level: character.level, classLevel: character.classLevel }));
    const alone = heartPart({ people, boss, teams: 1 }, content);
    const beside = heartPart({ people, boss, teams: 3 }, content);
    assert.ok(beside > alone && beside < 1.2 * alone);
    const one = heartFight({ fighters, boss, teams: 3, weaker: 0.18, seed: 'd', record: true }, content);
    assert.ok(Math.abs(one.fight.enemies[0].maxHp - 3 * 0.82 * beside) <= 1);
    assert.equal(one.fight.enemies.length, 1 + rules.heart.company);
    assert.ok(one.took >= 0 && one.took <= 1);
    assert.equal(heartFight({ fighters, boss, teams: 3, weaker: 0.18, seed: 'd' }, content).took, one.took);
    // One who took it all took all of it, whatever its length.
    const strong = fighters.map((one) => ({ ...one, character: { ...one.character, points: { strength: 1e6, agility: 1e6, intelligence: 1e6, vitality: 1e6, dexterity: 1e6 } } }));
    assert.equal(heartFight({ fighters: strong, boss, teams: 7, weaker: 0.09, seed: 'd' }, content).took, 1);
  });

  test('it falls when together they took all of it', () => {
    assert.deepEqual(heartOutcome([]), { won: false, left: 1, shares: [] });
    assert.deepEqual(heartOutcome([1]), { won: true, left: 0, shares: [1] });
    const stood = heartOutcome([0.25, 0.5]);
    assert.deepEqual([stood.won, stood.left, stood.shares], [false, 0.25, [0.25, 0.5]]);
    const fell = heartOutcome([0.5, 1, 0.5]);
    assert.deepEqual([fell.won, fell.left, fell.shares], [true, 0, [0.25, 0.5, 0.25]]);
  });

  test('whole per cents make a hundred', () => {
    assert.deepEqual(wholePercents([1 / 3, 1 / 3, 1 / 3]), [34, 33, 33]);
    assert.deepEqual(wholePercents([0.405, 0.345, 0.25]), [41, 34, 25]);
    const rng = createRng('percents');
    for (let turn = 0; turn < 200; turn++) {
      const parts = Array.from({ length: 1 + Math.floor(rng.next() * 7) }, () => rng.next());
      const sum = parts.reduce((all, one) => all + one, 0);
      assert.equal(wholePercents(parts.map((one) => one / sum)).reduce((all, one) => all + one, 0), 100);
    }
  });

  test('the great chest is as full as the boss was beaten and the week long; the own reward is epic at least', () => {
    assert.equal(heartShare({ left: 0, days: 6 }), 1);
    assert.equal(heartShare({ left: 0.25, days: 6 }), 0.75);
    assert.equal(heartShare({ left: 0, days: 3 }), 0.5);
    assert.equal(heartShare({ left: 1, days: 6 }), 0);
    for (const level of [10, 120, 300]) assert.ok(Object.keys(rewardRarities(level, content)).every((rarity) => ['epic', 'legendary', 'mythic', 'divine'].includes(rarity)));
    const item = heartReward({ level: 120, classId: 'mage', classLevel: 125, areaId: allChampions(content)[0].areaId, seed: 'e' }, content);
    assert.ok(['epic', 'legendary', 'mythic', 'divine'].includes(item.rarity));
    assert.deepEqual(heartReward({ level: 120, classId: 'mage', classLevel: 125, areaId: allChampions(content)[0].areaId, seed: 'e' }, content), item);
  });
});
