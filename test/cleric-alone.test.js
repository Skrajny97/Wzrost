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
// not beside companions or a Drużyna, not in the Arena or the guild wars.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { arenaDuel, createRng, monsterCombatant, playerCombatant, simulateFight, towerFight } from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

const english = JSON.parse(readFileSync(new URL('../data/en/evolutions.json', import.meta.url), 'utf8'));
const englishTexts = JSON.parse(readFileSync(new URL('../data/en/texts.json', import.meta.url), 'utf8'));

// The share of more damage alone, by form: none on the Inkwizytor's line,
// none on the first forms.
const SHARES = {
  'miracle-worker': 0.25,
  'high-priest': 0.25,
  saint: 0.75,
  prophet: 1.25,
  archangel: 2,
  seer: 1.5,
  seraph: 3,
  'all-seeing': 1.5,
};

// The game's data with no form's `alone`: as before 2.12.2026.
const without = (() => {
  const evolutionsById = Object.fromEntries(
    Object.entries(content.evolutionsById).map(([id, form]) => {
      if (form.trait?.params?.alone === undefined) return [id, form];
      const { alone, ...params } = form.trait.params;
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
    for (const [id, share] of Object.entries(SHARES)) {
      const percent = Math.round(share * 100);
      assert.ok(content.evolutionsById[id].trait.text.endsWith(` Bez nikogo u boku zadaje stworom o ${percent}% więcej obrażeń.`), id);
      assert.ok(english.evolutions[id].trait.text.endsWith(` With no one at its side, it deals ${percent}% more damage to creatures.`), id);
    }
    // The Inkwizytor's line fights well alone already, and the first forms too.
    for (const id of ['healer', 'inquisitor', 'priest', 'grand-inquisitor', 'demon-slayer', 'heaven-avenger', 'heaven-sword']) assert.equal(content.evolutionsById[id].trait.params.alone, undefined, id);
    // Along each line the share never falls.
    for (const line of [['miracle-worker', 'saint', 'archangel', 'seraph'], ['high-priest', 'prophet', 'seer', 'all-seeing']]) {
      for (let i = 1; i < line.length; i++) assert.ok(SHARES[line[i]] >= SHARES[line[i - 1]], line[i]);
    }
    assert.match(content.texts.aloneStart[0], /Bez nikogo u boku zadaje stworom o \{damage\}% więcej obrażeń\./);
    assert.match(englishTexts.aloneStart[0], /they deal \{damage\}% more damage to creatures\./);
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

  test('at level 254 the Święty and the Prorok beat the Wieża Solo\'s Rarog (floor 200, level 249) far more often than before', () => {
    // 25 fights a draw of the gear over the 8 draws (the measurement): the
    // Święty 8% → 94%, the Prorok 21% → 90%, the other classes' forms 77%
    // (median). Here 16 fights each, with the Encyklopedia's trophies for
    // the floor's creatures, as the realistic player has them.
    const floor = 200;
    const trophies = { rarog: content.encyclopedia.trophy.damage };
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
