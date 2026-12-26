// „Średnio w walce” of the Statystyki (src/engine/real-damage.js; DECISIONS.md,
// „Średnio w walce: druga liczba przy „Obrażeniach””): what a character takes on
// average from a usual creature of its level between two moves of it, from
// fights by the game's own rules. The same character always has the same
// number, a better weapon never lowers it, two characters can be compared by
// it, and the creature it is counted on is the one players meet. Then the
// server's answer, and the mark that tells the page when to ask anew.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { cappedChance, createRng, encountersFor, kValue, monsterCombatant, playerCombatant, realDamage, realDamageKey, reduction, simulateFight } from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rule = content.balance.realDamage;
// A character level in the middle of each evolution (class levels 70, 145, …).
const LEVELS = [62, 128, 235, 316, 390];
const firstOf = (form) => (form.from ? firstOf(content.evolutionsById[form.from]) : form);
const players = content.evolutions.map((form) => ({ form, ...playerOf('realistic', form.classId, LEVELS[form.stage - 1], content, 0, firstOf(form).path) }));
const fighter = ({ character, equipped }, more = {}) => playerCombatant({ character: { ...character, ...more }, equipped, name: 'Próba' }, content);
const average = (unit) => realDamage(unit, content).average;
const of = (id) => players.find(({ form }) => form.id === id);
const withWeapon = (player, change) => ({ ...player, equipped: player.equipped.map((item) => (item.slot === 'weapon' ? { ...item, ...change(item) } : item)) });

describe('Średnio w walce: the number', () => {
  test('every form is at its level here, and has one', () => {
    for (const { form, character } of players) assert.equal(character.evolution, form.id);
    for (const player of players) assert.ok(average(fighter(player)) > 0, player.form.id);
  });

  test('the same character always has the same number, whatever its name, its looks and the HP it has now', () => {
    for (const player of players.filter((_, index) => index % 7 === 0)) {
      const unit = fighter(player);
      const again = { ...fighter(player), name: 'Ktoś inny', appearance: 'female', skin: 'dark', hp: 1 };
      assert.deepEqual(realDamage(again, content), realDamage(unit, content));
      assert.equal(realDamageKey(again), realDamageKey(unit));
    }
  });

  test('a better weapon never lowers it, and a point more of a statistic does not either', () => {
    for (const player of players) {
      const now = average(fighter(player));
      const name = `${player.form.id} ${now}`;
      for (const times of [1.01, 1.05, 1.25]) {
        const better = average(fighter(withWeapon(player, ({ damage }) => ({ damage: { ...damage, min: damage.min * times, max: damage.max * times } }))));
        assert.ok(better >= now, `${name}: a weapon ${times} times better gives ${better}`);
      }
      const raised = average(fighter(withWeapon(player, ({ upgrade = 0 }) => ({ upgrade: upgrade + 1 }))));
      assert.ok(raised > now, `${name}: the weapon one upgrade higher gives ${raised}`);
      const { points, level } = player.character;
      for (const stat of content.statIds) {
        const more = average(fighter(player, { points: { ...points, [stat]: (points[stat] ?? 0) + Math.round(level / 2) } }));
        // Quicker by a hair, it may strike one blow in a thousand at another
        // moment.
        assert.ok(more >= now * 0.99, `${name}: more of ${stat} gives ${more}`);
      }
    }
  });

  test('a better armour and resistance change nothing: only what strikes counts', () => {
    for (const player of players.filter((_, index) => index % 4 === 0)) {
      const unit = fighter(player);
      const now = average(unit);
      for (const tougher of [{ armor: unit.armor * 3 }, { magicResist: unit.magicResist * 3 }]) {
        assert.ok(Math.abs(average({ ...unit, ...tougher }) / now - 1) < 0.002, `${player.form.id}: ${JSON.stringify(tougher)}`);
      }
    }
  });
});

