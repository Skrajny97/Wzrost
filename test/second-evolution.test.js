// The second evolution ("Druga ewolucja klas"): at class level 100 each of
// the 15 evolutions grows into one further form. The class waits there
// until the form is taken, the form's skills take every Skill Point back
// and grow to level 95, the stats grow over three spans, the names have a
// woman's form, the Pustelnik changes it with the first evolution, the art
// stands in with the first evolution's until it has its own, and every new
// skill and trait works in fights. The third forms that grow out of them at
// 200 have their own tests (third-evolution.test.js).

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import {
  applyHunt,
  autoDistribute,
  classNameOf,
  computeStats,
  createRng,
  duelist,
  evolutionArt,
  evolutionBlock,
  evolutionChanges,
  evolutionChoices,
  evolutionName,
  evolutionPanel,
  evolutionView,
  evolveBlock,
  evolvedSkills,
  gearKey,
  monsterCombatant,
  nextFormOf,
  perClassLevelOf,
  playerCombatant,
  raiseBlock,
  regearItem,
  simulateFight,
  simulateHunt,
  skillParams,
  skillPoints,
  skillsView,
} from '../src/engine/index.js';
import { evolvedSkills as simulatedSkills } from '../tools/evolution-sim.mjs';
import { measure } from '../tools/pvp-arena-sim.mjs';
import { areaForLevel, typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';
import { progressionBefore } from './helpers/curve-before.js';

const FORMS = [
  'berserker', 'arena-champion', 'bastion', 'marksman', 'thunder-lord', 'master-hunter', 'archmage', 'winter-lord',
  'druid', 'miracle-worker', 'grand-inquisitor', 'high-priest', 'kingslayer', 'necromancer', 'phantom',
];
const firsts = content.evolutions.filter((evolution) => !evolution.from);
const seconds = content.evolutions.filter((evolution) => evolution.stage === 2);

// A Barbarzyńca at a class level, its skills at their top by default.
const barbarian = (classLevel, skills = { 'crushing-blow': 45, 'blood-frenzy': 45 }, extra = {}) => ({
  classId: 'warrior',
  level: 80,
  xp: 0,
  classLevel,
  classXp: 0,
  points: {},
  appearance: 'male',
  evolution: 'barbarian',
  skills,
  ...extra,
});

describe('the second evolution in the engine', () => {
  test('each first evolution grows into exactly one second form of its class, with its names and description', () => {
    assert.equal(firsts.length, 15);
    assert.deepEqual(firsts.map((evolution) => nextFormOf(evolution, content).id), FORMS);
    for (const form of seconds) {
      const first = content.evolutionsById[form.from];
      assert.equal(form.classId, first.classId, form.id);
      assert.equal(form.stage, 2, form.id);
      assert.ok(form.description, form.id);
      // Its first skill grows one of the first evolution's.
      assert.ok(first.skills.includes(content.skillsById[form.skills[0]].from), form.id);
      for (const id of form.skills) {
        assert.equal(content.skillsById[id].maxLevel, 95, id);
        assert.equal(content.skillsById[id].classLevel, 100, id);
      }
    }
    // Second forms are taken, not chosen: never among the choices at 50.
    assert.deepEqual(evolutionChoices({ classId: 'warrior', skills: {} }, content, { all: true }).map((evolution) => evolution.id), ['barbarian', 'gladiator', 'guardian']);
    // The approved names, a man's and a woman's.
    assert.deepEqual(seconds.map((form) => form.name), [
      'Berserker', 'Czempion Areny', 'Bastion', 'Strzelec Wyborowy', 'Władca Piorunów', 'Mistrz Łowów', 'Arcymag Żywiołów', 'Pan Zimy',
      'Druid', 'Cudotwórca', 'Wielki Inkwizytor', 'Arcykapłan', 'Królobójca', 'Nekromanta', 'Widmo',
    ]);
    assert.deepEqual(seconds.map((form) => evolutionName(form, 'female')), [
      'Berserkerka', 'Czempionka Areny', 'Bastion', 'Strzelczyni Wyborowa', 'Władczyni Piorunów', 'Mistrzyni Łowów', 'Arcymagini Żywiołów', 'Pani Zimy',
      'Druidka', 'Cudotwórczyni', 'Wielka Inkwizytorka', 'Arcykapłanka', 'Królobójczyni', 'Nekromantka', 'Widmo',
    ]);
    assert.equal(content.evolutionsById.necromancer.description, 'Trucizna to był tylko początek. Nekromanta nabywa cech nekrotycznych.');
  });

  test('the class waits at 100 while a Skill Point is left, then until the second form is taken; after it at 200 for points, then for its third form', () => {
    assert.deepEqual(evolutionBlock(barbarian(99, { 'crushing-blow': 45, 'blood-frenzy': 40 }), content), { code: 'skill_points', level: 100 });
    assert.deepEqual(evolutionBlock(barbarian(100, { 'crushing-blow': 45, 'blood-frenzy': 44 }), content), { code: 'skill_points', level: 100 });
    assert.deepEqual(evolutionBlock(barbarian(100), content), { code: 'evolve', level: 100 });
    // A class already past 100 (it grew on before the second forms) waits
    // for nothing and takes its form at once.
    assert.equal(evolutionBlock(barbarian(120), content), null);
    assert.equal(evolveBlock(barbarian(120), 'berserker', content), null);
    // The exploration holds the class at 100, and its XP adds up.
    const hunt = { xp: 1e9, result: 'success', timePoints: 0 };
    const held = applyHunt(barbarian(100), hunt, content);
    assert.equal(held.classLevel, 100);
    assert.ok(held.classXp > 0);
    assert.ok(held.messages.some((line) => line.includes('u progu ewolucji') && line.includes('w zakładce Ewolucja')));
    // With the form the class grows on, and at 200 waits only for points.
    const berserker = (classLevel, skills) => barbarian(classLevel, skills, { evolution: 'berserker' });
    assert.ok(applyHunt(berserker(100, { 'shattering-blow': 1, 'berserker-roar': 0 }), hunt, content).classLevel > 100);
    assert.deepEqual(evolutionBlock(berserker(200, { 'shattering-blow': 95, 'berserker-roar': 90 }), content), { code: 'skill_points', level: 200 });
    assert.deepEqual(evolutionBlock(berserker(200, { 'shattering-blow': 95, 'berserker-roar': 95 }), content), { code: 'evolve', level: 200 });
  });

  test('the second form asks for its first evolution, class level 100 and the points spent; the test lifts the level', () => {
    assert.equal(evolveBlock(barbarian(99), 'berserker', content).code, 'class_level');
    assert.equal(evolveBlock(barbarian(100, { 'crushing-blow': 45, 'blood-frenzy': 30 }), 'berserker', content).code, 'skill_points');
    assert.equal(evolveBlock(barbarian(100), 'arena-champion', content).code, 'unknown_evolution');
    assert.equal(evolveBlock({ ...barbarian(100), evolution: null, skills: { 'power-strike': 20, unyielding: 20 } }, 'berserker', content).code, 'unknown_evolution');
    assert.equal(evolveBlock(barbarian(100, {}, { evolution: 'berserker' }), 'berserker', content).code, 'evolved');
    assert.equal(evolveBlock(barbarian(100), 'barbarian', content).code, 'evolved');
    assert.equal(evolveBlock(barbarian(60, { 'crushing-blow': 3 }), 'berserker', content, { test: true }), null);
    assert.equal(evolveBlock(barbarian(100), 'berserker', content), null);
  });

  test('taking it: the form\'s two skills at 0 with the 90 points back, class levels 100–199 bring 100 more, up to level 95 each', () => {
    const taken = { ...barbarian(100), evolution: 'berserker', skills: evolvedSkills('berserker', content) };
    assert.deepEqual(taken.skills, { 'shattering-blow': 0, 'berserker-roar': 0 });
    assert.deepEqual(skillPoints(taken, content), { earned: 91, spent: 0, free: 91 });
    assert.equal(skillPoints({ ...taken, classLevel: 199 }, content).earned, 190);
    assert.equal(skillPoints({ ...taken, classLevel: 260 }, content).earned, 190);
    assert.equal(raiseBlock({ ...taken, classLevel: 199, skills: { 'shattering-blow': 94, 'berserker-roar': 0 } }, 'shattering-blow', content), null);
    assert.equal(raiseBlock({ ...taken, classLevel: 199, skills: { 'shattering-blow': 95, 'berserker-roar': 0 } }, 'shattering-blow', content).code, 'max_level');
    const view = skillsView(taken, content);
    assert.deepEqual(view.pools[0].options.map((skill) => [skill.name, skill.state, skill.maxLevel]), [
      ['Kruszący cios', 'main', 95],
      ['Ryk berserkera', 'second', 95],
    ]);
    assert.equal(view.points, 91);
    assert.equal(view.lastPointLevel, 199);
    assert.deepEqual(view.evolution, { level: 200, need: 'skill_points' });
    // At its first level a grown skill pierces as its root at the top
    // level. Since 1495 A (8.12.2026) each form's skills carry the form's
    // own multiplier, so its power is at least the root's at the root's top
    // level (DECISIONS.md, „Arena na prawdziwych statystykach”, point 8).
    const root = skillParams(content.skillsById['crushing-blow'], 45, content);
    const grown = skillParams(content.skillsById['shattering-blow'], 1, content);
    assert.ok(Math.abs(grown.armorIgnore - root.armorIgnore) < 1e-9);
    assert.ok(skillParams(content.skillsById['shattering-blow'], 45, content).power >= root.power);
    // The form's trait in fights.
    const { character, equipped } = typicalCharacter('warrior', 90, content);
    const unit = playerCombatant({ character: { ...character, classLevel: 110, skills: taken.skills, evolution: 'berserker' }, equipped, name: 'Berserker' }, content);
    assert.deepEqual([unit.feat.kind, unit.feat.damage, unit.feat.lifesteal], ['fury', 0.5, 0.2]);
  });

  test('the stats grow by the class to 50, the first evolution from 51 to 100 and the second form from 101, HP and mana too', () => {
    const at = (classLevel, evolution) => computeStats({ classId: 'warrior', level: 80, classLevel, points: {}, evolution }, [], content).totals;
    const base = content.classesById.warrior.baseStats.strength;
    assert.equal(at(120, 'berserker').strength, base + 2 * 49 + 3 * 50 + 4 * 20);
    assert.equal(at(120, 'barbarian').strength, base + 2 * 49 + 3 * 70);
    assert.equal(at(100, 'berserker').strength, at(100, 'barbarian').strength);
    // Of the class's own stats alone since 22.12.2026 (3335 A).
    assert.equal(at(120, 'berserker').vitality, at(120, 'barbarian').vitality);
    const druid = { classId: 'mage', level: 80, classLevel: 120, points: {}, skills: {}, evolution: 'druid' };
    const perLevel = perClassLevelOf(druid, content);
    assert.equal(Math.round(perLevel.mana * 120), 3 * 50 + 4 * 50 + 5 * 20);
    // (Every class has 5 or less a class level since 24.12.2026, this line one
    // more with each evolution, as before.)
    assert.equal(Math.round(perLevel.hp * 120), 5 * 50 + 5 * 50 + 6 * 20);
    // A form without its own HP and mana takes those before it.
    assert.deepEqual(perClassLevelOf({ ...druid, evolution: 'winter-lord' }, content), content.classesById.mage.perClassLevel);
    assert.equal(Math.round(perClassLevelOf({ ...druid, classLevel: 100 }, content).mana * 100), 3 * 50 + 4 * 50);
  });

  test('a woman goes by the form\'s woman\'s name wherever the class name shows', () => {
    const female = { ...barbarian(100), appearance: 'female', evolution: 'berserker', skills: evolvedSkills('berserker', content) };
    assert.equal(classNameOf(female, content), 'Berserkerka');
    assert.equal(classNameOf({ ...female, appearance: 'male' }, content), 'Berserker');
    assert.equal(classNameOf({ ...female, evolution: 'bastion' }, content), 'Bastion');
    // The first forms have their women's names too (#540, 21.12.2026).
    assert.equal(classNameOf({ ...female, evolution: 'barbarian' }, content), 'Barbarzynka');
    assert.equal(classNameOf({ ...female, evolution: 'barbarian', appearance: 'male' }, content), 'Barbarzyńca');
    assert.equal(skillsView(female, content).pools[0].options[0].path, 'Berserkerka');
    assert.equal(evolutionView(content.evolutionsById.necromancer, content, { appearance: 'female' }).name, 'Nekromantka');
    assert.equal(evolutionView(content.evolutionsById.necromancer, content, { appearance: 'female' }).fromName, 'Trucicielka');
  });

  test('the panel shows the one form to take at 100 once the points are spent, and when it comes', () => {
    const before = evolutionPanel(barbarian(99), content);
    assert.deepEqual([before.current.id, before.next, before.nextLevel], ['barbarian', null, 100]);
    assert.equal(evolutionPanel(barbarian(100, { 'crushing-blow': 45, 'blood-frenzy': 40 }), content).next, null);
    const ready = evolutionPanel(barbarian(100), content);
    assert.deepEqual(ready.choices, []);
    assert.equal(ready.next.id, 'berserker');
    assert.equal(ready.next.stage, 2);
    assert.equal(ready.next.skillLevel, 95);
    assert.equal(ready.next.fromName, 'Barbarzyńca');
    assert.equal(ready.next.description, 'W szale bitewnym nie czuje bólu ani strachu. Im bliżej śmierci, tym groźniejszy.');
    assert.equal(ready.next.skills[0].from, 'Druzgocący cios');
    assert.match(ready.next.skills[0].effect, /^Cios za \d+% obrażeń, który pomija 70% pancerza celu\. Cel ma 40% szans stracić 2 najbliższe ruchy\.$/);
    assert.deepEqual(ready.next.growth.map((entry) => `${entry.name} ${entry.value}`), ['Siła 4', 'Wytrzymałość 2']);
    // The third form comes at 200 (third-evolution.test.js).
    const after = evolutionPanel({ ...barbarian(100), evolution: 'berserker' }, content);
    assert.deepEqual([after.current.id, after.next, after.nextLevel], ['berserker', null, 200]);
  });

  test('the Pustelnik changes a second form for another path\'s second form', () => {
    assert.deepEqual(evolutionChanges({ classId: 'warrior', evolution: 'berserker' }, content).map((evolution) => evolution.id), ['arena-champion', 'bastion']);
    assert.deepEqual(evolutionChanges({ classId: 'warrior', evolution: 'barbarian' }, content).map((evolution) => evolution.id), ['gladiator', 'guardian']);
  });

  test('a second form stands in with its first evolution\'s art, and its skills with those they grow from, until they have their own', async () => {
    const art = evolutionArt(content);
    assert.equal(Object.keys(art.forms).filter((id) => content.evolutionsById[id].stage === 2).length, 15);
    assert.equal(art.forms.berserker, 'barbarian');
    assert.equal(art.forms.necromancer, 'poisoner');
    assert.deepEqual(art.skills['shattering-blow'], ['crushing-blow']);
    assert.deepEqual(art.skills['berserker-roar'], ['blood-frenzy']);
    // The Arcykapłan's grown skill comes from Psalm, so the new one stands
    // in with the other skill of the Kapłan, not Psalm twice.
    assert.deepEqual(art.skills.choir, ['psalm']);
    assert.deepEqual(art.skills['divine-shield'], ['great-blessing']);
    const { SPRITES, artChain, lookIds, riderFile, walkerSheet } = await import('../src/client/art.js');
    const { state } = await import('../src/client/state.js');
    // Every second form's stand-in has its art already (a third form's
    // further down its line: third-evolution.test.js).
    for (const [id, [stand]] of Object.entries(art.skills).filter(([id]) => content.evolutionsById[content.skillsById[id].evolution].stage === 2)) {
      assert.ok(SPRITES.skills.ids.includes(stand), `${id}: ${stand}`);
    }
    for (const [form, first] of Object.entries(art.forms)) {
      for (const look of ['female', 'male']) {
        for (const kind of ['portraits', 'walkers', 'riders']) assert.ok(SPRITES[kind].ids.includes(`${first}-${look}`), `${form}: ${kind} ${first}-${look}`);
      }
    }
    const before = state.content;
    state.content = { evolutionArt: art };
    try {
      // The form's own art first, so a file and its id on the list are all
      // it takes; then the first evolution's, then the class's. Every second
      // form walks and rides in its own look.
      assert.deepEqual(lookIds('warrior', 'female', 'berserker'), ['berserker-female', 'barbarian-female', 'warrior-female']);
      assert.equal(walkerSheet('warrior', 'female', undefined, 'berserker'), 'art/walkers/berserker-female.png');
      assert.equal(riderFile('cleric', 'male', undefined, 'high-priest'), 'art/riders/high-priest-male.png');
      assert.deepEqual(artChain('ent-summon'), ['ent-summon', 'elemental-summon']);
      // Every evolution's skill has its own icon (22.12.2026) and shows it;
      // one the author turns down leaves the list and goes here.
      const own = (id) => SPRITES.skills.ids.includes(id);
      assert.deepEqual(content.evolutions.flatMap((evolution) => evolution.skills).filter((id) => !own(id)), []);
      for (const id of ['bear-summon', 'ent-summon', 'ancient-herd']) assert.equal(artChain(id).find(own), id);
      // So has every skill its own sound (22.12.2026) but the Pradawne
      // stado, whose takes the author turned down, and what a trait raises sounds
      // like the Wskrzeszenie.
      const { effects } = JSON.parse(readFileSync(new URL('../data/sounds.json', import.meta.url), 'utf8'));
      const heard = (id) => effects[`skill-${id}`]?.files.every((sound) => existsSync(new URL(`../src/client/${sound}`, import.meta.url)));
      const waiting = ['ancient-herd'];
      assert.deepEqual(Object.keys(content.skillsById).filter((id) => !heard(id)).sort(), waiting.sort());
      assert.deepEqual(artChain('risen'), ['risen', 'raise-dead']);
      assert.deepEqual(artChain('power-strike'), ['power-strike']);
    } finally {
      state.content = before;
    }
  });
});

describe('the second forms in the Arena (992 A, 1271 B)', () => {
  // As the third forms at level 200 (third-evolution.test.js): at level 100
  // each second form wins 5–95% of its duels against the other paths. Since
  // 0.7.28 the bounds only catch a broken form: the model of these duels
  // cannot judge the forms' balance, which comes from the real duels
  // (test/pvp-arena.test.js; DECISIONS.md, 0.7.28).
  // Until 1271 B six of them had their own strength in the players' duels
  // for it (evolutions.json duelPower and duelHp, 992 A; the Druid's in its
  // summons' blows, duelSummonPower). Since then no form has, and the forms
  // are evened out by their skills and traits, the same everywhere
  // (DECISIONS.md, „Arena przez mechanikę (1271 B, 26.11.2026)”): the
  // Wielki Inkwizytor's verdict strikes a lone foe at any HP, the Władca
  // Piorunów's ball and the Mistrz Łowów's harpoon come weaker or rarer, the
  // Bastion throws back less and the Widmo's Burza ostrzy is stronger.
  // Since the skills redesign (#414, 0.7.90) the Nekromanta wins 3.2% of
  // them here (14.4% before), while on the live characters of the Arena
  // census he wins about half of his real duels. Till 26.12.2026 the
  // summoners of stages 1–3 had a floor of 1% here, as their summons struck
  // at 70% in the duels alone (1711 A); with one set of rules everywhere it
  // is 5% for them too, as in test/pvp-arena.test.js: the Druid wins 27%,
  // the Nekromanta 35% and the Arcykapłan, the least of all, 17%.
  test('at level 100 each second form wins 5–95% of its duels against the other paths: only a broken form fails (0.7.28)', () => {
    const result = measure({ level: 100, seeds: 1, model: 'realistic', paths: true }, content);
    const second = content.evolutions.filter((form) => content.evolutionsById[form.from] && !content.evolutionsById[form.from].from).map((form) => form.id);
    assert.deepEqual(Object.keys(result.paths).sort(), [...second].sort());
    for (const [id, share] of Object.entries(result.paths)) assert.ok(share >= 0.05 && share <= 0.95, `${id} wins ${share}`);
  });

  test('no form has a strength of its own in duels or in the Wieże: a duelist is the character of its card, as on an exploration', () => {
    for (const form of content.evolutions) {
      for (const key of ['duelPower', 'duelHp', 'duelSummonPower', 'towerSummonRoot']) assert.equal(form[key], undefined, `${form.id} ${key}`);
    }
    // The Wielki Inkwizytor struck twice as hard in duels until 1271 B, the
    // Pogromca Demonów 1.2 times, and the Bastion had 80% of the HP. From
    // 1495 A (8.12.2026) the duel's tempo grew both sides' HP alike, and
    // from #469 it made both sides' blows weaker alike; since 26.12.2026 the
    // duels have no rule of their own at all.
    const { character, equipped } = typicalCharacter('cleric', 100, content);
    const warrior = typicalCharacter('warrior', 100, content);
    for (const fighter of [
      { character: { ...character, classLevel: 120, evolution: 'grand-inquisitor' }, equipped, name: 'Inkwizytor' },
      { character: { ...character, classLevel: 200, evolution: 'demon-slayer' }, equipped, name: 'Pogromca' },
      { character: { ...warrior.character, classLevel: 120, evolution: 'bastion' }, equipped: warrior.equipped, name: 'Bastion' },
    ]) {
      assert.deepEqual(duelist(fighter, 'a0', 'ally', content), playerCombatant({ ...fighter, id: 'a0', side: 'ally' }, content), fighter.name);
    }
  });
});

describe('the second forms in fights', () => {
  // A character of a second form (level 90, class level 120) with the
  // form's skills at `skillLevel` (`only`: just these of them).
  function form(evolutionId, { skillLevel = 50, only, classLevel = 120, level = 90, hpShare, id = 'a0', position } = {}) {
    const evolution = content.evolutionsById[evolutionId];
    const { character, equipped } = typicalCharacter(evolution.classId, level, content);
    const skills = Object.fromEntries(evolution.skills.filter((skill) => !only || only.includes(skill)).map((skill) => [skill, skillLevel]));
    const unit = playerCombatant({ character: { ...character, classLevel, skills, evolution: evolutionId }, equipped, name: evolution.name, id }, content);
    return { ...unit, ...(position && { position }), ...(hpShare !== undefined && { hp: Math.round(unit.maxHp * hpShare) }) };
  }
  // A unit with a skill's or the trait's number changed, for twin fights
  // that draw the same random numbers.
  const withParam = (unit, skillId, key, value) => ({ ...unit, skills: unit.skills.map((skill) => (skill.id === skillId ? { ...skill, params: { ...skill.params, [key]: value } } : skill)) });
  const withFeat = (unit, key, value) => ({ ...unit, feat: { ...unit.feat, [key]: value } });
  const foe = (monsterId, level, id, extra = {}) => ({ ...monsterCombatant({ monsterId, level, id }, content), ...extra });
  const sturdy = (monsterId, level, id, extra = {}) => foe(monsterId, level, id, { hp: 60000, maxHp: 60000, ...extra });
  const fight = (seed, allies, enemies) => simulateFight({ allies, enemies, rng: createRng(seed), content, record: true });
  const blowsOf = (result, actor) => result.events.filter((event) => event.actor === actor && ['hit', 'crit'].includes(event.kind));
  const after = (result, find) => result.events.slice(result.events.findIndex(find) + 1);

  test('Żniwo: a foe killed by the Nekromanta\'s poison rises as a skeleton that fights on its side to the end of the fight', () => {
    // A quick foe with 1 HP: its poison kills it on its next move, before
    // the Nekromanta strikes it.
    const necromancer = form('necromancer', { only: ['curse-of-decay'] });
    const result = fight('zniwo', [necromancer], [foe('wolf', 88, 'e0', { hp: 1, speed: 50 }), sturdy('boar', 88, 'e1')]);
    const killed = result.events.findIndex((event) => event.kind === 'kill' && event.target === 'e0');
    assert.ok(killed > 0);
    assert.equal(result.events[killed - 1].kind, 'tick');
    assert.equal(result.events[killed - 1].effect, 'Zatrucie');
    const risen = result.events[killed + 1];
    assert.deepEqual([risen.kind, risen.state, risen.actor, risen.skill, risen.figure], ['summon', 'up', 'a0', 'risen', 'skeleton']);
    // Its share of the Nekromanta's HP (raiseHp: 0.32 since 2.12.2026, 0.3 before).
    assert.equal(risen.summonHp, Math.round(necromancer.maxHp * necromancer.feat.raiseHp));
    assert.equal(necromancer.feat.raiseHp, 0.32);
    assert.match(risen.text, /wstaje jako szkielet/);
    const later = result.events.slice(killed + 2);
    // It strikes the foes and takes their blows, and does not go away.
    assert.ok(later.some((event) => event.actor === 'a0' && event.skill === 'risen' && ['hit', 'crit', 'dodge'].includes(event.kind) && event.target === 'e1'));
    assert.ok(later.some((event) => event.kind === 'summon' && event.state === 'hit' && event.actor === 'e1'));
    assert.ok(!later.some((event) => event.kind === 'summon' && event.state === 'gone'));
    // A foe killed by a blow stays down.
    const struck = fight('zniwo-cios', [form('necromancer', { only: [] })], [foe('wolf', 88, 'e0', { hp: 1 }), sturdy('boar', 88, 'e1')]);
    assert.ok(struck.events.some((event) => event.kind === 'kill' && event.target === 'e0'));
    assert.ok(!struck.events.some((event) => event.kind === 'summon'));
    // The last foe to fall ends the fight, so it does not rise (the audit of
    // the duel's rules, 23.12.2026: a won duel closed with a rising).
    const last = fight('zniwo-ostatni', [necromancer], [foe('wolf', 88, 'e0', { hp: 1, speed: 50 })]);
    assert.equal(last.won, true);
    assert.equal(last.events.at(-1).kind, 'kill');
    assert.ok(!last.events.some((event) => event.kind === 'summon' && event.skill === 'risen'));
  });

  test('Wskrzeszenie: a skeleton warrior that strikes and poisons; Klątwa rozkładu poisons every foe and wears its armour away', () => {
    const raised = fight('wskrzeszenie', [form('necromancer', { only: ['raise-dead'] })], [sturdy('boar', 88, 'e0')]);
    const up = raised.events.find((event) => event.kind === 'summon' && event.state === 'up');
    assert.deepEqual([up.skill, up.figure, up.summon], ['raise-dead', 'skeleton', 'Szkielet wojownik']);
    assert.ok(raised.events.some((event) => event.skill === 'raise-dead' && event.kind === 'hit' && /Szkielet wojownik atakuje/.test(event.text)));
    assert.ok(raised.events.some((event) => event.kind === 'effect' && event.effect === 'Zatrucie' && event.target === 'e0'));
    const cursed = fight('klatwa', [form('necromancer', { only: ['curse-of-decay'] })], [sturdy('boar', 88, 'e0'), sturdy('wolf', 88, 'e1')]);
    const cast = cursed.events.find((event) => event.skill === 'curse-of-decay');
    assert.deepEqual(cast.targets, ['e0', 'e1']);
    for (const id of ['e0', 'e1']) {
      assert.ok(cursed.events.some((event) => event.kind === 'tick' && event.target === id && /Pancerz celu słabnie o \d+%/.test(event.text)), id);
    }
    // The curse is no blow.
    assert.ok(!cursed.events.some((event) => event.skill === 'curse-of-decay' && ['hit', 'crit'].includes(event.kind)));
  });

  test('Moc puszczy: the Druid\'s ent and bear have 30% more HP and strike 30% harder, and both may stand at once (one at a time before 21.11.2026)', () => {
    const druid = form('druid', { only: ['ent-summon', 'bear-summon'], skillLevel: 40 });
    const plain = withFeat(withFeat(druid, 'summonHp', 0), 'summonPower', 0);
    const strong = fight('druid', [druid], [sturdy('boar', 88, 'e0')]);
    const weak = fight('druid', [plain], [sturdy('boar', 88, 'e0')]);
    const upOf = (result) => result.events.find((event) => event.kind === 'summon' && event.state === 'up');
    assert.equal(upOf(strong).skill, 'ent-summon');
    // 935 A: out of the Druid's mana; since 24.11.2026 with 75% of the
    // Druid's maximum HP on top (`summonLife`, test/druid-summons.test.js),
    // which Moc puszczy's 30% does not grow.
    const share = skillParams(content.skillsById['ent-summon'], 40, content).hp;
    const life = druid.maxHp * druid.feat.summonLife;
    assert.equal(druid.feat.summonLife, 0.75);
    assert.equal(upOf(strong).summonHp, Math.max(1, Math.round(druid.maxMana * share * 1.3 + life)));
    assert.equal(upOf(weak).summonHp, Math.max(1, Math.round(druid.maxMana * share + life)));
    const firstBlow = (result) => result.events.find((event) => event.skill === 'ent-summon' && event.kind === 'hit');
    assert.ok(Math.abs(firstBlow(strong).damage / firstBlow(weak).damage - 1.3) < 0.03, `${firstBlow(strong).damage} / ${firstBlow(weak).damage}`);
    // Two summons at a time (the author, 21.11.2026: „Zmieniamy arcydruid
    // bedzie mial trzech, pradruid czterech”): the bear may come while the
    // ent stands, and never more than the two.
    assert.equal(druid.feat.summons, 2);
    const summons = strong.events.filter((event) => event.kind === 'summon' && ['up', 'gone', 'fell'].includes(event.state));
    assert.ok(summons.some((event) => event.state === 'up' && event.skill === 'bear-summon'));
    const standing = new Set();
    let both = false;
    for (const event of summons) {
      if (event.state === 'up') standing.add(event.skill);
      else standing.delete(event.summonSkill ?? event.skill);
      assert.ok(standing.size <= 2, 'more than two summons at once');
      if (standing.size === 2) both = true;
    }
    assert.ok(both, 'the ent and the bear never stood together');
  });

  test('Kruszący cios takes two moves; Wir stali makes every foe it hits bleed; Deszcz meteorów burns them', () => {
    const stunned = Array.from({ length: 10 }, (_, seed) => fight(`kruszacy:${seed}`, [form('berserker', { only: ['shattering-blow'], skillLevel: 95 })], [sturdy('boar', 88, 'e0')]))
      .flatMap((result) => result.events)
      .find((event) => event.kind === 'stun');
    assert.equal(stunned.label, 'ogłuszony');
    assert.match(stunned.text, /traci 2 najbliższe ruchy/);
    const bled = fight('wir-stali', [form('arena-champion', { only: ['steel-whirl'] })], [sturdy('wolf', 88, 'e0'), sturdy('wolf', 88, 'e1'), sturdy('fox', 88, 'e2')]);
    for (const id of ['e0', 'e1', 'e2']) assert.ok(bled.events.some((event) => event.kind === 'effect' && event.effect === 'Krwawienie' && event.target === id), id);
    const burned = fight('meteory', [form('archmage', { only: ['meteor-shower'], skillLevel: 95 })], [sturdy('wolf', 88, 'e0'), sturdy('wolf', 88, 'e1')]);
    for (const id of ['e0', 'e1']) assert.ok(burned.events.some((event) => event.kind === 'effect' && event.effect === 'Oparzenie' && event.target === id), id);
  });

  test('Ryk berserkera weakens the foes\' blows, Mur tarcz hardens the party\'s armour, Chór strengthens the party\'s blows', () => {
    // Twin fights draw the same numbers: the first foe's blow after the
    // stance wakes differs only by the stance.
    const firstAfter = (result, skill, pick) => after(result, (event) => event.kind === 'skill' && event.skill === skill).find(pick);
    const foeHit = (event) => event.actor === 'e0' && event.target === 'a0' && event.kind === 'hit';
    const berserker = form('berserker', { only: ['berserker-roar'] });
    const roared = fight('ryk', [berserker], [sturdy('wolf', 88, 'e0')]);
    const quiet = fight('ryk', [withParam(berserker, 'berserker-roar', 'weaken', 0)], [sturdy('wolf', 88, 'e0')]);
    const weaken = berserker.skills[0].params.weaken;
    const ratio = firstAfter(roared, 'berserker-roar', foeHit).damage / firstAfter(quiet, 'berserker-roar', foeHit).damage;
    assert.ok(Math.abs(ratio - (1 - weaken)) < 0.02, `${ratio} vs ${1 - weaken}`);
    const bastion = form('bastion', { only: ['shield-wall'] });
    const walled = fight('mur', [bastion], [sturdy('wolf', 88, 'e0')]);
    const open = fight('mur', [withParam(bastion, 'shield-wall', 'wall', 0)], [sturdy('wolf', 88, 'e0')]);
    assert.ok(firstAfter(walled, 'shield-wall', foeHit).damage < firstAfter(open, 'shield-wall', foeHit).damage);
    const priest = form('high-priest', { only: ['choir'] });
    const sung = fight('chor', [priest], [sturdy('boar', 88, 'e0')]);
    const silent = fight('chor', [withParam(priest, 'choir', 'chorus', 0)], [sturdy('boar', 88, 'e0')]);
    const ownHit = (event) => event.actor === 'a0' && ['hit', 'crit'].includes(event.kind);
    const chorus = priest.skills[0].params.chorus * (1 + priest.feat.bonus);
    const louder = firstAfter(sung, 'choir', ownHit).damage / firstAfter(silent, 'choir', ownHit).damage;
    assert.ok(Math.abs(louder - (1 + chorus)) < 0.02, `${louder} vs ${1 + chorus}`);
  });

  test('Pojedynek challenges the foe with the most HP; Namierzenie locks a foe that cannot dodge the character', () => {
    const champion = form('arena-champion', { only: ['duel'] });
    const enemies = () => [foe('wolf', 88, 'e0', { hp: 500 }), sturdy('boar', 88, 'e1')];
    const duel = fight('pojedynek', [champion], enemies());
    const cast = duel.events.find((event) => event.skill === 'duel' && event.kind === 'skill');
    assert.deepEqual(cast.targets, ['e1']);
    assert.match(cast.text, /staje do pojedynku/);
    const plain = fight('pojedynek', [withParam(withParam(champion, 'duel', 'damage', 0), 'duel', 'guard', 0)], enemies());
    const onBoar = (result) => after(result, (event) => event.skill === 'duel' && event.kind === 'skill').find((event) => event.actor === 'a0' && event.target === 'e1' && event.kind === 'hit');
    const harder = onBoar(duel).damage / onBoar(plain).damage;
    assert.ok(Math.abs(harder - (1 + champion.skills[0].params.damage)) < 0.03, String(harder));
    for (let seed = 0; seed < 5; seed++) {
      const locked = fight(`namierzenie:${seed}`, [form('marksman', { only: ['target-lock'] })], [sturdy('wolf', 88, 'e0')]);
      const rest = after(locked, (event) => event.skill === 'target-lock' && event.kind === 'skill');
      assert.ok(rest.some((event) => event.actor === 'a0' && event.target === 'e0' && ['hit', 'crit'].includes(event.kind)));
      assert.ok(!rest.some((event) => event.actor === 'a0' && event.target === 'e0' && event.kind === 'dodge'));
    }
  });

  test('Zniknięcie: no foe hits the character for a move, and its next blow is critical; Cień-sobowtór repeats its blows', () => {
    // Quick foes, so they strike while the Królobójca is gone.
    const vanished = fight('znikniecie', [form('kingslayer', { only: ['vanish'] })], [sturdy('wolf', 88, 'e0', { speed: 6 }), sturdy('wolf', 88, 'e1', { speed: 6 })]);
    const start = vanished.events.findIndex((event) => event.skill === 'vanish' && event.kind === 'skill');
    const end = vanished.events.findIndex((event, index) => index > start && event.kind === 'fade' && event.skill === 'vanish');
    assert.ok(start >= 0 && end > start);
    const meanwhile = vanished.events.slice(start, end).filter((event) => event.target === 'a0' && ['hit', 'crit', 'dodge'].includes(event.kind));
    assert.ok(meanwhile.length > 0);
    for (const event of meanwhile) assert.match(event.text, /znika w cieniu/);
    assert.equal(blowsOf({ events: vanished.events.slice(start) }, 'a0')[0].kind, 'crit');
    const doubled = fight('sobowtor', [form('phantom', { only: ['shadow-double'] })], [sturdy('boar', 88, 'e0')]);
    const own = doubled.events.findIndex((event, index) => index > doubled.events.findIndex((each) => each.skill === 'shadow-double') && event.actor === 'a0' && ['hit', 'crit'].includes(event.kind) && !event.skill);
    assert.ok(own > 0);
    const repeat = doubled.events[own + 1];
    assert.deepEqual([repeat.actor, repeat.target, repeat.skill], ['a0', 'e0', 'shadow-double']);
  });

  test('Strzał w serce goes through two foes behind its target; Kula piorunów strikes every move', () => {
    const lined = [foe('wolf', 88, 'e0', { hp: 300, position: 'front' }), sturdy('crow', 88, 'e1', { position: 'middle' }), sturdy('owl', 88, 'e2', { position: 'back' })];
    const shot = fight('serce', [form('marksman', { only: ['heart-shot'] })], lined);
    const first = shot.events.findIndex((event) => event.skill === 'heart-shot');
    assert.deepEqual(shot.events.slice(first).filter((event) => event.skill === 'heart-shot').slice(0, 3).map((event) => event.target), ['e0', 'e1', 'e2']);
    const orb = fight('kula', [form('thunder-lord', { only: ['thunder-orb'] })], [sturdy('boar', 88, 'e0')]);
    assert.ok(orb.events.filter((event) => event.skill === 'thunder-orb' && ['hit', 'crit'].includes(event.kind)).length >= 3);
    assert.match(orb.events.find((event) => event.skill === 'thunder-orb').text, /kula piorunów razi wrogów/);
  });

  test('Wilk bites as a summon and may miss; Lodowa zbroja slows those who strike it; Boska ochrona shields the whole party', () => {
    const wolfFights = Array.from({ length: 6 }, (_, seed) => fight(`wilk:${seed}`, [form('master-hunter', { only: ['wolf-call'] })], [sturdy('fox', 88, 'e0')]));
    const bites = wolfFights.flatMap((result) => result.events).filter((event) => event.skill === 'wolf-call' && event.actor === 'a0');
    assert.ok(bites.some((event) => event.kind === 'hit' && /Wilk atakuje\./.test(event.text)));
    assert.ok(bites.some((event) => event.kind === 'dodge' && /Wilk atakuje, ale/.test(event.text)));
    assert.equal(wolfFights[0].events.find((event) => event.kind === 'summon' && event.state === 'up').figure, 'wolf');
    const iced = fight('lodowa-zbroja', [form('winter-lord', { only: ['ice-armor'], hpShare: 0.55 })], [sturdy('wolf', 88, 'e0')]);
    assert.match(iced.events.find((event) => event.skill === 'ice-armor').text, /zwalnia o \d+%/);
    assert.ok(iced.events.some((event) => event.kind === 'slow' && event.targets[0] === 'e0'));
    const priest = form('high-priest', { only: ['divine-shield'], hpShare: 0.55 });
    const friend = { ...form('bastion', { only: [], id: 'a1' }), position: 'front' };
    const guarded = fight('boska-ochrona', [priest, friend], [sturdy('wolf', 88, 'e0'), sturdy('wolf', 88, 'e1')]);
    const cast = guarded.events.find((event) => event.skill === 'divine-shield');
    assert.ok(cast.shield > 0);
    assert.deepEqual(cast.guarded.map((one) => one.id), ['a1']);
    assert.equal(cast.guarded[0].shield, Math.round(friend.maxHp * skillParams(content.skillsById['divine-shield'], 50, content).guard * 1.4));
  });

  test('in a fight that drags on a new shield fades like the heals, and a skill that would only shield or heal is not used once nothing comes of it (1498 A, #414; in every fight since 26.12.2026)', () => {
    // The fade of the fights (balance.combat.healFade) moved back so that it
    // is halfway (from -25) or over (from -100) at the first move; none
    // (null) for the whole shield and heals.
    const fading = (healFade) => ({ ...content, balance: { ...content.balance, combat: { ...content.balance.combat, healFade } } });
    const none = fading(null);
    const halfway = fading({ from: -25, perMove: 0.02 });
    const over = fading({ from: -100, perMove: 0.02 });
    const priest = form('high-priest', { only: ['divine-shield'], hpShare: 0.55 });
    const cast = (game) => simulateFight({ allies: [priest], enemies: [sturdy('wolf', 88, 'e0')], rng: createRng('boska-ochrona-fade'), content: game, record: true }).events.find((event) => event.skill === 'divine-shield');
    const whole = cast(none).shield;
    assert.equal(whole, Math.round(priest.maxHp * skillParams(content.skillsById['divine-shield'], 50, content).guard * 1.4));
    const half = cast(halfway).shield;
    assert.ok(half > 0.4 * whole && half < 0.55 * whole, `${half} of ${whole}`);
    assert.equal(cast(over), undefined);
    // Odnowa, the Uzdrowiciel's heal, waits as well.
    const healer = form('healer', { only: ['renewal'], hpShare: 0.3 });
    const heals = (game) => simulateFight({ allies: [healer], enemies: [sturdy('wolf', 88, 'e0')], rng: createRng('odnowa-fade'), content: game, record: true, maxActions: 30 }).events.filter((event) => event.skill === 'renewal');
    assert.ok(heals(none).length > 0);
    assert.ok(heals(halfway).length > 0);
    assert.equal(heals(over).length, 0);
  });

  test('Harmonia żywiołów strengthens the spells after an element was used', () => {
    const archmage = form('archmage', { only: ['elemental-harmony', 'meteor-shower'] });
    const tuned = fight('harmonia', [archmage], [sturdy('boar', 88, 'e0')]);
    const flat = fight('harmonia', [withParam(archmage, 'elemental-harmony', 'bonus', 0)], [sturdy('boar', 88, 'e0')]);
    assert.match(tuned.events.find((event) => event.skill === 'elemental-harmony').text, /każdy żywioł użyty w zaklęciach wzmacnia następne/);
    const own = (result) => blowsOf(result, 'a0');
    assert.equal(own(tuned)[0].damage, own(flat)[0].damage);
    assert.ok(own(tuned).some((event, index) => event.damage > own(flat)[index].damage));
  });

  test('the traits: Szał heals when low, Owacja heals on a kill, Twierdza blocks blows, Sokole oko makes two sure criticals', () => {
    const low = fight('szal', [form('berserker', { only: [], hpShare: 0.2 })], [sturdy('boar', 70, 'e0')]);
    assert.ok(low.events.some((event) => event.kind === 'drain' && event.actor === 'a0' && /leczy się z zadanej rany/.test(event.text)));
    const cheered = fight('owacja', [form('arena-champion', { only: [], hpShare: 0.5 })], [foe('wolf', 80, 'e0', { hp: 1 }), sturdy('boar', 88, 'e1')]);
    const kill = cheered.events.findIndex((event) => event.kind === 'kill' && event.target === 'e0');
    assert.match(cheered.events[kill + 1].text, /Tłum wiwatuje/);
    let blocked = 0;
    let blows = 0;
    for (let seed = 0; seed < 8; seed++) {
      for (const event of fight(`twierdza:${seed}`, [form('bastion', { only: [] })], [sturdy('wolf', 88, 'e0')]).events) {
        if (event.actor !== 'e0' || event.target !== 'a0' || !['hit', 'crit', 'dodge'].includes(event.kind)) continue;
        blows += 1;
        if (event.blocked) blocked += 1;
      }
    }
    // As often as its trait says (a chance of 5% since 22.12.2026).
    const share = content.evolutionsById.bastion.trait.params.block;
    assert.ok(Math.abs(blocked / blows - share) < 0.03, `${blocked} / ${blows}, ${share}`);
    for (let seed = 0; seed < 5; seed++) {
      const shots = blowsOf(fight(`sokole-oko:${seed}`, [form('marksman', { only: [] })], [sturdy('boar', 88, 'e0')]), 'a0');
      assert.deepEqual(shots.slice(0, 2).map((event) => event.kind), ['crit', 'crit']);
    }
  });

  test('the traits: Gromowe groty slow, Wieczna zima chills with frost, Święty ogień burns spirits, Łaska takes every effect off, Widmowy krok dodges more', () => {
    const sparked = fight('gromowe', [form('thunder-lord', { only: [] })], [sturdy('boar', 88, 'e0')]);
    const spark = sparked.events.findIndex((event) => /Iskra z grotu/.test(event.text ?? ''));
    assert.ok(spark >= 0);
    assert.deepEqual([sparked.events[spark + 1].kind, sparked.events[spark + 1].targets], ['slow', ['e0']]);
    const frozen = fight('wieczna-zima', [form('winter-lord', { only: ['ice-star'] })], [sturdy('boar', 88, 'e0')]);
    const star = frozen.events.findIndex((event) => event.skill === 'ice-star');
    assert.ok(frozen.events.slice(star).some((event) => event.kind === 'effect' && event.effect === 'Wychłodzenie' && event.target === 'e0'));
    const burns = (monsterId) => fight(`swiety-ogien:${monsterId}`, [form('grand-inquisitor', { only: [] })], [sturdy(monsterId, 88, 'e0')]).events.some((event) => event.kind === 'effect' && event.effect === 'Oparzenie');
    assert.equal(burns('wraith'), true);
    assert.equal(burns('boar'), false);
    // Poisoned by a spider and burned by a wisp, the Cudotwórca's heal takes
    // both off at once (it heals every few moves since 23.12.2026, so it may
    // take off one alone too).
    const taken = Array.from({ length: 24 }, (_, seed) => fight(`laska:${seed}`, [form('miracle-worker', { only: ['great-renewal'], hpShare: 0.75 })], [sturdy('spider', 88, 'e0'), sturdy('wisp', 88, 'e1')])).flatMap((result) => {
      const heals = result.events.filter((event) => event.skill === 'great-renewal').map((event) => event.t);
      return heals.map((t) => result.events.filter((event) => event.kind === 'cleanse' && event.t === t).map((event) => event.cleared).sort());
    });
    assert.ok(taken.some((names) => names.includes('Oparzenie') && names.includes('Zatrucie')), 'a heal that took two effects off');
    // Widmowy krok raises the dodge above the cap (here by 30 points, to see it).
    const missed = (feat) => {
      let dodges = 0;
      let blows = 0;
      for (let seed = 0; seed < 10; seed++) {
        for (const event of fight(`widmowy:${seed}`, [withFeat(form('phantom', { only: [] }), 'dodge', feat)], [sturdy('wolf', 88, 'e0')]).events) {
          if (event.actor !== 'e0' || event.target !== 'a0' || !['hit', 'crit', 'dodge'].includes(event.kind)) continue;
          blows += 1;
          if (event.kind === 'dodge') dodges += 1;
        }
      }
      return dodges / blows;
    };
    assert.ok(missed(0.3) - missed(0) > 0.15);
  });

  test('a second form is clearly stronger than its first evolution at the same class level (the Arcymag about even), and the forms are nearly as even as the first evolutions (0.7.28)', () => {
    // A hunt's XP comes from a set number of fights, so strength shows as
    // safety where it is harder: four-hour explorations 30 levels above (8
    // until the statistics of 22.12.2026, with which nobody faints there) a
    // typical character of level 90 (class level 109), the skills spent as
    // they come (tools/evolution-sim.mjs). The form faints less often and
    // ends them with no less HP, or (where neither faints much) with clearly
    // more HP; a healer ends them near full HP either way.
    // The forms were set against the monsters of then (+25% from 50 to 100,
    // nothing past it) and before the harder explorations of 0.1.59
    // (balance.challenge): against the steeper late game (balance.monsters) a
    // typical character, without companions or upgrades, faints on every
    // such exploration with either form, so the comparison keeps them.
    const level = 90;
    const RUNS = 200;
    const tunedCurve = { ...content, balance: { ...content.balance, progression: progressionBefore(content.balance.progression) } };
    const area = areaForLevel(level + 30, content);
    const { lateGame, endGame } = content.balance.monsters;
    // Nor the class-level curve of 19.11.2026 (1207 A): from class level 100
    // the creatures grow by the fighter's class level; nor the newest
    // place's strength of the same day (balance.monsters.newestPlace); nor
    // the weaker creatures of 24.11.2026 (balance.monsters.weaker), with
    // which neither form faints there.
    const monsters = { ...content.balance.monsters, lateGame: { ...lateGame, damage: 0.25, hp: 0.25 }, endGame: { ...endGame, damage: 0, hp: 0 }, classLevelCurve: [], newestPlace: null, weaker: null };
    const challenge = { ...content.balance.challenge, fromLevel: Infinity };
    // And all the mana back after each fight, as the forms were set (before
    // 1220 B, balance.hunt.manaRecoveryAfterFight).
    const rested = { ...content.balance.hunt, manaRecoveryAfterFight: 1 };
    const placed = (by) => {
      const then = { ...content, balance: { ...content.balance, monsters: { ...monsters, lateGame: { ...lateGame, damage: by, hp: by } }, challenge, hunt: rested } };
      return { ...then, areasById: { ...content.areasById, [area.id]: area } };
    };
    // Since the statistics of 22.12.2026 nobody faints among those creatures,
    // and the pairs that end near full HP either way tell nothing. So each
    // pair is compared among creatures twice as strong, where one of the two
    // or both faint.
    const [gentle, harsh] = [placed(0.25), placed(1)];
    const explore = (evolution, local, runs = RUNS) => {
      // The class level and gear of a character of level 90 as the forms
      // were set (since 0.4.46 class levels from 100 take longer: class
      // level 108 instead of 109).
      const base = typicalCharacter(evolution.classId, level, tunedCurve);
      const character = { ...base.character, evolution: evolution.id, skills: simulatedSkills(evolution, base.character.classLevel, content) };
      character.points = autoDistribute(character, content);
      // A form with another class's gear wears it as the game makes it
      // (regearItem, 988: the Nekromanta's kostur in place of its sztylet).
      const key = gearKey(evolution.classId, evolution.id, content);
      const equipped = base.equipped.map((item) => regearItem(item, key, content) ?? item);
      const maxHp = playerCombatant({ character, equipped, name: 'Próba', area }, local).maxHp;
      let faints = 0;
      let endHp = 0;
      // 200 explorations (100 until 1588 B), so a small change elsewhere
      // (986 B, 15.11.2026: the evolution's stat in its skills) does not
      // tip a close pair by chance: with 40 the Wielki Inkwizytor drew 5
      // faints against 3, with 200 it has 43 against the Inkwizytor's 56.
      // After Zręczność's armour pierce and the forms' new numbers (1588 B,
      // 9.12.2026) the Druid drew 2 faints of 100 against the Arkanista's
      // none and kept 0.022 more (`kept` below); of 200 it faints 3 times
      // and keeps 0.036 more, of 400 5 times and 0.035 more.
      for (let i = 0; i < runs; i++) {
        const hunt = simulateHunt({ character, equipped, hp: maxHp, name: 'Próba', areaId: area.id, minutes: 240, seed: `druga:${evolution.id}:${i}` }, local);
        if (hunt.result === 'fainted') faints += 1;
        endHp += hunt.hpEnd / hunt.maxHp / runs;
      }
      return { faints, endHp, runs };
    };
    // Since 1495 A (8.12.2026) every form's skills carry a multiplier set
    // for the Arena and the Towers (DECISIONS.md, „Arena na prawdziwych
    // statystykach”), and two pairs here trade a faint for a little HP: the
    // Berserker never faints and ends with 0.84 of its HP, the Barbarzyńca
    // faints 5 times in 100 and ends with 0.86; the Druid faints once and
    // ends with 0.90, the Arkanista never and with 0.82. So a form is also
    // clearly stronger when it keeps clearly more, a faint counted as all
    // of its HP lost (`kept`). Since Wola gives Odporność na magię (1587 A,
    // 9.12.2026) the Barbarzyńca faints 4 times in 100 and ends with 0.869,
    // the Berserker never and with 0.847: 0.018 apart by `kept`, every other
    // pair at least 0.08. So a form that faints less is also safer when it
    // ends with at most 0.03 less HP. Of the 200 explorations of 1588 B the
    // Barbarzyńca faints 13 times and ends with 0.847, the Berserker never
    // and with 0.844 (0.062 apart by `kept`); the closest pair is the
    // Arkanista's and the Druid's, 0.036 apart.
    // Since the armour's parts give about as much Odporność na magię as
    // Pancerz and the spells pierce 70% of it (1686 A, 0.7.23), the 200
    // explorations come out otherwise: the Berserker never faints and ends
    // with 0.862 against the Barbarzyńca's 8 faints and 0.897, the Arcymag
    // and the Elementalista faint 17 times each and end with 0.742, and the
    // Druid faints 4 times and ends with 0.902 against the Arkanista's none
    // and 0.880. On 1000 explorations, whose noise is about half of the
    // 200's (√5), the Berserker faints 3 times against 54 and keeps 0.034
    // more, the Arcymag faints 73 times against 85 and ends with 0.006 more,
    // and the Druid faints 14 times against none and keeps 0.021 more (0.032
    // before 1686 A, 0.030 with the armour's Odporność alone): its Ent and
    // Niedźwiedź strike physically, so the pierce lifts the Arkanista's
    // Żywiołak and spells but not them. Every other pair stays as clearly
    // apart. So a pair not clearly apart on 200 explorations is measured
    // again on 1000, by margins halved with the noise. Since the spells
    // strike half as hard again instead of their pierce and the creatures'
    // Odporność na magię grew as much (1689 A, 0.7.26) the Berserker's and
    // the Barbarzyńca's numbers stay, the Arcymag and the Elementalista
    // faint 17 times each and end with 0.742 and 0.737 (on 1000 the Arcymag
    // faints 86 times against 99 and keeps 0.032 more), and the Druid
    // faints 3 times and ends with 0.905 against the Arkanista's none and
    // 0.859: 0.031 more by `kept`, clearly apart on 200 explorations.
    const kept = ({ faints, endHp, runs }) => endHp - faints / runs;
    const clearly = (/** @type {{ faints: number, endHp: number, runs: number }[]} */ [first, second]) => {
      const margin = 0.03;
      const safer = second.faints < first.faints && second.endHp >= first.endHp - margin;
      const healthier = second.faints <= first.faints && second.endHp >= first.endHp + margin;
      return safer || healthier || kept(second) >= kept(first) + margin;
    };
    const pairsIn = (local) => firsts.map((first) => [explore(first, local), explore(nextFormOf(first, content), local)]);
    const told = ([first, second], index) => `${seconds[index].id}: ${second.faints} faints of ${second.runs} and HP ${second.endHp.toFixed(3)} vs ${first.faints} and ${first.endHp.toFixed(3)}`;
    pairsIn(harsh).forEach((pair, index) => {
      if (seconds[index].id !== 'archmage') assert.ok(clearly(pair), told(pair, index));
    });
    const pairs = pairsIn(gentle);
    // The Arcymag was about even with the Elementalista before 22.12.2026
    // too (98 faints of 1000 against 99). Now it is as good here, and among
    // the harsher creatures worse (140 faints of 200 against 50): it wins
    // its fights sooner, but the Elementalista's Promień Żywiołów slows the
    // foe down. On characters made like the players' own it bears creatures
    // 5% weaker right after evolving and 6% stronger later (DECISIONS.md,
    // „Balans wszystkich form”).
    const archmage = seconds.findIndex((form) => form.id === 'archmage');
    assert.ok(kept(pairs[archmage][1]) >= kept(pairs[archmage][0]) - 0.05, told(pairs[archmage], archmage));
    // The second forms as even as the first evolutions, within 0.02: since
    // 988 (15.11.2026) the Inkwizytor, the firsts' best, has no Siła in its
    // skills (986 B) and ends with 0.78 of its HP instead of 0.81, so the
    // firsts came closer while the seconds stayed as even. Measured by
    // `kept` since 1495 A: by the HP alone the healers' 1.00 and the
    // Arcymag's 0.72 (11 faints) stand 0.28 apart, the firsts 0.24. Since
    // 1686 A the firsts' weakest gain the most (the Skrytobójca keeps 0.644
    // instead of 0.630), and the close pairs count by their 1000
    // explorations: the seconds stand 0.323 apart (the Arcymag keeps 0.677),
    // the firsts 0.318. Since 1689 A (0.7.26) the seconds stand 0.339 apart
    // (the Arcymag keeps 0.661), the firsts 0.342 (the Elementalista 0.629).
    // Since 0.7.28 the Arcymag's Deszcz meteorów is back at its numbers of
    // 0.7.25: its ×1.1 of 0.7.26 was set only to fit the model's bounds, and
    // the balance of the forms comes from the real fights (the author,
    // 12.12.2026; DECISIONS.md, 0.7.28). On its 1000 explorations the
    // Arcymag faints 98 times and keeps 0.620, the Elementalista 99 times
    // and 0.629, so the seconds stand 0.380 apart and the firsts 0.343:
    // within 0.05, which still catches a broken form.
    const spread = (list) => Math.max(...list) - Math.min(...list);
    assert.ok(spread(pairs.map(([, second]) => kept(second))) <= spread(pairs.map(([first]) => kept(first))) + 0.05);
  });
});

describe('the second evolution through the API', () => {
  const { call, db, signUp } = useServer();
  let cookie;

  const create = async (appearance = 'male') => {
    ({ cookie } = await signUp('drugaforma'));
    await call('POST', '/api/character', { cookie, body: { name: 'Drugaforma', classId: 'warrior', appearance } });
  };
  const set = async (sql) => (await db()).prepare(`UPDATE characters SET ${sql}`).run();
  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const ready = `level = 80, class_level = 100, evolution = 'barbarian', skills = '{"crushing-blow":45,"blood-frenzy":45}'`;

  beforeEach(() => create());

  test('at class level 100 with the points spent the character sees its one form, takes it with its skills at 0 and keeps its stat points', async () => {
    await set(`level = 80, class_level = 99, evolution = 'barbarian', skills = '{"crushing-blow":45,"blood-frenzy":44}', points = '{"strength":3}'`);
    let view = await character();
    assert.deepEqual([view.evolution.current.id, view.evolution.next, view.evolution.nextLevel], ['barbarian', null, 100]);
    assert.equal((await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'berserker' } })).data.error.code, 'class_level');
    await set('class_level = 100');
    assert.equal((await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'berserker' } })).data.error.code, 'skill_points');
    assert.equal((await character()).skills.evolution.need, 'skill_points');
    await set(`skills = '{"crushing-blow":45,"blood-frenzy":45}'`);
    view = await character();
    assert.equal(view.evolution.next.id, 'berserker');
    assert.equal(view.evolution.next.name, 'Berserker');
    assert.deepEqual(view.skills.evolution, { level: 100, need: 'evolve' });
    assert.equal((await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'arena-champion' } })).status, 400);
    const taken = await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'berserker' } });
    assert.equal(taken.status, 200, JSON.stringify(taken.data));
    assert.equal(taken.data.evolution.name, 'Berserker');
    const after = taken.data.character;
    assert.equal(after.className, 'Berserker');
    assert.equal(after.baseClassName, 'Wojownik');
    assert.equal(after.evolution.current.trait.name, 'Szał');
    assert.equal(after.evolution.next, null);
    assert.equal(after.skills.points, 91);
    assert.deepEqual(after.skills.pools[0].options.map((skill) => [skill.id, skill.level, skill.maxLevel]), [
      ['shattering-blow', 0, 95],
      ['berserker-roar', 0, 95],
    ]);
    // No free reset of the stat points after the second form.
    assert.equal(after.evolutionReset, null);
    assert.deepEqual(JSON.parse((await (await db()).prepare('SELECT points FROM characters').first()).points), { strength: 3 });
    assert.equal((await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'berserker' } })).data.error.code, 'evolved');
    const raised = await call('POST', '/api/skills/raise', { cookie, body: { skillId: 'shattering-blow', count: 50 } });
    assert.equal(raised.status, 200, JSON.stringify(raised.data));
    assert.equal(raised.data.character.skills.points, 41);
  });

  test('a woman takes the form under its woman\'s name, in the ranking too', async () => {
    await (await db()).prepare('DELETE FROM characters').run();
    await call('POST', '/api/character', { cookie, body: { name: 'Drugaformka', classId: 'warrior', appearance: 'female' } });
    await set(ready);
    assert.equal((await character()).evolution.next.name, 'Berserkerka');
    const taken = await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'berserker' } });
    assert.equal(taken.data.character.className, 'Berserkerka');
    assert.equal(taken.data.character.skills.pools[0].options[0].path, 'Berserkerka');
    const ranking = await call('GET', '/api/ranking', { cookie });
    assert.equal(ranking.status, 200, JSON.stringify(ranking.data));
    assert.equal(ranking.data.rows.find((row) => row.own).className, 'Berserkerka');
  });

  test('on the test version the second form can be tried at any level and undone back to the first evolution', async () => {
    await set(`level = 60, class_level = 60, evolution = 'barbarian', skills = '{"crushing-blow":11,"blood-frenzy":0}'`);
    const tried = await call('GET', '/api/evolution/test', { cookie });
    assert.deepEqual(tried.data.evolutions.map((evolution) => evolution.id), ['berserker']);
    const taken = await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'berserker', test: true } });
    assert.equal(taken.status, 200, JSON.stringify(taken.data));
    assert.equal(taken.data.character.className, 'Berserker');
    assert.equal(taken.data.character.evolutionUndo, true);
    // The test goes on to its third form (third-evolution.test.js).
    assert.deepEqual((await call('GET', '/api/evolution/test', { cookie })).data.evolutions.map((evolution) => evolution.id), ['horde-slayer']);
    const undone = await call('POST', '/api/evolution/undo', { cookie });
    assert.equal(undone.status, 200, JSON.stringify(undone.data));
    assert.equal(undone.data.character.className, 'Barbarzyńca');
    const row = await (await db()).prepare('SELECT evolution, skills, evolution_undo FROM characters').first();
    assert.deepEqual([row.evolution, JSON.parse(row.skills), row.evolution_undo], ['barbarian', { 'crushing-blow': 11, 'blood-frenzy': 0 }, null]);
    // A first evolution tried, then its second form: undone back to the class.
    await set(`evolution = NULL, skills = '{"power-strike":6}'`);
    await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'barbarian', test: true } });
    await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'berserker', test: true } });
    const back = await call('POST', '/api/evolution/undo', { cookie });
    assert.equal(back.data.character.className, 'Wojownik');
    assert.deepEqual(JSON.parse((await (await db()).prepare('SELECT skills FROM characters').first()).skills), { 'power-strike': 6 });
  });

  test('on the test version a first evolution gets class level 100 at once, and keeps its evolution', async () => {
    await set(`level = 60, class_level = 60, class_xp = 9, evolution = 'barbarian', skills = '{"crushing-blow":11,"blood-frenzy":0}'`);
    const raised = await call('POST', '/api/evolution/test-level?level=100', { cookie });
    assert.equal(raised.status, 200, JSON.stringify(raised.data));
    assert.equal(raised.data.character.classLevel, 100);
    assert.equal(raised.data.character.className, 'Barbarzyńca');
    const row = await (await db()).prepare('SELECT class_xp, evolution FROM characters').first();
    assert.deepEqual([row.class_xp, row.evolution], [0, 'barbarian']);
    await set(`evolution = 'berserker', skills = '{}'`);
    assert.equal((await call('POST', '/api/evolution/test-level?level=100', { cookie })).data.error.code, 'not_first');
    // The first evolution's level does not take an evolution taken for good away.
    assert.equal((await call('POST', '/api/evolution/test-level', { cookie })).data.error.code, 'evolved');
  });
});
