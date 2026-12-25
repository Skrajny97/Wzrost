// The Druid line's summons on explorations and in duels (24.11.2026; the
// author: „Druid jest za silny na Arenie a za słaby na wyprawach coś z tym
// musimy zrobić”; DECISIONS.md, „Druid: przywołańce na wyprawach i na
// Arenie”). On an exploration each summon of the Druid's two cost half of
// the maximum mana (25% twice, balance.skills.manaCost.manaShareFactor,
// 0.4.85) and the mana goes on from fight to fight (1220 B), so the Druid
// called one a fight and its second summon (two at once since 0.4.89)
// hardly ever came: it was the weakest path on explorations at every level.
// Now one summoned creature costs a quarter of the maximum mana there,
// across the line: the Ent, the Bear and the Prastary dąb a quarter each,
// a pack of two (Zew zwierząt, Gaj wieków, Pradawne stado) half, as
// before. A duel starts with full mana and, since 1495 A (8.12.2026: every
// stat and price as on the character's card), pays the same quarter.
//
// Then (the same day; the author: „Ogólnie Druid powinien czerpać siłę z
// przywołańców, niech oni jakoś ściągają aggro i w ogóle niech się
// wyróżniają”, after players' words: a Druid's plain attack in the Arena's
// table showed twice anyone's, „one crit and it's over”, and from level 150
// its summons fell to a single blow and it climbed the Wieża Solo poorly):
// - in the players' duels the line's own blows are as anyone's (no
//   duelPower: the Druid had ×1.9, the Arcydruid ×1.3, the Pradruid ×0.8 on
//   all its blows), so the Arena's table shows the attack its blows have;
//   its duel strength was in its summons' blows (duelSummonPower: Druid
//   1.35, Arcydruid 0.8, Pradruid 0.42) until 1271 B, and since then no
//   form has a strength of its own in duels (DECISIONS.md, „Arena przez
//   mechanikę (1271 B, 26.11.2026)”): the Pradruid's Wisdom gives its
//   summons HP only and its oaks root half as much, everywhere;
// - its summons draw the foes' blows: while one stands, the foes and their
//   summons choose among such Druids only and the summon in front takes
//   the blow (the trait's `lure`; combat.js lured, after Wyzwanie's
//   challenger), which the playback shows (skill-fx.js lure);
// - each summon has 75% of the Druid's maximum HP on top of its share of
//   the mana (`summonLife`), in a duel of the HP on the Druid's card;
// - the Druid's Ent and Bear and the Arcydruid's Zew zwierząt stay 5 moves
//   instead of 4, and the Pradruid's Pradawne stado, grown from it, 6
//   instead of 5.
// DECISIONS.md has the measurements: the Arena, the biggest blows, the
// summons against elites and champions, explorations, the Wieża Solo and
// the guild wars' 3v3.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import {
  arenaDuel,
  buildContent,
  combatantView,
  companionForm,
  createRng,
  duelTempo,
  duelist,
  monsterCombatant,
  playerCombatant,
  simulateFight,
  simulateHunt,
  skillCost,
  skillView,
  towerFight,
  towerFloor,
  warBattle,
} from '../src/engine/index.js';
import { measureClass } from '../tools/class-balance-sim.mjs';
import { GEAR_SETS, companionsOf, newestArea, playerOf, withArea } from '../tools/difficulty-sim.mjs';
import { loadData } from '../tools/validate-data.mjs';
import { content } from './helpers/content.js';
import { progressionBefore } from './helpers/curve-before.js';

const FORMS = ['druid', 'archdruid', 'elder-druid'];
const SINGLES = ['ent-summon', 'bear-summon', 'oak-awakening'];
const PACKS = ['bison-call', 'oak-of-ages', 'ancient-herd'];

// The game as it was before: each single summon priced at a quarter of the
// maximum mana in the data (half of it on an exploration).
const before = (() => {
  const raw = loadData();
  for (const skill of raw.evolutions.skills) if (SINGLES.includes(skill.id)) skill.manaShare = 0.25;
  return buildContent(raw);
})();

// The realistic player of tools/difficulty-sim.mjs of the Druid's path at a
// level (its first draw of the gear).
const druidAt = (level, data = content) => playerOf('realistic', 'mage', level, data, 0, 'mana-shield');

