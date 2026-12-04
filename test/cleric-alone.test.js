// Samotność (2.12.2026): the Kleryk's support forms alone against creatures.
// The author: „Trzeba bedzie przyjrzec sie Klerykowi zeby sobie radzil
// solo”, after a player of level 254 wrote that the Kleryk is not as good
// alone as the other damage dealers and that the Wieża Solo's boss at level
// 250 looks impossible. Measured (the realistic player of
// tools/difficulty-sim.mjs): the Uzdrowiciel's and the Kapłan's lines spend
// their skills on the party, so alone, from their third form on, they kill
// two to ten times slower than the other forms of their tier, faint on
// explorations without companions more often than any of them and stop in
// the Wieża Solo at Weles (floor 150) while the others reach the class
// level's top floor. A form of these lines now deals creatures more damage
// when nobody stands on its side (the trait's `alone`), and nowhere else:
// not beside companions or a Drużyna, not in the Arena or the guild wars,
// and not on the Postrach Krainy and the Bestia Gildii (1407 B: „bez Bestii
// Gildii. Samotność działa na wyprawach i w Wieżach, czyli tam, skąd
// przyszła skarga”).
//
// Leczenie razi (1487 B, 4.12.2026): a player of level 261 wrote that the
// Uzdrowiciel alone is still weaker in the Wieże than a mage, „bo kogo jak
// lecze to nje bije”. While Samotność is on, the HP an Uzdrowiciel's form
// gives back by its own healing strikes the foe with the least HP as sacred
// damage (`aloneSmite`), and the Święty and the Serafin, the two weaker
// forms of the line, deal more damage alone than before.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import {
  arenaDuel,
  bandLevel,
  beastLairs,
  createRng,
  guildBeastFight,
  monsterCombatant,
  playerCombatant,
  simulateFight,
  simulateHunt,
  towerFight,
  towerFloor,
  towerMet,
  worldBossBands,
  worldBossFight,
} from '../src/engine/index.js';
import { newestArea, playerOf, withArea } from '../tools/difficulty-sim.mjs';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

const english = JSON.parse(readFileSync(new URL('../data/en/evolutions.json', import.meta.url), 'utf8'));
const englishTexts = JSON.parse(readFileSync(new URL('../data/en/texts.json', import.meta.url), 'utf8'));

// The share of more damage alone, by form: none on the Inkwizytor's line,
// none on the first forms.
const SHARES = {
  'miracle-worker': 0.25,
  'high-priest': 0.25,
  saint: 1.25,
  prophet: 1.25,
  archangel: 2,
  seer: 1.5,
  seraph: 4,
  'all-seeing': 1.5,
};
// Leczenie razi (1487 B): the share of the HP given back by the form's own
// healing that strikes a foe, by form: the Uzdrowiciel's line alone.
const SMITES = { 'miracle-worker': 0.5, saint: 1, archangel: 0.5, seraph: 1 };

// The game's data with no form's `alone` and `aloneSmite`: as before
// 2.12.2026.
const without = (() => {
  const evolutionsById = Object.fromEntries(
    Object.entries(content.evolutionsById).map(([id, form]) => {
      if (form.trait?.params?.alone === undefined) return [id, form];
      const { alone, aloneSmite, ...params } = form.trait.params;
      return [id, { ...form, trait: { ...form.trait, params } }];
    }),
  );
  return { ...content, evolutionsById, evolutions: content.evolutions.map((form) => evolutionsById[form.id]) };
})();

