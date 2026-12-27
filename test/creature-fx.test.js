// The creatures' blows in the fight's playback (creature-fx.js; the author,
// 7.12.2026: „zwiększenie ilości rodzajów animacji ataków stworów, bo są
// powtarzalne”): every creature strikes in a kind of blow the client draws,
// the data's list of kinds is the client's, a tone a creature is given is
// one the arena lights its target in, and the kinds are many and shared.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { combatantView, monsterCombatant } from '../src/engine/combatant.js';
import { CREATURE_BLOWS, creatureKind, creatureTone, summonKind, summonSound, TONES } from '../src/client/creature-fx.js';
import { SKILL_LOOKS } from '../src/client/skill-fx.js';
import { content } from './helpers/content.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const monsters = read('../data/monsters.json');
const bosses = read('../data/world-bosses.json').bosses;
// The foes of the events' fights (events.json), in the creatures' shape.
const foes = read('../data/events.json').foes;
const attack = read('../data/schemas/monsters.schema.json').items.properties.attack.properties;
// The arena's own palettes (arena-fx.js KINDS: physical, the elements…).
const ARENA = readFileSync(new URL('../src/client/arena-fx.js', import.meta.url), 'utf8');
const KINDS = [...ARENA.slice(ARENA.indexOf('const KINDS = {'), ARENA.indexOf('};', ARENA.indexOf('const KINDS = {'))).matchAll(/^ {2}([a-z]+): \{/gm)].map((match) => match[1]);

test('the data names the kinds of blows the client draws, and only those', () => {
  assert.deepEqual([...attack.fx.enum].sort(), Object.keys(CREATURE_BLOWS).sort());
  assert.ok(Object.keys(CREATURE_BLOWS).length >= 35, 'at least 35 kinds');
});

test('every creature, every shape of Weles, every world boss and every foe of an event strikes in a kind of its own', () => {
  const kinds = new Set(Object.keys(CREATURE_BLOWS));
  for (const monster of monsters) {
    assert.ok(kinds.has(monster.attack.fx), `${monster.id}: ${monster.attack.fx}`);
    for (const shape of monster.shapes ?? []) if (shape.attack) assert.ok(kinds.has(shape.attack.fx), `${monster.id} ${shape.name}: ${shape.attack.fx}`);
  }
  for (const boss of bosses) assert.ok(kinds.has(boss.attack.fx), `${boss.id}: ${boss.attack.fx}`);
  // The rest of them (the author, 8.12.2026: „Zrób też całą resztę stworów i ich animacje”).
  for (const foe of foes) assert.ok(kinds.has(foe.attack.fx), `${foe.id}: ${foe.attack.fx}`);
});

test('the kinds are shared: none of a single creature but a unique one, no kind of most of them', () => {
  const counts = new Map(Object.keys(CREATURE_BLOWS).map((kind) => [kind, 0]));
  for (const monster of monsters) counts.set(monster.attack.fx, counts.get(monster.attack.fx) + 1);
  for (const [kind, count] of counts) assert.ok(count >= 2, `${kind}: ${count}`);
  assert.ok(Math.max(...counts.values()) <= monsters.length / 10, 'no kind of more than a tenth of the creatures');
});

test('a tone a creature is given is one the arena lights its target in', () => {
  const palettes = new Set([...KINDS, ...Object.keys(TONES)]);
  assert.ok(KINDS.includes('physical') && KINDS.includes('fire'), KINDS.join());
  for (const tone of attack.fxTone.enum) assert.ok(palettes.has(tone), tone);
  for (const { tone } of Object.values(CREATURE_BLOWS)) assert.ok(palettes.has(tone), tone);
});

test('the playback reads a creature’s kind and tone from its unit, a summon and a character keep their own', () => {
  const wolf = combatantView(monsterCombatant({ monsterId: 'wolf', level: 5, id: 'e0' }, content), 5, content);
  assert.equal(wolf.fx, 'fangs');
  assert.equal(creatureKind(wolf), 'fangs');
  assert.equal(creatureKind(wolf, 'claws'), 'claws', 'Weles in another shape');
  assert.equal(creatureKind({ ...wolf, summon: true }), null);
  assert.equal(creatureKind({ classId: 'warrior', sound: 'blade' }), null);
  // An older report, without the kinds: by the blow's sound or element.
  assert.equal(creatureKind({ monsterId: 'x', sound: 'peck' }), 'peck');
  assert.equal(creatureKind({ monsterId: 'x', strike: 'magic', element: 'fire' }), 'fireball');
  const palettes = { ...TONES, ...Object.fromEntries(KINDS.map((kind) => [kind, {}])) };
  const tinted = monsters.find((monster) => monster.attack.fxTone);
  const view = combatantView(monsterCombatant({ monsterId: tinted.id, level: 5, id: 'e0' }, content), 5, content);
  assert.equal(creatureTone(view, view.fx, palettes), tinted.attack.fxTone);
  assert.equal(creatureTone({ element: 'frost' }, 'fangs', palettes), 'frost');
  assert.equal(creatureTone({}, 'fangs', palettes), CREATURE_BLOWS.fangs.tone);
});

// #384, the author (16.12.2026): „przywołańce Druida, a także wiele innych
// powinny mieć inne, dostosowane animacje, na przykład Niedźwiedź
// ugryzienie”.
test('a summon whose skill draws no blow of its own strikes as its creature, its kinds in turn, and sounds as one', () => {
  const evolutions = read('../data/evolutions.json');
  const recorded = Object.keys(read('../data/sounds.json').sounds);
  // The summons that strike (the slime only spits).
  const striking = evolutions.skills.filter((skill) => skill.kind === 'summon' && skill.id !== 'toxic-slime');
  assert.ok(striking.length >= 20);
  for (const skill of striking) {
    const figures = skill.params.pack ? skill.params.pack.map((one) => one.summon) : [skill.params.summon];
    const look = SKILL_LOOKS[skill.id];
    const own = Boolean(look?.orb || look?.prism);
    for (const figure of figures) {
      const unit = { summon: skill.id, figure };
      const kind = summonKind(unit, { skill: skill.id, of: skill.params.physical ? 'physical' : 'fire' }, 0);
      if (own) {
        assert.equal(kind, null, `${skill.id}: its own blow`);
      } else {
        assert.ok(CREATURE_BLOWS[kind], `${skill.id}: ${figure} strikes as a creature`);
        assert.ok(recorded.includes(summonSound(unit, kind)) || ['vines', 'fireball'].includes(kind), `${skill.id}: ${figure} sounds as one`);
      }
      const sound = summonSound(unit);
      if (sound) assert.ok(recorded.includes(sound), `${figure}: a recorded hit`);
      // Each strikes with a recorded hit of its own, the elemental's rays of
      // its element aside (the code review, #370: the Legion Nawii's upiory
      // had none).
      if (figure !== 'elemental') assert.ok(summonSound(unit, kind), `${skill.id}: ${figure} has a hit`);
    }
  }
  // The bear bites, then swipes; the bison charges first, then gores; the
  // elemental casts the element its foe is weakest to.
  const bear = { summon: 'bear-summon', figure: 'bear' };
  assert.deepEqual([0, 1, 2].map((turn) => summonKind(bear, { skill: 'bear-summon' }, turn)), ['fangs', 'maul', 'fangs']);
  assert.equal(summonSound(bear, 'fangs'), 'bite');
  assert.equal(summonSound(bear, 'maul'), 'claw');
  assert.equal(summonKind({ summon: 'ancient-herd', figure: 'aurochs' }, { skill: 'ancient-herd' }, 0), 'charge');
  assert.equal(summonKind({ summon: 'ancient-herd', figure: 'aurochs' }, { skill: 'ancient-herd' }, 1), 'gore');
  const elemental = { summon: 'elemental-summon', figure: 'elemental' };
  assert.deepEqual(['fire', 'frost', 'lightning'].map((of) => summonKind(elemental, { skill: 'elemental-summon', of })), ['fireball', 'icicles', 'shock']);
  // Ice, not a stream that looks like water (the author, 27.12.2026), and
  // the target lights up in the element's tone; no creature strikes so.
  const palettes = { ...TONES, ...Object.fromEntries(KINDS.map((kind) => [kind, {}])) };
  assert.deepEqual(['fireball', 'icicles', 'shock'].map((kind) => creatureTone(elemental, kind, palettes)), ['fire', 'frost', 'lightning']);
  assert.equal(CREATURE_BLOWS.icicles, undefined);
  // Not a summon: none, and a creature's or a character's own sound.
  assert.equal(summonKind({ monsterId: 'bear', figure: 'bear' }, { skill: 'bear-summon' }), null);
  assert.equal(summonSound({ monsterId: 'wolf', sound: 'bite' }), 'bite');
});
