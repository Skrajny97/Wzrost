// The kinds of damage in a fight (#405; a player asked what kind of damage
// an opponent deals, physical or an element, to pick resistances): every
// blow of a fight's log names its kind (`of`), and a character's kinds can
// be read before a fight (a rival on the Arena).

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createRng, damageOf, dealtKinds, generateItem, imbueEffect, monsterCombatant, playerCombatant, simulateFight } from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';

const KINDS = new Set(['physical', 'magical', ...Object.keys(content.elementsById)]);
const blows = (/** @type {Record<string, any>[]} */ events, /** @type {string} */ actor) =>
  events.filter((event) => (event.kind === 'hit' || event.kind === 'crit') && event.actor === actor && !event.sweep);

describe('the kind of damage of a blow (#405)', () => {
  test('a physical blow is physical whatever its element, a spell its element, its elements or magical', () => {
    assert.equal(damageOf('physical', 'fire'), 'physical');
    assert.equal(damageOf('physical', undefined), 'physical');
    assert.equal(damageOf('magical', 'frost'), 'frost');
    assert.deepEqual(damageOf('magical', 'fire', ['fire', 'frost', 'lightning']), ['fire', 'frost', 'lightning']);
    assert.equal(damageOf('magical', undefined), 'magical');
  });

  test("a character's kinds: its blows, its skills, its summons and its sign; the enchanted weapon's element apart", () => {
    assert.deepEqual(dealtKinds({ weapon: { category: 'physical' }, skills: [] }), { kinds: ['physical'], extra: {} });
    const unit = {
      weapon: { category: 'magical', element: 'frost', imbue: { element: 'fire', share: 0.25 } },
      skills: [
        { kind: 'strike', params: { category: 'magical', element: 'fire' } },
        { kind: 'strike', params: { category: 'magical', elements: 'fire frost lightning' } },
        { kind: 'stance', params: { sign: true } },
        { kind: 'summon', params: { physical: true } },
        // A slime only poisons: an effect over time, which no resistance weakens.
        { kind: 'summon', params: { dotEffect: 'poison' } },
      ],
    };
    const { kinds, extra } = dealtKinds(unit);
    assert.deepEqual([...kinds].sort(), ['fire', 'frost', 'lightning', 'physical']);
    assert.deepEqual(extra, { fire: 0.25 });
    // Leczenie razi: a healer's healing strikes with sacred damage.
    assert.deepEqual(dealtKinds({ weapon: { category: 'physical' }, feat: { aloneSmite: 0.5 }, skills: [] }).kinds.sort(), ['physical', 'sacred']);
  });

  test("every class's kinds are kinds a fight's log names", () => {
    for (const classId of Object.keys(content.classesById)) {
      const character = newCharacter(classId, { level: 20, classLevel: 20 });
      const { kinds } = dealtKinds(playerCombatant({ character, equipped: [], hp: 1000, name: 'Mira' }, content));
      assert.ok(kinds.length > 0, classId);
      for (const kind of kinds) assert.ok(KINDS.has(kind), `${classId}: ${kind}`);
    }
  });

  test("a fight's blows carry their kind: a warrior's physical, a creature's as its attack, the enchanted weapon's element apart", () => {
    const sword = generateItem({ baseId: 'sword', level: 20, rarity: 'rare' }, createRng('miecz'), content);
    const fireSword = { ...sword, imbue: imbueEffect(sword, 'fire', content) };
    const character = newCharacter('warrior', { level: 20, classLevel: 20 });
    const ally = playerCombatant({ character, equipped: [fireSword], hp: 5000, name: 'Mira' }, content);
    assert.deepEqual(dealtKinds(ally).extra, { fire: fireSword.imbue.share });
    const wolf = { ...monsterCombatant({ monsterId: 'wolf', level: 20, id: 'e0' }, content), maxHp: 100000, hp: 100000 };
    const fight = simulateFight({ allies: [ally], enemies: [wolf], rng: createRng('rodzaj'), content, record: true });
    const own = blows(fight.events, ally.id);
    assert.ok(own.length > 0);
    for (const event of own) {
      assert.ok(KINDS.has(/** @type {string} */ ([event.of].flat()[0])), JSON.stringify(event.of));
      if (event.imbued) assert.equal(event.imbued.element, 'fire');
    }
    assert.ok(own.some((event) => event.of === 'physical'));
    const attack = content.monstersById.wolf.attack;
    const theirs = blows(fight.events, wolf.id);
    assert.ok(theirs.length > 0);
    for (const event of theirs) assert.deepEqual(event.of, damageOf(attack.category, attack.element));
  });
});