// A character of a form at its stage's usual levels, with its skills at
// their stage's level, as test/arena-mechanics.test.js makes them.
const STAGES = { 2: [90, 120, 50], 3: [160, 230, 100], 4: [270, 330, 150], 5: [350, 420, 200] };
function form(evolutionId, data = content, id = 'a0') {
  const evolution = data.evolutionsById[evolutionId];
  const [level, classLevel, skillLevel] = STAGES[evolution.stage];
  const { character, equipped } = typicalCharacter(evolution.classId, level, data);
  const skills = Object.fromEntries(evolution.skills.map((one) => [one, skillLevel]));
  return playerCombatant({ character: { ...character, classLevel, skills, evolution: evolutionId }, equipped, name: evolution.name, id }, data);
}
// A creature with plenty of HP that strikes softly, so the fight goes on.
const sturdy = (monsterId, level, id) => {
  const unit = monsterCombatant({ monsterId, level, id }, content);
  return { ...unit, hp: 500000, maxHp: 500000, damageScale: unit.damageScale * 0.1 };
};
const fight = (seed, allies, enemies, data = content) => simulateFight({ allies, enemies, rng: createRng(seed), content: data, record: true });
const ownBlows = (result, id = 'a0') => result.events.filter((event) => event.actor === id && (event.kind === 'hit' || event.kind === 'crit') && String(event.target).startsWith('e'));

