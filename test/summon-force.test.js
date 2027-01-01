// The second statistic of a summoner makes its summons strike harder
// (summonForceOf in src/engine/stat-gives.js; the author, 26.12.2026: „Druid
// A”, for „wszystkie formy Druida i większości tych, co korzystają z
// Przywołańców”, and the Łowca „w oparciu o Percepcję”).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { buildContent, combatValues, companionCombatant, companionFormId, companionValues, createRng, evolutionOf, playerCombatant, pointGains, simulateFight, skillView, statSentence, statShares } from '../src/engine/index.js';
import { linesOf, playerAs } from '../tools/form-power.mjs';
import { loadData } from '../tools/validate-data.mjs';
import { content } from './helpers/content.js';

const english = JSON.parse(readFileSync(new URL('../data/en/evolutions.json', import.meta.url), 'utf8'));
const LEVELS = [40, 62, 128, 235, 330, 430];
const MANA = ['arcanist', 'druid', 'archdruid', 'elder-druid', 'wilds-father', 'primordial', 'heaven-sword'];
const KEEN = ['master-hunter', 'wild-lord', 'beast-lord', 'hunt-god', 'necromancer', 'lich', 'navia-king', 'navia-emperor'];
const lines = linesOf(content);
const as = (id) => {
  const line = lines.find((one) => one.id === id);
  return playerAs(line, LEVELS[line.stage], 0, content);
};
const more = ({ character, equipped }, stat, points) => ({ character: { ...character, points: { ...character.points, [stat]: (character.points?.[stat] ?? 0) + points } }, equipped });
const summoning = (id) => content.evolutionsById[id].skills.map((skill) => content.skillsById[skill]).filter(({ kind }) => kind === 'summon');

