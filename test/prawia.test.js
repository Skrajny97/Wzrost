// Prawia (levels 426–500, 1234 B): three lands of five places each, Wyraj,
// Niebo Białoboga and Wierzchołek Świata, written before their creatures
// (`soon` in data/regions.json), with their traits: Złote jabłka (the rest
// between fights gives back 10% more of the missing mana), Szczęście
// Białoboga (critical blows 5% more often, on both sides) and Grzmot (any
// blow that lands may stun its target, on both sides, kept off by Will).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { buildContent, createRng, monsterCombatant, playerCombatant, restedMana, simulateFight } from '../src/engine/index.js';
import { loadData, validateData } from '../tools/validate-data.mjs';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

const LANDED = new Set(['hit', 'crit']);
const LANDS = [
  ['vyraj', 'Wyraj', 426, 450, { manaRestBonus: 0.1 }, ['vyraj-gates', 'golden-orchards', 'milk-river', 'flower-hills', 'sun-grove']],
  ['belobog-heaven', 'Niebo Białoboga', 451, 475, { critBonus: 0.05 }, ['bright-clouds', 'rainbow-stairs', 'eternal-dawn', 'star-hearths', 'white-city']],
  ['world-summit', 'Wierzchołek Świata', 476, 500, { stunChance: 0.05, stunLabel: 'ogłuszony' }, ['above-the-clouds', 'hailstorm', 'split-oaks', 'svarog-smithy', 'perun-peak']],
];

// A character of a class that does not fall, with no Will to keep effects
// off and no dodge.
function member(classId, id, level = 430) {
  const { character, equipped } = typicalCharacter(classId, level, content);
  return { ...playerCombatant({ character, equipped, name: `${classId} ${id}`, id }, content), maxHp: 1e8, hp: 1e8, willRating: 0, dodgeRating: 0 };
}

// A creature that does not fall, on either side.
function creature(monsterId, level, { id = 'e0', side = 'enemy' } = {}) {
  const unit = monsterCombatant({ monsterId, level, id, side }, content);
  return { ...unit, maxHp: 1e8, hp: 1e8, willRating: 0, dodgeRating: 0 };
}

const fight = (allies, enemies, seed, trait = null) => simulateFight({ allies, enemies, rng: createRng(seed), content, record: true, trait });
const landed = (result, id) => result.events.filter((event) => event.actor === id && LANDED.has(event.kind) && !event.counter);

describe('Prawia, written before its creatures', () => {
  test('three lands after the World Tree, each of five places of five levels, with its trait and fight board', () => {
    const raw = loadData();
    const after = raw.regions.findIndex((one) => one.id === 'sky-boughs');
    assert.deepEqual(raw.regions.slice(after + 1).map((one) => one.id), LANDS.map(([id]) => id));
    for (const [id, name, from, to, trait, places] of LANDS) {
      const land = raw.regions.find((one) => one.id === id);
      assert.deepEqual([land.land, land.name, land.minLevel, land.maxLevel, land.safe, land.soon, land.fightBoard], ['Prawia', name, from, to, false, true, `board-${id}`]);
      const { name: traitName, description, ...rule } = land.trait;
      assert.ok(traitName && description);
      assert.deepEqual(rule, trait);
      assert.deepEqual(land.areas.map((area) => area.id), places);
      assert.deepEqual(land.areas.map((area) => [area.minLevel, area.maxLevel]), [0, 1, 2, 3, 4].map((index) => [from + index * 5, from + index * 5 + 4]));
    }
  });

  test('the game does not see them yet: the lands that are ready end at the 425th level', () => {
    const raw = loadData();
    assert.deepEqual(validateData(raw), []);
    const game = buildContent(raw);
    for (const [id, , , , , places] of LANDS) {
      assert.equal(game.regionsById[id], undefined, id);
      for (const place of places) assert.equal(game.areasById[place], undefined, place);
    }
    assert.equal(game.regions.at(-1).id, 'sky-boughs');
    assert.equal(game.areas.at(-1).maxLevel, 425);
  });

  test('their English: the land group Prav, Vyraj, Heaven of Belobog and Top of the World, with their traits', () => {
    const english = JSON.parse(readFileSync(new URL('../data/en/regions.json', import.meta.url), 'utf8'));
    assert.deepEqual(
      LANDS.map(([id]) => [english[id].land, english[id].name, english[id].trait.name]),
      [
        ['Prav', 'Vyraj', 'Golden Apples'],
        ['Prav', 'Heaven of Belobog', "Belobog's Luck"],
        ['Prav', 'Top of the World', 'Thunder'],
      ],
    );
    assert.equal(english['world-summit'].trait.stunLabel, 'stunned');
    for (const [id, , , , , places] of LANDS) for (const place of places) assert.ok(english[id].areas[place]?.name && english[id].areas[place].description, place);
  });
});

