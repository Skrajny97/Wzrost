// Samotność (2.12.2026): the Kleryk's support forms alone against creatures.
// The author: „Trzeba bedzie przyjrzec sie Klerykowi zeby sobie radzil
// solo”, after a player of level 254 wrote that the Kleryk is not as good
// alone as the other damage dealers and that the Wieża Solo's boss at level
// 250 looks impossible. Measured (the realistic player of
// tools/difficulty-sim.mjs): the Uzdrowiciel's and the Kapłan's lines spend
// their skills on the party, so alone, from their third form on, they kill
// two to ten times slower than the other forms of their tier, faint on
// explorations without companions more often than any of them and stop in
// the Wieża Solo at Weles (floor 150) while the others reach the class
// level's top floor. A form of these lines now deals creatures more damage
// when nobody stands on its side (the trait's `alone`), and nowhere else:
// not beside companions or a Drużyna, and not on the Postrach Krainy and
// the Bestia Gildii (1407 B: „bez Bestii Gildii. Samotność działa na
// wyprawach i w Wieżach, czyli tam, skąd przyszła skarga”). In the players'
// duels (the Arena, the guild wars) it did nothing until 1709 A
// (12.12.2026): since then all three traits work there at a quarter.
//
// Leczenie razi (1487 B, 4.12.2026): a player of level 261 wrote that the
// Uzdrowiciel alone is still weaker in the Wieże than a mage, „bo kogo jak
// lecze to nje bije”. While Samotność is on, the HP an Uzdrowiciel's form
// gives back by its own healing strikes the foe with the least HP as sacred
// damage (`aloneSmite`), and the Święty and the Serafin, the two weaker
// forms of the line, deal more damage alone than before.
//
// Ciosy leczą (1489 B, 4.12.2026): in the Wieże the Pogromca Demonów, the
// Prorok and the Mściciel Niebios fell earlier than the other forms of
// their levels (1488 A), the Pogromca and the Mściciel because they bear
// too little: a Piorun Kulisty takes a third of a Pogromca's HP with one
// spell. They now heal by a share of what their blows and skills deal
// (`aloneSteal`).
//
// Both work beside others too, at a part (balance.combat.soloShare): beside
// the character's companions half, beside another player's echo a quarter.
// The author, 4.12.2026: „Leczenie razi musi działać z towarzyszami, bo
// solo oznacza też z towarzyszami”, then „Albo niech razi w mniejszym
// stopniu z towarzyszami a z echami graczy w jeszcze mniejszym po prostu”.
// Samotność's damage stays for a form with nobody at all on its side
// (1406 A).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import {
  arenaDuel,
  bandLevel,
  beastLairs,
  createRng,
  guildBeastFight,
  monsterCombatant,
  playerCombatant,
  simulateFight,
  simulateHunt,
  towerFight,
  worldBossBands,
  worldBossFight,
} from '../src/engine/index.js';
import { companionsOf, newestArea, playerOf, withArea } from '../tools/difficulty-sim.mjs';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

const english = JSON.parse(readFileSync(new URL('../data/en/evolutions.json', import.meta.url), 'utf8'));
const englishTexts = JSON.parse(readFileSync(new URL('../data/en/texts.json', import.meta.url), 'utf8'));

const paramOf = (key) => Object.fromEntries(content.evolutions.filter((one) => one.trait?.params?.[key] !== undefined).map((one) => [one.id, one.trait.params[key]]));
// The share of more damage alone, by form: none on the Inkwizytor's line,
// none on the first forms, and since 23.12.2026 at most as much again (up to
// four times before): past the first levels hardly anybody goes alone (the
// author: „samotnie to prawie nigdy poza Wieżą Solo oraz Areną”).
const SHARES = paramOf('alone');
// Leczenie razi (1487 B): the share of the HP given back by the form's own
// healing that strikes a foe, by form: the Uzdrowiciel's line alone. Since
// #414 never less than in the form before.
const SMITES = paramOf('aloneSmite');
// How the trait's text says it.
const SMITE_PL = { 0.5: 'połowę tego, co przywróciło', 1: 'tyle HP, ile przywróciło', 1.5: 'półtora raza tyle, ile przywróciło', 2: 'dwa razy tyle, ile przywróciło', 2.5: 'dwa i pół raza tyle, ile przywróciło', 3: 'trzy razy tyle, ile przywróciło', 3.5: 'trzy i pół raza tyle, ile przywróciło', 4: 'cztery razy tyle, ile przywróciło', 4.5: 'cztery i pół raza tyle, ile przywróciło', 5: 'pięć razy tyle, ile przywróciło', 5.5: 'pięć i pół raza tyle, ile przywróciło', 6: 'sześć razy tyle, ile przywróciło' };
const SMITE_EN = { 0.5: 'half the HP restored', 1: 'the HP restored', 1.5: 'one and a half times the HP restored', 2: 'twice the HP restored', 2.5: 'two and a half times the HP restored', 3: 'three times the HP restored', 3.5: 'three and a half times the HP restored', 4: 'four times the HP restored', 4.5: 'four and a half times the HP restored', 5: 'five times the HP restored', 5.5: 'five and a half times the HP restored', 6: 'six times the HP restored' };
// Ciosy leczą (1489 B): the share of what the form deals that heals it.
const STEALS = paramOf('aloneSteal');
// The part of both beside companions and beside other players' echoes.
const PARTS = { companions: 0.5, players: 0.25 };
// 1709 A (12.12.2026): against players, in the duels, all three traits work
// at a quarter (data/settlement.json, arena.duel.solo).
const SOLO = 0.25;
const DUEL_PL = ' Przeciw graczom działa to czterokrotnie słabiej.';
const DUEL_EN = ' Against players this works at a quarter of its strength.';
// Since 0.7.26 (1689 A) a character's spells strike this many times harder,
// its smites among them (balance.combat.spellPower).
const POWER = content.balance.combat.spellPower ?? 1;

