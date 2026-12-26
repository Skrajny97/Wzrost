// Leczenie razi and Ciosy leczą, the traits by which the healing of a
// Kleryk's form strikes and its blows heal it (4.12.2026).
//
// Leczenie razi (1487 B): a player of level 261 wrote that the Uzdrowiciel
// is weaker in the Wieże than a mage, „bo kogo jak lecze to nje bije”. The
// HP a form of the Uzdrowiciel's line gives back by its own healing strikes
// the foe with the least HP as sacred damage of that share (the trait's
// `smite`).
//
// Ciosy leczą (1489 B): in the Wieże the Pogromca Demonów, the Prorok and the
// Mściciel Niebios fell earlier than the other forms of their levels (1488
// A), for they bear too little. They heal by a share of what their blows and
// skills deal (`steal`).
//
// Until 26.12.2026 both worked whole only for a form with nobody at its side,
// by half beside its companions, by a quarter beside other players' echoes
// and in the players' duels, and not at all on the Postrach Krainy and the
// Bestia Gildii. Beside them was Samotność (2.12.2026): a support form with
// nobody at its side dealt creatures up to five times the damage. The author,
// 26.12.2026: „Nie może być tak, że Arena ma jakieś specjalne zasady,
// wszystko musi być takie samo wszędzie”. So each of the two has one number
// now, whoever stands beside the form and whoever it fights, and Samotność is
// a part of the forms' own blows (weaponDamage). This file held all of those
// rules until then, hence its name.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import {
  arenaDuel,
  bandLevel,
  beastLairs,
  createRng,
  guildBeastFight,
  hardening,
  monsterCombatant,
  playerCombatant,
  simulateFight,
  simulateHunt,
  skillDemo,
  towerFight,
  worldBossBands,
  worldBossFight,
} from '../src/engine/index.js';
import { companionsOf, newestArea, playerOf, withArea } from '../tools/difficulty-sim.mjs';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

const englishOf = (file) => JSON.parse(readFileSync(new URL(`../data/en/${file}.json`, import.meta.url), 'utf8'));
const paramOf = (key) => Object.fromEntries(content.evolutions.filter((one) => one.trait?.params?.[key] !== undefined).map((one) => [one.id, one.trait.params[key]]));
const SMITES = paramOf('smite');
const STEALS = paramOf('steal');
// The support forms, which Samotność made stronger alone.
const SUPPORT = ['miracle-worker', 'high-priest', 'saint', 'prophet', 'archangel', 'seer', 'seraph', 'all-seeing'];
// How many times harder a character's spells strike, its smites among them
// (1689 A).
const POWER = content.balance.combat.spellPower;

// The game's data with neither of the two.
const without = (() => {
  const evolutionsById = Object.fromEntries(
    Object.entries(content.evolutionsById).map(([id, form]) => {
      const { smite, steal, ...params } = form.trait.params;
      return [id, { ...form, trait: { ...form.trait, params } }];
    }),
  );
  return { ...content, evolutionsById, evolutions: content.evolutions.map((form) => evolutionsById[form.id]) };
})();

// A character of a form at its stage's usual levels, with its skills at
// their stage's level, as test/arena-mechanics.test.js makes them.
const STAGES = { 2: [90, 120, 50], 3: [160, 230, 100], 4: [270, 330, 150], 5: [350, 420, 200] };
function form(evolutionId, id = 'a0', side = 'ally') {
  const evolution = content.evolutionsById[evolutionId];
  const [level, classLevel, skillLevel] = STAGES[evolution.stage];
  const { character, equipped } = typicalCharacter(evolution.classId, level, content);
  const skills = Object.fromEntries(evolution.skills.map((one) => [one, skillLevel]));
  return playerCombatant({ character: { ...character, classLevel, skills, evolution: evolutionId }, equipped, name: evolution.name, id, side }, content);
}

