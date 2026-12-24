// Wola keeps off the control effects of another unit's skills, traits,
// stances and shields (the author, 28.11.2026: „Wola powinna chronić przed
// zamrożeniem i innymi efektami kontroli”), as it keeps off a creature's
// stun: a stun, a freeze, a blindness, a slow, a chill and a silence land on
// a character with their chance less its Will (cappedChance against the
// attacker's level, at most willCap), on one without Will every time they
// come, and on a creature as before (src/engine/combat.js, lands).

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createRng, monsterCombatant, playerCombatant, simulateFight } from '../src/engine/index.js';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

// Will so high that it keeps off the most it may (willCap: 60%).
const STEADFAST = 1e12;
const SEEDS = 12;
const LANDED = new Set(['hit', 'crit']);
// The level and class level a form is tried at, by its stage.
const AT = { 0: [40, 40], 1: [60, 70], 3: [160, 230], 4: [270, 330] };

// A character with only `skills` of its class or of its form, at their top
// by default, that does not fall and never runs short of mana.
function caster(classId, { skills, evolution = null, skillLevel = 20, id = 'a0', hpShare = 1 }) {
  const [level, classLevel] = AT[evolution ? content.evolutionsById[evolution].stage : 0];
  const { character, equipped } = typicalCharacter(classId, level, content);
  const unit = playerCombatant({ character: { ...character, classLevel, skills: Object.fromEntries(skills.map((skill) => [skill, skillLevel])), evolution }, equipped, name: 'Postać', id }, content);
  return { ...unit, maxHp: 1e8, hp: Math.round(1e8 * hpShare), mana: 1e7, maxMana: 1e7 };
}

// Another player's character, as in the Arena, without skills or dodge, that
// does not fall: its Will `willRating`.
function rival(level, willRating, id = 'e0') {
  const { character, equipped } = typicalCharacter('warrior', level, content);
  const unit = playerCombatant({ character: { ...character, skills: {}, evolution: null }, equipped, name: `Rywal ${id}`, id, side: 'enemy' }, content);
  return { ...unit, maxHp: 1e8, hp: 1e8, willRating, dodgeRating: 0 };
}

const fights = (allies, enemies, seed) =>
  Array.from({ length: SEEDS }, (_, index) => simulateFight({ allies, enemies, rng: createRng(`${seed}:${index}`), content, record: true }).events);
const count = (runs, keep) => runs.reduce((sum, events) => sum + events.filter(keep).length, 0);
const hitsOf = (skill, target = 'e0') => (/** @type {Record<string, any>} */ event) => LANDED.has(event.kind) && event.skill === skill && event.target === target;

// The share of a skill's hits on e0 that left its effect (`effect`), with no
// Will and with the most Will.
function shares(attacker, skill, effect, seed) {
  return [0, STEADFAST].map((will) => {
    const runs = fights([attacker], [rival(attacker.level, will)], seed);
    const hits = count(runs, hitsOf(skill));
    assert.ok(hits > 20, `${skill}: ${hits} hits`);
    return count(runs, effect) / hits;
  });
}