// The game's data with no form's `alone`, `aloneSmite` and `aloneSteal`:
// as before 2.12.2026.
const without = (() => {
  const evolutionsById = Object.fromEntries(
    Object.entries(content.evolutionsById).map(([id, form]) => {
      if (form.trait?.params?.alone === undefined && form.trait?.params?.aloneSteal === undefined) return [id, form];
      const { alone, aloneSmite, aloneSteal, ...params } = form.trait.params;
      return [id, { ...form, trait: { ...form.trait, params } }];
    }),
  );
  return { ...content, evolutionsById, evolutions: content.evolutions.map((form) => evolutionsById[form.id]) };
})();

// A character of a form at its stage's usual levels, with its skills at
// their stage's level, as test/arena-mechanics.test.js makes them.
const STAGES = { 2: [90, 120, 50], 3: [160, 230, 100], 4: [270, 330, 150], 5: [350, 420, 200] };
function form(evolutionId, data = content, id = 'a0') {
  const evolution = data.evolutionsById[evolutionId];
  const [level, classLevel, skillLevel] = STAGES[evolution.stage];
  const { character, equipped } = typicalCharacter(evolution.classId, level, data);
  const skills = Object.fromEntries(evolution.skills.map((one) => [one, skillLevel]));
  return playerCombatant({ character: { ...character, classLevel, skills, evolution: evolutionId }, equipped, name: evolution.name, id }, data);
}
// A creature with plenty of HP that strikes softly, so the fight goes on.
const sturdy = (monsterId, level, id) => {
  const unit = monsterCombatant({ monsterId, level, id }, content);
  return { ...unit, hp: 500000, maxHp: 500000, damageScale: unit.damageScale * 0.1 };
};
// The same creature without the Odporność na magię the creatures carry since
// 0.7.26 (1689 A), so a smite is plainly its share of the HP given back.
const bare = (unit) => ({ ...unit, magicResist: 0 });
const fight = (seed, allies, enemies, data = content) => simulateFight({ allies, enemies, rng: createRng(seed), content: data, record: true });
// A Mistrz Łuku beside the form: the character's companion (marked as
// companionCombatant marks one) or another player's echo.
const companion = (data = content) => ({ ...form('bow-master', data, 'a1'), id: 'a1', isPlayer: false, companion: true });
const otherPlayer = (data = content) => ({ ...form('bow-master', data, 'a1'), id: 'a1' });
const ownBlows = (result, id = 'a0') => result.events.filter((event) => event.actor === id && (event.kind === 'hit' || event.kind === 'crit') && String(event.target).startsWith('e'));

