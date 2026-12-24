// The class's stats as the game weighs them for its evolution: the
// Zaklinaczka's hints on an item's affixes (affixHints in
// src/server/settlement.js: ★ for a stat it needs, „Warto zakląć” for the
// one it needs least) follow the evolution's own spread of points, a stat
// it counts as another (`as`) weighed as that one (statWeightsOf in
// gear.js). The verdict on items counts every attribute by what it gives in
// a fight since 1713 A (fightVerdict in preview.js). The author,
// 17.11.2026, of a Nekromanta told to reforge Intelekt: „nie zmieniłeś u
// zaklinaczki warto zakląć, to sie pokazuje nekromancie, a nie powinno i tym
// wielu innym klasom które miały rework statystyk”, „Zręczność liczy jako
// Intelekt przecież” and „przejrzyj wszystko”. Since 22.12.2026 what a point
// of each stat really gives the wearer (powerPerPoint) counts beside the
// spread: a gracz's Kleryk was told to reforge the Zręczność that gave it the
// most Moc of all.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { autoPointsOf, gearKey, gearPower, powerPerPoint, statAsOf, statWeightsOf, summonsFromMana } from '../src/engine/index.js';
import { content } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { affixHints } from '../src/server/settlement.js';
import { playerOf } from '../tools/difficulty-sim.mjs';

// Every form, the third, fourth and fifth ones too, as in the live game.
readFeatures({ EVOLUTIONS: 'on', THIRD_EVOLUTION: 'on', FOURTH_EVOLUTION: 'on', FIFTH_EVOLUTION: 'on' });

const amulet = [
  { stat: 'intellect', value: 70 },
  { stat: 'dexterity', value: 70 },
  { stat: 'dexterity', value: 70 },
  { stat: 'vitality', value: 70 },
];
const marks = (hints) => hints.map((hint) => (hint.worth ? 'worth' : hint.important ? '★' : ''));
const forms = () => content().evolutions.map((evolution) => ({ id: evolution.id, key: gearKey(evolution.classId, evolution.id, content()) }));

test('a Nekromanta, whose Zręczność is its Intelekt, is told to reforge neither; a Cień is told to reforge Intelekt', () => {
  assert.deepEqual(marks(affixHints(amulet, gearKey('shadow', 'necromancer', content()))), ['★', '★', '★', '★']);
  assert.deepEqual(marks(affixHints(amulet, gearKey('shadow', null, content()))), ['worth', '★', '★', '★']);
});

test('every form weighs a stat it counts as another as that one in the hints', () => {
  const reworked = forms().filter(({ key }) => Object.keys(statAsOf(key, content())).length > 0);
  // The Strzelec Burzy, the Łowca, the Wielki Inkwizytor, the Nekromanta and
  // the forms grown from them, to the fifth.
  assert.deepEqual(reworked.map(({ id }) => id).sort(), [
    'beast-lord',
    'demon-slayer',
    'grand-inquisitor',
    'heaven-avenger',
    'heaven-sword',
    'hunt-god',
    'hunter',
    'lich',
    'master-hunter',
    'navia-emperor',
    'navia-king',
    'necromancer',
    'perun-chosen',
    'perun-son',
    'storm-archer',
    'thunder-lord',
    'thunderer',
    'wild-lord',
  ]);
  for (const { id, key } of reworked) {
    const weights = statWeightsOf(key, content());
    for (const [from, to] of Object.entries(statAsOf(key, content()))) {
      assert.equal(weights[from], weights[to], `${id}: ${from} as ${to}`);
      const hints = affixHints([{ stat: from, value: 10 }, { stat: to, value: 10 }], key);
      assert.ok(!hints[0].worth && hints[0].important, `${id}: ${from} is not to be reforged`);
    }
  }
});

test('every form is told to reforge only a stat its own weights put least into, never one it needs', () => {
  for (const { id, key } of forms()) {
    const weights = statWeightsOf(key, content(), id);
    const top = Math.max(...Object.values(weights));
    const main = Object.entries(autoPointsOf(key, content())).sort((a, b) => b[1] - a[1])[0][0];
    for (const stat of content().statIds) {
      const hints = affixHints([{ stat, value: 10 }, { stat: main, value: 10 }], key, id);
      if ((weights[stat] ?? 0) * 2 >= top) assert.ok(!hints[0].worth, `${id}: ${stat} is important`);
      else assert.ok(hints[0].worth, `${id}: ${stat} is worth reforging`);
    }
  }
});