describe('Wola keeps off the control effects of skills', () => {
  test('a stun (Przyszpilenie): every hit stuns a rival without Will, about 40% of them one with the most Will', () => {
    const [none, most] = shares(caster('archer', { skills: ['pinning-shot'] }), 'pinning-shot', (event) => event.kind === 'stun' && event.skill === 'pinning-shot' && event.target === 'e0', 'wola-przyszpilenie');
    assert.equal(none, 1);
    assert.ok(most > 0.25 && most < 0.55, String(most));
  });

  test('a freeze (Lodowy grobowiec) and a frozen move of the Lodowy Król’s trait', () => {
    const king = caster('mage', { evolution: 'frost-monarch', skills: ['ice-tomb'], skillLevel: 100 });
    const [none, most] = shares(king, 'ice-tomb', (event) => event.kind === 'stun' && event.skill === 'ice-tomb' && event.target === 'e0', 'wola-grobowiec');
    assert.equal(none, 1);
    assert.ok(most > 0.25 && most < 0.55, String(most));
    // Wieczny lód: the chilled rival's moves freeze less often too.
    const frozen = (will) => count(fights([king], [rival(king.level, will)], 'wola-lod'), (event) => event.kind === 'stun' && !event.skill && event.target === 'e0');
    assert.ok(frozen(STEADFAST) < frozen(0), `${frozen(STEADFAST)} of ${frozen(0)}`);
  });

  test('the Lodowy Bóg’s freezes and chills pass 90% of the target’s Will (1282 C), and no other form’s do but the next one’s', () => {
    const god = caster('mage', { evolution: 'frost-god', skills: ['ice-eternity'], skillLevel: 150 });
    assert.equal(god.feat.willPierce, 0.9);
    const tombed = (event) => event.kind === 'stun' && event.skill === 'ice-eternity' && event.target === 'e0';
    // The most Will (60%) keeps off a tenth of it: 6% of the tombs.
    const [none, most] = shares(god, 'ice-eternity', tombed, 'wola-wiecznosc');
    assert.equal(none, 1);
    assert.ok(most > 0.85 && most < 1, String(most));
    // Without the trait's share, as any other form's: about 40%.
    const [, plain] = shares({ ...god, feat: { ...god.feat, willPierce: 0 } }, 'ice-eternity', tombed, 'wola-wiecznosc');
    assert.ok(plain > 0.25 && plain < 0.55, String(plain));
    // (And since 24.12.2026 the form that grows from it.)
    assert.deepEqual(content.evolutions.filter((form) => form.trait.params.willPierce !== undefined).map((form) => [form.id, form.trait.params.willPierce]), [['frost-god', 0.9], ['winter-incarnate', 0.9]]);
  });

  test('a blindness (Szpon orła)', () => {
    const blinded = (event) => event.kind === 'effect' && event.actor === 'a0' && event.target === 'e0' && event.effect === 'Oślepienie';
    const [none, most] = shares(caster('archer', { evolution: 'wild-lord', skills: ['eagle-talon'], skillLevel: 100 }), 'eagle-talon', blinded, 'wola-szpon');
    assert.equal(none, 1);
    assert.ok(most > 0.25 && most < 0.55, String(most));
  });

  test('a slow (Mroźny podmuch)', () => {
    const slowed = (event) => event.kind === 'slow' && event.skill === 'frost-gust' && event.targets.includes('e0');
    const [none, most] = shares(caster('mage', { skills: ['frost-gust'] }), 'frost-gust', slowed, 'wola-podmuch');
    assert.equal(none, 1);
    assert.ok(most > 0.25 && most < 0.55, String(most));
  });

  test('a chill (Zamieć): without Will its first hit chills, with Will often a later one', () => {
    const lord = caster('mage', { evolution: 'ice-lord', skills: ['blizzard'], skillLevel: 45 });
    // Whether the first hit of the Zamieć on e0 chilled it (the chill comes
    // before the Zamieć's next hit).
    const firstChills = (will) =>
      fights([lord], [rival(lord.level, will)], 'wola-zamiec').map((events) => {
        const hits = events.filter(hitsOf('blizzard'));
        const chill = events.findIndex((event) => event.kind === 'effect' && event.target === 'e0' && event.effect === 'Wychłodzenie');
        assert.ok(hits.length > 1 && chill >= 0);
        return chill < events.indexOf(hits[1]);
      });
    assert.ok(firstChills(0).every(Boolean));
    const most = firstChills(STEADFAST).filter(Boolean).length;
    assert.ok(most > 0 && most < SEEDS, String(most));
  });

  test('a silence of a creature’s blow, through the same rule', () => {
    const attacker = { ...monsterCombatant({ monsterId: 'wolf', level: 40, id: 'e0' }, content), maxHp: 1e8, hp: 1e8 };
    const silencer = { ...attacker, weapon: { ...attacker.weapon, silence: { chance: 1, label: 'uciszony' } } };
    const silenced = (will) => {
      const runs = fights([{ ...caster('mage', { skills: ['frost-gust'] }), willRating: will, dodgeRating: 0 }], [silencer], 'wola-cisza');
      return count(runs, (event) => event.kind === 'slow' && event.silence) / count(runs, (event) => LANDED.has(event.kind) && event.actor === 'e0');
    };
    assert.equal(silenced(0), 1);
    const most = silenced(STEADFAST);
    assert.ok(most > 0.25 && most < 0.55, String(most));
  });

  test('Odwrócenie losu stops only the foes whose Will does not keep it off, and says which', () => {
    const seer = caster('cleric', { evolution: 'seer', skills: ['fate-reversal'], skillLevel: 150, hpShare: 0.3 });
    const runs = fights([seer], [rival(seer.level, 0, 'e0'), rival(seer.level, STEADFAST, 'e1')], 'wola-los');
    // The stop lines only, not the party's hymn after it (3005 A).
    const turns = runs.flat().filter((event) => event.kind === 'skill' && event.skill === 'fate-reversal' && event.targets);
    assert.ok(turns.length > 0);
    assert.ok(turns.every((event) => event.targets.includes('e0')));
    const alone = turns.filter((event) => event.targets.length === 1);
    assert.ok(alone.length > 0 && alone.length < turns.length, `${alone.length} of ${turns.length}`);
    assert.match(alone[0].text, /Los się odwraca: Rywal e0 traci najbliższy ruch\./);
    assert.match(turns.find((event) => event.targets.length === 2).text, /wszyscy wrogowie tracą najbliższy ruch/);
  });

  test('a creature keeps off a character’s control no more than before: every Przyszpilenie stuns it', () => {
    const wolf = { ...monsterCombatant({ monsterId: 'wolf', level: 40, id: 'e0' }, content), maxHp: 1e8, hp: 1e8, dodgeRating: 0 };
    assert.ok(wolf.willRating > 0);
    const runs = fights([caster('archer', { skills: ['pinning-shot'] })], [wolf], 'wola-wilk');
    const hits = count(runs, hitsOf('pinning-shot'));
    assert.ok(hits > 20);
    assert.equal(count(runs, (event) => event.kind === 'stun' && event.skill === 'pinning-shot'), hits);
  });
});