describe('Samotność: the Kleryk\'s support forms alone against creatures (2.12.2026)', () => {
  test('the data: the share by form, and the sentence at the end of each trait, in Polish and in English', () => {
    assert.deepEqual(Object.keys(SHARES).sort(), ['all-seeing', 'archangel', 'high-priest', 'miracle-worker', 'prophet', 'saint', 'seer', 'seraph']);
    assert.deepEqual(Object.keys(SMITES).sort(), ['archangel', 'miracle-worker', 'saint', 'seraph']);
    assert.deepEqual(Object.keys(STEALS).sort(), ['demon-slayer', 'heaven-avenger', 'prophet']);
    for (const [id, share] of Object.entries(SHARES)) {
      const { classId, from } = content.evolutionsById[id];
      assert.equal(classId, 'cleric', id);
      assert.ok(share > 0 && share <= 1, `${id}: ${share}`);
      assert.ok(share >= (SHARES[from] ?? 0) && (SMITES[id] ?? 0) >= (SMITES[from] ?? 0), `${id} has no less than ${from}`);
    }
    for (const [id, share] of Object.entries(SHARES)) {
      const percent = Math.round(share * 100);
      const smite = SMITES[id];
      const steal = STEALS[id] && Math.round(STEALS[id] * 100);
      const [pl, en] = steal
        ? [
            ` i leczy się o ${steal}% zadanych obrażeń. Z towarzyszami nie zadaje więcej obrażeń i leczy się o połowę mniej, a z echami sprzymierzeńców czterokrotnie mniej. Nie działa to na Postrachu Krainy, Bestii Gildii i bossach Bramy Wypraw.`,
            ` and heals by ${steal}% of the damage dealt. With companions it deals no extra damage and heals half as much, and with allies' echoes a quarter as much. This does not work against the World Boss, the Guild Beast or the bosses of the Expedition Gate.`,
          ]
        : !smite
        ? [`, poza Postrachem Krainy, Bestią Gildii i bossami Bramy Wypraw.`, `, except the World Boss, the Guild Beast and the bosses of the Expedition Gate.`]
        : [
            `, a leczenie rani też stwora z najmniejszą liczbą HP: traci on od sakrum ${SMITE_PL[smite]}. Z towarzyszami leczenie rani o połowę słabiej, a z echami sprzymierzeńców czterokrotnie słabiej. Nie działa to na Postrachu Krainy, Bestii Gildii i bossach Bramy Wypraw.`,
            `, and its healing also strikes the creature with the least HP for sacred damage equal to ${SMITE_EN[smite]}. With companions its healing strikes half as hard, and with allies' echoes a quarter as hard. This does not work against the World Boss, the Guild Beast or the bosses of the Expedition Gate.`,
          ];
      assert.ok(content.evolutionsById[id].trait.text.endsWith(` Bez nikogo u boku zadaje stworom o ${percent}% więcej obrażeń${pl}${DUEL_PL}`), id);
      assert.ok(english.evolutions[id].trait.text.endsWith(` With no one at its side, it deals ${percent}% more damage to creatures${en}${DUEL_EN}`), id);
    }
    // The Inkwizytor's line fights well alone already, and the first forms
    // too; the Pogromca Demonów and the Mściciel Niebios only heal (1489 B).
    for (const id of ['healer', 'inquisitor', 'priest', 'grand-inquisitor', 'demon-slayer', 'heaven-avenger', 'heaven-sword']) assert.equal(content.evolutionsById[id].trait.params.alone, undefined, id);
    for (const id of ['demon-slayer', 'heaven-avenger']) {
      const steal = Math.round(STEALS[id] * 100);
      assert.ok(content.evolutionsById[id].trait.text.endsWith(` Bez nikogo u boku leczy się o ${steal}% obrażeń zadanych stworom, z towarzyszami o połowę mniej, a z echami sprzymierzeńców czterokrotnie mniej, poza Postrachem Krainy, Bestią Gildii i bossami Bramy Wypraw.${DUEL_PL}`), id);
      assert.ok(english.evolutions[id].trait.text.endsWith(` With no one at its side, it heals by ${steal}% of the damage it deals to creatures, with companions by half as much, and with allies' echoes by a quarter as much, except the World Boss, the Guild Beast and the bosses of the Expedition Gate.${DUEL_EN}`), id);
    }
    // The parts beside others, as the traits say them.
    {
      const { $comment, ...parts } = content.balance.combat.soloShare;
      assert.deepEqual(parts, PARTS);
    }
    // Along each line the share never falls.
    for (const line of [['miracle-worker', 'saint', 'archangel', 'seraph'], ['high-priest', 'prophet', 'seer', 'all-seeing']]) {
      for (let i = 1; i < line.length; i++) assert.ok(SHARES[line[i]] >= SHARES[line[i - 1]], line[i]);
    }
    assert.match(content.texts.aloneStart[0], /Bez nikogo u boku zadaje stworom o \{damage\}% więcej obrażeń\./);
    assert.match(englishTexts.aloneStart[0], /they deal \{damage\}% more damage to creatures\./);
    assert.deepEqual([content.texts.smite, englishTexts.smite], [['{actor}: leczenie razi. {target} traci {damage} HP.'], ["{actor}'s healing smites. {target} loses {damage} HP."]]);
    assert.deepEqual([content.texts.aloneStealStart, content.texts.aloneBothStart], [['{actor}: {trait}. Leczy się o {steal}% obrażeń zadanych stworom.'], ['{actor}: {trait}. Bez nikogo u boku zadaje stworom o {damage}% więcej obrażeń i leczy się o {steal}% zadanych obrażeń.']]);
    assert.match(englishTexts.aloneStealStart[0], /They heal by \{steal\}% of the damage dealt to creatures\./);
    assert.match(englishTexts.aloneBothStart[0], /they deal \{damage\}% more damage to creatures and heal by \{steal\}% of the damage dealt\./);
    // In a duel the opening line names the foes, not creatures (1709 A).
    assert.deepEqual([content.texts.aloneDuelStart, content.texts.aloneDuelStealStart, content.texts.aloneDuelBothStart], [['{actor}: {trait}. Bez nikogo u boku zadaje przeciwnikom o {damage}% więcej obrażeń.'], ['{actor}: {trait}. Leczy się o {steal}% zadanych obrażeń.'], ['{actor}: {trait}. Bez nikogo u boku zadaje przeciwnikom o {damage}% więcej obrażeń i leczy się o {steal}% zadanych obrażeń.']]);
    assert.deepEqual([englishTexts.aloneDuelStart, englishTexts.aloneDuelStealStart, englishTexts.aloneDuelBothStart], [['{actor}: {trait}. With no one at their side, they deal {damage}% more damage to their foes.'], ['{actor}: {trait}. They heal by {steal}% of the damage dealt.'], ['{actor}: {trait}. With no one at their side, they deal {damage}% more damage to their foes and heal by {steal}% of the damage dealt.']]);
    assert.equal(content.settlement.arena.duel.solo, SOLO);
  });

  test('Ciosy leczą (1489 B): every blow and skill of the Pogromca Demonów, the Prorok and the Mściciel Niebios heals it by its share of what it dealt, alone in full, beside a companion half, beside an echo a quarter', () => {
    for (const [id, share] of Object.entries(STEALS)) {
      // Wounded at the start, so the heals have HP to give back.
      const unit = form(id);
      const wounded = (data) => [{ ...form(id, data), hp: Math.round(unit.maxHp * 0.3) }];
      const result = fight(`steal:${id}`, wounded(content), [sturdy('wolf', 60, 'e0')]);
      const drains = result.events.filter((event) => event.kind === 'drain' && event.actor === 'a0');
      assert.ok(drains.length > 0, id);
      for (const drain of drains) {
        // Right after a blow of its own at the same moment, by its share of
        // the damage, or less where its HP is full.
        const index = result.events.indexOf(drain);
        const blow = result.events.slice(0, index).findLast((event) => event.actor === 'a0' && (event.kind === 'hit' || event.kind === 'crit'));
        assert.ok(blow && blow.t === drain.t, id);
        assert.ok(drain.amount === Math.max(1, Math.round(blow.damage * share)) || drain.hp === unit.maxHp, `${id}: ${drain.amount} of ${blow.damage}`);
        assert.match(drain.text, new RegExp(`leczy się z zadanej rany: \\+${drain.amount} HP\\.$`), id);
      }
      // The fight says it at the start.
      const says = (events) => events.find((event) => event.t === 0 && event.actor === 'a0' && new RegExp(`[Ll]eczy się o ${Math.round(share * 100)}%`).test(event.text ?? ''));
      assert.ok(says(result.events), id);
      // As before 4.12.2026: no heal from a blow.
      const then = fight(`steal:${id}`, wounded(without), [sturdy('wolf', 60, 'e0')], without);
      assert.ok(!then.events.some((event) => event.kind === 'drain'), id);
      // Beside a companion half of it, beside another player's echo a
      // quarter, with no word of Samotność: the start says the heal alone.
      const enemies = () => [sturdy('wolf', 160, 'e0'), sturdy('boar', 160, 'e1')];
      for (const [kind, mate] of [['companions', companion()], ['players', otherPlayer()]]) {
        const part = share * PARTS[kind];
        const result = fight(`steal:${id}:${kind}`, [...wounded(content), mate], enemies());
        const drains = result.events.filter((event) => event.kind === 'drain' && event.actor === 'a0');
        assert.ok(drains.length > 0, `${id} ${kind}`);
        for (const drain of drains) {
          const index = result.events.indexOf(drain);
          const blow = result.events.slice(0, index).findLast((event) => event.actor === 'a0' && (event.kind === 'hit' || event.kind === 'crit'));
          assert.ok(blow && blow.t === drain.t, `${id} ${kind}`);
          assert.ok(drain.amount === Math.max(1, Math.round(blow.damage * part)) || drain.hp === unit.maxHp, `${id} ${kind}: ${drain.amount} of ${blow.damage}`);
        }
        // The Prorok's Proroctwo blesses the party first, at the same moment.
        const start = result.events.find((event) => event.t === 0 && event.actor === 'a0' && event.kind === 'skill' && /Leczy się o/.test(event.text ?? ''));
        assert.match(start?.text ?? '', new RegExp(`: .+\\. Leczy się o ${Math.round(part * 100)}% obrażeń zadanych stworom\\.$`), `${id} ${kind}`);
        assert.ok(!result.events.some((event) => /Bez nikogo u boku/.test(event.text ?? '')), `${id} ${kind}`);
      }
    }
  });

  test('Leczenie razi (1487 B): alone, each heal of an Uzdrowiciel\'s form strikes the foe with the least HP by its share of the HP given back', () => {
    for (const [id, share] of Object.entries(SMITES)) {
      // Wounded at the start, so the healing has HP to give back (below a
      // fifth: since #508 the big heals wait for someone below a quarter);
      // the second foe has the least HP, and neither resists magic (#193,
      // `bare`) nor is weak to sacred.
      const healer = form(id);
      const enemies = [bare(sturdy('wolf', 60, 'e0')), { ...bare(sturdy('wolf', 60, 'e1')), hp: 300000 }];
      for (const foe of enemies) assert.ok(!foe.magicResist && !foe.weak?.sacred, foe.id);
      const result = fight(`smite:${id}`, [{ ...healer, hp: Math.round(healer.maxHp * 0.2) }], enemies);
      const smites = result.events.filter((event) => event.kind === 'smite');
      assert.ok(smites.length > 0, id);
      result.events.forEach((event, index) => {
        if (event.kind !== 'smite') return;
        // Right after the heal that gave the HP back, on the foe with the least HP.
        const heal = result.events[index - 1];
        assert.equal(heal.kind, 'heal', id);
        assert.equal(heal.actor, 'a0', id);
        assert.equal(event.actor, 'a0', id);
        assert.equal(event.target, 'e1', id);
        assert.equal(event.damage, Math.max(1, Math.round(heal.amount * share * POWER)), id);
        assert.match(event.text, new RegExp(`leczenie razi\\. .+ traci ${event.damage} HP\\.$`), id);
      });
      // Every heal of its own that gave HP back strikes.
      const heals = result.events.filter((event) => event.kind === 'heal' && event.actor === 'a0' && event.amount > 0);
      assert.equal(smites.length, heals.length, id);
      // As before 4.12.2026 none.
      const then = fight(`smite:${id}`, [{ ...form(id, without), hp: Math.round(healer.maxHp * 0.2) }], [bare(sturdy('wolf', 60, 'e0')), { ...bare(sturdy('wolf', 60, 'e1')), hp: 300000 }], without);
      assert.ok(!then.events.some((event) => event.kind === 'smite'), id);
    }
    // The Kapłan's line has Samotność, but its healing does not strike.
    const prophet = form('prophet');
    const quiet = fight('smite:prophet', [{ ...prophet, hp: Math.round(prophet.maxHp * 0.3) }], [sturdy('wolf', 60, 'e0')]);
    assert.ok(!quiet.events.some((event) => event.kind === 'smite'));
  });

  test('Leczenie razi: beside a companion its heals strike half as hard, beside another player\'s echo a quarter as hard', () => {
    const enemies = () => [bare(sturdy('wolf', 160, 'e0')), bare(sturdy('boar', 160, 'e1'))];
    for (const [id, share] of Object.entries(SMITES)) {
      const healer = form(id);
      const wounded = { ...healer, hp: Math.round(healer.maxHp * 0.3) };
      for (const [kind, mate] of [['companions', companion()], ['players', otherPlayer()]]) {
        const result = fight(`smite:${id}:${kind}`, [wounded, mate], enemies());
        const smites = result.events.filter((event) => event.kind === 'smite');
        assert.ok(smites.length > 0, `${id} ${kind}`);
        result.events.forEach((event, index) => {
          if (event.kind !== 'smite') return;
          const heal = result.events[index - 1];
          assert.equal(heal.kind, 'heal', `${id} ${kind}`);
          assert.equal(heal.actor, 'a0', `${id} ${kind}`);
          assert.equal(event.damage, Math.max(1, Math.round(heal.amount * (share * PARTS[kind]) * POWER)), `${id} ${kind}`);
        });
        // Every heal of its own that gave HP back strikes.
        assert.equal(smites.length, result.events.filter((event) => event.kind === 'heal' && event.actor === 'a0' && event.amount > 0).length, `${id} ${kind}`);
        // Samotność stays for a form with nobody at all on its side (1406 A).
        assert.ok(!result.events.some((event) => /Bez nikogo u boku/.test(event.text ?? '')), `${id} ${kind}`);
      }
    }
  });

  test("a companion of such a form beside its own character heals by its blows and strikes by its heals at the companions' part, beside another player's echo at the players' (#416)", () => {
    // The companion (marked as companionCombatant marks one, the form's
    // trait with it) of a Mistrz Łuku, wounded at the start. Before #416 its
    // own character counted as another player's echo: a quarter, not half.
    const owner = form('bow-master');
    const echo = { ...form('bow-master', content, 'a2'), id: 'a2' };
    const mate = (id) => {
      const unit = form(id, content, 'a1');
      // Below a fifth: since #508 the big heals wait for someone below a
      // quarter, and Sześć skrzydeł (#536) keeps it from losing much more.
      return { ...unit, id: 'a1', isPlayer: false, companion: true, hp: Math.round(unit.maxHp * 0.2) };
    };
    const sides = (id) => [
      ['companions', [owner, mate(id)]],
      ['players', [owner, mate(id), echo]],
    ];
    for (const [id, share] of Object.entries(STEALS)) {
      const maxHp = mate(id).maxHp;
      for (const [kind, allies] of sides(id)) {
        const part = share * PARTS[kind];
        const result = fight(`companion-steal:${id}:${kind}`, allies, [sturdy('wolf', 160, 'e0'), sturdy('boar', 160, 'e1')]);
        const drains = result.events.filter((event) => event.kind === 'drain' && event.actor === 'a1');
        assert.ok(drains.length > 0, `${id} ${kind}`);
        for (const drain of drains) {
          const index = result.events.indexOf(drain);
          const blow = result.events.slice(0, index).findLast((event) => event.actor === 'a1' && (event.kind === 'hit' || event.kind === 'crit'));
          assert.ok(blow && blow.t === drain.t, `${id} ${kind}`);
          assert.ok(drain.amount === Math.max(1, Math.round(blow.damage * part)) || drain.hp === maxHp, `${id} ${kind}: ${drain.amount} of ${blow.damage}`);
        }
        const start = result.events.find((event) => event.t === 0 && event.actor === 'a1' && event.kind === 'skill' && /Leczy się o/.test(event.text ?? ''));
        assert.match(start?.text ?? '', new RegExp(`: .+\\. Leczy się o ${Math.round(part * 100)}% obrażeń zadanych stworom\\.$`), `${id} ${kind}`);
      }
    }
    for (const [id, share] of Object.entries(SMITES)) {
      for (const [kind, allies] of sides(id)) {
        const result = fight(`companion-smite:${id}:${kind}`, allies, [bare(sturdy('wolf', 160, 'e0')), bare(sturdy('boar', 160, 'e1'))]);
        const smites = result.events.filter((event) => event.kind === 'smite' && event.actor === 'a1');
        assert.ok(smites.length > 0, `${id} ${kind}`);
        result.events.forEach((event, index) => {
          if (event.kind !== 'smite' || event.actor !== 'a1') return;
          const heal = result.events[index - 1];
          assert.equal(heal.kind, 'heal', `${id} ${kind}`);
          assert.equal(heal.actor, 'a1', `${id} ${kind}`);
          assert.equal(event.damage, Math.max(1, Math.round(heal.amount * (share * PARTS[kind]) * POWER)), `${id} ${kind}`);
        });
      }
    }
  });

  test('alone against creatures every blow of the form is that share stronger, from the first one, and the fight says so', () => {
    for (const [id, share] of Object.entries(SHARES)) {
      const enemies = () => [sturdy('wolf', 60, 'e0')];
      const now = fight(`alone:${id}`, [form(id)], enemies());
      const then = fight(`alone:${id}`, [form(id, without)], enemies(), without);
      const [blow] = ownBlows(now);
      const [before] = ownBlows(then);
      assert.ok(blow && before, id);
      // The same draws: the same blow, that share stronger (rounded).
      assert.equal(blow.t, before.t, id);
      assert.ok(Math.abs(blow.damage - before.damage * (1 + share)) <= 1 + share, `${id}: ${blow.damage} vs ${before.damage}`);
      const start = now.events.find((event) => event.t === 0 && event.actor === 'a0' && /Bez nikogo u boku/.test(event.text ?? ''));
      assert.ok(start, id);
      assert.ok(start.text.includes(`o ${Math.round(share * 100)}% więcej obrażeń`), start.text);
      assert.ok(!then.events.some((event) => /Bez nikogo u boku/.test(event.text ?? '')), id);
    }
  });

  test('beside a companion or another player\'s echo Samotność adds nothing (1406 A)', () => {
    // The forms with Samotność alone fight beside others as before it.
    const enemies = () => [sturdy('wolf', 160, 'e0'), sturdy('boar', 160, 'e1')];
    for (const id of Object.keys(SHARES).filter((one) => !SMITES[one] && !STEALS[one])) {
      for (const mate of [companion, otherPlayer]) {
        const beside = fight(`mates:${id}`, [form(id), mate()], enemies());
        const before = fight(`mates:${id}`, [form(id, without), mate(without)], enemies(), without);
        assert.deepEqual(beside.events, before.events, id);
        assert.deepEqual(beside.units, before.units, id);
      }
    }
  });

  test('in a duel of the Arena Samotność works at a quarter (1709 A): from the first blow a quarter of the share stronger, and the opening line names the foes', () => {
    // Before 12.12.2026 a duel went exactly as without the trait. The first
    // blow: on the rival, or on a summon of the rival's that takes it.
    const firstBlow = (events) => events.find((event) => event.actor === 'a0' && event.target === 'e0' && (event.kind === 'hit' || event.kind === 'crit' || (event.kind === 'summon' && event.state === 'hit')));
    for (const [classId, path, level] of [['cleric', null, 254], ['cleric', 'blessing', 254], ['cleric', null, 300], ['cleric', 'blessing', 400]]) {
      for (const rival of ['warrior', 'mage']) {
        const duel = (data) => {
          const attacker = playerOf('realistic', classId, level, data, 0, path);
          const defender = playerOf('realistic', rival, level, data, 1);
          return arenaDuel({ attacker: { ...attacker, name: 'Kleryk' }, defender: { ...defender, name: 'Rywal' }, seed: `alone-duel:${path}:${level}:${rival}` }, data).fight.events;
        };
        const id = playerOf('realistic', classId, level, content, 0, path).character.evolution;
        assert.ok(SHARES[id], `${path} ${level}`);
        const share = SHARES[id] * SOLO;
        const [now, then] = [duel(content), duel(without)];
        const start = now.find((event) => event.t === 0 && event.actor === 'a0' && /Bez nikogo u boku/.test(event.text ?? ''));
        assert.match(start?.text ?? '', new RegExp(`\\. Bez nikogo u boku zadaje przeciwnikom o ${Math.round(share * 100)}% więcej obrażeń`), `${id} ${rival}`);
        assert.ok(!now.some((event) => /stworom/.test(event.text ?? '')), `${id} ${rival}`);
        assert.ok(!then.some((event) => /Bez nikogo u boku/.test(event.text ?? '')), `${id} ${rival}`);
        // The same draws up to it: the first blow a quarter of the share stronger.
        assert.equal(firstBlow(now).t, firstBlow(then).t, `${id} ${rival}`);
        assert.ok(Math.abs(firstBlow(now).damage - firstBlow(then).damage * (1 + share)) <= 1 + share, `${id} ${rival}: ${firstBlow(now).damage} vs ${firstBlow(then).damage}`);
      }
    }
  });

  test('alone on the Postrach Krainy and the Bestia Gildii nothing changes; in the Wieża Solo and on an exploration it does (1407 B)', () => {
    // The Święty and the Prorok of level 254 and the Archanioł of level 300,
    // the realistic player alone, each fight with and without `alone`.
    const said = (lines) => lines.some((line) => /Bez nikogo u boku/.test(line ?? ''));
    const firstBlow = (events) => events.find((event) => event.actor === 'a0' && (event.kind === 'hit' || event.kind === 'crit') && String(event.target).startsWith('e'));
    for (const [path, level] of [[null, 254], ['blessing', 254], [null, 300]]) {
      const one = (data) => {
        const { character, equipped } = playerOf('realistic', 'cleric', level, data, 0, path);
        return { character, equipped, name: 'Kleryk' };
      };
      const form = one(content).character.evolution;
      const share = SHARES[form];
      assert.ok(share, form);
      // The Bestia Gildii: a lair's champion with HP to spare.
      const lair = beastLairs(content)[3];
      const beast = { monsterId: lair.champion, areaId: lair.id, level, hp: 1e9, maxHp: 1e9 };
      const onBeast = (data, extra = {}) => guildBeastFight({ ...one(data), beast, seed: `alone-beast:${form}`, ...extra }, data);
      assert.deepEqual(onBeast(content), onBeast(without), `the Bestia Gildii: ${form}`);
      assert.ok(!said(onBeast(content).log), form);
      // A guardian of the Wyprawa Gildii is fought the same way and, as the
      // server calls it, without the bonus too (1407 B); the engine's switch
      // still gives it where a caller asks for it.
      const guardian = onBeast(content, { soloBonus: true });
      assert.ok(said(guardian.log), form);
      assert.ok(guardian.damage > onBeast(without, { soloBonus: true }).damage, `the switch: ${form}`);
      // The Postrach Krainy of the level's band, attacked alone.
      const bands = worldBossBands(content);
      const band = bands.find((each) => level <= each.maxLevel) ?? bands.at(-1);
      const boss = { id: band.boss.id, region: band.region, level: bandLevel(band, level), hp: 1e12, maxHp: 1e12 };
      const onBoss = (data) => worldBossFight({ ...one(data), boss, seed: `alone-boss:${form}` }, data);
      assert.deepEqual(onBoss(content), onBoss(without), `the Postrach Krainy: ${form}`);
      assert.ok(!said(onBoss(content).log), form);
      // The Wieża Solo: the same floor and draws, the share more from the first blow.
      const climb = (data) => towerFight({ ...one(data), floor: 150, seed: `alone-floor:${form}` }, data).fights[0].events;
      const [now, then] = [climb(content), climb(without)];
      assert.ok(said(now.map((event) => event.text)) && !said(then.map((event) => event.text)), `the Wieża Solo: ${form}`);
      assert.equal(firstBlow(now).t, firstBlow(then).t, form);
      assert.ok(Math.abs(firstBlow(now).damage - firstBlow(then).damage * (1 + share)) <= 1 + share, `the Wieża Solo: ${form}`);
      // An exploration without companions of the newest place: its first
      // fight says it and strikes the share harder.
      const area = newestArea(level, content);
      const explore = (data) => {
        const { character, equipped, name } = one(data);
        const local = withArea(area, data);
        const hp = playerCombatant({ character, equipped, name, area }, local).maxHp;
        return simulateHunt({ character, equipped, hp, name, areaId: area.id, minutes: 60, seed: `alone-hunt:${form}` }, local).fights[0].events;
      };
      const [walk, before] = [explore(content), explore(without)];
      assert.ok(said(walk.map((event) => event.text)) && !said(before.map((event) => event.text)), `the exploration: ${form}`);
      assert.equal(firstBlow(walk).t, firstBlow(before).t, form);
      assert.ok(Math.abs(firstBlow(walk).damage - firstBlow(before).damage * (1 + share)) <= 1 + share, `the exploration: ${form}`);
    }
  });

  test('on an exploration with companions the Święty\'s heals strike and the Pogromca Demonów\'s blows heal, half as much, with no Samotność (4.12.2026)', () => {
    // The realistic player of level 254 with its two companions, an hour on
    // the newest place, with and without the traits, setting out with a
    // third of its HP, so its heals and blows have HP to give back. Four
    // trips each: one trip shows a heal or a blow that heals only a few
    // times, or not at all when its companions kill first (the Łucznik's
    // stronger since 0.6.95).
    for (const [path, kind] of [[null, 'smite'], ['exorcism', 'drain']]) {
      const area = newestArea(254, content);
      const trip = (data) => {
        const local = withArea(area, data);
        const one = playerOf('realistic', 'cleric', 254, local, 0, path);
        const companions = companionsOf(one.plan, 254, 0, local);
        assert.equal(companions.length, 2, String(path));
        const hp = Math.round(playerCombatant({ character: one.character, equipped: one.equipped, name: 'Kleryk', area }, local).maxHp / 3);
        return ['', ':2', ':3', ':4'].flatMap((tail) =>
          simulateHunt({ character: one.character, equipped: one.equipped, hp, name: 'Kleryk', areaId: area.id, minutes: 60, seed: `solo-mates:${path}${tail}`, companions }, local).fights.flatMap((one) => one.events),
        );
      };
      const [now, then] = [trip(content), trip(without)];
      assert.ok(now.some((event) => event.kind === kind && event.actor === 'a0'), String(path));
      assert.ok(!then.some((event) => event.kind === kind && event.actor === 'a0'), String(path));
      assert.ok(!now.some((event) => /Bez nikogo u boku/.test(event.text ?? '')), String(path));
      // The Pogromca's fights say the heal at the start.
      if (kind === 'drain') assert.ok(now.some((event) => event.t === 0 && event.actor === 'a0' && /Leczy się o 10% obrażeń zadanych stworom\.$/.test(event.text ?? '')), String(path));
    }
  });

  test('Ciosy leczą (1489 B): in a duel of the Arena at a quarter (1709 A), on the Postrach Krainy and on the Bestia Gildii not at all; in the Wieża Solo the Pogromca Demonów and the Mściciel Niebios heal by their blows', () => {
    const said = (lines) => lines.some((line) => /Leczy się o \d+% obrażeń zadanych stworom/.test(line ?? ''));
    for (const level of [254, 300]) {
      const one = (data) => {
        const { character, equipped } = playerOf('realistic', 'cleric', level, data, 0, 'exorcism');
        return { character, equipped, name: 'Kleryk' };
      };
      const id = one(content).character.evolution;
      assert.ok(STEALS[id] && !SHARES[id], id);
      for (const rival of ['warrior', 'mage']) {
        const duel = (data) => {
          const attacker = playerOf('realistic', 'cleric', level, data, 0, 'exorcism');
          const defender = playerOf('realistic', rival, level, data, 1);
          return arenaDuel({ attacker: { ...attacker, name: 'Kleryk' }, defender: { ...defender, name: 'Rywal' }, seed: `steal-duel:${level}:${rival}` }, data).fight.events;
        };
        // Its blows heal it by a quarter of its share, never more (the
        // duels' fading heals may give less), and the start says so; before
        // 12.12.2026 a duel went exactly as without the trait.
        const part = STEALS[id] * SOLO;
        const [now, then] = [duel(content), duel(without)];
        const drains = now.filter((event) => event.kind === 'drain' && event.actor === 'a0');
        assert.ok(drains.length > 0, `${id} ${rival}`);
        for (const drain of drains) {
          const blow = now.slice(0, now.indexOf(drain)).findLast((event) => event.actor === 'a0' && (event.kind === 'hit' || event.kind === 'crit'));
          assert.ok(blow && blow.t === drain.t, `${id} ${rival}`);
          assert.ok(drain.amount > 0 && drain.amount <= Math.max(1, Math.round(blow.damage * part)), `${id} ${rival}: ${drain.amount} of ${blow.damage}`);
        }
        assert.ok(!then.some((event) => event.kind === 'drain' && event.actor === 'a0'), `${id} ${rival}`);
        assert.ok(now.some((event) => event.t === 0 && event.actor === 'a0' && new RegExp(`\\. Leczy się o ${Math.round(part * 100)}% zadanych obrażeń\\.$`).test(event.text ?? '')), `${id} ${rival}`);
        assert.ok(!said(now.map((event) => event.text)), `${id} ${rival}`);
      }
      const lair = beastLairs(content)[3];
      const beast = { monsterId: lair.champion, areaId: lair.id, level, hp: 1e9, maxHp: 1e9 };
      const onBeast = (data) => guildBeastFight({ ...one(data), beast, seed: `steal-beast:${id}` }, data);
      assert.deepEqual(onBeast(content), onBeast(without), `the Bestia Gildii: ${id}`);
      assert.ok(!said(onBeast(content).log), id);
      const bands = worldBossBands(content);
      const band = bands.find((each) => level <= each.maxLevel) ?? bands.at(-1);
      const boss = { id: band.boss.id, region: band.region, level: bandLevel(band, level), hp: 1e12, maxHp: 1e12 };
      const onBoss = (data) => worldBossFight({ ...one(data), boss, seed: `steal-boss:${id}` }, data);
      assert.deepEqual(onBoss(content), onBoss(without), `the Postrach Krainy: ${id}`);
      assert.ok(!said(onBoss(content).log), id);
      // The Wieża Solo: it says so at the start, and its blows heal it. On
      // floor 200: on floor 150 the Mściciel of level 300 kills its
      // creatures before they wound it since 0.7.2 (1640 D), so its blows
      // have nothing to heal.
      const climb = (data) => towerFight({ ...one(data), floor: 200, seed: `steal-floor:${id}` }, data).fights[0].events;
      const [now, then] = [climb(content), climb(without)];
      assert.ok(said(now.map((event) => event.text)) && !said(then.map((event) => event.text)), `the Wieża Solo: ${id}`);
      assert.ok(now.some((event) => event.kind === 'drain' && event.actor === 'a0'), id);
      assert.ok(!then.some((event) => event.kind === 'drain' && event.actor === 'a0'), id);
    }
  });

  test('the Pogromca Demonów and the Prorok of level 265 and the Mściciel Niebios of level 300 win floors of the Wieża Solo they lost before (1489 B)', () => {
    // Measured (4.12.2026) as below, 16 fights each, before → now: the
    // Pogromca on floor 200 (Bazyliszek, Rokita, Stolem) 0 → 14, the Prorok
    // there 3 → 14, the Mściciel on floor 250 (Świętowit, Łuskowiec, Jętka)
    // 2 → 14. The forms of the other classes of those levels reach about
    // floor 205 (level 265) and 245 (level 300) (1488 A). Since the forms'
    // own multipliers (1495 A, 8.12.2026) the Pogromca is weaker and the
    // Prorok stronger: on floor 200 the Pogromca wins 10 (the other classes'
    // main paths 9, 16, 12 and 0) and the Prorok 10 even without it, so
    // floor 212 (Nosorożec włochaty, Blask, Wykrotnik, Dwugłowiec; level
    // 261) took its place there: the Pogromca 0 → 16, the Prorok 4 → 15. The
    // Mściciel on floor 250: 2 → 14. Since Wola gives Odporność na magię
    // (1587 A, 9.12.2026) the Prorok wins 11 there even without it, so its
    // floor is 215 (Suchotnik, Rekin, Herold Wyraju, Ropucha; level 264): 4
    // → 15. Since the armour items' own Odporność na magię (#203, 9.12.2026)
    // it wins 10 there even without it, so its floor is 217 (Bęben Burzy,
    // Łasica; level 266): 4 → 16. Since Wola gives 2 Odporności na magię a
    // point and the Prorok's Wielkie błogosławieństwo grew (1640 D,
    // 10.12.2026) it wins 9 there even without it, so its floor is 220
    // (Kikimora, Wiedźma; level 269): 5 → 15. So does the Mściciel on floor
    // 250, its Słup światła grown by a quarter, so its floor is 268
    // (Pokrzyk, Jeleń; level 317): 5 → 16. Since the armour items give about
    // as much Odporność na magię as Pancerz and the spells pierce 70% of it
    // (1686 A, 11.12.2026) the creatures' magic wounds the Kleryk less, and
    // the Prorok wins 9 to 16 fights of 16 on every floor up to 247 even
    // without it, so its floor is 256 (Zjawa, Jenot, Kurhannik, Jutrobóg;
    // level 305): 3 → 16. The
    // Pogromca on floor 212 (0 → 16) and the Mściciel on floor 268 (5 → 16)
    // stay. Since the spells strike half as hard again instead of their
    // pierce (1689 A, 0.7.26) all three counts stay. Without the
    // Encyklopedia's trophies (#295, 1758 A) the Prorok's becomes 2 → 16,
    // the other two stay. Since every skill is designed anew (#414, 0.7.90)
    // the Prorok wins only 7 on floor 256, so its floor is 253 (Słonik,
    // Latawiec, Poczwara, Jemiołak, Promień; level 302): 0 → 15; the
    // Mściciel on floor 268: 5 → 16. Since the balance of all the forms
    // (22.12.2026) the floors are 207 (0 → 16), 220 (0 → 16) and 278 (7 →
    // 16).
    for (const [path, level, floor] of [['exorcism', 265, 207], ['blessing', 265, 220], ['exorcism', 300, 278]]) {
      const wins = (data) => {
        let won = 0;
        for (let i = 0; i < 16; i++) {
          const { character, equipped } = playerOf('realistic', 'cleric', level, data, i % 8, path);
          if (towerFight({ character, equipped, name: 'Wspinacz', floor, seed: `steal-tower:${path}:${i}` }, data).result === 'success') won += 1;
        }
        return won;
      };
      const [now, then] = [wins(content), wins(without)];
      assert.ok(now >= 12 && now >= then + 8, `${path} ${level}: ${now} wins of 16, before ${then}`);
    }
  });

  test("at level 254 the Święty and the Prorok beat the Wieża Solo's floor 206 (level 255) far more often than before", () => {
    // Measured first in the towers of before, on the Rarog's floor 200
    // (level 249), 25 fights a draw of the gear over the 8 draws: the
    // Święty 8% → 94%, the Prorok 21% → 90%, the other classes' forms 77%
    // (median). In the endless towers (DECISIONS.md, "Nowe Wieże:
    // przebudowa") floor 200 has three champions at once, which nobody of
    // level 254 beats (the curve 1397 C reaches about floor 190 there), so
    // floor 199, the last before it, took its place: the other classes'
    // paths won it 63% (median, 8 fights each), the Święty 8 → 16 fights of
    // 16, the Prorok 0 → 13. Prawia's lands draw every floor again, and on
    // the new floor 199 (Nartnik, Ul, Słońca Poboczne, Gwiazdarz) the Prorok
    // wins only 2 of 16 even so; the nearest floor on which both win far
    // more often is 204 (Barciak, Portret, Gnatojad): the other classes'
    // paths 44%, the Święty 3 → 16, the Prorok 0 → 12. Here 16 fights each,
    // up to #295 with the Encyklopedia's trophies for the floor's creatures
    // of the lands the character had reached (towerMet, 1399 A), as the
    // realistic player had them. Since the forms' own multipliers (1495 A, 8.12.2026)
    // both are stronger, and on floor 204 the Święty wins 10 of 16 even
    // without it, so floor 215 (Suchotnik, Rekin, Herold Wyraju, Ropucha;
    // level 264, below the class level 270 of the realistic Kleryk of level
    // 254) took its place: the Święty 3 → 16, the Prorok 1 → 14. Since Wola
    // gives Odporność na magię (1587 A, 9.12.2026) the Prorok wins 11 there
    // even without it, so floor 206 (Wężowa Panna, Słońca Poboczne; level
    // 255) took its place: the Święty 0 → 16, the Prorok 0 → 15. Since the
    // armour items give about as much Odporność na magię as Pancerz and the
    // spells pierce 70% of it (1686 A, 11.12.2026) the creatures' magic
    // wounds the Kleryk less: there the Święty wins 13 and the Prorok 14 even
    // without it, and the nearest floors on which both win far more often
    // with it are 250 (the Prorok only 4 → 14) and 254 (Orzeł, Łasica; level
    // 303), which took its place: the Święty 0 → 16, the Prorok 1 → 16.
    // Since the spells strike half as hard again instead of their pierce
    // (1689 A, 0.7.26) both counts stay. Without the Encyklopedia's trophies
    // (#295, 1758 A): the Święty 0 → 15, the Prorok 0 → 15. Since every
    // skill is designed anew (#414, 0.7.90) the Święty wins only 5 there and
    // the Prorok 10, and floor 253 (Słonik, Latawiec, Poczwara, Jemiołak,
    // Promień; level 302) took its place: the Święty 0 → 16, the Prorok 0 →
    // 16. Since the balance of all the forms (22.12.2026) floor 206 again
    // (level 255): both 0 → 16.
    const floor = 206;
    for (const path of [null, 'blessing']) {
      const wins = (data) => {
        let won = 0;
        for (let i = 0; i < 16; i++) {
          const { character, equipped } = playerOf('realistic', 'cleric', 254, data, i % 8, path);
          if (towerFight({ character, equipped, name: 'Wspinacz', floor, seed: `alone-tower:${path}:${i}` }, data).result === 'success') won += 1;
        }
        return won;
      };
      const [now, then] = [wins(content), wins(without)];
      assert.ok(now >= 12 && now >= then + 8, `${path ?? 'main'}: ${now} wins of 16, before ${then}`);
    }
  });
});
