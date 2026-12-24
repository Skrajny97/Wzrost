// The cards and the pages tell what the fight does (the audit of 23.12.2026,
// which read every skill's card against the fight's own report).

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { arenaDuel, combatValues, createRng, evolvedSkills, playerCombatant, pointGains, simulateFight, skillView, statShares } from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { linesOf } from '../tools/form-power.mjs';
import { content } from './helpers/content.js';

// The realistic player of a form at a level of its stage.
const LEVELS = [null, 75, 140, 240, 320, 420];
const lines = linesOf(content);
const as = (id) => {
  const line = lines.find((one) => one.id === id);
  const player = playerOf('realistic', line.classId, LEVELS[line.stage] ?? 40, content, 0, line.path);
  assert.equal(player.character.evolution ?? null, line.formId, id);
  return { character: player.character, equipped: player.equipped, name: 'x' };
};
const numbersIn = (text) => [...text.matchAll(/(\d+(?:[.,]\d+)?)%/g)].map(([, number]) => Number.parseFloat(number.replace(',', '.')));
const cardOf = ({ character, equipped }, id) => {
  const values = combatValues(character, equipped, content);
  return skillView(content.skillsById[id], character.skills[id], content, values.mana, values.wisdomForce).effect;
};
// The report of a duel with a rival who lasts.
const reportOf = (player, rival, seed) => arenaDuel({ attacker: player, defender: rival, seed }, content, { record: true }).fight.events;

describe("a trait's bonus is on the cards of the skills it strengthens", () => {
  test('Wielkie błogosławieństwo gives a lone Kapłan what its card says', () => {
    const priest = as('priest');
    const [armor, damage] = numbersIn(cardOf(priest, 'great-blessing'));
    const told = reportOf(priest, as('guardian'), 'blessing').find((event) => event.skill === 'great-blessing' && event.actor === 'a0');
    assert.ok(told, 'the blessing is in the report');
    assert.deepEqual(numbersIn(told.text).slice(0, 2), [armor, armor === numbersIn(told.text)[1] ? armor : damage].slice(0, 2), told.text);
    assert.ok(numbersIn(told.text).includes(armor) && numbersIn(told.text).includes(damage), `${told.text} against +${armor}% and +${damage}%`);
  });

  test('Boska ochrona gives the shield its card says, and the report the same', () => {
    const priest = as('high-priest');
    const card = numbersIn(cardOf(priest, 'divine-shield'));
    let seen = 0;
    for (const rival of ['berserker', 'marksman', 'kingslayer', 'archmage']) {
      for (let seed = 0; seed < 4; seed += 1) {
        const events = reportOf(priest, as(rival), `${rival}:${seed}`);
        const told = events.find((event) => event.skill === 'divine-shield' && event.actor === 'a0');
        // (From the duel's 20th move on every new shield is smaller.)
        if (!told || events.indexOf(told) > 25) continue;
        seen += 1;
        assert.ok(card.includes(numbersIn(told.text)[0]), `${told.text} against ${card}`);
      }
    }
    assert.ok(seen > 0, 'the shield woke early in one of the duels');
  });

  test('a form without such a trait has the plain numbers on its cards', () => {
    const healer = as('healer');
    const { params } = playerCombatant(healer, content).skills.find((skill) => skill.params?.heal);
    assert.ok(numbersIn(cardOf(healer, 'renewal')).some((number) => Math.abs(number - params.heal * 100) <= 0.51));
  });
});

describe('the strength of the heals and of the skills only for who has some', () => {
  const plus = { wisdom: 100, intellect: 100 };

  test('nobody is told of heals and shields it has none of', () => {
    for (const { id, stage } of lines.filter((line) => line.stage > 0)) {
      const { character, equipped } = as(id);
      const values = combatValues(character, equipped, content);
      const shares = statShares(character, equipped, content);
      const gains = pointGains(character, equipped, plus, content);
      const told = [shares.wisdom.wisdomForce, gains.wisdom.wisdomForce].some((share) => share !== undefined);
      assert.equal(told, values.healing > 0, `${id} (stage ${stage}): „siła leczenia i osłon”`);
    }
  });

  test('a healer is, and a class whose skills strike is told of their strength', () => {
    const healer = as('miracle-worker');
    assert.ok(statShares(healer.character, healer.equipped, content).wisdom.wisdomForce > 0);
    const warrior = as('berserker');
    assert.ok(pointGains(warrior.character, warrior.equipped, plus, content).intellect.skillPower > 0);
  });
});

describe('a skill that would do nothing is not used', () => {
  // Two alike but for the kind of the rival's weapon.
  const dances = (rival, seed) => reportOf(as('night-dancer'), as(rival), seed).filter((event) => event.skill === 'blade-dance' && event.kind === 'skill' && event.actor === 'a0').length;

  test('Taniec ostrzy does not wake against a caster, whose spells cannot be dodged, and wakes against a blade', () => {
    let blades = 0;
    for (let seed = 0; seed < 6; seed += 1) {
      assert.equal(dances('elementalist', `caster:${seed}`), 0, 'against the Elementalista');
      blades += dances('barbarian', `blade:${seed}`);
    }
    assert.ok(blades > 0, 'against the Barbarzyńca it wakes');
  });
});

describe("the fight's report", () => {
  test('a party heal its caster did not need tells no „0 HP”', () => {
    const unit = (id, side, hp) => ({ ...playerCombatant(as('healer'), content), id, side, name: id, hp });
    const healer = unit('a0', 'ally', undefined);
    healer.hp = healer.maxHp;
    // A heal over the whole party, on someone else's wound.
    const heal = { ...healer.skills.find((skill) => skill.kind === 'heal'), params: { heal: 0.2, party: true }, mana: 0, cooldown: 1 };
    healer.skills = [heal];
    const mate = { ...unit('a1', 'ally', 1), skills: [] };
    mate.hp = Math.round(mate.maxHp / 2);
    const foe = { ...unit('e0', 'enemy', 1), skills: [], damageScale: 0.0001 };
    foe.hp = foe.maxHp;
    const { events } = simulateFight({ allies: [healer, mate], enemies: [foe], rng: createRng('party'), content, record: true, maxActions: 6 });
    const own = events.filter((event) => event.actor === 'a0' && event.target === 'a0' && event.skill === heal.id);
    assert.ok(own.length > 0, 'the skill was used');
    for (const event of own) assert.ok(!/(^|\D)0 HP/.test(event.text) || event.amount > 0, event.text);
    assert.ok(events.some((event) => event.kind === 'heal' && event.target === 'a1' && event.amount > 0), 'and healed the other one');
  });
});

test("an evolution's skills are the form's own (the cards above are of its two)", () => {
  assert.deepEqual(Object.keys(evolvedSkills('priest', content)), ['great-blessing', 'psalm']);
});