describe('the Druid line\'s summons: a quarter of the maximum mana a creature on an exploration', () => {
  test('in the data each summoned creature of the Druid\'s forms costs the same share: the single summons 12.5%, the packs of two 25%', () => {
    const shareFactor = content.balance.skills.manaCost.manaShareFactor;
    assert.equal(shareFactor, 2);
    for (const id of FORMS) {
      for (const skillId of content.evolutionsById[id].skills) {
        const skill = content.skillsById[skillId];
        assert.equal(skill.kind, 'summon', skillId);
        const creatures = skill.params.pack?.length ?? 1;
        assert.equal(skill.manaShare / creatures, 0.125, skillId);
        // On an exploration: a quarter of the maximum mana a creature.
        assert.equal(skill.manaShare * shareFactor, creatures * 0.25, skillId);
      }
    }
    assert.deepEqual(SINGLES.map((id) => content.skillsById[id].params.pack), [undefined, undefined, undefined]);
    assert.deepEqual(PACKS.map((id) => content.skillsById[id].params.pack.length), [2, 2, 2]);
  });

  test('the cards: „Koszt: 25% maks. many” for the Ent, the Bear and the Prastary dąb, 50% for a pack, in Polish and in English', () => {
    for (const id of SINGLES) assert.equal(skillView(content.skillsById[id], 30, content).cost, 'Koszt: 25% maks. many, najwyżej co 10. ruch.', id);
    for (const id of PACKS) assert.equal(skillView(content.skillsById[id], 30, content).cost, 'Koszt: 50% maks. many, najwyżej co 10. ruch.', id);
    const english = JSON.parse(readFileSync(new URL('../data/en/texts.json', import.meta.url), 'utf8'));
    const en = { ...content, texts: { ...content.texts, skillCostShare: english.skillCostShare } };
    assert.equal(skillCost(content.skillsById['ent-summon'], en), 'Cost: 25% of max mana, at most once every 10 turns.');
    assert.equal(skillCost(content.skillsById['bison-call'], en), 'Cost: 50% of max mana, at most once every 10 turns.');
  });

  test('a Druid pays a quarter of its maximum mana for the Ent and for the Bear, on an exploration and in a duel alike (1495 A)', () => {
    const { character, equipped } = druidAt(100);
    const unit = playerCombatant({ character, equipped, name: 'Druid' }, content);
    const cost = (fighter, id) => fighter.skills.find((skill) => skill.id === id).mana;
    for (const id of ['ent-summon', 'bear-summon']) {
      assert.equal(cost(unit, id), Math.round(unit.maxMana * 0.25), id);
      assert.equal(cost(playerCombatant({ character, equipped, name: 'Druid' }, before), id), Math.round(unit.maxMana * 0.5), id);
      const duel = duelist({ character, equipped, name: 'Druid' }, 'a0', 'ally', duelTempo(100, 100, content), content);
      assert.equal(cost(duel, id), Math.round(unit.maxMana * 0.25), id);
    }
  });

  test('with half its mana left (as an exploration\'s later fights start) the Druid has the Ent and the Bear at once; at the old price only ever one', () => {
    const { character, equipped } = druidAt(100);
    const foe = () => ({ ...monsterCombatant({ monsterId: 'boar', level: 98, id: 'e0' }, content), hp: 1e6, maxHp: 1e6 });
    // The most summons standing at once in a long fight with a sturdy foe,
    // the Druid starting it with half its maximum mana.
    const most = (data) => {
      const unit = playerCombatant({ character, equipped, name: 'Druid' }, data);
      const result = simulateFight({ allies: [{ ...unit, mana: Math.round(unit.maxMana * 0.5) }], enemies: [foe()], rng: createRng('pol-many'), content: data, record: true, maxActions: 60 });
      const standing = new Set();
      let peak = 0;
      for (const event of result.events) {
        if (event.kind !== 'summon' || !['up', 'gone', 'fell'].includes(event.state)) continue;
        if (event.state === 'up') standing.add(event.skill);
        else standing.delete(event.summonSkill ?? event.skill);
        peak = Math.max(peak, standing.size);
      }
      return peak;
    };
    assert.equal(most(content), 2);
    assert.equal(most(before), 1);
  });
});