describe('Średnio w walce: two characters compared', () => {
  // A character with plain blows alone, one move for each of the creature's.
  const plain = { ...fighter(of('barbarian')), level: 100, skills: [], feat: undefined, critRating: 0, dodgeRating: 0, plainPower: 1, damageBonus: 0, damageScale: 1, speed: rule.creature.speed };
  const blade = { ...plain.weapon, category: 'physical', element: undefined, imbue: undefined, min: 900, max: 1100 };
  const staff = { ...blade, category: 'magical', element: 'fire' };

  test('of plain blows it is the blow less what the creature stops, one for each of its moves', () => {
    const { armor, dodge, magicResist } = rule.creature;
    const physical = average({ ...plain, weapon: blade });
    assert.ok(Math.abs(physical / (1000 * (1 - armor) * (1 - dodge)) - 1) < 0.04, `${physical}`);
    // A spell is as many times stronger as on the character's card (weaponSpell).
    const magical = average({ ...plain, weapon: staff });
    assert.ok(Math.abs(magical / (1000 * content.balance.combat.spellPower * (1 - magicResist)) - 1) < 0.04, `${magical}`);
  });

  test('twice the blow is twice the number, and so is twice the speed; the critical hits count too', () => {
    const now = average({ ...plain, weapon: blade });
    const times = (more) => average({ ...plain, weapon: blade, ...more }) / now;
    assert.ok(Math.abs(times({ damageScale: 2 }) - 2) < 0.01);
    // What the Rdzeń's Artefakty add to every blow.
    assert.ok(Math.abs(times({ damageBonus: 0.3 }) - 1.3) < 0.01);
    assert.ok(Math.abs(times({ speed: 2 * plain.speed }) - 2) < 0.06, `${times({ speed: 2 * plain.speed })}`);
    const often = times({ critRating: kValue(100, content.balance) * plain.critCurve.slow, critPower: 0.5 });
    // Every second blow, twice as strong.
    assert.ok(Math.abs(often - 1.5) < 0.02, `${often}`);
  });

  test("the skills' blows count, those that finish a foe off as well", () => {
    for (const id of ['storm-archer', 'elementalist', 'godslayer', 'archdruid']) {
      const unit = fighter(of(id));
      assert.ok(average(unit) > 1.2 * average({ ...unit, skills: [] }), id);
    }
    const unit = fighter(of('godslayer'));
    const without = { ...unit, skills: unit.skills.map((skill) => ({ ...skill, params: { ...skill.params, executeBelow: undefined, killBelow: undefined } })) };
    assert.ok(average(unit) > 1.05 * average(without), `${average(unit)} and ${average(without)}`);
  });

  test('only a form with Samotność has a number alone, and a higher one', () => {
    for (const player of players) {
      const { average: beside, alone } = realDamage(fighter(player), content);
      if (player.form.trait.params.alone) assert.ok(alone > beside * 1.1, `${player.form.id}: ${alone} alone, ${beside} beside a companion`);
      else assert.equal(alone, null, player.form.id);
    }
    assert.equal(players.filter(({ form }) => form.trait.params.alone).length, 8);
  });
});

describe('Średnio w walce: what it stands on', () => {
  test('it is what the game’s own dice give on average', () => {
    const { armor, magicResist, dodge, will, speed, families } = rule.creature;
    const { balance } = content;
    const step = balance.combat.moveTime / speed;
    for (const id of ['gladiator', 'storm-archer', 'winter-lord', 'saint', 'shadow-lord']) {
      const unit = fighter(of(id));
      const rating = (share) => (share / (1 - share)) * kValue(unit.level, balance);
      const creature = { ...monsterCombatant({ monsterId: 'boar', level: unit.level, id: 'e0' }, content), hp: 1e12, maxHp: 1e12, armor: rating(armor), magicResist: rating(magicResist), dodgeRating: rating(dodge / balance.combat.dodgeCap), willRating: rating(will / balance.combat.willCap), speed };
      const mate = { ...unit, id: 'a1', isPlayer: false, companion: true, position: 'middle', skills: [], feat: undefined, speed: 1e-6 };
      let taken = 0;
      let time = 0;
      for (let fight = 0; fight < 600; fight++) {
        const rng = createRng(`own-dice:${id}:${fight}`);
        const until = step * rng.float(...rule.moves);
        taken += simulateFight({ allies: [unit, mate], enemies: [{ ...creature, family: families[fight % families.length] }], rng, content, until }).dealt.a0;
        time += until;
      }
      const own = (taken / time) * step;
      assert.ok(Math.abs(average(unit) / own - 1) < 0.07, `${id}: ${average(unit)} against ${Math.round(own)}`);
    }
  });

  test('its creature is the average of those met on the explorations, of the families as often as they are', () => {
    const { balance } = content;
    const met = { weight: 0, armor: 0, magicResist: 0, dodge: 0, will: 0, speed: 0 };
    const families = {};
    for (const area of Object.values(content.areasById)) {
      if (area.safe) continue;
      const encounters = encountersFor(area, area.maxLevel);
      const all = encounters.reduce((sum, { weight }) => sum + weight, 0);
      for (const { weight, monsters } of encounters) {
        for (const monsterId of monsters) {
          const share = weight / all / monsters.length;
          const unit = monsterCombatant({ monsterId, level: area.maxLevel, id: 'e0' }, content);
          const chance = (rating, cap) => cappedChance(rating, unit.level, cap, balance);
          met.weight += share;
          met.armor += share * reduction(unit.armor, unit.level, balance);
          met.magicResist += share * reduction(unit.magicResist, unit.level, balance);
          met.dodge += share * chance(unit.dodgeRating, balance.combat.dodgeCap);
          met.will += share * chance(unit.willRating, balance.combat.willCap);
          met.speed += share * unit.speed;
          families[unit.family] = (families[unit.family] ?? 0) + share;
        }
      }
    }
    const near = { armor: 0.02, magicResist: 0.02, dodge: 0.01, will: 0.02, speed: 0.05 };
    for (const [key, margin] of Object.entries(near)) {
      const real = met[key] / met.weight;
      assert.ok(Math.abs(rule.creature[key] - real) <= margin, `${key}: ${rule.creature[key]} in balance.json, ${real.toFixed(3)} on the explorations`);
    }
    // The spiders with the insects: they are few.
    families.insect += families.spider;
    for (const family of ['spirit', 'beast', 'bird', 'snake', 'stone', 'insect']) {
      const own = rule.creature.families.filter((one) => one === family).length / rule.creature.families.length;
      const real = families[family] / met.weight;
      assert.ok(Math.abs(own - real) < 0.06, `${family}: ${own} in balance.json, ${real.toFixed(3)} on the explorations`);
    }
  });

  test('a fight given a time ends undecided once nobody would move before it, and tells the time of its last move', () => {
    const unit = fighter(of('gladiator'));
    const creature = { ...monsterCombatant({ monsterId: 'boar', level: unit.level, id: 'e0' }, content), hp: 1e9, maxHp: 1e9 };
    const fought = (more) => simulateFight({ allies: [unit], enemies: [creature], rng: createRng('until'), content, record: true, ...more });
    const short = fought({ until: 400 });
    assert.equal(short.won, null);
    assert.ok(short.events.every((event) => event.t <= 400));
    assert.ok(short.clock <= 400 && short.clock > 300, `${short.clock}`);
    // The same fight as without it, only shorter.
    const long = fought({ maxActions: 60 });
    assert.deepEqual(short.events, long.events.slice(0, short.events.length));
    assert.equal(long.clock, long.events.at(-1).t);
    assert.equal(long.actions, 60);
  });
});