// Everybody who may stand beside the form, each a Mistrz Łuku who does
// nothing of his own but strike: the character's companion (marked as
// companionCombatant marks one), another player's echo, and the character
// whose companion the form itself is (#416).
const archer = (id) => ({ ...form('bow-master', id), skills: [] });
const asCompanion = (unit) => ({ ...unit, isPlayer: false, companion: true });
const SIDES = {
  alone: (one) => [one],
  'beside a companion': (one) => [one, asCompanion(archer('a1'))],
  "beside another player's echo": (one) => [one, archer('a1')],
  "as another character's companion": (one) => [archer('a1'), asCompanion(one)],
};
// Everybody it may fight, with HP for the whole fight, striking softly and
// without Odporność na magię, so that a smite is plainly its share of the HP
// given back: two creatures, the second with less HP, a boss, and another
// player's character.
const lasting = (unit) => ({ ...unit, hp: 9e6, maxHp: 9e6, magicResist: 0, damageScale: unit.damageScale * 0.1 });
const creature = (monsterId, id) => lasting(monsterCombatant({ monsterId, level: 160, id }, content));
const FOES = {
  creatures: () => [creature('wolf', 'e0'), { ...creature('boar', 'e1'), hp: 3e6 }],
  'a boss': () => [{ ...creature('boar', 'e0'), boss: true }],
  "a player's character": () => [{ ...lasting(form('colossus', 'e0', 'enemy')), skills: [] }],
};
// What gets through of a blow at a player's character: its Zahartowanie takes
// the rest, as off any other player's blow.
const throughOf = (foe) => foe.hardened ?? 1;

// The first twenty moves of the form's fight in every company against every
// foe, the form at a fifth of its HP, so that its heals and blows have HP to
// give back (since #508 the big heals wait for someone below a quarter).
// (After them every heal of every fight fades: balance.combat.healFade.)
function* everywhere(evolutionId, unit = form(evolutionId)) {
  for (const [company, allies] of Object.entries(SIDES)) {
    for (const [against, enemies] of Object.entries(FOES)) {
      const foes = enemies();
      const result = simulateFight({ allies: allies({ ...unit, hp: Math.round(unit.maxHp * 0.2) }), enemies: foes, rng: createRng(`kleryk:${evolutionId}:${company}:${against}`), content, record: true, maxActions: 20 });
      yield { events: result.events, foes: Object.fromEntries(foes.map((foe) => [foe.id, foe])), unit, where: `${evolutionId}, ${company}, ${against}` };
    }
  }
}
const isBlow = (event) => event.actor === 'a0' && (event.kind === 'hit' || event.kind === 'crit');

