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
// Intelekt przecież” and „przejrzyj wszystko”.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { autoPointsOf, gearKey, statAsOf, statWeightsOf, summonsFromMana } from '../src/engine/index.js';
import { content } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { affixHints } from '../src/server/settlement.js';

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
  for (const { id, key } of summoners) assert.deepEqual(marks(affixHints(ring, key, id)), ['★', '★', 'worth'], id);
  // A Mag of another line still reforges its Mądrość first.
  assert.deepEqual(marks(affixHints(ring, gearKey('mage', 'archmage', content()), 'archmage')), ['★', 'worth', '']);
});