describe('Samotność: the Kleryk\'s support forms alone against creatures (2.12.2026)', () => {
  test('the data: the share by form, and the sentence at the end of each trait, in Polish and in English', () => {
    const forms = content.evolutions.filter((one) => one.trait?.params?.alone !== undefined);
    assert.deepEqual(Object.fromEntries(forms.map((one) => [one.id, one.trait.params.alone])), SHARES);
    for (const one of forms) assert.equal(one.classId, 'cleric', one.id);
    assert.deepEqual(Object.fromEntries(content.evolutions.filter((one) => one.trait?.params?.aloneSmite !== undefined).map((one) => [one.id, one.trait.params.aloneSmite])), SMITES);
    for (const [id, share] of Object.entries(SHARES)) {
      const percent = Math.round(share * 100);
      const smite = SMITES[id];
      const [pl, en] = !smite
        ? [`, poza Postrachem Krainy, Bestią Gildii i strażnikami Wyprawy Gildii.`, `, except the World Boss, the Guild Beast and the Guild Expedition's guardians.`]
        : [
            `, a leczenie rani też stwora z najmniejszą liczbą HP: traci on od sakrum ${smite === 1 ? 'tyle HP, ile przywróciło' : 'połowę tego, co przywróciło'}. Nie działa to na Postrachu Krainy, Bestii Gildii i strażnikach Wyprawy Gildii.`,
            `, and its healing also strikes the creature with the least HP for sacred damage equal to ${smite === 1 ? 'the HP restored' : 'half the HP restored'}. This does not work against the World Boss, the Guild Beast or the Guild Expedition's guardians.`,
          ];
      assert.ok(content.evolutionsById[id].trait.text.endsWith(` Bez nikogo u boku zadaje stworom o ${percent}% więcej obrażeń${pl}`), id);
      assert.ok(english.evolutions[id].trait.text.endsWith(` With no one at its side, it deals ${percent}% more damage to creatures${en}`), id);
    }
    // The Inkwizytor's line fights well alone already, and the first forms too.
    for (const id of ['healer', 'inquisitor', 'priest', 'grand-inquisitor', 'demon-slayer', 'heaven-avenger', 'heaven-sword']) assert.equal(content.evolutionsById[id].trait.params.alone, undefined, id);
    // Along each line the share never falls.
    for (const line of [['miracle-worker', 'saint', 'archangel', 'seraph'], ['high-priest', 'prophet', 'seer', 'all-seeing']]) {
      for (let i = 1; i < line.length; i++) assert.ok(SHARES[line[i]] >= SHARES[line[i - 1]], line[i]);
    }
    assert.match(content.texts.aloneStart[0], /Bez nikogo u boku zadaje stworom o \{damage\}% więcej obrażeń\./);
    assert.match(englishTexts.aloneStart[0], /they deal \{damage\}% more damage to creatures\./);
    assert.deepEqual([content.texts.smite, englishTexts.smite], [['{actor}: leczenie razi. {target} traci {damage} HP.'], ["{actor}'s healing smites. {target} loses {damage} HP."]]);
  });

  test('Leczenie razi (1487 B): alone, each heal of an Uzdrowiciel\'s form strikes the foe with the least HP by its share of the HP given back', () => {
    for (const [id, share] of Object.entries(SMITES)) {
      // Wounded at the start, so the healing has HP to give back; the second
      // foe has the least HP, and neither resists sacred.
      const healer = form(id);
      const enemies = [sturdy('wolf', 60, 'e0'), { ...sturdy('wolf', 60, 'e1'), hp: 300000 }];
      for (const foe of enemies) assert.ok(!foe.resist.sacred && !foe.weak?.sacred, foe.id);
      const result = fight(`smite:${id}`, [{ ...healer, hp: Math.round(healer.maxHp * 0.3) }], enemies);
      const smites = result.events.filter((event) => event.kind === 'smite');
      assert.ok(smites.length > 0, id);
      result.events.forEach((event, index) => {
        if (event.kind !== 'smite') return;
        // Right after the heal that gave the HP back, on the foe with the least HP.
        const heal = result.events[index - 1];
        assert.equal(heal.kind, 'heal', id);
        assert.equal(heal.actor, 'a0', id);
        assert.equal(event.actor, 'a0', id);
        assert.equal(event.target, 'e1', id);
        assert.equal(event.damage, Math.max(1, Math.round(heal.amount * share)), id);
        assert.match(event.text, new RegExp(`leczenie razi\\. .+ traci ${event.damage} HP\\.$`), id);
      });
      // Every heal of its own that gave HP back strikes.
      const heals = result.events.filter((event) => event.kind === 'heal' && event.actor === 'a0' && event.amount > 0);
      assert.equal(smites.length, heals.length, id);
      // As before 4.12.2026 none.
      const then = fight(`smite:${id}`, [{ ...form(id, without), hp: Math.round(healer.maxHp * 0.3) }], [sturdy('wolf', 60, 'e0'), { ...sturdy('wolf', 60, 'e1'), hp: 300000 }], without);
      assert.ok(!then.events.some((event) => event.kind === 'smite'), id);
    }
    // The Kapłan's line has Samotność, but its healing does not strike.
    const prophet = form('prophet');
    const quiet = fight('smite:prophet', [{ ...prophet, hp: Math.round(prophet.maxHp * 0.3) }], [sturdy('wolf', 60, 'e0')]);
    assert.ok(!quiet.events.some((event) => event.kind === 'smite'));
  });

  test('Leczenie razi: beside a companion no heal strikes', () => {
    const enemies = [sturdy('wolf', 160, 'e0'), sturdy('boar', 160, 'e1')];
    const saint = form('saint');
    const result = fight('smite:mates', [{ ...saint, hp: Math.round(saint.maxHp * 0.3) }, { ...form('bow-master', content, 'a1'), id: 'a1' }], enemies);
    assert.ok(result.events.some((event) => event.kind === 'heal' && event.actor === 'a0' && event.amount > 0));
    assert.ok(!result.events.some((event) => event.kind === 'smite'));
  });

  test('alone against creatures every blow of the form is that share stronger, from the first one, and the fight says so', () => {
    for (const [id, share] of Object.entries(SHARES)) {
      const enemies = () => [sturdy('wolf', 60, 'e0')];
      const now = fight(`alone:${id}`, [form(id)], enemies());
      const then = fight(`alone:${id}`, [form(id, without)], enemies(), without);
      const [blow] = ownBlows(now);
      const [before] = ownBlows(then);
      assert.ok(blow && before, id);
      // The same draws: the same blow, that share stronger (rounded).
      assert.equal(blow.t, before.t, id);
      assert.ok(Math.abs(blow.damage - before.damage * (1 + share)) <= 1 + share, `${id}: ${blow.damage} vs ${before.damage}`);
      const start = now.events.find((event) => event.t === 0 && event.actor === 'a0' && /Bez nikogo u boku/.test(event.text ?? ''));
      assert.ok(start, id);
      assert.ok(start.text.includes(`o ${Math.round(share * 100)}% więcej obrażeń`), start.text);
      assert.ok(!then.events.some((event) => /Bez nikogo u boku/.test(event.text ?? '')), id);
    }
  });

  test('beside a companion or another player nothing changes', () => {
    const enemies = () => [sturdy('wolf', 160, 'e0'), sturdy('boar', 160, 'e1')];
    const mate = (data) => ({ ...form('bow-master', data, 'a1'), id: 'a1' });
    const now = fight('mates', [form('saint'), mate(content)], enemies());
    const then = fight('mates', [form('saint', without), mate(without)], enemies(), without);
    assert.deepEqual(now.events, then.events);
    assert.deepEqual(now.units, then.units);
  });

  test('in a duel of the Arena nothing changes: the rival is a player, no creature', () => {
    for (const [classId, path, level] of [['cleric', null, 254], ['cleric', 'blessing', 254], ['cleric', null, 300], ['cleric', 'blessing', 400]]) {
      for (const rival of ['warrior', 'mage']) {
        const duel = (data) => {
          const attacker = playerOf('realistic', classId, level, data, 0, path);
          const defender = playerOf('realistic', rival, level, data, 1);
          return arenaDuel({ attacker: { ...attacker, name: 'Kleryk' }, defender: { ...defender, name: 'Rywal' }, seed: `alone-duel:${path}:${level}:${rival}` }, data);
        };
        const now = duel(content);
        assert.ok(SHARES[playerOf('realistic', classId, level, content, 0, path).character.evolution], `${path} ${level}`);
        assert.deepEqual(now, duel(without), `${path} ${level} ${rival}`);
      }
    }
  });

  test('alone on the Postrach Krainy and the Bestia Gildii nothing changes; in the Wieża Solo and on an exploration it does (1407 B)', () => {
    // The Święty and the Prorok of level 254 and the Archanioł of level 300,
    // the realistic player alone, each fight with and without `alone`.
    const said = (lines) => lines.some((line) => /Bez nikogo u boku/.test(line ?? ''));
    const firstBlow = (events) => events.find((event) => event.actor === 'a0' && (event.kind === 'hit' || event.kind === 'crit') && String(event.target).startsWith('e'));
    for (const [path, level] of [[null, 254], ['blessing', 254], [null, 300]]) {
      const one = (data) => {
        const { character, equipped } = playerOf('realistic', 'cleric', level, data, 0, path);
        return { character, equipped, name: 'Kleryk' };
      };
      const form = one(content).character.evolution;
      const share = SHARES[form];
      assert.ok(share, form);
      // The Bestia Gildii: a lair's champion with HP to spare.
      const lair = beastLairs(content)[3];
      const beast = { monsterId: lair.champion, areaId: lair.id, level, hp: 1e9, maxHp: 1e9 };
      const onBeast = (data, extra = {}) => guildBeastFight({ ...one(data), beast, seed: `alone-beast:${form}`, ...extra }, data);
      assert.deepEqual(onBeast(content), onBeast(without), `the Bestia Gildii: ${form}`);
      assert.ok(!said(onBeast(content).log), form);
      // A guardian of the Wyprawa Gildii is fought the same way and, as the
      // server calls it, without the bonus too (1407 B); the engine's switch
      // still gives it where a caller asks for it.
      const guardian = onBeast(content, { soloBonus: true });
      assert.ok(said(guardian.log), form);
      assert.ok(guardian.damage > onBeast(without, { soloBonus: true }).damage, `the switch: ${form}`);
      // The Postrach Krainy of the level's band, attacked alone.
      const bands = worldBossBands(content);
      const band = bands.find((each) => level <= each.maxLevel) ?? bands.at(-1);
      const boss = { id: band.boss.id, region: band.region, level: bandLevel(band, level), hp: 1e12, maxHp: 1e12 };
      const onBoss = (data) => worldBossFight({ ...one(data), boss, seed: `alone-boss:${form}` }, data);
      assert.deepEqual(onBoss(content), onBoss(without), `the Postrach Krainy: ${form}`);
      assert.ok(!said(onBoss(content).log), form);
      // The Wieża Solo: the same floor and draws, the share more from the first blow.
      const climb = (data) => towerFight({ ...one(data), floor: 150, seed: `alone-floor:${form}` }, data).fights[0].events;
      const [now, then] = [climb(content), climb(without)];
      assert.ok(said(now.map((event) => event.text)) && !said(then.map((event) => event.text)), `the Wieża Solo: ${form}`);
      assert.equal(firstBlow(now).t, firstBlow(then).t, form);
      assert.ok(Math.abs(firstBlow(now).damage - firstBlow(then).damage * (1 + share)) <= 1 + share, `the Wieża Solo: ${form}`);
      // An exploration without companions of the newest place: its first
      // fight says it and strikes the share harder.
      const area = newestArea(level, content);
      const explore = (data) => {
        const { character, equipped, name } = one(data);
        const local = withArea(area, data);
        const hp = playerCombatant({ character, equipped, name, area }, local).maxHp;
        return simulateHunt({ character, equipped, hp, name, areaId: area.id, minutes: 60, seed: `alone-hunt:${form}` }, local).fights[0].events;
      };
      const [walk, before] = [explore(content), explore(without)];
      assert.ok(said(walk.map((event) => event.text)) && !said(before.map((event) => event.text)), `the exploration: ${form}`);
      assert.equal(firstBlow(walk).t, firstBlow(before).t, form);
      assert.ok(Math.abs(firstBlow(walk).damage - firstBlow(before).damage * (1 + share)) <= 1 + share, `the exploration: ${form}`);
    }
  });

  test("at level 254 the Święty and the Prorok beat the Wieża Solo's floor 204 (level 253) far more often than before", () => {
    // Measured first in the towers of before, on the Rarog's floor 200
    // (level 249), 25 fights a draw of the gear over the 8 draws: the
    // Święty 8% → 94%, the Prorok 21% → 90%, the other classes' forms 77%
    // (median). In the endless towers (DECISIONS.md, "Nowe Wieże:
    // przebudowa") floor 200 has three champions at once, which nobody of
    // level 254 beats (the curve 1397 C reaches about floor 190 there), so
    // floor 199, the last before it, took its place: the other classes'
    // paths won it 63% (median, 8 fights each), the Święty 8 → 16 fights of
    // 16, the Prorok 0 → 13. Prawia's lands draw every floor again, and on
    // the new floor 199 (Nartnik, Ul, Słońca Poboczne, Gwiazdarz) the Prorok
    // wins only 2 of 16 even so; the nearest floor on which both win far
    // more often is 204 (Barciak, Portret, Gnatojad): the other classes'
    // paths 44%, the Święty 3 → 16, the Prorok 0 → 12. Here 16 fights each,
    // with the Encyklopedia's trophies for the floor's creatures of the
    // lands the character has reached (towerMet, 1399 A), as the realistic
    // player has them.
    const floor = 204;
    const met = towerMet(
      towerFloor(floor, content).encounter.members.map((member) => member.monsterId),
      254,
      content,
    );
    const trophies = Object.fromEntries(met.map((monsterId) => [monsterId, content.encyclopedia.trophy.damage]));
    for (const path of [null, 'blessing']) {
      const wins = (data) => {
        let won = 0;
        for (let i = 0; i < 16; i++) {
          const { character, equipped } = playerOf('realistic', 'cleric', 254, data, i % 8, path);
          if (towerFight({ character, equipped, name: 'Wspinacz', floor, seed: `alone-tower:${path}:${i}`, trophies }, data).result === 'success') won += 1;
        }
        return won;
      };
      const [now, then] = [wins(content), wins(without)];
      assert.ok(now >= 12 && now >= then + 8, `${path ?? 'main'}: ${now} wins of 16, before ${then}`);
    }
  });
});
