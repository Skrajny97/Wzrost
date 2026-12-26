// The numbers the player sees add up to what a blow does (the author,
// 25.12.2026: „zeby sie wszystko zgadzalo liczbowo”, after a player who
// counted a spell on the Arena: 951 at most, 69% of Odporność na magię, and
// it took 486 and not 292). The card's Obrażenia, a skill's percent of them as
// its card tells it, less the share the other's Pancerz or Odporność na magię
// takes off, is the blow in the fight: for every class before its evolution
// and for all of the forms, each skill by itself, without the trait, a
// critical hit or anything else that makes a blow stronger. The fights of the
// players tell their numbers as they are there, their pace too (duelTempo).

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { arenaDuel, combatValues, createRng, duelTempo, playerCombatant, reduction, simulateFight, skillView } from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

const { balance } = content;
const FIGHTS = 14;
const middle = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

// The lines of the evolutions by the skill they grow from, and a level at
// which each of their five stages is worn.
const lines = content.skills.filter((skill) => !skill.evolution && content.evolutions.some((form) => form.path === skill.id)).map((skill) => ({ classId: skill.classId, path: skill.id }));
const LEVELS = [60, 120, 200, 310, 400];

// A foe that only stands there: no armour, a known Odporność na magię, more HP
// than any fight takes, no blow of its own worth the name.
const RESIST = 3000;
function post(level) {
  const { character, equipped } = playerOf('realistic', 'warrior', level, content);
  const unit = playerCombatant({ character: { ...character, evolution: null, skills: {} }, equipped, name: 'Słup', id: 'e0', side: 'enemy' }, content);
  return { ...unit, maxHp: 1e12, hp: 1e12, armor: 0, magicResist: RESIST, dodgeRating: 0, willRating: 0, damageScale: 1e-9, skills: [], feat: undefined, elementResist: undefined };
}

// The character with one skill alone, and without what makes blows stronger.
const bare = (unit, skill) => ({
  ...unit,
  feat: { kind: 'none' },
  critCurve: undefined,
  critRating: 0,
  critPower: 0,
  damageBonus: 0,
  plainPower: undefined,
  openingCrit: undefined,
  lifesteal: undefined,
  coreMagicPierce: undefined,
  weapon: { ...unit.weapon, imbue: undefined },
  maxMana: 1e9,
  mana: 1e9,
  skills: skill ? [{ ...unit.skills.find((one) => one.id === skill), mana: 0 }] : [],
});

// The first blows of `skill` (or the plain one) in some fights with the post:
// { damage, of } with the kind of its damage, and the ticks of its effect.
function blows(unit, skill, level) {
  const found = { hits: [], ticks: [] };
  for (let fight = 0; fight < FIGHTS; fight += 1) {
    const { events } = simulateFight({ allies: [bare(unit, skill)], enemies: [post(level)], rng: createRng(`adds up:${skill}:${level}:${fight}`), content, record: true, maxActions: 60 });
    const always = skill && content.skillsById[skill].effect.includes('{critPower%}');
    const hits = events.filter((event) => event.kind === (always ? 'crit' : 'hit') && event.actor === 'a0' && (skill ? event.skill === skill : !event.skill));
    const tick = events.find((event) => event.kind === 'tick' && event.target === 'e0');
    if (hits.length > 0) found.hits.push(hits[0]);
    if (tick) found.ticks.push(tick);
  }
  return found;
}

const shares = (level) => ({ physical: 1, magical: 1 - reduction(RESIST, level, balance) });

// The percents of a skill's card, by the names of its numbers.
const told = (skill, rank, values, names) =>
  skillView({ ...skill, effect: names.map((name) => `{${name}%.1}`).join('|') }, rank, content, null, 0, undefined, values.skillPower, values.summonForce).effect.split('|').map((text) => (text.startsWith('{') ? null : Number(text.replace('%', '').replace(',', '.')) / 100));