describe('the second statistic of a summoner strengthens its summons', () => {
  test('every form whose summons are its strength has it, by its mana or by Percepcja, and nobody else', () => {
    // The Truciciel's slime is one skill of several, and only poisons.
    const callers = content.evolutions.filter((form) => summoning(form.id).some(({ params }) => params.power || params.pack)).map(({ id }) => id);
    assert.deepEqual(callers.sort(), [...MANA, ...KEEN].sort());
    for (const { id } of content.evolutions) {
      const { character, equipped } = as(id);
      const { summonForce } = combatValues(character, equipped, content);
      // (Half as strong again and more only past the 400th level, where the
      // characters of tools/form-power.mjs have the live ones' statistics.)
      if (callers.includes(id)) assert.ok(summonForce > 0.2 && summonForce < 1.8, `${id}: ${summonForce}`);
      else assert.equal(summonForce, 0, id);
    }
  });

  test('more mana, from Mądrość or an Artefakt, or more Percepcja: harder blows, on the card as in the fight', () => {
    for (const id of [...MANA, ...KEEN]) {
      const player = as(id);
      const richer = MANA.includes(id)
        ? [more(player, 'wisdom', 400), { ...player, character: { ...player.character, core: { absorbed: Array.from({ length: 10 }, () => ({ element: 'none', size: 'small', rarity: 'common', roll: 0, traits: ['mana'], upgrade: 0 })), gem: null } } }]
        : [more(player, 'perception', 400)];
      const blows = (one) => {
        const values = combatValues(one.character, one.equipped, content);
        const unit = playerCombatant({ ...one, name: 'x' }, content);
        return summoning(id).map((skill) => {
          const { params } = unit.skills.find((own) => own.id === skill.id);
          const [power, key] = params.pack ? [params.pack[0].power ?? params.power, params.pack[0].power === undefined ? 'power' : 'power1'] : [params.power, 'power'];
          const card = skillView({ ...skill, effect: `{${key}%.1}` }, one.character.skills[skill.id], content, values.mana, values.wisdomForce, undefined, values.skillPower, values.summonForce).effect;
          return { power, card: Number(card.replace('%', '').replace(',', '.')) };
        });
      };
      const now = blows(player);
      for (const one of richer) {
        for (const [index, { power, card }] of blows(one).entries()) {
          const rise = power / now[index].power;
          assert.ok(rise > 1.004, `${id}: ${power} after ${now[index].power}`);
          assert.ok(Math.abs(card / now[index].card / rise - 1) < 0.002, `${id}: the card ${now[index].card}% → ${card}%, the fight ${now[index].power} → ${power}`);
        }
      }
    }
  });

  test('the statistics page tells it: in numbers, for the points chosen and in the sentence', () => {
    for (const id of [...MANA, ...KEEN]) {
      const stat = MANA.includes(id) ? 'wisdom' : 'perception';
      const { character, equipped } = more(as(id), stat, 200);
      assert.ok(statShares(character, equipped, content, [stat])[stat].summonForce > 0, id);
      assert.ok(pointGains(character, equipped, { [stat]: 10 }, content)[stat].summonForce > 0, id);
      const form = evolutionOf(character, content);
      assert.match(form.trait.text, stat === 'wisdom' ? /Im więcej many ma postać, tym mocniej bij/ : /Im więcej Percepcji ma postać, tym mocniej biją jej/, id);
      assert.match(english.evolutions[id].trait.text, stat === 'wisdom' ? /The more mana the character has, the harder/ : /The more Perception the character has, the harder/, id);
      // (The Miecz Niebios lives on Mądrość as every Kleryk does.)
      if (id !== 'heaven-sword') assert.match(statSentence(stat, character, content), /przywołań/, id);
    }
  });

  test('a companion, who has less of it, counts it for as many times more as its form says', () => {
    const skills = (id) => {
      const firstOf = (form) => (form.from ? firstOf(content.evolutionsById[form.from]) : form);
      const { path, classId } = firstOf(content.evolutionsById[id]);
      return [path, content.skills.find((skill) => skill.classId === classId && !skill.evolution && skill.id !== path).id];
    };
    for (const [id, level] of [['druid', 130], ['master-hunter', 130], ['necromancer', 130], ['lich', 240], ['wild-lord', 240]]) {
      const form = content.evolutionsById[id];
      const mate = { id: 'c1', name: 'Ziemowit', appearance: 'male', classId: form.classId, level, traits: [], skills: skills(id), gear: [], relation: 0 };
      const at = { level, classLevel: level };
      assert.equal(companionFormId(mate, at, content), id);
      const plain = buildContent(loadData());
      delete plain.evolutionsById[id].companionSummons;
      const [own, without] = [content, plain].map((data) => companionCombatant(mate, at, data));
      assert.ok(form.companionSummons > 1, id);
      assert.ok(Math.abs((1 + own.summonForce) / (1 + without.summonForce) / form.companionSummons - 1) < 1e-9, id);
      assert.equal(companionValues(mate, at, content).summonForce, own.summonForce);
    }
  });

  test('the undead that rise by the trait strike as much harder', () => {
    const player = as('navia-king');
    const keen = more(player, 'perception', 3000);
    const risen = (one) => {
      const me = { ...playerCombatant({ ...one, name: 'x' }, content), id: 'a0', side: 'ally', skills: [] };
      const weak = { ...playerCombatant({ ...as('titan'), name: 'y' }, content), side: 'enemy', skills: [], armor: 0, dodgeRating: 0, magicResist: 0 };
      const foes = [{ ...weak, id: 'e0', maxHp: 1, hp: 1 }, { ...weak, id: 'e1', maxHp: 1e9, hp: 1e9, damageScale: 1e-6 }];
      const { events } = simulateFight({ allies: [me], enemies: foes, rng: createRng('risen'), content, record: true, maxActions: 60 });
      const blows = events.filter((event) => event.kind === 'hit' && event.actor === 'a0' && event.skill === 'risen').map(({ damage }) => damage);
      assert.ok(blows.length > 3);
      return blows.reduce((sum, damage) => sum + damage, 0) / blows.length / me.damageScale;
    };
    // (Since 1.01.2027 a part of it is the main statistic's.)
    assert.ok(risen(keen) > risen(player) * 1.08);
    assert.ok(risen(more(player, 'intellect', 3000)) > risen(player) * 1.01);
  });
});