describe('the traits of Prawia', () => {
  test('Złote jabłka: the rest between fights gives back 10% more of the missing mana, the HP as before', () => {
    const apples = { name: 'Złote jabłka', description: '', manaRestBonus: 0.1 };
    const share = content.balance.hunt.manaRecoveryAfterFight;
    assert.equal(restedMana(0, 1000, content, apples), Math.round(1000 * (share + 0.1)));
    assert.equal(restedMana(400, 1000, content, apples), 400 + Math.round(600 * (share + 0.1)));
    assert.equal(restedMana(null, 1000, content, apples), null);
    // Never more than all of the missing mana.
    assert.equal(restedMana(0, 1000, content, { ...apples, manaRestBonus: 5 }), 1000);
    const { character, equipped } = typicalCharacter('mage', 440, content);
    const recovery = (trait) => playerCombatant({ character, equipped, name: 'mage', area: { trait } }, content).recovery;
    assert.equal(recovery(apples), recovery({ name: 'x', description: '' }));
  });

  test('Szczęście Białoboga: critical blows more often, a creature’s and a character’s, with no number drawn of its own', () => {
    const allies = [member('warrior', 'a0')];
    const enemies = [creature('hen-leg-hut', 430)];
    const [plain, lucky] = [fight(allies, enemies, 'szczescie'), fight(allies, enemies, 'szczescie', { critBonus: 0.2 })];
    const crits = (result, id) => landed(result, id).filter((event) => event.kind === 'crit').length / landed(result, id).length;
    for (const side of ['a0', 'e0']) {
      assert.ok(landed(plain, side).length >= 20, side);
      assert.ok(crits(lucky, side) - crits(plain, side) > 0.1, `${side}: ${crits(plain, side)} → ${crits(lucky, side)}`);
    }
    // The same blows at the same moments, only more of them critical.
    const moments = (result) => result.events.filter((event) => LANDED.has(event.kind)).map((event) => [event.t, event.actor, event.target]);
    assert.deepEqual(moments(lucky), moments(plain));
  });

  test('Grzmot: a blow that lands may stun its target, a creature’s and a character’s, and the card says so', () => {
    const allies = [member('warrior', 'a0')];
    const enemies = [creature('hen-leg-hut', 430)];
    const thunder = { stunChance: 0.2, stunLabel: 'ogłuszony' };
    assert.equal(fight(allies, enemies, 'grzmot').events.filter((event) => event.kind === 'stun').length, 0);
    const stormy = fight(allies, enemies, 'grzmot', thunder);
    const stuns = stormy.events.filter((event) => event.kind === 'stun');
    for (const side of ['a0', 'e0']) {
      const struck = stuns.filter((event) => event.target === side).length;
      const blows = landed(stormy, side === 'a0' ? 'e0' : 'a0').length;
      assert.ok(struck / blows > 0.1 && struck / blows < 0.3, `${side}: ${struck} of ${blows}`);
    }
    assert.ok(stuns.every((event) => event.label === 'ogłuszony'));
    const names = { a0: allies[0].name, e0: enemies[0].name };
    for (const event of stuns) assert.ok(content.texts.thunderStun.map((text) => text.replaceAll('{target}', names[event.target])).includes(event.text), event.text);
    // A stunned character loses moves.
    assert.ok(landed(stormy, 'a0').length < landed(fight(allies, enemies, 'grzmot'), 'a0').length);
  });

  test('Grzmot: Will keeps the stun off, as it does a creature’s', () => {
    const stuns = (willRating) =>
      fight([{ ...member('warrior', 'a0'), willRating }], [creature('hen-leg-hut', 430)], 'grzmot-wola', { stunChance: 0.2, stunLabel: 'ogłuszony' }).events.filter(
        (event) => event.kind === 'stun' && event.target === 'a0',
      ).length;
    assert.ok(stuns(1e9) < stuns(0), `${stuns(1e9)} of ${stuns(0)}`);
  });
});
