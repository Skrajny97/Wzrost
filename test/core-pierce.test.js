// New traits of the Rdzeń's Artefakty (#532; the author, 20.12.2026: „warto
// dodać nowe artefakty jakieś, które będą dawać penetrację pancerza i
// obrony magicznej, a także artefakty, które obniżają leczenie u
// przeciwników”): Przebicie pancerza on the Artefakty elektryczności,
// Przebicie odporności on the Artefakty sakrum and Głębokie rany on the
// Artefakty trucizny, each a third trait of its element (860 A: still one
// of the eight elements), all of them together up to its `cap`.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { coreEffectLines, coreEffects, createRng, makeArtifact, monsterCombatant, playerCombatant, simulateFight, traitText, traitValue } from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

const core = content.labyrinth.core;
const traitOf = (id) => core.traits.find((trait) => trait.id === id);
const artifact = (element, traitId, rarity = 'common', more = {}) => ({ element, size: 'small', rarity, traits: [traitId], ability: null, upgrade: 0, spent: 0, roll: 0, ...more });
const playerAt = (classId, level) => playerOf('realistic', classId, level, content, 0, null);
const creatureId = Object.values(content.monstersById).find((monster) => !monster.boss).id;

// What the character's blows took in 60 moves from a creature of its level
// with HP that never runs out and the defence given.
function dealtBy(unit, foeDefence) {
  const foe = { ...monsterCombatant({ monsterId: creatureId, level: unit.level, id: 'e1' }, content), hp: 1e9, maxHp: 1e9, ...foeDefence };
  return simulateFight({ allies: [unit], enemies: [foe], rng: createRng('core-pierce'), content, maxActions: 60 }).dealt.a1;
}

describe('the Rdzeń: pierces and wounds (#532)', () => {
  test('the data: three new traits, each the third of its element, with its cap', () => {
    assert.deepEqual(
      ['armor-pierce', 'magic-pierce', 'wound'].map((id) => [traitOf(id).kind, traitOf(id).value, traitOf(id).cap]),
      [
        ['armorPierce', 0.008, 0.25],
        ['magicPierce', 0.008, 0.25],
        ['wound', 0.015, 0.35],
      ],
    );
    const elements = Object.fromEntries(core.elements.map((element) => [element.id, element.traits]));
    assert.deepEqual(elements.lightning, ['speed', 'crit', 'armor-pierce']);
    assert.deepEqual(elements.sacred, ['mana', 'wisdom', 'magic-pierce']);
    assert.deepEqual(elements.poison, ['lifesteal', 'perception', 'wound']);
    // A new Artefakt of these elements may draw the new trait; a medium or
    // large one draws two of the three, never one twice.
    const drawn = new Set();
    for (let i = 0; i < 400; i++) {
      const made = makeArtifact({ common: 1 }, createRng(`draw-${i}`), content);
      assert.equal(new Set(made.traits).size, made.traits.length);
      for (const trait of made.traits) assert.ok(elements[made.element].includes(trait));
      for (const trait of made.traits) drawn.add(trait);
    }
    for (const id of ['armor-pierce', 'magic-pierce', 'wound']) assert.ok(drawn.has(id), id);
  });

  test('a trait grows with the rarity and the upgrade as the others do, and all together stop at the cap', () => {
    const one = artifact('lightning', 'armor-pierce');
    assert.equal(traitValue(one, 'armor-pierce', 0, content), 0.008);
    // A boski one at +10 at the bottom of its range: 4 × 2 times as much.
    assert.ok(Math.abs(traitValue({ ...one, rarity: 'divine', upgrade: 10 }, 'armor-pierce', 0, content) - 0.064) < 1e-12);
    assert.equal(coreEffects({ absorbed: [one] }, 'warrior', content).armorPierce, 0.008);
    // Forty boskie +10: far past the cap, so the cap.
    const many = Array.from({ length: 40 }, () => ({ ...one, rarity: 'divine', upgrade: 10, roll: 1 }));
    const effects = coreEffects({ absorbed: many }, 'warrior', content);
    assert.equal(effects.armorPierce, 0.25);
    const wounds = coreEffects({ absorbed: many.map((each) => ({ ...each, element: 'poison', traits: ['wound'] })) }, 'warrior', content);
    assert.equal(wounds.wound, 0.35);
    // The words, with the cap in them.
    assert.equal(traitText('armor-pierce', 0.008, content), 'Ciosy fizyczne postaci pomijają 0,80% pancerza wroga (razem najwięcej 25%)');
    assert.ok(coreEffectLines(effects, content).includes('Ciosy fizyczne postaci pomijają 25% pancerza wroga (razem najwięcej 25%)'));
    assert.ok(coreEffectLines(wounds, content).includes('Wrogowie leczą się o 35% słabiej (razem najwięcej 35%)'));
  });

  test('the fighter carries them, and its blows skip the share of the armour or the magic resistance', () => {
    const warrior = playerAt('warrior', 120);
    const absorbed = [artifact('lightning', 'armor-pierce', 'divine', { upgrade: 10, roll: 1 }), artifact('sacred', 'magic-pierce', 'divine', { upgrade: 10, roll: 1 }), artifact('poison', 'wound', 'divine', { upgrade: 10, roll: 1 })];
    const unit = playerCombatant({ ...warrior, character: { ...warrior.character, core: { absorbed } }, name: 'Mira', id: 'a1', side: 'ally' }, content);
    assert.ok(unit.coreArmorPierce > 0.07 && unit.coreMagicPierce > 0.07 && unit.wound > 0.14, JSON.stringify([unit.coreArmorPierce, unit.coreMagicPierce, unit.wound]));
    // A physical class against heavy armour.
    const plain = playerCombatant({ ...warrior, name: 'Mira', id: 'a1', side: 'ally' }, content);
    const armour = { armor: 20000 };
    assert.ok(dealtBy({ ...plain, coreArmorPierce: 0.25 }, armour) > dealtBy(plain, armour) * 1.1);
    // A mage against a high magic resistance; armour does nothing to it.
    const mage = playerAt('mage', 120);
    const caster = playerCombatant({ ...mage, name: 'Mira', id: 'a1', side: 'ally' }, content);
    const resist = { magicResist: 20000 };
    assert.ok(dealtBy({ ...caster, coreMagicPierce: 0.25 }, resist) > dealtBy(caster, resist) * 1.1);
    assert.equal(dealtBy({ ...caster, coreArmorPierce: 0.25 }, resist), dealtBy(caster, resist));
  });

  test('Głębokie rany: the foes of the one who brings them heal less, of any kind (here: drained life)', () => {
    const warrior = playerAt('warrior', 120);
    const drainer = { ...playerCombatant({ ...warrior, name: 'Mira', id: 'a1', side: 'ally' }, content), lifesteal: 0.5 };
    const drained = (wound) => {
      const foe = { ...monsterCombatant({ monsterId: creatureId, level: 120, id: 'e1' }, content), hp: 1e9, maxHp: 1e9, ...(wound && { wound }) };
      const fight = simulateFight({ allies: [{ ...drainer, maxHp: 1e8, hp: 1e6 }], enemies: [foe], rng: createRng('wound'), content, record: true, maxActions: 30 });
      return fight.events.filter((event) => event.kind === 'drain' && event.actor === 'a1').reduce((sum, event) => sum + event.amount, 0);
    };
    const full = drained(0);
    assert.ok(full > 0);
    const cut = drained(0.35);
    assert.ok(cut < full * 0.7 && cut > full * 0.6, `${cut} of ${full}`);
  });
});