describe("a Kleryk's healing strikes and its blows heal by one share, everywhere", () => {
  test('the data: one share by form, told at the end of its trait in Polish and in English, and nothing left of the shares by the company and the place', () => {
    assert.deepEqual(SMITES, { 'miracle-worker': 0.35, saint: 1, archangel: 1.5, seraph: 2 });
    assert.deepEqual(STEALS, { 'demon-slayer': 0.1, prophet: 0.08, 'heaven-avenger': 0.1 });
    const english = englishOf('evolutions').evolutions;
    const told = {
      0.35: ['35% przywróconego HP', '35% of the HP restored'],
      1: ['tyle HP, ile przywróciło', 'the HP restored'],
      1.5: ['półtora raza tyle HP, ile przywróciło', 'one and a half times the HP restored'],
      2: ['dwa razy tyle HP, ile przywróciło', 'twice the HP restored'],
    };
    for (const [id, share] of Object.entries(SMITES)) {
      assert.ok(content.evolutionsById[id].trait.text.endsWith(` Leczenie rani też wroga z najmniejszą liczbą HP: traci on od sakrum ${told[share][0]}.`), id);
      assert.ok(english[id].trait.text.endsWith(` Healing also strikes the enemy with the least HP for sacred damage equal to ${told[share][1]}.`), id);
    }
    for (const [id, share] of Object.entries(STEALS)) {
      assert.ok(content.evolutionsById[id].trait.text.endsWith(` Leczy się o ${Math.round(share * 100)}% zadanych obrażeń.`), id);
      assert.ok(english[id].trait.text.endsWith(` Heals by ${Math.round(share * 100)}% of the damage dealt.`), id);
    }
    // Along the Uzdrowiciel's line the share never falls (#414).
    for (const id of Object.keys(SMITES)) assert.ok(SMITES[id] >= (SMITES[content.evolutionsById[id].from] ?? 0), id);
    for (const key of ['alone', 'aloneSmite', 'aloneSteal']) assert.deepEqual(paramOf(key), {}, key);
    assert.equal(content.balance.combat.soloShare, undefined);
    assert.equal(content.settlement.arena.duel.solo, undefined);
    for (const { id, trait } of content.evolutions) {
      assert.doesNotMatch(trait.text, /nikogo u boku|Przeciw graczom|z echami/, id);
      assert.doesNotMatch(english[id].trait.text, /no one at (its|their) side|Against players|allies' echoes/, id);
    }
    const englishTexts = englishOf('texts');
    assert.deepEqual([content.texts.smite, englishTexts.smite], [['{actor}: leczenie razi. {target} traci {damage} HP.'], ["{actor}'s healing smites. {target} loses {damage} HP."]]);
    for (const texts of [content.texts, englishTexts]) assert.deepEqual(Object.keys(texts).filter((key) => key.startsWith('alone')), []);
  });

  test("Leczenie razi: every heal of an Uzdrowiciel's form strikes the foe with the least HP by its share of the HP given back, in any company and on any foe", () => {
    for (const [id, share] of Object.entries(SMITES)) {
      for (const { events, foes, where } of everywhere(id)) {
        const weakest = Object.values(foes).reduce((low, foe) => (foe.hp < low.hp ? foe : low));
        assert.ok(!weakest.weak?.sacred, where);
        const smites = events.filter((event) => event.kind === 'smite');
        assert.ok(smites.length > 0, where);
        for (const smite of smites) {
          // Right after the heal of its own that gave the HP back.
          const heal = events[events.indexOf(smite) - 1];
          assert.deepEqual([heal.kind, heal.actor, smite.actor, smite.target], ['heal', 'a0', 'a0', weakest.id], where);
          assert.equal(smite.damage, Math.max(1, Math.round(heal.amount * share * POWER * throughOf(weakest))), where);
          assert.match(smite.text, new RegExp(`leczenie razi\\. .+ traci ${smite.damage} HP\\.$`), where);
        }
        assert.equal(smites.length, events.filter((event) => event.kind === 'heal' && event.actor === 'a0' && event.amount > 0).length, where);
      }
    }
    // The healing of the other forms does not strike.
    for (const { events, where } of everywhere('prophet')) assert.ok(!events.some((event) => event.kind === 'smite'), where);
  });

  test('Ciosy leczą: every blow and skill of the Pogromca Demonów, the Prorok and the Mściciel Niebios heals it by its share of what it dealt, in any company and on any foe', () => {
    for (const [id, share] of Object.entries(STEALS)) {
      for (const { events, unit, where } of everywhere(id)) {
        let healed = 0;
        let hp = Math.round(unit.maxHp * 0.2);
        for (const [index, event] of events.entries()) {
          if (event.kind === 'drain' && event.actor === 'a0') {
            // Right after a blow of its own, by its share of the damage, or
            // by all the HP it misses where that is less.
            const blow = events.slice(0, index).findLast(isBlow);
            assert.equal(blow?.t, event.t, where);
            assert.equal(event.amount, Math.min(unit.maxHp - hp, Math.max(1, Math.round(blow.damage * share))), where);
            assert.match(event.text, new RegExp(`leczy się z zadanej rany: \\+${event.amount} HP\\.$`), where);
            healed += 1;
          }
          if (event.target === 'a0' && event.hp !== undefined) hp = event.hp;
        }
        assert.ok(healed > 0, where);
      }
    }
    // Nor do the blows of the other forms heal.
    for (const { events, where } of everywhere('seer')) assert.ok(!events.some((event) => event.kind === 'drain'), where);
  });

  test('no more Samotność: a support form strikes as hard alone as beside anybody, a creature and a boss alike, and a player by what gets through', () => {
    for (const id of SUPPORT) {
      // Its plain blows without luck: every one the middle one.
      const unit = form(id);
      const middle = (unit.weapon.min + unit.weapon.max) / 2;
      const plain = { ...unit, skills: [], weapon: { ...unit.weapon, min: middle, max: middle } };
      const whole = new Set();
      for (const { events, foes, where } of everywhere(id, plain)) {
        const [foe] = Object.values(foes);
        const hits = events.filter((event) => event.kind === 'hit' && event.actor === 'a0' && !event.skill);
        assert.ok(hits.length > 0, where);
        for (const { damage } of hits) {
          if (!foe.hardened) whole.add(damage);
          else assert.ok(Math.abs(damage - [...whole][0] * foe.hardened) <= 1, `${where}: ${damage} of ${[...whole][0]}`);
        }
      }
      assert.equal(whole.size, 1, `${id}: ${[...whole]}`);
    }
  });

  // The game's own ways into a fight, with the realistic player of
  // tools/difficulty-sim.mjs: each gives its fights, the form's side and its
  // foes as the fight's table has them.
  const explore = (one, level, companions) => {
    const area = newestArea(level, content);
    const local = withArea(area, content);
    // (It sets out with a third of its HP, so that its heals and blows have
    // HP to give back.)
    const hp = Math.round(playerCombatant({ ...one, area }, local).maxHp / 3);
    return simulateHunt({ character: one.character, equipped: one.equipped, name: one.name, hp, areaId: area.id, minutes: 60, seed: 'kleryk', companions }, local).fights.map(({ events, allies, enemiesView }) => ({ events, own: allies[0], foes: enemiesView }));
  };
  const PLACES = {
    'a duel of the Arena': (one, level) => {
      const { fight } = arenaDuel({ attacker: one, defender: { ...playerOf('realistic', 'warrior', level, content, 1), name: 'Rywal' }, seed: 'kleryk' }, content);
      return [{ events: fight.events, own: fight.allies[0], foes: fight.enemies }];
    },
    'an exploration alone': (one, level) => explore(one, level, []),
    'an exploration with companions': (one, level) => explore(one, level, companionsOf(one.plan, level, 0, content)),
    'the Wieża Solo': (one, level) =>
      [60, 30].flatMap((below) => towerFight({ character: one.character, equipped: one.equipped, name: one.name, floor: level - below, seed: 'kleryk' }, content).fights).map(({ events, allies, enemiesView }) => ({ events, own: allies[0], foes: enemiesView })),
    'the Bestia Gildii': (one, level) => {
      const lair = beastLairs(content)[3];
      const { replay } = guildBeastFight({ ...one, beast: { monsterId: lair.champion, areaId: lair.id, level, hp: 1e9, maxHp: 1e9 }, seed: 'kleryk' }, content);
      return [{ events: replay.events, own: replay.allies[0], foes: replay.enemies }];
    },
    'the Postrach Krainy': (one, level) => {
      const band = worldBossBands(content).find((each) => level <= each.maxLevel);
      const { replay } = worldBossFight({ ...one, boss: { id: band.boss.id, region: band.region, level: bandLevel(band, level), hp: 1e12, maxHp: 1e12 }, seed: 'kleryk' }, content);
      return [{ events: replay.events, own: replay.allies[0], foes: replay.enemies }];
    },
  };

  test('in every place of the game, a duel, an exploration, the Wieża Solo, the Bestia Gildii and the Postrach Krainy, a heal strikes and a blow heals by the same share', () => {
    for (const [path, level, id] of [[null, 130, 'miracle-worker'], [null, 254, 'saint'], ['exorcism', 254, 'demon-slayer'], ['blessing', 254, 'prophet']]) {
      const one = { ...playerOf('realistic', 'cleric', level, content, 0, path), name: 'Kleryk' };
      assert.equal(one.character.evolution, id);
      for (const [place, go] of Object.entries(PLACES)) {
        let seen = 0;
        for (const { events, own, foes } of go(one, level)) {
          for (const [index, event] of events.entries()) {
            if (event.actor !== 'a0') continue;
            const last = (is) => events.slice(0, index).findLast(is);
            if (event.kind === 'smite') {
              const heal = last((each) => each.kind === 'heal' && each.actor === 'a0');
              const foe = foes.find((each) => each.id === event.target);
              const { weaknesses } = content.monstersById[foe.monsterId] ?? content.worldBossesById[foe.monsterId] ?? {};
              const whole = heal.amount * SMITES[id] * POWER * (1 + (weaknesses?.sacred ?? 0)) * (foe.monsterId ? 1 : 1 / hardening(foe.level, content.balance));
              // (Its Odporność na magię as the fight's table tells it, in
              // whole percents.)
              const slack = 1 + 0.01 * whole;
              assert.ok(Math.abs(event.damage - whole * (1 - foe.resist / 100)) <= slack, `${id}, ${place}: ${event.damage} for ${heal.amount} HP`);
              seen += 1;
            } else if (event.kind === 'drain') {
              const { damage } = last(isBlow);
              assert.ok(event.amount <= Math.max(1, Math.round(damage * STEALS[id])), `${id}, ${place}: ${event.amount} of ${damage}`);
              // The whole share while no heal fades; on the two bosses, where
              // a blow deals the most, all the HP it misses instead.
              if (event.amount >= damage * STEALS[id] - 0.5 || (/Bestia|Postrach/.test(place) && event.hp === own.maxHp)) seen += 1;
            }
          }
        }
        assert.ok(seen > 0, `${id}, ${place}`);
      }
    }
  });

  test("the preview of a Kleryk's skill shows the skill alone, without its form's smites and its heals from blows", () => {
    for (const id of [...Object.keys(SMITES), ...Object.keys(STEALS)]) {
      for (const skillId of content.evolutionsById[id].skills) {
        const { events } = skillDemo(skillId, content);
        assert.ok(events.some((event) => event.skill === skillId), skillId);
        assert.ok(!events.some((event) => event.kind === 'smite' || event.kind === 'drain'), skillId);
      }
    }
  });

  // How high a Kleryk climbs the Wieża Solo: every tenth floor from the 100th
  // to the 480th, 8 fights each, counted as floors won.
  const climbs = (path, level, data) => {
    let won = 0;
    for (let floor = 100; floor <= 480; floor += 10) {
      for (let i = 0; i < 8; i++) {
        const { character, equipped } = playerOf('realistic', 'cleric', level, data, i, path);
        if (towerFight({ character, equipped, name: 'Wspinacz', floor, seed: `alone-tower:${path}:${i}` }, data).result === 'success') won += 1;
      }
    }
    return 100 + (10 * won) / 8;
  };

  test('each form climbs the Wieża Solo higher for its trait, by some twenty floors on average (18 on 26.12.2026)', () => {
    const more = [[null, 130, 'miracle-worker'], [null, 254, 'saint'], [null, 300, 'archangel'], [null, 400, 'seraph'], ['blessing', 254, 'prophet'], ['exorcism', 254, 'demon-slayer'], ['exorcism', 300, 'heaven-avenger']].map(([path, level, id]) => {
      assert.equal(playerOf('realistic', 'cleric', level, content, 0, path).character.evolution, id);
      const [now, then] = [climbs(path, level, content), climbs(path, level, without)];
      assert.ok(now > then, `${id}: ${now} floors, without its trait ${then}`);
      return now - then;
    });
    const average = more.reduce((sum, one) => sum + one, 0) / more.length;
    assert.ok(average >= 12, `${average} floors more on average`);
  });
});
