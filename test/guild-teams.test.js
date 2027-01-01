// The teams of the Brama Wypraw (src/engine/guild-teams.js; data/guilds.json
// `map.teams`; DECISIONS.md, „Mapa za Bramą: drużyny z rolami, dowódcą i własną
// wyprawą”): the seats and who may sit in them, the road of the week, the trips
// and how often the usual team wins them, and the common boss of Sunday.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  bossHp,
  createRng,
  encounterCombatants,
  guildLacks,
  heartFight,
  heartOutcome,
  heartReward,
  heartShare,
  heartStrikesAt,
  heartWeakened,
  landGuards,
  levelsFit,
  questPeriod,
  rewardRarities,
  seatFor,
  strengthAt,
  teamChance,
  teamLacks,
  teamLevel,
  teamMakeup,
  teamRoad,
  teamsLeaveAt,
  teamSeats,
  teamsOn,
  teamTrip,
  trialDay,
  wholePercents,
} from '../src/engine/index.js';
import { allChampions, allGuards, rosterAt, someGuards, teamOf } from '../tools/guild-teams-sim.mjs';
import { content } from './helpers/content.js';

const rules = content.guilds.map.teams;
const HOUR = 3600000;

describe('the seats', () => {
  // People by their class, or by a form: "inquisitor" is a Kleryk of that form.
  const person = (id) => (content.evolutionsById[id] ? { classId: content.evolutionsById[id].classId, evolution: id } : { classId: id });
  const people = (...ids) => ids.map(person);

  test('the first Wojownik guards, the first Kleryk heals, the others strike in the order they came', () => {
    assert.deepEqual(teamSeats([], content), [null, null, null, null, null]);
    assert.deepEqual(teamSeats(people('mage', 'cleric', 'warrior', 'cleric', 'warrior'), content), [2, 1, 0, 3, 4]);
    assert.deepEqual(teamSeats(people('mage', 'shadow'), content), [null, null, 0, 1, null]);
    // Six do not fit.
    assert.equal(teamSeats(people('warrior', 'cleric', 'mage', 'mage', 'mage', 'mage'), content), null);
    // The Kleryk who struck heals once the other one is gone.
    assert.deepEqual(teamSeats(people('warrior', 'cleric'), content), [0, 1, null, null, null]);
  });

  test('a seat for one more, and what a team lacks', () => {
    const seat = (one, ...ids) => seatFor(people(...ids), person(one), content);
    assert.equal(seat('cleric', 'warrior'), 1);
    assert.equal(seat('cleric', 'warrior', 'cleric'), 2);
    assert.equal(seat('archer', 'warrior', 'mage', 'mage', 'mage'), -1, 'a fourth who strikes');
    assert.equal(seat('cleric', 'warrior', 'mage', 'mage', 'mage'), 1);
    assert.deepEqual(teamLacks([], content), ['guard', 'healer']);
    assert.deepEqual(teamLacks(people('cleric', 'mage'), content), ['guard']);
    assert.deepEqual(teamLacks(people('cleric', 'warrior'), content), []);
  });

  // The author, 28.12.2026: „Ścieżka Egzorcysty w bramach wypraw nie powinna mieć
  // roli healera, źle to ustawiłeś”.
  test('the Inkwizytor and every later form of it strikes and never heals', () => {
    const { except } = rules.seats.find(({ role }) => role === 'healer');
    for (const id of except) assert.ok(content.evolutionsById[id].classId === 'cleric' && !content.evolutionsById[id].from, `${id} begins a line of the Kleryk`);
    const line = [];
    for (let form = content.evolutionsById.inquisitor; form; form = content.evolutions.find((one) => one.from === form.id)) line.push(form.id);
    assert.ok(line.length >= 5);
    for (const id of line) {
      assert.deepEqual(teamSeats(people('warrior', id), content), [0, null, 1, null, null], id);
      assert.deepEqual(teamLacks(people('warrior', id), content), ['healer'], id);
      assert.equal(seatFor(people('warrior', 'mage', 'mage', 'mage'), person(id), content), -1, id);
      assert.deepEqual(guildLacks([{ ...person('warrior'), classLevel: 80 }, { ...person(id), classLevel: 80 }], content), { roles: ['healer'], apart: false }, id);
    }
    for (const id of ['cleric', 'healer', 'priest', 'archangel', 'seer']) assert.deepEqual(teamLacks(people('warrior', id), content), [], id);
    // Beside one who heals it is one of the three who strike.
    assert.deepEqual(teamSeats(people('inquisitor', 'warrior', 'priest'), content), [1, 2, 0, null, null]);
  });

  test('one who turns into an Inkwizytor in a full team keeps a place in it, and the team waits for a healer', () => {
    const full = people('warrior', 'inquisitor', 'mage', 'mage', 'mage');
    assert.deepEqual(teamSeats(full, content), [0, 4, 1, 2, 3]);
    assert.deepEqual(teamLacks(full, content), ['healer']);
    assert.equal(seatFor(full, person('priest'), content), -1, 'nobody more comes in until one leaves');
    assert.equal(seatFor(full.slice(0, 4), person('priest'), content), 1);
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

// The author, 28.12.2026: „żeby jednak można było wyruszać w pięciu graczy o jakichkolwiek
// klasach, ale żeby wojownik + kleryk + 3 atakujący dostawali wzmocnienie +50% a każda klasa
// inna (linia Wojownika, Łucznika, Maga, Kleryka, Cienia) +100%”, „Ten hotfix będzie działał od
// jutra”, and „za każdą powtórzoną formę -25% czyli 3 takie same formy = -50%”.
describe('from 29.12.2026 any classes make a team', () => {
  const open = teamsOn('2026-12-29', content);
  const person = (id) => (content.evolutionsById[id] ? { classId: content.evolutionsById[id].classId, evolution: id } : { classId: id, evolution: null });
  const people = (...ids) => ids.map(person);

  test('until that day as before, from it by the new rules and words, the rest of the game the same', () => {
    assert.equal(teamsOn('2026-12-28', content), content);
    assert.equal(teamsOn('2027-01-03', content), open);
    assert.notEqual(open, content);
    assert.deepEqual([open.balance, open.guilds.map.band, open.guilds.map.teams.creatures], [content.balance, content.guilds.map.band, rules.creatures]);
    const [before, now] = [rules.texts, open.guilds.map.teams.texts];
    assert.equal(now.how.length, before.how.length);
    assert.deepEqual(now.how.slice(2), before.how.slice(2));
    assert.notEqual(now.how[0], before.how[0]);
    assert.deepEqual([now.free.attack, now.free.guard, before.free.guard !== now.free.guard], ['wolne', 'wolne', true]);
    assert.equal(now.errors.inTeam, before.errors.inTeam);
    assert.equal(before.makeup, undefined);
  });

  test('everybody finds a seat while there is one, and two are enough to set out', () => {
    const seat = (one, ...ids) => seatFor(people(...ids), person(one), open);
    assert.equal(seat('archer', 'warrior', 'mage', 'mage', 'mage'), 1, 'where a healer sat');
    assert.equal(seat('mage', 'mage', 'mage', 'mage', 'mage'), 1);
    assert.equal(seat('mage', 'mage', 'mage', 'mage', 'mage', 'mage'), -1);
    assert.equal(seat('priest', 'inquisitor', 'mage'), 1, 'who heals has the healer’s all the same');
    assert.deepEqual(teamLacks(people('mage'), open), ['attack']);
    assert.deepEqual(teamLacks(people('mage', 'mage'), open), []);
    assert.deepEqual(teamLacks(people('shadow', 'mage', 'mage', 'archer', 'inquisitor'), open), []);
  });

  test('a guild needs two of near levels', () => {
    const one = (classLevel) => ({ classId: 'mage', classLevel });
    assert.deepEqual(guildLacks([one(40)], open), { roles: ['attack'], apart: false });
    assert.deepEqual(guildLacks([one(40), one(180)], open), { roles: [], apart: true });
    assert.equal(guildLacks([one(180), one(40), one(41)], open), null);
  });

  test('a full team is stronger by who is in it, each repeated form makes it weaker, and no more than by so much', () => {
    const makeup = (...ids) => {
      const { by, bonus, penalty, forms, all } = teamMakeup(people(...ids), open);
      return [by, bonus, penalty, forms, all];
    };
    // Somebody of every class, whatever the Kleryk does.
    assert.deepEqual(makeup('guardian', 'sniper', 'arcanist', 'inquisitor', 'assassin'), ['classes', 1, 0, [], 1]);
    assert.deepEqual(makeup('guardian', 'priest', 'arcanist', 'elementalist', 'assassin'), ['roles', 0.5, 0, [], 0.5]);
    // An Inkwizytor heals nobody (28.12.2026), and four have no bonus.
    assert.deepEqual(makeup('guardian', 'inquisitor', 'arcanist', 'elementalist', 'assassin'), [null, 0, 0, [], 0]);
    assert.deepEqual(makeup('guardian', 'priest', 'arcanist', 'assassin'), [null, 0, 0, [], 0]);
    // Two of one form a quarter less, three a half; two pairs a half too.
    assert.deepEqual(makeup('arcanist', 'arcanist'), [null, 0, 0.25, ['arcanist'], -0.25]);
    assert.deepEqual(makeup('guardian', 'priest', 'arcanist', 'arcanist', 'assassin'), ['roles', 0.5, 0.25, ['arcanist'], 0.25]);
    assert.deepEqual(makeup('guardian', 'priest', 'arcanist', 'arcanist', 'arcanist'), ['roles', 0.5, 0.5, ['arcanist'], 0]);
    assert.deepEqual(makeup('sniper', 'sniper', 'arcanist', 'arcanist', 'assassin'), [null, 0, 0.5, ['sniper', 'arcanist'], -0.5]);
    assert.deepEqual(makeup('arcanist', 'arcanist', 'arcanist', 'arcanist', 'priest'), [null, 0, 0.75, ['arcanist'], -0.75]);
    assert.deepEqual(makeup('arcanist', 'arcanist', 'arcanist', 'arcanist', 'arcanist'), [null, 0, 0.75, ['arcanist'], -0.75]);
    // The same line at another stage is another form; none has evolved: the class itself.
    const [first, later] = [content.evolutionsById.arcanist, content.evolutions.find((one) => one.from === 'arcanist')];
    assert.deepEqual(makeup(first.id, later.id), [null, 0, 0, [], 0]);
    assert.deepEqual(makeup('mage', 'mage'), [null, 0, 0.25, ['mage'], -0.25]);
    // Nothing of it before that day.
    assert.equal(teamMakeup(people('guardian', 'sniper', 'arcanist', 'priest', 'assassin'), content).all, 0);
  });

  test('so much more, or less, HP and blows have all of them on the way and in the Serce, played back the same', () => {
    const roster = rosterAt(105, content);
    const fighters = teamOf(createRng('makeup'), roster);
    const [guard] = someGuards(1, content);
    const [boss] = allChampions(content);
    const hpOf = (trip) => trip.fights[0].allies.map((unit) => unit.maxHp);
    const trip = (power) => teamTrip({ fighters, guard, seed: 'makeup', power, record: true }, content);
    const [plain, more, less] = [trip(0), trip(0.5), trip(-0.25)];
    hpOf(plain).forEach((hp, index) => {
      assert.ok(Math.abs(hpOf(more)[index] - hp * 1.5) <= 1 && Math.abs(hpOf(less)[index] - hp * 0.75) <= 1, `${hp}`);
    });
    assert.deepEqual(trip(0.5), more);
    // The creatures are the same whoever comes.
    assert.deepEqual(more.fights[0].enemies.map((unit) => unit.maxHp), plain.fights[0].enemies.map((unit) => unit.maxHp));
    const strike = (power) => heartFight({ fighters, boss, teams: 1, weaker: 0, seed: 'makeup', power }, content).took;
    assert.ok(strike(1) > strike(0) && strike(0) > strike(-0.75), `${strike(1)} ${strike(0)} ${strike(-0.75)}`);
    const chance = (power) => teamChance({ fighters, guard, seed: 'makeup', power }, content);
    assert.ok(chance(0.5) > chance(-0.5), `${chance(0.5)} ${chance(-0.5)}`);
  });
});

// The author, 31.12.2026, after 185 real trips fought again (97% of them won): „Tak wydaj to”.
describe('from Monday 4.01.2027 the creatures on the road have twice the HP', () => {
  const [open, harder] = [teamsOn('2027-01-03', content), teamsOn('2027-01-04', content)];
  const [guard] = someGuards(1, content);
  const fightersAt = (level) => teamOf(createRng(`harder:${level}`), rosterAt(level, content));

  test('the same blows and twice the HP of each at every level, for the same teams, with the same words', () => {
    assert.notEqual(harder, open);
    assert.equal(teamsOn('2027-03-01', content), harder);
    assert.equal(teamsOn('2026-12-29', content), open);
    const [before, now] = [open.guilds.map.teams, harder.guilds.map.teams];
    assert.deepEqual(now.creatures.strengthByLevel.places, before.creatures.strengthByLevel.places.map(([level, blows, hp]) => [level, blows, 2 * hp]));
    assert.deepEqual({ ...now, creatures: null }, { ...before, creatures: null });
    assert.deepEqual({ ...now.creatures, strengthByLevel: null }, { ...before.creatures, strengthByLevel: null });
    for (const level of [30, 105, 230]) {
      const first = (rules) => teamTrip({ fighters: fightersAt(level), guard, seed: 'harder', record: true }, rules).fights[0].enemies;
      const [plain, tough] = [first(open), first(harder)];
      assert.deepEqual(tough.map(({ name }) => name), plain.map(({ name }) => name));
      for (const [index, { maxHp }] of tough.entries()) assert.ok(Math.abs(maxHp - 2 * plain[index].maxHp) <= 1, `${maxHp} ${plain[index].maxHp}`);
    }
  });

  test('a trip of the days before plays back the same, and the leader sees the chance of the day', () => {
    const fighters = fightersAt(105);
    const trip = (rules) => teamTrip({ fighters, guard, seed: 'harder' }, rules);
    assert.deepEqual(trip(open), trip(content));
    // (With the Wzmocnienie of a Wojownik and a Kleryk.)
    const chance = (rules) => teamChance({ fighters, guard, seed: 'harder', power: 0.5 }, rules);
    assert.equal(chance(open), chance(content));
    assert.ok(chance(harder) < chance(open), `${chance(harder)} ${chance(open)}`);
  });

  test('the boss of the Serce and his company stay as they are', () => {
    const { boss, places } = harder.guilds.map.teams.creatures.strengthByLevel;
    assert.deepEqual(boss, rules.creatures.strengthByLevel.boss);
    assert.notDeepEqual(places, rules.creatures.strengthByLevel.places);
    // (The server fights the Serce by the game as it is: heartFight(…, content()).)
    const [one] = allChampions(content);
    assert.equal(bossHp({ boss: one, level: 105 }, harder), bossHp({ boss: one, level: 105 }, content));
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
        assert.ok(road.places.every((place) => rules.creatures.own[place.monsterId] !== 0 && land.areas.some((area) => area.id === place.areaId)), land.id);
        assert.equal(road.boss.monsterId, land.areas.find((area) => area.champion).champion);
        assert.deepEqual(teamRoad({ seed: `7:${land.id}`, landId: land.id, days }, content), road);
      }
      // Enough of them, so that two weeks in a land are not the same.
      assert.ok(landGuards(land.id, content).filter((guard) => rules.creatures.own[guard.monsterId] !== 0).length >= 6, land.id);
    }
    // A shorter road leaves a day or more to spare for a lost trip.
    assert.ok(rules.places.every((places, days) => places <= days + 1 && places < 10));
    assert.deepEqual(rules.places.slice(2).every((places, days) => places <= days + 2), true);
  });

  test('the table of guards names creatures that guard something, and every champion has blows and HP of his own', () => {
    const met = new Set(allGuards(content).map((guard) => guard.monsterId));
    for (const id of Object.keys(rules.creatures.own)) assert.ok(met.has(id), id);
    assert.deepEqual(Object.keys(rules.creatures.champions).sort(), [...new Set(allChampions(content).map((one) => one.monsterId))].sort());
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
  const [guard] = allGuards(content).filter((one) => rules.creatures.own[one.monsterId] === undefined);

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

  // The author, 27.12.2026: „Nie chcemy takich sztucznych mnożników, serio”.
  test('a creature of a level is the same for whoever comes: any class, evolution, gear and number', () => {
    // The last fight, the guard and its own, as they stand before it.
    const foes = (fighters) => teamTrip({ fighters: fighters.map((one) => ({ ...one, character: { ...one.character, points: { strength: 1e6, agility: 1e6, intelligence: 1e6, vitality: 1e6, dexterity: 1e6 } } })), guard, seed: 'b', record: true }, content).fights.at(-1).enemies;
    const kinds = (list) => new Map(list.map((one) => [one.name.replace(/ \d+$/, ''), one.maxHp]));
    const five = usual(100, 5);
    const met = kinds(foes(five));
    const others = [
      five.map((one) => ({ ...one, equipped: [] })),
      // Before the evolution and after it, at the same level.
      five.map((one) => ({ ...one, character: { ...one.character, classLevel: 60, evolution: null } })),
      five.map((one) => ({ ...one, character: { ...one.character, classLevel: 210 } })),
      five.slice(0, 2),
      [five[0], five[1], five[1]],
    ];
    for (const fighters of others) for (const [name, hp] of kinds(foes(fighters))) assert.equal(hp, met.get(name) ?? hp, name);
    assert.equal(kinds(foes(five.slice(0, 2))).size, 1);
    // Fewer who go meet fewer of them.
    for (const [index, count] of rules.company.entries()) if (index > 0) assert.equal(foes(five.slice(0, index + 1)).length, 1 + count);
    const first = (count) => teamTrip({ fighters: five.slice(0, count), guard, seed: 'b', record: true }, content).fights[0].enemies.length;
    for (const count of [2, 3, 4, 5]) assert.equal(first(count), rules.groups[count - 1]);
    // A higher level is a harder road.
    assert.equal(teamLevel(five.map((one) => one.character)), 100);
    assert.ok([...kinds(foes(usual(130, 5))).values()][0] > [...met.values()][0]);
  });

  // As every module outside the trips (test/one-strength.test.js).
  test('its numbers are those it has outside the trips, by the table of the Brama at its level', () => {
    const { strengthByLevel, guard: chief, own, champions } = rules.creatures;
    const plain = (monsterId, strength, level) => encounterCombatants({ members: [{ monsterId, level }] }, content, { strength, groupFactor: 1, outside: true })[0].maxHp;
    for (const one of someGuards(6, content)) {
      const { level, fights } = teamTrip({ fighters: usual(155, 5), guard: one, seed: 'n', record: true }, content);
      // All of a trip to a guard as many times harder as its place is easier.
      const [damage, hp] = strengthAt(level, strengthByLevel.places).map((times) => times * (own[one.monsterId] ?? 1));
      for (const met of fights[0].enemies) assert.equal(met.maxHp, plain(met.monsterId, [damage, hp], level), met.name);
      const last = fights.at(-1);
      if (last.kind === 'guard') assert.equal(last.enemies[0].maxHp, plain(one.monsterId, [damage * chief.damage, hp * chief.hp], level), one.monsterId);
    }
    for (const boss of allChampions(content)) {
      const [damage, hp] = strengthAt(155, strengthByLevel.boss);
      const [blows, more] = champions[boss.monsterId];
      assert.equal(bossHp({ boss, level: 155 }, content), plain(boss.monsterId, [damage * blows, hp * more], 155), boss.monsterId);
    }
  });

  test('the usual team wins about seven of ten', () => {
    for (const level of [30, 70, 130, 230]) {
      const rng = createRng(`wins:${level}`);
      const all = roster(level);
      const guards = someGuards(15, content);
      let won = 0;
      const trips = 80;
      for (let trip = 0; trip < trips; trip++) won += teamTrip({ fighters: teamOf(rng, all), guard: guards[trip % guards.length], seed: `wins:${level}:${trip}` }, content).won ? 1 : 0;
      // (Since the balance of all forms of 30.12.2026 one of levels 50 to 99, where the
      // Magowie slow whole groups less, wins about half; without the team's Wzmocnienie.)
      assert.ok(won / trips > rules.aims.place - 0.25 && won / trips < rules.aims.place + 0.2, `${level}: ${won} z ${trips}`);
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

  test('there is one boss for each team, the same at its level for all, and what a team took is a part of their bar', () => {
    const [boss] = allChampions(content);
    const fighters = usual(64, 5);
    const alone = bossHp({ boss, level: 64 }, content);
    const one = heartFight({ fighters, boss, teams: 3, weaker: 0.18, seed: 'd', record: true }, content);
    assert.ok(Math.abs(one.fight.enemies[0].maxHp - 3 * 0.82 * alone) <= 1);
    assert.equal(heartFight({ fighters: fighters.slice(0, 2).map((other) => ({ ...other, equipped: [] })), boss, teams: 1, weaker: 0, seed: 'd', record: true }, content).fight.enemies[0].maxHp, alone);
    assert.equal(one.fight.enemies.length, 1 + rules.company[4]);
    assert.ok(one.took >= 0 && one.took <= 1);
    assert.equal(heartFight({ fighters, boss, teams: 3, weaker: 0.18, seed: 'd' }, content).took, one.took);
    // One who took it all took all of it, whatever its length.
    const strong = fighters.map((one) => ({ ...one, character: { ...one.character, points: { strength: 1e6, agility: 1e6, intelligence: 1e6, vitality: 1e6, dexterity: 1e6 } } }));
    assert.equal(heartFight({ fighters: strong, boss, teams: 7, weaker: 0.09, seed: 'd' }, content).took, 1);
  });

  test('three usual teams with half of their deeds done for the guild win every other time, and one or six about as often', () => {
    const [level, nights] = [130, 60];
    const all = roster(level);
    const bosses = allChampions(content);
    for (const teams of [1, 3, 6]) {
      const rng = createRng(`nights:${teams}`);
      let won = 0;
      for (let night = 0; night < nights; night++) {
        const boss = bosses[night % bosses.length];
        won += heartOutcome(Array.from({ length: teams }, (_, one) => heartFight({ fighters: teamOf(rng, all), boss, teams, weaker: 0.18, seed: `n:${teams}:${night}:${one}` }, content).took)).won ? 1 : 0;
      }
      assert.ok(Math.abs(won / nights - rules.aims.heart) < 0.22, `${teams}: ${won} z ${nights}`);
    }
  });

  // Every attack on a common bar (test/fight-to-the-end.test.js).
  test('an attack lasts as many moves as every one on a common bar, and then it is over', () => {
    const [boss] = allChampions(content);
    const fighters = usual(130, 5).map((one) => ({ ...one, character: { ...one.character, points: { vitality: 1e9 } } }));
    const { took, fight } = heartFight({ fighters, boss, teams: 1000, weaker: 0, seed: 'o', record: true }, content);
    assert.ok(took > 0 && took < 1);
    assert.deepEqual([fight.won, fight.over], [false, true]);
    const { fight: beaten } = heartFight({ fighters: usual(64, 5).map((one) => ({ ...one, equipped: [] })), boss, teams: 3, weaker: 0, seed: 'o' }, content);
    assert.deepEqual([beaten.won, beaten.over], [false, undefined]);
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