function check({ character, equipped }, level, label, wrong) {
  const ok = (right, words) => right || wrong.push(words);
  const values = combatValues(character, equipped, content);
  const unit = playerCombatant({ character, equipped, name: 'Mira', id: 'a0', side: 'ally' }, content);
  const less = shares(level);
  const plain = blows(unit, null, level).hits;
  ok(plain.length === FIGHTS, `${label}: ${plain.length} plain blows`);
  for (const { damage, of } of plain) {
    const kept = of === 'physical' ? less.physical : less.magical;
    ok(damage >= values.damageMin * kept - 2 && damage <= values.damageMax * kept + 2, `${label}: a plain blow of ${damage} (${of}), the card says ${values.damageMin}–${values.damageMax}, kept ${kept.toFixed(2)}`);
  }
  const card = (values.damageMin + values.damageMax) / 2;
  let checked = 0;
  for (const id of Object.keys(character.skills)) {
    const skill = content.skillsById[id];
    const params = unit.skills.find((one) => one.id === id)?.params;
    if (!params) continue;
    const [power, single, dotPower, power1] = told(skill, character.skills[id], values, [skill.effect.includes('{critPower%}') ? 'critPower' : 'power', 'single', 'dotPower', 'power1']);
    const { hits, ticks } = blows(unit, id, level);
    const share = single ?? power ?? power1;
    if (share !== null && hits.length >= FIGHTS / 2) {
      const kept = hits[0].of === 'physical' ? less.physical : less.magical;
      // A stance that makes its own blows stronger (Oko burzy) tells of it
      // beside its power, and a wolf's howl beside its bite; a beast called
      // may charge at once instead of striking.
      // The card of one that is always critical counts its trait's critical
      // damage (Zabójcza precyzja), which this fight goes without.
      const sharp = skill.effect.includes('{critPower%}') ? 1 + (content.evolutionsById[skill.evolution]?.trait.params?.critDamage ?? 0) : 1;
      const more = ((skill.kind === 'stance' ? 1 + (params.damage ?? 0) : 1) * (1 + (params.howl ?? 0))) / sharp;
      const is = middle(hits.map((hit) => hit.damage)) / (card * kept * more);
      const [charge, charge1] = told(skill, character.skills[id], values, ['charge', 'charge1']);
      const expected = charge ?? charge1 ?? share;
      ok(Math.abs(is / expected - 1) < 0.13, `${label}, ${skill.name}: its card says ${(100 * expected).toFixed(0)}%, the blows are ${(100 * is).toFixed(0)}% (${hits[0].of})`);
      checked += 1;
    }
    if (dotPower !== null && ticks.length >= FIGHTS / 2) {
      const kept = ticks[0].element ? less.magical : less.physical;
      const is = middle(ticks.map((tick) => tick.damage)) / (card * kept);
      // A share of the blow that brings it: the skill's own, or a plain one
      // for a poisoned blade, a curse and a slime's spit, which have none.
      const times = skill.kind === 'coat' || params.curse || (skill.kind === 'summon' && !params.physical) ? 1 : (single ?? power ?? 1);
      ok(Math.abs(is / (dotPower * times) - 1) < 0.25, `${label}, ${skill.name}: its effect's card says ${(100 * dotPower).toFixed(0)}% of a blow of ${(100 * times).toFixed(0)}%, it takes ${(100 * is).toFixed(0)}%`);
      checked += 1;
    }
  }
  return checked;
}
describe('the numbers add up', () => {
  for (const { classId, path } of lines) {
    test(`${classId}, the line of ${path}: the card, its skills and the blows of every stage`, () => {
      const wrong = [];
      let checked = check(playerOf('realistic', classId, 40, content, 0, path), 40, `${classId} 40`, wrong);
      const forms = new Set();
      for (const level of LEVELS) {
        const player = playerOf('realistic', classId, level, content, 0, path);
        forms.add(player.character.evolution);
        checked += check(player, level, `${player.character.evolution} ${level}`, wrong);
      }
      assert.deepEqual(wrong, []);
      assert.equal(forms.size, 5, [...forms].join(', '));
      assert.ok(checked >= 1, `${checked} skills`);
    });
  }
});

describe('under a duel on the Arena', () => {
  // „Statystyki uczestników”: each plain blow of the duel lies between the
  // damage of the table less what the table says the other takes off.
  test('the table under the fight says what the plain blows do, at every level', () => {
    const classes = content.classes.map((one) => one.id);
    let blowsSeen = 0;
    for (const level of [40, 75, 160, 260]) {
      for (const [index, classId] of classes.entries()) {
        const fighter = (id, at) => {
          const { character, equipped } = playerOf('realistic', id, at, content);
          return { character: { ...character, evolution: null, skills: {}, evolutionUndo: undefined }, equipped: equipped.map((item) => ({ ...item, imbue: undefined })), name: id };
        };
        const { fight } = arenaDuel({ attacker: fighter(classId, level), defender: fighter(classes[(index + 2) % classes.length], level + 3), seed: `table:${level}:${classId}` }, content);
        const [mine, theirs] = [fight.allies[0], fight.enemies[0]];
        const tempo = duelTempo(level, level + 3, content);
        assert.equal(mine.weaker ?? 1, tempo > 1 ? Math.round(tempo * 10) / 10 : 1);
        for (const event of fight.events) {
          if (event.kind !== 'hit' || event.skill || event.absorbed) continue;
          const [from, to] = event.actor === mine.id ? [mine, theirs] : [theirs, mine];
          const [least, most] = from.damage.split('–').map(Number);
          const off = event.of === 'physical' ? to.guard : to.resist;
          assert.ok(event.damage >= least * (1 - (off + 0.5) / 100) - 1.5 && event.damage <= most * (1 - (off - 0.5) / 100) + 1.5, `${level}, ${from.name}: ${event.damage}, the table says ${from.damage} less ${off}%`);
          blowsSeen += 1;
        }
      }
    }
    assert.ok(blowsSeen > 100, `${blowsSeen}`);
  });
});