describe('Średnio w walce: the server', () => {
  const { call, db, signUp } = useServer({ AUTHOR_LOGINS: 'szef' });
  let cookie;
  const view = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const asked = async () => (await call('GET', '/api/character/real-damage', { cookie })).data.realDamage;
  const set = async (sql, ...values) => (await db()).prepare(`UPDATE characters SET ${sql} WHERE name = 'Mierzona'`).bind(...values).run();

  beforeEach(async () => {
    ({ cookie } = await signUp('mierzona'));
    assert.equal((await call('POST', '/api/character', { cookie, body: { name: 'Mierzona', classId: 'cleric', appearance: 'female' } })).status, 201);
  });

  test('the page gets a mark from the first evolution on, and the same as long as the character strikes the same', async () => {
    assert.equal((await view()).combat.mark, undefined);
    const { character, equipped } = playerOf('realistic', 'cleric', 235, content, 0, 'prayer-of-health');
    await set('level = 235, class_level = ?, evolution = ?, skills = ?, points = ?', character.classLevel, character.evolution, JSON.stringify(character.skills), JSON.stringify(character.points));
    const { mark } = (await view()).combat;
    assert.match(mark, /^[0-9a-z]+$/);
    const first = await asked();
    assert.deepEqual(Object.keys(first), ['average', 'alone']);
    assert.ok(first.average > 0 && first.alone > first.average, JSON.stringify(first));

    // The gold and the HP it has now change neither.
    await set('gold = gold + 5000, hp = 10');
    assert.equal((await view()).combat.mark, mark);
    assert.deepEqual(await asked(), first);

    // A weapon in its hand does both.
    const weapon = equipped.find((item) => item.slot === 'weapon');
    const { id } = await (await db()).prepare("SELECT id FROM characters WHERE name = 'Mierzona'").first();
    await (await db()).prepare("INSERT INTO items (character_id, slot, data, created_at) VALUES (?, 'weapon', ?, 0)").bind(id, JSON.stringify(weapon)).run();
    assert.notEqual((await view()).combat.mark, mark);
    const armed = await asked();
    assert.ok(armed.average > first.average, JSON.stringify(armed));
    // The number of the engine for the same character.
    const { position } = await view();
    assert.deepEqual(armed, realDamage(playerCombatant({ character: { ...character, position }, equipped: [weapon], name: 'Mierzona' }, content), content));
  });

  test("the author sees it in the character's profile; nobody else does, and nobody without an account asks", async () => {
    const { cookie: author } = await signUp('szef');
    await call('POST', '/api/character', { cookie: author, body: { name: 'Szef', classId: 'warrior', appearance: 'male' } });
    await (await db()).prepare("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'").run();
    const { inspect } = (await call('GET', '/api/profile/Mierzona', { cookie: author })).data.profile;
    assert.deepEqual(inspect.realDamage, await asked());
    assert.equal((await call('GET', '/api/profile/Szef', { cookie })).data.profile.inspect, undefined);
    assert.equal((await call('GET', '/api/character/real-damage')).status, 401);
  });
});