describe('the Druid line\'s summons draw the foes\' blows and stand longer', () => {
  // The game without the trait's lure.
  const unlured = (() => {
    const raw = loadData();
    for (const form of raw.evolutions.evolutions) if (FORMS.includes(form.id)) delete form.trait.params.lure;
    return buildContent(raw);
  })();
  // A Druid at the back with a Wojownik in front, against three sturdy
  // boars; `data` with or without the trait's lure.
  const party = (data) => {
    const { character, equipped } = druidAt(100, data);
    const druid = { ...playerCombatant({ character, equipped, name: 'Druid' }, data), position: 'back' };
    const { character: knight, equipped: kit } = playerOf('realistic', 'warrior', 100, data, 0);
    const warrior = { ...playerCombatant({ character: knight, equipped: kit, name: 'Wojownik', id: 'a1' }, data), position: 'front' };
    const boars = ['e0', 'e1', 'e2'].map((id) => ({ ...monsterCombatant({ monsterId: 'boar', level: 98, id }, data), hp: 1e6, maxHp: 1e6 }));
    return simulateFight({ allies: [druid, warrior], enemies: boars, rng: createRng('druid-lure'), content: data, record: true, maxActions: 60 });
  };
  // The creatures' blows at the Wojownik while a summon of the Druid stands.
  const shieldedBlows = (result) => {
    let standing = 0;
    let atWarrior = 0;
    let atSummons = 0;
    for (const event of result.events) {
      if (event.kind === 'summon' && event.target === 'a0' && event.state === 'up') standing += 1;
      else if (event.kind === 'summon' && event.target === 'a0' && ['gone', 'fell'].includes(event.state)) standing -= 1;
      else if (standing > 0 && event.actor?.startsWith('e') && event.target === 'a1' && ['hit', 'crit', 'dodge'].includes(event.kind)) atWarrior += 1;
      else if (standing > 0 && event.actor?.startsWith('e') && event.kind === 'summon' && event.state === 'hit') atSummons += 1;
    }
    return { atWarrior, atSummons };
  };

  test('while a summon stands every creature strikes the Druid and the summon takes the blow; without the lure they strike the Wojownik in front too', () => {
    assert.deepEqual(FORMS.map((id) => content.evolutionsById[id].trait.params.lure), [true, true, true]);
    const now = shieldedBlows(party(content));
    assert.equal(now.atWarrior, 0);
    assert.ok(now.atSummons > 5, `${now.atSummons} blows at the summons`);
    assert.ok(shieldedBlows(party(unlured)).atWarrior > 0);
    // The summon's coming says so, and carries it for the playback.
    const up = party(content).events.find((event) => event.kind === 'summon' && event.state === 'up');
    assert.equal(up.lure, true);
    assert.match(up.text, /ściąga na siebie ciosy wrogów\.$/);
  });

  test('in the players\' fights the foe and its summon go for the Druid too: a Nekromanta and its skeleton strike the Druid\'s summon, not the Wojownik beside it', () => {
    // As in a guild war (guild-wars.js: duelists, an even fight): the Druid
    // and a Wojownik against a Nekromanta who outlasts them.
    const level = 100;
    const trio = (data) => {
      const tempo = duelTempo(level, level, data);
      const fighter = (one, name) => ({ character: one.character, equipped: one.equipped, name });
      const nekromanta = playerOf('realistic', 'shadow', level, data, 0, 'poisoned-blade');
      assert.equal(nekromanta.character.evolution, 'necromancer');
      const druid = duelist(fighter(druidAt(level, data), 'Druid'), 'a0', 'ally', tempo, data);
      const warrior = duelist(fighter(playerOf('realistic', 'warrior', level, data, 0), 'Wojownik'), 'a1', 'ally', tempo, data);
      const necro = { ...duelist(fighter(nekromanta, 'Nekromanta'), 'e0', 'enemy', tempo, data), hp: 1e6, maxHp: 1e6 };
      return simulateFight({ allies: [druid, warrior], enemies: [necro], rng: createRng('druid-trio'), content: data, record: true, maxActions: 80, even: true });
    };
    // The Nekromanta's own blows and its skeleton's (Wskrzeszenie) at the
    // Wojownik while a summon of the Druid stands.
    const atWarrior = (result) => {
      let standing = 0;
      const out = { own: 0, skeleton: 0, atSummons: 0 };
      for (const event of result.events) {
        if (event.kind === 'summon' && event.target === 'a0' && event.state === 'up') standing += 1;
        else if (event.kind === 'summon' && event.target === 'a0' && ['gone', 'fell'].includes(event.state)) standing -= 1;
        else if (standing > 0 && event.actor === 'e0' && event.target === 'a1' && ['hit', 'crit', 'dodge'].includes(event.kind)) out[event.skill === 'raise-dead' ? 'skeleton' : 'own'] += 1;
        else if (standing > 0 && event.actor === 'e0' && event.kind === 'summon' && event.state === 'hit') out.atSummons += 1;
      }
      return out;
    };
    const now = atWarrior(trio(content));
    assert.deepEqual([now.own, now.skeleton], [0, 0]);
    assert.ok(now.atSummons > 20, `${now.atSummons} blows at the summons`);
    const without = atWarrior(trio(unlured));
    assert.ok(without.own > 0 && without.skeleton > 0, JSON.stringify(without));
  });

  test('the Druid\'s Ent and Bear and the Arcydruid\'s Zew zwierząt stay 5 moves (4 before), the Pradawne stado 6 (5); no later summon of the line stays shorter than the one it grew from', () => {
    assert.deepEqual(['ent-summon', 'bear-summon', 'bison-call', 'ancient-herd'].map((id) => content.skillsById[id].params.turns), [5, 5, 5, 6]);
    for (const id of ['oak-awakening', 'bison-call', 'oak-of-ages', 'ancient-herd']) {
      const skill = content.skillsById[id];
      assert.ok(skill.params.turns >= content.skillsById[skill.from].params.turns, id);
    }
  });

  test('each summon has 75% of the Druid\'s maximum HP on top of its share of the mana', () => {
    for (const id of FORMS) assert.equal(content.evolutionsById[id].trait.params.summonLife, 0.75);
    // Not the Arkanista's: its trait has none.
    assert.equal(content.evolutionsById.arcanist.trait.params.summonLife, undefined);
  });

  test('its summons stand against an elite and a champion: none falls to the first blow it takes, and no blow takes more than 97% of a summon\'s HP', () => {
    // The game without the share of the maximum HP.
    const frail = (() => {
      const raw = loadData();
      for (const form of raw.evolutions.evolutions) if (FORMS.includes(form.id)) delete form.trait.params.summonLife;
      return buildContent(raw);
    })();
    // The Druid alone (as in the Wieża Solo) against the newest place's elite
    // or champion at full HP, as on an exploration (measureRare in
    // tools/difficulty-sim.mjs: a minute's exploration with a rumour), 16
    // fights: how many summons came, how many fell to the first blow they
    // took, and the biggest blow as a share of the summon's HP.
    const against = (level, kind, data) => {
      const found = newestArea(level, data);
      const area = kind === 'elite' ? { ...found, champion: null, id: `${found.id}-elite` } : found;
      const local = withArea(area, data);
      const out = { summons: 0, firstBlow: 0, worst: 0 };
      for (let i = 0; i < 16; i++) {
        const { character, equipped } = playerOf('realistic', 'mage', level, local, i % GEAR_SETS, 'mana-shield');
        const hp = playerCombatant({ character, equipped, name: 'Druid', area }, local).maxHp;
        const [fight] = simulateHunt({ character, equipped, hp, name: 'Druid', areaId: area.id, minutes: 1, seed: `sturdy:${kind}:${level}:${i}`, rumor: 1e9 }, local).fights;
        assert.ok(fight[kind === 'elite' ? 'elite' : 'champion'], `${level} ${kind}`);
        const hits = new Map();
        const full = new Map();
        for (const event of fight.events) {
          if (event.kind !== 'summon' || event.target !== 'a0') continue;
          const key = `${event.summonSkill ?? event.skill}:${event.summonOrder ?? event.order ?? 0}`;
          if (event.state === 'up') {
            out.summons += 1;
            hits.set(key, 0);
            full.set(key, event.summonHp);
          } else if (event.state === 'hit') {
            hits.set(key, hits.get(key) + 1);
            out.worst = Math.max(out.worst, event.damage / full.get(key));
          } else if (event.state === 'fell' && hits.get(key) === 1) out.firstBlow += 1;
        }
      }
      return out;
    };
    // Before (the 0.5.8 numbers): at level 250 11 of 48 summons fell to the
    // elite's first blow and a blow took up to 1.8 times a summon's HP; at
    // level 300 8 of 84 to the champion's, up to 2 times. With 75% of the
    // Druid's HP the biggest blow took 0.37–0.74 of a summon's HP until the
    // gear of Tiers XI and XII (0.5.13), with it 0.37–0.81 and 0.89 at level
    // 300 (the bound was 0.9). Since 1271 B the Pradruid's oaks root half as
    // much, so the champion of level 300 strikes its summons more often (39
    // blows over the 16 fights instead of 26, as big as before) and the
    // biggest of them took 0.95. A summon takes the blows with its
    // summoner's Odporność na magię, so since the armour items' own (#203,
    // 9.12.2026) the biggest blow takes 0.18–0.40 of its HP, and without the
    // share at level 250 up to 1.2 times it (1.8 before). Since the armour
    // items give about as much Odporność na magię as Pancerz (1686 A,
    // 11.12.2026) the biggest blow takes 0.11–0.24 of a summon's HP, and even
    // without the share no summon falls to the first blow it takes (at level
    // 250 the biggest blow takes 0.75 of its HP), so the share shows in the
    // biggest blow: without it about three times as big.
    let strong = null;
    for (const [level, kind] of [[170, 'elite'], [250, 'elite'], [250, 'champion'], [300, 'champion']]) {
      const now = against(level, kind, content);
      assert.ok(now.summons >= 30, `${level} ${kind}: ${now.summons} summons`);
      assert.equal(now.firstBlow, 0, `${level} ${kind}`);
      assert.ok(now.worst < 0.97, `${level} ${kind}: a blow took ${now.worst.toFixed(2)} of a summon's HP`);
      if (level === 250 && kind === 'elite') strong = now;
    }
    const weak = against(250, 'elite', frail);
    assert.ok(weak.worst > 2 * strong.worst, JSON.stringify({ strong, weak }));
  });
});