// #506, the author, 19.12.2026: „U Zaklinaczki zalecane jest zaklinanie
// mądrości na druidzie, mimo że mądrość daje maks mane a to wpływa na HP
// przywołańców - także dziwne, że warto zakląć mądrość w takiej
// konfiguracji”.
test('a form whose summons take their HP from its mana counts Mądrość as important, never worth reforging', () => {
  const summoners = forms().filter(({ id }) => summonsFromMana(id, content()));
  assert.deepEqual(summoners.map(({ id }) => id).sort(), ['arcanist', 'archdruid', 'druid', 'elder-druid', 'primordial', 'wilds-father']);
  const ring = [
    { stat: 'intellect', value: 70 },
    { stat: 'wisdom', value: 40 },
    { stat: 'will', value: 60 },
  ];
  // Since 22.12.2026 Mądrość strengthens the blows of every Mag, and Wola
  // gives it HP: both are its own stats (3336, 3353).
  for (const { id, key } of [...summoners, { id: 'archmage', key: gearKey('mage', 'archmage', content()) }]) assert.deepEqual(marks(affixHints(ring, key, id)).slice(0, 2), ['★', '★'], id);
});

// What a point of each stat gives a typical character of a class at a level,
// in what it wears, and the keys of its hints.
function wearer(classId, level) {
  const { character, equipped } = playerOf('realistic', classId, level, content(), 0);
  const count = (gear) => gearPower(character, gear, content());
  return { character, equipped, count, form: character.evolution ?? null, key: gearKey(classId, character.evolution, content()), gains: powerPerPoint(count, equipped, content()) };
}

// Until 22.12.2026 the speed of its Zręczność gave a Kleryk more Moc than its
// own stats did (the author, 21.12.2026: „przecież to nie jego statystyka”).
// Since the statistics' rule a stat outside the class counts a tenth.
test('a Kleryk is told to reforge Zręczność, a stat of others, by its Moc too', () => {
  const robe = [
    { stat: 'dexterity', value: 200 },
    { stat: 'intellect', value: 200 },
    { stat: 'perception', value: 200 },
    { stat: 'vitality', value: 200 },
  ];
  for (const level of [200, 300]) {
    const { key, form, gains } = wearer('cleric', level);
    assert.ok(gains.dexterity < gains.intellect / 2 && gains.dexterity < gains.vitality / 2, `level ${level}`);
    for (const by of [undefined, gains]) {
      const [dexterity, intellect, , vitality] = marks(affixHints(robe, key, form, by));
      assert.deepEqual([intellect, vitality], ['★', '★'], `level ${level}`);
      assert.notEqual(dexterity, '★', `level ${level}`);
    }
  }
});

test('no class is told to reforge a stat that gives at least half of what the best one gives, nor one it needs', () => {
  for (const classId of ['warrior', 'archer', 'mage', 'cleric', 'shadow']) {
    for (const level of [30, 100, 200, 300]) {
      const { key, form, gains } = wearer(classId, level);
      const weights = statWeightsOf(key, content(), form);
      const all = content().statIds.map((stat) => ({ stat, value: 50 }));
      const hints = affixHints(all, key, form, gains);
      const [top, need] = [Math.max(...Object.values(gains)), Math.max(...Object.values(weights))];
      const worth = all.filter((_, index) => hints[index].worth).map(({ stat }) => stat);
      assert.equal(worth.length, 1, `${classId} ${level}`);
      assert.ok(gains[worth[0]] * 2 < top && (weights[worth[0]] ?? 0) * 2 < need, `${classId} ${level}: ${worth[0]}`);
      // Of those not important, none gives less.
      for (const [index, { stat }] of all.entries()) if (!hints[index].important) assert.ok(gains[stat] >= gains[worth[0]], `${classId} ${level}: ${stat}`);
    }
  }
});

test('the gain of a point is what the Moc changes by, and nothing worn tells nothing', () => {
  const { equipped, count, gains } = wearer('mage', 100);
  assert.ok(Object.values(gains).every((gain) => gain >= 0));
  const [first, ...rest] = equipped;
  const more = count([{ ...first, affixes: [...(first.affixes ?? []), { stat: 'vitality', value: 60 }] }, ...rest]) - count(equipped);
  assert.ok(Math.abs(more / 60 - gains.vitality) < gains.vitality * 0.15, `${more / 60} against ${gains.vitality}`);
  assert.equal(powerPerPoint(count, [], content()), null);
});