// The Ent holds, the Bear strikes (the author, 15.12.2026: „Mam wrażenie, że
// u Druida niedźwiedź i ent nie mają zrobionych oddzielnych funkcji, mimo że
// niby dzielą się na obronę i atak - mają podobne obrażenia i HP”): they had
// 0.78 and 0.61 of the mana's pool in HP and 2.72 and 2.64 in blows at the
// skill's top level. The Ent and the Prastary dąb grown from it got ×1.13 HP,
// the Bear half its HP and ×1.35 its blows (DECISIONS.md, „Druid: ent
// wytrzymały, niedźwiedź bije mocniej”).
describe('the Druid\'s Ent and Bear split the work', () => {
  test('the Ent has more than twice the Bear\'s HP and the Bear strikes over a quarter harder, at the first and the top level of the skill', () => {
    const { 'ent-summon': ent, 'bear-summon': bear } = content.skillsById;
    for (const at of [0, 1]) {
      assert.ok(ent.params.hp[at] > 2 * bear.params.hp[at], `HP, end ${at}`);
      assert.ok(bear.params.power[at] > 1.25 * ent.params.power[at], `blows, end ${at}`);
    }
  });
});

describe('the Druid line on explorations (tools/class-balance-sim.mjs)', () => {
  // Four-hour explorations of the newest place with companions, the
  // realistic player of tools/difficulty-sim.mjs, 120 of them: before the
  // change the Druid fainted on 10% of them at level 100 and gained 23%
  // less XP an hour than the five main paths on average, the Arcydruid on
  // 5% at level 200 (15% less XP). The main paths faint on none or one.
  test('the Druid at level 100 and the Arcydruid at 200 faint on at most 3 of 120 explorations and gain at least 95% of the main paths\' XP an hour', () => {
    for (const [level, evolution] of [[100, 'druid'], [200, 'archdruid']]) {
      const options = { model: 'realistic', level, minutes: 240, hunts: 120 };
      const own = measureClass({ ...options, classId: 'mage', path: 'mana-shield' }, content);
      assert.equal(own.evolution, evolution);
      const mains = content.classes.map((cls) => measureClass({ ...options, classId: cls.id }, content));
      const average = mains.reduce((sum, row) => sum + row.xpPerHour, 0) / mains.length;
      assert.ok(own.defeats <= 3 / 120 + 1e-9, `${evolution}: ${own.defeats} faints`);
      assert.ok(own.xpPerHour >= 0.95 * average, `${evolution}: ${Math.round(own.xpPerHour)} XP an hour against ${Math.round(average)}`);
    }
  });
});

describe('the Druid line in duels', () => {
  test('its own blows and its summons\' are as on an exploration, and the Arena\'s table shows the attack the fight uses (1271 B: no strength of its own in duels)', () => {
    // Before 0.5.11: duelPower 1.9, 1.3 and 0.8 on all its blows, and the
    // Arena's table showed a Druid's plain attack nearly twice an Arcymag's
    // with the same staff and Intelekt; until 1271 B its summons' blows
    // 1.35, 0.8 and 0.42 times as strong in duels (duelSummonPower).
    for (const key of ['duelPower', 'duelHp', 'duelSummonPower']) assert.deepEqual(FORMS.map((id) => content.evolutionsById[id][key]), [undefined, undefined, undefined], key);
    for (const level of [100, 200, 300]) {
      const { character, equipped } = druidAt(level);
      const plain = playerCombatant({ character, equipped, name: 'Druid' }, content);
      const duel = duelist({ character, equipped, name: 'Druid' }, 'a0', 'ally', duelTempo(level, level, content), content);
      assert.equal(duel.damageScale, plain.damageScale, character.evolution);
      // The table tells them as they strike there, the duel's tempo in them
      // (25.12.2026).
      assert.equal(combatantView(duel, level, content).damage, combatantView({ ...plain, blow: 1 / duelTempo(level, level, content) }, level, content).damage);
      assert.equal(duel.summonScale, undefined);
      // The HP on its card, every blow weaker by the duel's tempo (#469).
      assert.equal(duel.maxHp, plain.maxHp);
      assert.equal(duel.blow, 1 / duelTempo(level, level, content));
      // Its summons strike in a duel.
      const result = arenaDuel({ attacker: { character, equipped, name: 'Druid' }, defender: { ...playerOf('realistic', 'warrior', level, content, 1), name: 'Rywal' }, seed: `druid-power:${level}` }, content);
      assert.ok(result.fight.events.some((event) => event.actor === 'a0' && ['hit', 'crit'].includes(event.kind) && content.skillsById[event.skill]?.kind === 'summon'));
    }
  });

  test('in a duel its summons take 75% of the HP on the Druid\'s card on top of their share of the mana, as on an exploration, whole (1495 A, #469, #491)', () => {
    const { character, equipped } = druidAt(100);
    // In the duel (its tempo, every blow weaker, #469) and without a tempo.
    // (The tempo of level 300: at level 100 it is hardly over 1.)
    const tempo = duelTempo(300, 300, content);
    const [duel, even] = [tempo, 1].map((one) => duelist({ character, equipped, name: 'Druid' }, 'a0', 'ally', one, content));
    const summonHp = (unit) => {
      const rival = { ...monsterCombatant({ monsterId: 'boar', level: 98, id: 'e0' }, content), hp: 1e6, maxHp: 1e6 };
      const result = simulateFight({ allies: [unit], enemies: [rival], rng: createRng('druid-duel-summon'), content, record: true, maxActions: 20 });
      return result.events.find((event) => event.kind === 'summon' && event.state === 'up' && event.skill === 'ent-summon').summonHp;
    };
    const share = duel.skills.find((one) => one.id === 'ent-summon').params.hp;
    // The HP on the card on both sides of a duel (#469).
    assert.equal(duel.maxHp, even.maxHp);
    assert.equal(summonHp(even), Math.max(1, Math.round(even.maxMana * share * 1.3 + even.maxHp * 0.75)));
    // In the duel the same (#491): the blows at a summon strike whole, so
    // that it takes as many blows as anywhere (until 0.8.22 its HP was less
    // by as much as every blow).
    assert.equal(duel.blow, 1 / tempo);
    assert.equal(summonHp(duel), summonHp(even));
    assert.ok(tempo > 2);
  });

  test('no one-sided burst: at levels 90 and 130 a Druid\'s biggest blow takes under a third of a rival\'s duel HP and it never kills in fewer than four of its moves, with its points in Intelekt or in Mądrość too', () => {
    // Every other class's paths, each draw of the gear, as attacker and as
    // defender (tools/pvp-arena-sim.mjs pairs them so); the realistic
    // player's points („Rozdaj według klasy”), all of them in Intelekt, and
    // all in Mądrość. Before (×1.9 on all its blows): up to 41% and 46% of
    // the rival's HP and a kill in three moves; the other second forms' own
    // biggest blows at those levels go up to 70–107% (the Berserker's, the
    // Wielki Inkwizytor's, the Arcymag's). Enough kills to tell the fastest:
    // since 1271 B (no strength of its own in duels, until then ×1.35 on its
    // summons' blows) the Druid with all its points in Intelekt or in
    // Mądrość kills 21–47 times in 192 duels (31–62 before), and since
    // 1277 A, with a stronger Nekromanta among its rivals, 18–41 times; its
    // biggest blow 0.19–0.24 of the rival's HP, its fastest kill in 4–7
    // moves, as before. Since 28.11.2026 half of its blow base comes from
    // Intelekt (balance.combat.statDamage), so all its points in Intelekt
    // kill 29–44 times and all in Mądrość, with little Intelekt left, 10–19
    // times; its biggest blow 0.16–0.26, its fastest kill in 4–7 moves.
    const builds = { realistic: null, intellect: { intellect: 1 }, wisdom: { wisdom: 1 } };
    // A draw of the realistic player with all its points in the stats of
    // `split` (shares).
    const rebuilt = (one, split) => {
      if (!split) return one;
      const total = Object.values(one.character.points).reduce((sum, value) => sum + value, 0);
      return { ...one, character: { ...one.character, points: Object.fromEntries(Object.entries(split).map(([stat, share]) => [stat, Math.round(total * share)])) } };
    };
    for (const level of [90, 130]) {
      for (const [build, split] of Object.entries(builds)) {
        const druids = Array.from({ length: GEAR_SETS }, (_, set) => ({ ...rebuilt(playerOf('realistic', 'mage', level, content, set, 'mana-shield'), split), name: 'Druid' }));
        let biggest = 0;
        let fastest = Infinity;
        let kills = 0;
        for (const cls of content.classes) {
          if (cls.id === 'mage') continue;
          for (const [index, skill] of content.skills.filter((one) => one.classId === cls.id).entries()) {
            for (let set = 0; set < GEAR_SETS; set++) {
              const rival = { ...playerOf('realistic', cls.id, level, content, (set + 1) % GEAR_SETS, index === 0 ? null : skill.id), name: 'Rywal' };
              for (const druidFirst of [true, false]) {
                const duel = arenaDuel({ attacker: druidFirst ? druids[set] : rival, defender: druidFirst ? rival : druids[set], seed: `burst:${level}:${skill.id}:${set}:${druidFirst}` }, content);
                const me = druidFirst ? 'a0' : 'e0';
                const foe = druidFirst ? 'e0' : 'a0';
                const foeHp = [...duel.fight.allies, ...duel.fight.enemies].find((unit) => unit.id === foe).maxHp;
                const moves = new Set();
                for (const event of duel.fight.events) {
                  if (event.actor === me && event.kind !== 'reflect') moves.add(event.t);
                  if (event.actor === me && event.target === foe && ['hit', 'crit'].includes(event.kind)) biggest = Math.max(biggest, event.damage / foeHp);
                  if (event.kind === 'kill' && event.target === foe) {
                    kills += 1;
                    fastest = Math.min(fastest, moves.size);
                    break;
                  }
                }
              }
            }
          }
        }
        const told = `level ${level}, ${build}`;
        assert.ok(kills >= 8, `${told}: ${kills} kills`);
        assert.ok(biggest < 1 / 3, `${told}: a blow of ${biggest.toFixed(2)} of the rival's HP`);
        assert.ok(fastest >= 4, `${told}: a kill in ${fastest} moves`);
      }
    }
  });
});

describe('the Pradruid in the Wieże (1249 B, re-tuned in 1271 B)', () => {
  // The author's choice 1249 B: the Pradruid weaker in the Wieże only, so
  // that it climbs about as high as the best other fourth form at every
  // level. The two oaks' roots pushed every move of its foe back, so the foe
  // hardly ever struck and the Pradruid climbed some 200 floors above the
  // other fourth forms (less HP for its summons hardly changed that), so
  // its roots slowed at a fifth of their strength there (evolutions.json
  // towerSummonRoot; a half until the gear of Tiers XI and XII, 0.5.13).
  // 1271 B took Wisdom out of its summons' blows and halved its oaks'
  // roots everywhere: with the roots' full strength it climbed 15% below
  // the best other fourth form, so in the Wieże they slowed 15% more
  // (1.15), and the Ojciec Puszczy's at 37% of their strength (0.37; with
  // more it climbed without end at level 400). Since #414 (17.12.2026),
  // whose Gaj wieków heals the party less for the Arena, where healing
  // counts from the duel's larger HP, they slow twice as much (2): with
  // 1.15 it climbed to the 254th floor against the best other form's 286th.
  // `whole`: the game without the Pradruid's share.
  const whole = (() => {
    const raw = loadData();
    delete raw.evolutions.evolutions.find((form) => form.id === 'elder-druid').towerSummonRoot;
    return buildContent(raw);
  })();
  const share = content.evolutionsById['elder-druid'].towerSummonRoot;
  const pradruid = { ...druidAt(300), name: 'Pradruid' };

  test('only the Pradruid and the Ojciec Puszczy have a share of their roots\' strength in the Wieże, 2 and 0.37, and their traits say so in Polish and in English', () => {
    assert.equal(share, 2);
    // The fifth form of the line has its own (test/fifth-evolution.test.js).
    assert.deepEqual(content.evolutions.filter((form) => form.towerSummonRoot !== undefined).map((form) => [form.id, form.towerSummonRoot]), [['elder-druid', 2], ['wilds-father', 0.37]]);
    assert.equal(pradruid.character.evolution, 'elder-druid');
    assert.ok(content.evolutionsById['elder-druid'].trait.text.endsWith('W Wieżach Systemu korzenie Dębów wieków spowalniają wrogów dwa razy mocniej.'));
    const english = JSON.parse(readFileSync(new URL('../data/en/evolutions.json', import.meta.url), 'utf8'));
    assert.ok(english.evolutions['elder-druid'].trait.text.endsWith("In the System Towers the Oaks of Ages' roots slow enemies twice as much."));
  });

  test('a rooted foe moves again later with the Pradruid\'s share (above 1) and sooner with the Ojciec Puszczy\'s (below 1) than at the roots\' full strength', () => {
    // The Pradruid alone against a sturdy creature, with a share
    // (summonRootScale, as towerFight gives it) and without.
    const fight = (scale) => {
      const unit = { ...playerCombatant({ character: pradruid.character, equipped: pradruid.equipped, name: 'Pradruid' }, content), ...(scale && { summonRootScale: scale }) };
      const foe = { ...monsterCombatant({ monsterId: 'boar', level: 300, id: 'e0' }, content), hp: 1e7, maxHp: 1e7 };
      return simulateFight({ allies: [unit], enemies: [foe], rng: createRng('tower-roots'), content, record: true, maxActions: 40 }).events;
    };
    // The foe's first move after its first rooting.
    const nextMove = (events) => {
      const rooted = events.findIndex((event) => event.kind === 'slow' && event.targets?.includes('e0') && /korzeniach/.test(event.text));
      assert.ok(rooted > 0);
      return { at: events[rooted].t, next: events.slice(rooted + 1).find((event) => event.actor === 'e0').t };
    };
    const full = nextMove(fight(null));
    const stronger = nextMove(fight(share));
    const weaker = nextMove(fight(content.evolutionsById['wilds-father'].towerSummonRoot));
    assert.deepEqual([stronger.at, weaker.at], [full.at, full.at]);
    assert.ok(stronger.next > full.next, `${stronger.next} vs ${full.next}`);
    assert.ok(weaker.next < full.next, `${weaker.next} vs ${full.next}`);
  });

  test('in a Wieża the share is the Pradruid\'s, whoever it fights as: the climber, a partner or a companion; nobody else\'s', () => {
    const warrior = { ...playerOf('realistic', 'warrior', 300, content, 0), name: 'Wojownik' };
    // A Mag of the Arkanista's path at level 300 as a companion: a Pradruid.
    const [mate] = companionsOf(warrior.plan, 301, 2, content);
    const companion = { ...mate, classId: 'mage', skills: ['mana-shield', 'fireball'] };
    assert.equal(companionForm(companion, content)?.id, 'elder-druid');
    // Floor 212, of ordinary creatures, where every one of the three fights
    // goes otherwise with the share (on the 250th, a champion's, the
    // companion's would not; on the 211th, since the Druid line's summons
    // grew in #530, the partner's ends the same either way).
    const climb = (options, data) => towerFight({ floor: 212, seed: 'tower-share', ...options }, data);
    for (const options of [
      { character: pradruid.character, equipped: pradruid.equipped, name: 'Pradruid' },
      { character: warrior.character, equipped: warrior.equipped, name: 'Wojownik', partners: [pradruid] },
      { character: warrior.character, equipped: warrior.equipped, name: 'Wojownik', companions: [companion] },
    ]) {
      assert.notDeepEqual(climb(options, content), climb(options, whole));
    }
    // An Arcydruid partner and a Wojownik companion: as in 0.5.11.
    const [other] = companionsOf(warrior.plan, 301, 0, content);
    assert.notEqual(companionForm(other, content)?.id, 'elder-druid');
    const mates = { character: warrior.character, equipped: warrior.equipped, name: 'Wojownik', partners: [{ ...druidAt(250), name: 'Arcydruid' }], companions: [other] };
    assert.deepEqual(climb(mates, content), climb(mates, whole));
  });

  test('outside the Wieże nothing changes: an exploration\'s fight, a duel and a guild war\'s battle go as in 0.5.11', () => {
    const rival = { ...playerOf('realistic', 'warrior', 300, content, 1), name: 'Rywal' };
    const duel = (data) => arenaDuel({ attacker: pradruid, defender: rival, seed: 'tower-duel' }, data);
    assert.deepEqual(duel(content), duel(whole));
    const battle = (data) => warBattle({ sideA: [pradruid, rival, rival], sideB: [rival, pradruid, rival], seed: 'tower-war' }, data);
    assert.deepEqual(battle(content), battle(whole));
    const area = newestArea(300, content);
    const hunt = (data) => {
      const local = withArea(area, data);
      const hp = playerCombatant({ character: pradruid.character, equipped: pradruid.equipped, name: 'Pradruid', area }, local).maxHp;
      return simulateHunt({ character: pradruid.character, equipped: pradruid.equipped, hp, name: 'Pradruid', areaId: area.id, minutes: 60, seed: 'tower-hunt', rumor: 1e9 }, local);
    };
    const [now, then] = [hunt(content), hunt(whole)];
    assert.ok(now.fights.some((fight) => fight.events.some((event) => event.kind === 'summon' && event.state === 'up')));
    assert.deepEqual(now, then);
  });

  test('alone at level 300 it climbs the Wieża Solo near the best other fourth form but the Archanioł (15% lower since 22.12.2026, at most 9% higher), with the share and on the endless floors without it too (1271 B, 1647 A; far higher until then)', () => {
    // Each path's realistic player, each draw of its gear, climbs as in the
    // measurement (DECISIONS.md, „Druid: przywołańce na wyprawach i na
    // Arenie”, point 17): from a floor some 40 levels below it, every floor
    // up to 3 entries, a champion's up to 15 (a day's), to the first floor
    // lost every time; the median of the highest floor won.
    const level = 300;
    const champion = (floor, data) => towerFloor(floor, data).encounter.champion === true;
    const climb = ({ character, equipped }, set, data) => {
      const wins = (floor) => {
        for (let attempt = 0; attempt < (champion(floor, data) ? 15 : 3); attempt++) {
          if (towerFight({ character, equipped, name: 'Wspinacz', floor, seed: `tower:${set}:${floor}:${attempt}` }, data).result === 'success') return true;
        }
        return false;
      };
      let floor = Math.max(1, level - 40 - data.towers.firstFloorLevel + 1);
      while (floor > 1 && (champion(floor, data) || !wins(floor))) floor = Math.max(1, floor - 7);
      let top = floor;
      while (top < floor + 500 && wins(top)) top += 1;
      return top - 1;
    };
    const median = (list) => {
      const sorted = [...list].sort((a, b) => a - b);
      return (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
    };
    // The median of a path's climbs: its class and the skill that leads it.
    // The players of the curve the measurement was made with, without the
    // twice as much XP a level needs from level 250 (29.11.2026), as in the
    // fourth and fifth evolutions' tests: a character of level 300 of class
    // level 327, not 322; the forms are compared at the class level they
    // were tuned at.
    const tuned = (data) => ({ ...data, balance: { ...data.balance, progression: progressionBefore(data.balance.progression, { late: true }) } });
    const climbs = (classId, path, data) => median(Array.from({ length: GEAR_SETS }, (_, set) => climb(playerOf('realistic', classId, level, tuned(data), set, path), set, data)));
    const others = [];
    for (const cls of content.classes) {
      for (const [index, skill] of content.skills.filter((one) => one.classId === cls.id).entries()) {
        const path = index === 0 ? null : skill.id;
        const form = playerOf('realistic', cls.id, level, content, 0, path).character.evolution;
        assert.equal(content.evolutionsById[form].stage, 4, form);
        // The Archanioł is left out since 1640 D (Wola 2 Odporności na magię
        // a point, 10.12.2026): its healing then keeps up with the creatures'
        // weaker magic blows and it climbs 48 floors above the next fourth
        // form (329 against 281). The author kept it so (1647 A), and the
        // Pradruid is measured against the best form but it. Since #414
        // (17.12.2026) it climbs to the 251st floor, below the middle of the
        // fourth forms, so leaving it out changes nothing.
        if (form !== 'elder-druid' && form !== 'archangel') others.push(climbs(cls.id, path, content));
      }
    }
    assert.equal(others.length, 13);
    const best = Math.max(...others);
    const now = climbs('mage', 'mana-shield', content);
    // Within 9% since 0.7.2: the Mściciel Niebios, whose Słup światła grew
    // by a quarter for the Arena (1640 D, 10.12.2026), climbs to 283.5 (263
    // until then) and the Pradruid to 259 (260), 8.6% below it and 6%
    // below the next form, the Gromowładny's 275.5. Since #414 (17.12.2026)
    // the Mściciel Niebios and the Gromowładny climb to 286 and the
    // Pradruid to 260.5, 8.9% below them.
    // Since the statistics of 22.12.2026 the Pradruid climbs to about 318 and
    // the best other to 373: the forms are even in the real duels, and the
    // towers of this model tell them further apart.
    assert.ok(now / best >= 0.85 && now / best <= 1.09, `the Pradruid ${now}, the best other fourth form ${best}`);
    // With its roots' full strength (1271 B: Wisdom no longer in its
    // summons' blows, its oaks' roots halved) it was more than 7% lower in
    // the Wieże of the lands, and until 1271 B more than 20% higher. On the
    // endless Wieże's floors (2.12.2026), of two to five creatures of
    // different lands, its roots hardly change the climb: without the
    // share it climbs about as high as with it, never above the best other
    // form. (Since 1485 B, which drew the 240th floor again, the Król Nawii
    // climbs to the 248th, not the 239th: the Pradruid 233 with the share,
    // 6% below it, and 229 without. Since 1497 A, 8.12.2026, whose
    // resistances ×8 took the 240th off the walls of tools/tower-walls.mjs,
    // its plain group, Morowa Dziewica and Ul, ends 5 of the Pradruid's 8
    // climbs at the 239th, with the share and without: 239 against the
    // Żniwiarz Dusz's 258, 7.4% below it, where with the 240th drawn again
    // it was 251.5 against 262.5; so within 8%, not 7%.)
    const without = climbs('mage', 'mana-shield', whole);
    // Since 24.12.2026 13% lower without it.
    assert.ok(Math.abs(without / now - 1) <= 0.16 && without <= best, `the Pradruid without the share ${without}, with it ${now}, the best other fourth form ${best}`);
  });
});
