// The Arena in the Osada (src/engine/pvp-arena.js, src/server/pvp-arena.js;
// the author's 762 A): its rules in the engine (the unlock, the duel's
// determinism, both sides with exactly what is on their cards (1495 A), by
// the rules of every other fight and none of its own (26.12.2026): the
// level's Zahartowanie, the heals and shields that fade, the reflection's
// cap and the summons; its move limit and judge (the share of its own HP
// each side has left, 1632 C) and draw, the forms evened out and the better
// gear winning, the ratings, the season, the rivals and their draws anew, a
// defence's log from the defender's side and the rewards) and through the
// API (the 25th level, five fights a day, rivals never of the player's own
// account, "Losuj innych" five times a day and only when it brings someone
// new (874), both ratings moved, the defender's last defences, new once,
// each with its log for the defender alone (875), the week's table frozen
// once and its reward claimed once, the season's move, a character's Arena
// gone with it), and nothing of it where ARENA is off.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  arenaDay,
  arenaDuel,
  arenaReward,
  arenaRewardItem,
  arenaRewardTiers,
  arenaSeason,
  arenaWeek,
  arenaWinGold,
  canUse,
  championItemRarityFrom,
  createRng,
  defenderFight,
  drawRivals,
  combatantView,
  duelSeason,
  duelist,
  expectedChange,
  expectedScore,
  exploringHourGold,
  fightOdds,
  hardening,
  judgeShare,
  leagueShare,
  monsterCombatant,
  playerCombatant,
  ratingChanges,
  ratingStakes,
  rerollsLeft,
  seasonRating,
  seriesRival,
  simulateFight,
  unlockMessages,
} from '../src/engine/index.js';
import { measure, measureEdge } from '../tools/pvp-arena-sim.mjs';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.settlement.arena;
const fighter = (classId, level, name, set = 0, path = null) => ({ ...playerOf('realistic', classId, level, content, set, path), name });
// The content with other numbers of every fight (balance.json combat), and of
// the duels' judge alone (settlement.json arena.duel).
const withCombat = (combat) => ({ ...content, balance: { ...content.balance, combat: { ...content.balance.combat, ...combat } } });
const withJudge = (combat, drawMargin) => ({ ...withCombat(combat), settlement: { ...content.settlement, arena: { ...rules, duel: { ...rules.duel, drawMargin } } } });
// A unit that only strikes, and cannot fall.
const plainUnit = (unit) => ({ ...unit, skills: [], feat: undefined, maxHp: 1e9, hp: 1e9 });

describe("the Arena's rules", () => {
  test('it opens at the 25th level of the character, its System message only where the Arena is on', () => {
    const unlock = content.unlocksById.arena;
    assert.equal(unlock.level, 25);
    assert.equal(unlock.feature, 'arena');
    assert.ok(!unlockMessages(25, content).includes(unlock.message));
    assert.ok(unlockMessages(25, { ...content, features: ['arena'] }).includes(unlock.message));
    const place = content.settlement.places.find((one) => one.id === 'arena');
    assert.equal(place.feature, 'arena');
  });

  test('a duel is the same for the same characters and seed, and the seed draws it', () => {
    const attacker = fighter('warrior', 60, 'Ala');
    const defender = fighter('mage', 62, 'Bolek', 1);
    const first = arenaDuel({ attacker, defender, seed: 'seed-1' }, content);
    assert.deepEqual(arenaDuel({ attacker, defender, seed: 'seed-1' }, content), first);
    const others = Array.from({ length: 8 }, (_, index) => arenaDuel({ attacker, defender, seed: `seed-${index + 2}` }, content));
    assert.ok(others.some((duel) => JSON.stringify(duel.fight.events) !== JSON.stringify(first.fight.events)));
    // The two characters alone, one on each side, as their playback shows them.
    assert.equal(first.fight.allies.length, 1);
    assert.equal(first.fight.enemies.length, 1);
    assert.equal(first.fight.enemies[0].classId, 'mage');
    assert.ok(['win', 'loss', 'draw'].includes(first.result));
    assert.equal(first.fight.won, first.result === 'win' ? true : first.result === 'loss' ? false : null);
  });

  test('both sides fight with exactly what is on their cards, their HP and their blows too, without potions or companions (1495 A, #469, 26.12.2026)', () => {
    const attacker = fighter('cleric', 140, 'Ala');
    const defender = fighter('shadow', 160, 'Bolek');
    const duel = arenaDuel({ attacker, defender, seed: 'hp' }, content);
    for (const [view, one, rival, id, side] of [
      [duel.fight.allies[0], attacker, defender, 'a0', 'ally'],
      [duel.fight.enemies[0], defender, attacker, 'e0', 'enemy'],
    ]) {
      const card = playerCombatant({ ...one, id, side }, content);
      // The HP on the card (#469; from 1495 A it was the card's times the
      // duel's tempo).
      assert.equal(view.maxHp, card.maxHp);
      // Every other stat as on the card: the armour (until 1495 A it counted
      // at a share, 772) and, since 26.12.2026, the blows (#469 made them
      // weaker by the tempo, which is gone).
      assert.equal(view.armor, Math.round(card.armor));
      assert.deepEqual(view, combatantView(card, playerCombatant({ ...rival }, content), content));
      // What its level takes off every blow at it (Zahartowanie), told in
      // the participants' table.
      assert.equal(view.hardened, Math.round((1 - 1 / hardening(view.level, content.balance)) * 100));
      assert.ok(view.hardened > 0);
      // The side is the character as any other fight takes it, whole.
      const unit = duelist(one, id, side, content);
      assert.deepEqual(unit, card);
      assert.equal(unit.hp, unit.maxHp);
    }
    assert.ok(duel.fight.events.every((event) => event.kind !== 'potion'));
  });

  test("a duel has no rules of its own: the same fight, blow for blow, as the two characters would have anywhere (26.12.2026)", () => {
    // The author: „Nie może być tak, że Arena ma jakieś specjalne zasady,
    // wszystko musi być takie samo wszędzie”. The data keep only the judge's
    // draw margin. Gone with the rest: the tempo of the blows, the 100 moves,
    // the fading heals, the summons of the first three forms at 70%, a
    // quarter of the Klerycy's traits, and long before them the magic up to
    // 1.38 times stronger (0.6.77, taken back in 0.6.79).
    assert.deepEqual(rules.duel, { drawMargin: 0.02 });
    // A caster, a summoner, healers and those who strike with weapons, up to
    // the forms of the third stage.
    for (const [one, two] of [
      [fighter('mage', 100, 'Ala'), fighter('warrior', 104, 'Bolek', 1)],
      [fighter('cleric', 60, 'Ala'), fighter('archer', 60, 'Bolek')],
      [fighter('shadow', 246, 'Ala', 0, 'poisoned-blade'), fighter('cleric', 250, 'Bolek', 1)],
      [fighter('archer', 210, 'Ala'), fighter('mage', 200, 'Bolek')],
    ]) {
      for (const seed of ['a', 'b', 'c']) {
        const duel = arenaDuel({ attacker: one, defender: two, seed }, content);
        const anywhere = simulateFight({
          allies: [playerCombatant({ ...one, id: 'a0', side: 'ally' }, content)],
          enemies: [playerCombatant({ ...two, id: 'e0', side: 'enemy' }, content)],
          rng: createRng(`arena:${seed}`),
          content,
          record: true,
        });
        assert.equal(duel.moves, anywhere.actions);
        // The judge's words alone may come after the fight's.
        assert.deepEqual(duel.fight.events.filter((event) => event.kind !== 'limit'), anywhere.events);
      }
    }
  });

  test("Zahartowanie: a character's level takes the same share off every blow of another player's, a creature of that level or above strikes through the whole of it and no harder, a lower one is weaker (26.12.2026)", () => {
    // It took the place of the duels' own tempo (1495 A, #469), with the
    // same numbers.
    const { balance } = content;
    const { curve } = balance.combat.hardening;
    // The curve: as its first point below it, as its last past it, straight
    // between, and never less for a higher level.
    assert.equal(curve[0][1], 1);
    assert.equal(hardening(1, balance), 1);
    assert.equal(hardening(1000, balance), curve.at(-1)[1]);
    for (let i = 1; i < curve.length; i++) {
      const [[fromLevel, from], [toLevel, to]] = [curve[i - 1], curve[i]];
      assert.ok(toLevel > fromLevel && to >= from, 'the curve goes up by level');
      assert.ok(Math.abs(hardening((fromLevel + toLevel) / 2, balance) - (from + to) / 2) < 1e-9);
    }
    // The blows of the same foe at a character of level 160 and at the same
    // one without it, by the same dice.
    const level = 160;
    const target = plainUnit(playerCombatant(fighter('warrior', level, 'Ala'), content));
    const blows = (foe, one) =>
      simulateFight({ allies: [one], enemies: [foe], rng: createRng('zahartowanie'), content, record: true, maxActions: 40 })
        .events.filter((event) => (event.kind === 'hit' || event.kind === 'crit') && event.actor === 'e0')
        .map((event) => event.damage);
    const times = (foe, factor) => {
      const [hard, soft] = [blows(foe, target), blows(foe, { ...target, hardened: undefined })];
      assert.ok(hard.length >= 5 && hard.length === soft.length, `${hard.length} blows and ${soft.length}`);
      hard.forEach((damage, i) => assert.ok(Math.abs(damage - soft[i] * factor) <= (1 + factor) / 2, `${damage} against ${soft[i]} × ${factor}`));
    };
    const own = hardening(level, balance);
    assert.ok(own > 1);
    // Another player's, by arrow or by spell: so many times weaker.
    for (const classId of ['archer', 'mage']) times(plainUnit(duelist(fighter(classId, level, 'Bolek'), 'e0', 'enemy', content)), 1 / own);
    // A creature's of the character's own level or above: whole, as before it.
    // A lower one's is weaker, by what its own level lacks.
    for (const beast of [60, 100, level, 250]) times(plainUnit(monsterCombatant({ monsterId: 'boar', level: beast, id: 'e0' }, content)), Math.min(1, hardening(beast, balance) / own));
  });

  test("after the move limit the judge ends the duel: the bigger share of its own HP left wins, about as much is a draw (1496 A, 1632 C)", () => {
    const attacker = fighter('warrior', 100, 'Ala');
    const defender = fighter('cleric', 100, 'Bolek');
    // No move at all: both whole, a draw, and the judge's words close the log.
    const none = arenaDuel({ attacker, defender, seed: 'limit' }, withCombat({ maxActions: 0 }));
    assert.equal(none.limit, true);
    assert.deepEqual(none.shares, { attacker: 1, defender: 1 });
    assert.equal(none.result, 'draw');
    assert.equal(none.fight.draw, true);
    assert.equal(none.fight.won, null);
    assert.equal(none.fight.events.at(-1).kind, 'limit');
    assert.match(none.fight.events.at(-1).text, /prawie tyle samo HP/);
    // A few moves: whoever has the bigger share of its own HP left wins,
    // and the judge's words give both shares.
    let judged = 0;
    for (const seed of ['a', 'b', 'c', 'd']) {
      const duel = arenaDuel({ attacker, defender, seed }, withJudge({ maxActions: 3 }, 0));
      if (!duel.limit) continue;
      judged += 1;
      assert.equal(duel.moves, 3);
      const { attacker: mine, defender: theirs } = duel.shares;
      assert.equal(duel.result, mine === theirs ? 'draw' : mine > theirs ? 'win' : 'loss');
      if (duel.result === 'draw') continue;
      const percent = (share) => Math.max(0, Math.round(share * 100));
      const [ahead, more, less] = duel.result === 'win' ? ['Ala', mine, theirs] : ['Bolek', theirs, mine];
      assert.equal(duel.fight.events.at(-1).text, `Po 3 ruchach walkę kończy sędzia: postaci ${ahead} zostało więcej HP (${percent(more)}% wobec ${percent(less)}%).`);
    }
    assert.ok(judged > 0);
    // Within drawMargin it is a draw.
    const wide = arenaDuel({ attacker, defender, seed: 'a' }, withJudge({ maxActions: 3 }, 1));
    assert.equal(wide.result, 'draw');
    // The moves are every fight's (balance.json combat.maxActions; 100 of
    // the duels' own until 26.12.2026).
    assert.equal(content.balance.combat.maxActions, 300);
  });

  test("the judge looks only at the HP bars: what a side's summons took does not count (1632 C)", () => {
    // Its HP left of its whole HP.
    const fight = { units: [{ id: 'a0', hp: 600 }, { id: 'e0', hp: 300 }] };
    assert.equal(judgeShare(fight, [{ id: 'a0', maxHp: 1000 }]), 0.6);
    assert.equal(judgeShare(fight, [{ id: 'e0', maxHp: 1000 }]), 0.3);
    // A side of several: their HP left together of their HP together.
    assert.equal(judgeShare({ units: [{ id: 'a0', hp: 100 }, { id: 'a1', hp: 500 }] }, [{ id: 'a0', maxHp: 1000 }, { id: 'a1', maxHp: 1000 }]), 0.3);
    // A fallen side has nothing left.
    assert.equal(judgeShare({ units: [{ id: 'a0', hp: -5 }] }, [{ id: 'a0', maxHp: 1000 }]), 0);
    // A Licz (Armia umarłych) against a boar that cannot fall: its summons
    // take blows, and the judge still counts only its own HP bar.
    const one = fighter('shadow', 246, 'Licz', 0, 'poisoned-blade');
    const unit = duelist(one, 'a0', 'ally', content);
    const boar = { ...monsterCombatant({ monsterId: 'boar', level: 246, id: 'e0' }, content), hp: 1e9, maxHp: 1e9 };
    const result = simulateFight({ allies: [unit], enemies: [boar], rng: createRng('summon-took'), content, record: true, maxActions: 40 });
    assert.ok(result.events.some((event) => event.kind === 'summon' && event.state === 'hit' && event.target === 'a0'));
    const left = result.units.find((/** @type {{ id: string }} */ each) => each.id === 'a0').hp;
    assert.equal(judgeShare(result, [unit]), Math.max(0, left) / unit.maxHp);
    // In a duel the judge's words give the shares of the bars and name no summons.
    const licz = fighter('shadow', 246, 'Licz', 0, 'poisoned-blade');
    const percent = (/** @type {number} */ share) => Math.max(0, Math.round(share * 100));
    let judged = 0;
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const duel = arenaDuel({ attacker: licz, defender: fighter('warrior', 246, 'Bolek'), seed }, withCombat({ maxActions: 30 }));
      if (!duel.limit) continue;
      judged += 1;
      const words = duel.fight.events.at(-1).text;
      assert.doesNotMatch(words, /przywoła/);
      if (duel.result === 'draw') {
        assert.equal(words, 'Po 30 ruchach walkę kończy sędzia: obu postaciom zostało prawie tyle samo HP, więc jest remis.');
        continue;
      }
      const { attacker: mine, defender: theirs } = duel.shares;
      const [ahead, more, less] = duel.result === 'win' ? ['Licz', mine, theirs] : ['Bolek', theirs, mine];
      assert.equal(words, `Po 30 ruchach walkę kończy sędzia: postaci ${ahead} zostało więcej HP (${percent(more)}% wobec ${percent(less)}%).`);
    }
    assert.ok(judged > 0);
  });

  test('in every fight the heals fade from the 20th move on and are gone from the 70th, a duel or not (1498 A; everywhere since 26.12.2026)', () => {
    // A side that heals a share of its HP at each of its moves (a spring's
    // `regen`), far from full, against a foe that cannot fall. Since #414
    // the share is of the HP the side has in the fight.
    const card = playerCombatant(fighter('warrior', 40, 'Ala'), content);
    const unit = { ...card, skills: [], maxHp: 1e6, hp: 5e5, regen: 0.0001 };
    const heals = (foe, healFade) => {
      const { events } = simulateFight({ allies: [{ ...unit }], enemies: [foe], rng: createRng('heal-fade'), content: withCombat({ healFade }), record: true, maxActions: 100 });
      return events.filter((event) => event.kind === 'drain' && event.actor === 'a0' && event.target === 'a0').map((event) => event.amount);
    };
    const { healFade } = content.balance.combat;
    assert.deepEqual(healFade, { from: 20, perMove: 0.02 });
    // A creature, as on an exploration, and another player's character.
    const boar = plainUnit(monsterCombatant({ monsterId: 'boar', level: 40, id: 'e0' }, content));
    const rival = plainUnit(duelist(fighter('warrior', 40, 'Bolek'), 'e0', 'enemy', content));
    for (const foe of [boar, rival]) {
      // Without the fade every heal is whole.
      const whole = heals(foe, null);
      assert.ok(whole.length >= 45);
      assert.ok(whole.every((amount) => amount === 100));
      const faded = heals(foe, healFade);
      // Whole up to the 20th move of the two sides, then less with each move,
      // and none from the 70th, while the side still moves to the 100th.
      assert.ok(faded.slice(0, 8).every((amount) => amount === 100), faded.join(' '));
      for (let i = 1; i < faded.length; i++) assert.ok(faded[i] <= faded[i - 1], faded.join(' '));
      assert.ok(faded.some((amount) => amount > 0 && amount < 100));
      assert.ok(faded.length < whole.length - 10, `${faded.length} heals of ${whole.length}`);
      assert.ok(faded.length >= 30);
    }
  });

  test('a mana shield is not cast once the fight has faded it to nothing, and holds back damage before that (#414)', () => {
    // Osłona many and the three that grow out of it, each with the most it
    // may hold (`most`), at the first level its owner has it from.
    const gone = withCombat({ healFade: { from: 0, perMove: 1 } });
    const shields = [[45, null, 'mana-shield'], [66, 'arcanist', 'mana-mirror'], [120, 'winter-lord', 'ice-armor'], [215, 'elemental-avatar', 'elemental-shield']];
    for (const [level, form, id] of shields) {
      const path = form ? (() => { let root = content.evolutionsById[form]; while (root.from) root = content.evolutionsById[root.from]; return root.path; })() : null;
      const one = fighter('mage', level, 'Ala', 0, path);
      const character = form ? { ...one.character, evolution: form } : { ...one.character, skills: { [id]: 20 } };
      const card = playerCombatant({ ...one, character }, content);
      const shield = card.skills.find((skill) => skill.id === id);
      assert.ok(shield?.params.most > 0, id);
      const unit = { ...card, skills: [shield], maxHp: 1e6, hp: 1e5 };
      const cast = (game) => {
        const boar = { ...monsterCombatant({ monsterId: 'boar', level, id: 'e0' }, content), hp: 1e9, maxHp: 1e9 };
        const { events } = simulateFight({ allies: [{ ...unit }], enemies: [boar], rng: createRng(`mana-shield:${id}`), content: game, record: true, maxActions: 30 });
        return events.filter((event) => event.skill === id).length;
      };
      assert.ok(cast(content) > 0, id);
      assert.equal(cast(gone), 0, id);
    }
  });

  test('a reflection gives back at most three quarters of the blow, in a duel and in every other fight (1498 A, 1710 A, #414)', () => {
    const card = playerCombatant(fighter('warrior', 100, 'Ala'), content);
    const backs = (unit, foe) => {
      const { events } = simulateFight({ allies: [unit], enemies: [foe], rng: createRng('reflect-cap'), content, record: true, maxActions: 20 });
      return events.flatMap((event, index) => (event.kind === 'reflect' ? [{ back: event.damage, blow: events.slice(0, index).findLast((one) => (one.kind === 'hit' || one.kind === 'crit') && one.actor === 'e0') }] : []));
    };
    // Thorns that would give back twice the blow. Since #414 the cap is
    // every fight's (balance.json combat.reflectCap), a shield's retort
    // included (the Serafin's and the Archanioł's wings, combat.js).
    const thorny = { ...card, skills: [], maxHp: 1e9, hp: 1e9, feat: { thorns: 2 } };
    assert.equal(content.balance.combat.reflectCap, 0.75);
    // A creature's blows and another player's alike: three quarters of what
    // got through to the one with the thorns, of which the rival's own
    // Zahartowanie takes nothing off.
    const boar = plainUnit(monsterCombatant({ monsterId: 'boar', level: 100, id: 'e0' }, content));
    const rival = plainUnit(duelist(fighter('warrior', 100, 'Bolek'), 'e0', 'enemy', content));
    for (const foe of [boar, rival]) {
      const capped = backs({ ...thorny }, foe);
      assert.ok(capped.length > 0);
      for (const { back, blow } of capped) assert.equal(back, Math.round(blow.damage * 0.75));
    }
  });

  test("a summon takes as many blows in a duel as anywhere: its whole share of the HP on its summoner's card, and every blow at it strikes whole, a player's as a creature's (1271 B, 1495 A, #491, 26.12.2026)", () => {
    // Until 1271 B a wolf's, a skeleton's or a knight's share of the duel's
    // grown HP stood several times as long as anywhere else, and from #469
    // to 0.8.22 it had less HP by as much as every blow (8 278 of the 48 424
    // a Król Nawii's wraith has at level 275). A summon is no character, so
    // its summoner's Zahartowanie guards the summoner alone: each path's
    // realistic player at levels 100 and 300, its first summon against a
    // creature of its level and against the same foe as another player's
    // character (no `pressing`).
    const summoners = new Set();
    let struck = 0;
    for (const level of [100, 300]) {
      for (const cls of content.classes) {
        for (const [index, skill] of content.skills.filter((one) => one.classId === cls.id).entries()) {
          const one = playerOf('realistic', cls.id, level, content, 0, index === 0 ? null : skill.id);
          const unit = duelist({ character: one.character, equipped: one.equipped, name: 'Przywoływacz' }, 'a0', 'ally', content);
          assert.ok(unit.hardened < 1);
          const boar = { ...monsterCombatant({ monsterId: 'boar', level, id: 'e0' }, content), hp: 1e7, maxHp: 1e7 };
          const first = (foe) => {
            const result = simulateFight({ allies: [unit], enemies: [foe], rng: createRng(`summon-hp:${level}:${skill.id}`), content, record: true, maxActions: 30 });
            const up = result.events.find((event) => event.kind === 'summon' && event.state === 'up');
            const hit = result.events.find((event) => event.kind === 'summon' && event.state === 'hit' && event.actor === 'e0');
            return { hp: up?.summonHp, damage: hit?.damage };
          };
          const creature = first(boar);
          if (creature.hp === undefined) continue;
          assert.deepEqual(first({ ...boar, pressing: undefined }), creature, `${level} ${one.character.evolution}`);
          if (creature.damage !== undefined) struck += 1;
          summoners.add(one.character.evolution);
        }
      }
    }
    // The Druid's, the Nekromanta's, the Mistrz Łowów's lines and more,
    // most of them struck by the boar.
    assert.ok(summoners.size >= 6, [...summoners].join(', '));
    assert.ok(struck >= 6, `${struck}`);
  });

  test('over the classes, a duel lasts about thirty moves at every level and the judge ends hardly any (1495 A, tools/pvp-arena-sim.mjs)', () => {
    // Over every form of every class (`paths`): the tempo was set for all
    // of them together, and some pairs go faster (the main paths' duels at
    // level 300 and up take 17 moves).
    // Since 24.12.2026 the tempo is set by the players' own characters
    // (tools/equal-gear.mjs), whose middle duel takes 30 to 40 moves at every
    // stage; these players, with less HP to their blows, took 21 to 34.
    // Since 26.12.2026 the same numbers are every character's Zahartowanie
    // and a duel may take 300 moves, as any fight: the middle one takes 20 to
    // 36, and the judge ends at most one of 200 (up to 12 of 100 while he
    // came after 100 moves).
    for (const level of [25, 100, 200, 300, 500]) {
      const result = measure({ level, seeds: 1, model: 'realistic', paths: true }, content);
      assert.ok(result.median >= 20 && result.median <= 40, `level ${level}: median ${result.median} moves`);
      assert.ok(result.limits <= 0.05, `level ${level}: the judge ended ${result.limits}`);
      assert.ok(result.short <= 0.08, `level ${level}: ${result.short} ended in a few moves`);
    }
  });

  test('with equal gear every form wins 5–95% of its duels against the other classes: the bounds only catch a broken form, the balance comes from the real duels (1495 A, 0.7.28)', () => {
    // The forms evened out by their skills (1495 A, tools/pvp-arena-sim.mjs
    // --paths all), which work alike everywhere. The classes before their
    // first evolution (class level 50) are not evened out yet.
    // Wola's Odporność na magię (1587 A) and Zręczność's armour pierce
    // (1588 B, 9.12.2026) moved the forms; twenty-one of them got new
    // numbers (DECISIONS.md, 1588 B) and the band is 30–70% again.
    // Since 0.6.79 magic strikes no harder in the duels than anywhere (the
    // author, 9.12.2026: „Ale magia miała nie uderzać mocniej na Arenie, bo
    // magowie są za silni teraz”): the forms over 70% got weaker. Four forms
    // won less than 30% after it, the Uzdrowiciel at level 50 (28%), the
    // Demiurg at 400 and 500 (29%) and the Wcielenie Zimy at 500 (23%), and
    // the Król Nawii at 260 (test/fourth-evolution.test.js); since 0.6.82
    // their own skills are stronger and they win about a third (1590 B,
    // 9.12.2026: no magic made stronger, DECISIONS.md).
    // Since 0.6.95 the Łucznik's stat counts more from the 200th level and
    // the own blows of its third, fourth and fifth forms are ×1.2 (the author,
    // 10.12.2026: „Dlaczego Łucznika nie wzmacniasz”): in real duels it lost
    // most of its fights from the 250th level (17%), and the replay of them
    // gives it 47% there with this change (all of them 42.8% → 47.7%, the
    // Mistrz Łuku 20% → 41%). Here, with equal gear, its late forms
    // win up to 87% (the Mistrz Łuku at 200) and push the others down: the
    // Mściciel Niebios wins 27% at 300 and the Licz 29.5% at 200 (its skills
    // ×0.9, 1632 C). So from the 200th level the Łucznik's forms may win up
    // to 90% and the others from 25%.
    // Since 0.7.27 the forms that fight with weapons strike ×1.1 and six
    // magic forms ×0.9 (the author, 12.12.2026: „trzeba jeszcze trochę
    // przesunąć balans na rzecz obrażeń fizycznych”).
    // Since 0.7.28 these bounds only catch a broken form: every form wins
    // from 5% to 95% of its duels. The model cannot judge the forms'
    // balance. Against the real duels of the Arena since 0.6.74
    // (tools/arena-census.mjs, 680 duels) it overrates the weapon forms
    // (the Mistrz Łuku won 41% of 44 duels and 98% in the model) and
    // underrates the magic ones by 11–33 points (the Licz 66.7% of 69 and
    // 33.6% in the model, the Lodowy Król 58.0% of 50 and 37.8%, the
    // Arcymag Żywiołów 52.6% of 19 and 23.0%, the Awatar Żywiołów 48.8% of
    // 84 and 37.6%): the real characters have 2.2–3.8 times the model's HP.
    // In 0.7.26 nine magic forms grew only to fit the earlier bounds, and
    // 0.7.28 takes that back (the author, 12.12.2026: „…Licz i Wcielenie
    // Zimy i ogólnie magowie to jedne z silniejszych form”). The forms are
    // evened out by the real duels (DECISIONS.md, 0.7.28). Here the Mistrz
    // Łuku wins 87.5% at 200, the Niebiański Łucznik 87.5% at 300, the
    // Stwórca Żywiołów 14.6% at 300 and the Wcielenie Zimy 16.8% at 500.
    // From 1711 A (12.12.2026) to 26.12.2026 the summons of the forms of
    // stages 1–3 struck at 70% in the duels alone, and their summoners won as
    // little as 2.6% here (the Licz at 200), so those eight had a floor of 1%,
    // and the Prorok at 200 one of 2.5% (2.7% on 22.12.2026). With one set of
    // rules everywhere the forms are evened out by their numbers instead, and
    // the floor is 5% for all of them: the least here are the Arcykapłan at
    // 100 (17%), the Arkanista at 50 and the Prorok at 200 (23% each), the
    // most the Skrytobójca at 50 (79%).
    for (const level of [50, 100, 200, 300, 400, 500]) {
      const { paths } = measure({ level, seeds: 1, model: 'realistic', paths: true }, content);
      for (const [form, share] of Object.entries(paths)) assert.ok(share >= 0.05 && share <= 0.95, `level ${level}: ${form} wins ${share}`);
    }
  });

  test('a better gear wins most duels against any class at every level (1495 A)', () => {
    // The realistic player against one with every item a rarity lower, each
    // class's main path against each other's, attacking and defending.
    // Since 0.6.95 a Łucznik of level 500 one rarity lower beats more of the
    // others: the better gear wins 68.5% there instead of 70%+.
    // Since 0.7.27 the forms that fight with weapons strike ×1.1 and six
    // magic forms ×0.9: at level 300 the better gear wins 74.25% (76%
    // before), so the least there is 70%, as at 400.
    // Since 0.7.28 the nine magic forms' skills of 0.7.26 are taken back,
    // the Mag's main path among them: the better gear wins 83.0% at 200,
    // 70.5% at 300 and 69.75% at 400. The test catches gear that stops
    // mattering, not the forms' balance (above), so the least is 80% at 200
    // and 65% from 300. Since 22.12.2026 a part of the HP comes from the
    // level itself, so a rarity of the whole gear tells less at 50 and 100
    // (82% and 84% since 24.12.2026; 90% and 85% before) and more from 300
    // (76–80%). Since 26.12.2026, with one set of rules everywhere, 82.5% at
    // 50, 81.5% at 100 and 76–77% from 300.
    for (const [level, least] of [
      [50, 0.8],
      [100, 0.8],
      [200, 0.8],
      [300, 0.65],
      [400, 0.65],
      [500, 0.65],
    ]) {
      const edge = measureEdge({ level, seeds: 1 }, content);
      assert.ok(edge.share >= least, `level ${level}: ${edge.share}`);
    }
  });

  test('a win or a loss moves both ratings as in chess, the defender\'s by less', () => {
    const { attackK, defenceK, floor, start } = rules.rating;
    assert.equal(expectedScore(start, start, content), 0.5);
    assert.deepEqual(ratingChanges(start, start, 'win', content), { attacker: attackK / 2, defender: -defenceK / 2 });
    assert.deepEqual(ratingChanges(start, start, 'loss', content), { attacker: -attackK / 2, defender: defenceK / 2 });
    assert.deepEqual(ratingChanges(start, start, 'draw', content), { attacker: 0, defender: 0 });
    assert.ok(defenceK < attackK);
    // A win over a stronger rival brings more, over a weaker less.
    assert.ok(ratingChanges(1000, 1300, 'win', content).attacker > ratingChanges(1000, 1000, 'win', content).attacker);
    assert.ok(ratingChanges(1300, 1000, 'win', content).attacker < ratingChanges(1000, 1000, 'win', content).attacker);
    // A draw with a stronger rival raises the rating a little.
    assert.ok(ratingChanges(1000, 1300, 'draw', content).attacker > 0);
    // Never below the floor.
    assert.equal(floor + ratingChanges(floor, floor + 50, 'loss', content).attacker, floor);
    assert.deepEqual(ratingStakes(1000, 1000, content), { win: attackK / 2, loss: -attackK / 2, draw: 0 });
  });

  test('„Walcz N razy” takes next the rival a fight with brings the rating the most points on average: its chances by what each result brings (#322)', () => {
    // The chances: the shares of the results of so many fights, each with
    // a seed of its own; the same seed gives the same chances.
    const seeds = [];
    const results = ['win', 'loss', 'win', 'draw'];
    assert.deepEqual(
      fightOdds((seed) => results[seeds.push(seed) % results.length], 8, 'pair'),
      { win: 0.5, loss: 0.25, draw: 0.25 },
    );
    assert.equal(new Set(seeds).size, 8);
    const ala = fighter('warrior', 60, 'Ala');
    const bolek = fighter('mage', 60, 'Bolek');
    const duel = (seed) => arenaDuel({ attacker: ala, defender: bolek, seed }, content, { record: false }).result;
    const odds = fightOdds(duel, 12, 'ala:bolek');
    assert.deepEqual(fightOdds(duel, 12, 'ala:bolek'), odds);
    assert.equal(odds.win + odds.loss + odds.draw, 1);
    // On average: what each result brings by its share.
    const even = ratingStakes(1000, 1000, content);
    assert.equal(expectedChange({ win: 0.75, loss: 0.25, draw: 0 }, even), 0.75 * even.win + 0.25 * even.loss);
    // A rival rated above the character, whom it seldom beats, gives way to
    // one rated as it is, whom it nearly always beats; the same rival
    // beaten as often goes first.
    const above = ratingStakes(1000, 1200, content);
    assert.ok(above.win > even.win);
    const strong = { id: 1, level: 62, odds: { win: 0.2, loss: 0.8, draw: 0 }, stakes: above };
    const weak = { id: 2, level: 58, odds: { win: 0.95, loss: 0.05, draw: 0 }, stakes: even };
    assert.equal(seriesRival([strong, weak]), weak);
    const beaten = { ...strong, odds: weak.odds };
    assert.equal(seriesRival([weak, beaten]), beaten);
    // As good on average: the one with more wins, then the lowest level,
    // then the lowest id.
    const halves = { id: 3, level: 60, odds: { win: 0.5, loss: 0.5, draw: 0 }, stakes: even };
    const draws = { id: 4, level: 59, odds: { win: 0.25, loss: 0.25, draw: 0.5 }, stakes: even };
    assert.equal(seriesRival([draws, halves]), halves);
    assert.equal(seriesRival([{ ...halves, id: 6 }, { ...halves, id: 5, level: 61 }, { ...halves, id: 7 }]).id, 6);
    assert.equal(seriesRival([]), null);
  });

  test('a new season brings every rating back to the start (1708 A), from the first Monday of a month', () => {
    assert.equal(rules.season.share, 1);
    for (const rating of [1400, 600, 1401, 999, 1000, 2500]) {
      assert.equal(seasonRating(rating, 1, content), 1000);
      assert.equal(seasonRating(rating, 3, content), 1000);
    }
    // The Karty's and the Arena drużynowa's seasons are months of Polish
    // time, one after another.
    const november = arenaSeason(Date.UTC(2026, 10, 10, 12), content);
    const december = arenaSeason(Date.UTC(2026, 11, 1, 12), content);
    assert.equal(december.index, november.index + 1);
    assert.equal(november.endsAt, Date.UTC(2026, 10, 30, 23));
    assert.equal(arenaWeek(Date.UTC(2026, 10, 10, 12), content).key, '2026-11-09');
    // The duels' go from a month's first Monday to the next one's, whole
    // weeks: December 2026 from Monday the 7th (the 1st was a Tuesday) to
    // Monday the 4th of January, midnight of Polish time; the days before
    // the 7th still November's, the 1st to the 3rd of January December's.
    const duels = (day) => duelSeason(day, content);
    assert.equal(duels(Date.UTC(2026, 11, 6, 22, 59)).index, november.index);
    assert.equal(duels(Date.UTC(2026, 11, 6, 23)).index, december.index);
    assert.equal(duels(Date.UTC(2026, 11, 12, 12)).index, december.index);
    assert.equal(duels(Date.UTC(2027, 0, 1, 12)).index, december.index);
    assert.equal(duels(Date.UTC(2027, 0, 3, 23)).index, december.index + 1);
    assert.equal(duels(Date.UTC(2026, 11, 12, 12)).endsAt, Date.UTC(2027, 0, 3, 23));
    assert.equal(duels(Date.UTC(2026, 11, 12, 12)).endsAt, arenaWeek(Date.UTC(2027, 0, 1, 12), content).endsAt);
    assert.equal(duels(Date.UTC(2026, 10, 10, 12)).endsAt, Date.UTC(2026, 11, 6, 23));
  });

  test('three rivals are drawn from the nearest ones, the one just fought only when no other is there', () => {
    const candidates = Array.from({ length: 10 }, (_, index) => ({ id: index + 1, rating: 1000 + index * 7 }));
    const drawn = drawRivals(candidates, 'x', content);
    assert.equal(drawn.length, rules.rivals.count);
    assert.deepEqual(drawRivals(candidates, 'x', content), drawn);
    assert.deepEqual(drawn.map((one) => one.rating), [...drawn.map((one) => one.rating)].sort((a, b) => b - a));
    for (let seed = 0; seed < 20; seed++) assert.ok(!drawRivals(candidates, `s${seed}`, content, [3]).some((one) => one.id === 3));
    // Few characters: everyone there is, the one just fought too.
    assert.deepEqual(drawRivals(candidates.slice(0, 2), 'x', content, [1]).map((one) => one.id).sort(), [1, 2]);
    assert.deepEqual(drawRivals([], 'x', content), []);
  });

  test('"Losuj innych" draws those not offered first, and those offered only fill the places left (874)', () => {
    const candidates = Array.from({ length: 10 }, (_, index) => ({ id: index + 1, rating: 1000 + index * 7 }));
    const offered = [2, 5, 9];
    const ids = (drawn) => drawn.map((one) => one.id).sort((a, b) => a - b);
    for (let seed = 0; seed < 20; seed++) {
      const drawn = drawRivals(candidates, `r${seed}`, content, offered);
      assert.equal(drawn.length, rules.rivals.count);
      assert.ok(drawn.every((one) => !offered.includes(one.id)), `seed ${seed}: ${ids(drawn)}`);
    }
    // One other only: it comes every time, and those offered fill the rest.
    const few = candidates.filter((one) => [...offered, 7].includes(one.id));
    for (let seed = 0; seed < 20; seed++) {
      const drawn = ids(drawRivals(few, `r${seed}`, content, offered));
      assert.ok(drawn.includes(7), `seed ${seed}: ${drawn}`);
      assert.equal(drawn.filter((id) => offered.includes(id)).length, rules.rivals.count - 1);
    }
    // Nobody else: those offered once more.
    assert.deepEqual(ids(drawRivals(candidates.filter((one) => offered.includes(one.id)), 'r', content, offered)), offered);
  });

  test('the draws of other rivals come back at Polish midnight, apart from the fights (874)', () => {
    const now = Date.UTC(2026, 10, 10, 12);
    const today = arenaDay(now, content).key;
    const yesterday = arenaDay(now - 24 * 60 * 60 * 1000, content).key;
    const { rerollsPerDay } = rules.rivals;
    assert.equal(rerollsPerDay, 5);
    assert.equal(rerollsLeft(null, now, content), rerollsPerDay);
    assert.equal(rerollsLeft({ reroll_day: today, rerolls: 2 }, now, content), rerollsPerDay - 2);
    assert.equal(rerollsLeft({ reroll_day: today, rerolls: rerollsPerDay + 3 }, now, content), 0);
    assert.equal(rerollsLeft({ reroll_day: yesterday, rerolls: rerollsPerDay }, now, content), rerollsPerDay);
    assert.equal(rerollsLeft({ day: today, fights: rules.fightsPerDay, reroll_day: null, rerolls: 0 }, now, content), rerollsPerDay);
  });

  test("a defence's log as its defender watches it: its character among the allies, the result its own (875)", () => {
    const attacker = fighter('warrior', 60, 'Ala');
    const defender = fighter('mage', 62, 'Bolek', 1);
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {
      const { fight } = arenaDuel({ attacker, defender, seed }, content);
      const turned = defenderFight(fight);
      assert.deepEqual(turned.allies, [{ ...fight.enemies[0], side: 'ally' }]);
      assert.deepEqual(turned.enemies, [{ ...fight.allies[0], side: 'enemy' }]);
      assert.equal(turned.allies[0].name, 'Bolek');
      assert.equal(turned.won, fight.won === null ? null : !fight.won);
      // The events name the two by their ids, which stay.
      assert.equal(turned.events, fight.events);
    }
    // A draw stays a draw.
    const draw = defenderFight(arenaDuel({ attacker, defender, seed: 'limit' }, withCombat({ maxActions: 0 })).fight);
    assert.equal(draw.won, null);
    assert.equal(draw.draw, true);
  });

  test("a place on the week's table brings its tier's Punkty Systemu, the gold of its hours of exploring at the level and the podium's item (0.7.11)", () => {
    const tiers = arenaRewardTiers(40, content);
    assert.equal(tiers[0].from, 1);
    for (let i = 1; i < tiers.length; i++) assert.equal(tiers[i].from, tiers[i - 1].to + 1);
    assert.equal(tiers.at(-1).to, null);
    assert.ok(rules.rewards.slice(0, -1).every((tier) => Number.isInteger(tier.upTo)));
    assert.equal(rules.rewards.at(-1).upTo, undefined);
    const [best] = rules.rewards;
    // The first place: a day of exploring (24 hours) at the level.
    assert.equal(best.goldHours, 24);
    assert.deepEqual(arenaReward(1, 40, content), { systemPoints: best.systemPoints, gold: Math.round(24 * exploringHourGold(40, content)), itemRarity: 'legendary' });
    // Down the table, never more; the podium alone brings an item, at least
    // legendary for the first place and at least epic for the next two
    // (the author, 11.12.2026).
    for (let place = 2; place < 80; place++) {
      assert.ok(arenaReward(place, 40, content).systemPoints <= arenaReward(place - 1, 40, content).systemPoints);
      assert.ok(arenaReward(place, 40, content).gold <= arenaReward(place - 1, 40, content).gold);
    }
    assert.deepEqual([1, 2, 3, 4, 50].map((place) => arenaReward(place, 40, content).itemRarity), ['legendary', 'epic', 'epic', null, null]);
    const rest = rules.rewards.at(-1);
    assert.deepEqual(arenaReward(500, 40, content), { systemPoints: rest.systemPoints, gold: Math.round(rest.goldHours * exploringHourGold(40, content)), itemRarity: null });
    assert.deepEqual(tiers[0], { from: 1, to: 1, ...arenaReward(1, 40, content) });
    // More gold than before 0.7.11 for every place at every level: then a
    // base and so much a level (DECISIONS.md, „Nagrody Tabeli tygodnia”).
    const before = [[1, 600, 120], [2, 500, 100], [3, 400, 80], [10, 300, 60], [25, 200, 40], [50, 120, 24], [51, 60, 12]];
    for (const level of [25, 30, 60, 100, 200, 300, 400, 500]) {
      for (const [place, base, perLevel] of before) assert.ok(arenaReward(place, level, content).gold > base + perLevel * level, `place ${place} at level ${level}`);
    }
  });

  test('a win brings the gold of ten minutes of exploring at the level (0.8.78)', () => {
    assert.equal(rules.winMinutes, 10);
    const levels = [25, 50, 100, 200, 300, 500];
    const golds = levels.map((level) => arenaWinGold(level, content));
    assert.deepEqual(golds, levels.map((level) => Math.round(exploringHourGold(level, content) / 6)));
    for (let i = 1; i < golds.length; i++) assert.ok(golds[i] > golds[i - 1]);
    // Every fight of a day won on the three Arenas: less than three hours of exploring.
    const wins = rules.fightsPerDay + rules.teams.fightsPerDay + rules.cards.matchesPerDay;
    assert.ok((wins * rules.winMinutes) / 60 < 3);
  });

  test("the podium's item: of the character's class, at its level, at least the tier's rarity, the same for the same place (0.7.11)", () => {
    const rank = (id) => content.rarities.findIndex((rarity) => rarity.id === id);
    const item = (level, itemRarity, seed, classLevel = level) => arenaRewardItem({ level, classId: 'warrior', classLevel, wornSlots: ['weapon'], itemRarity, seed }, content);
    const first = item(30, 'legendary', '7:arena:2000-01-03');
    assert.deepEqual(item(30, 'legendary', '7:arena:2000-01-03'), first);
    assert.equal(first.level, 30);
    assert.ok(canUse(first.base, 'warrior', content, 30), first.base);
    // Below level 50 a champion's item is never above epic, so the place's
    // own rarity stays: legendary for the first, epic for the next two.
    for (let n = 0; n < 40; n++) {
      assert.equal(item(30, 'legendary', `first:${n}`).rarity, 'legendary');
      assert.equal(item(30, 'epic', `second:${n}`).rarity, 'epic');
    }
    // Higher, sometimes rarer, never below the place's rarity.
    const high = Array.from({ length: 300 }, (_, n) => item(400, 'legendary', `high:${n}`).rarity);
    assert.ok(high.every((id) => rank(id) >= rank('legendary')));
    assert.ok(high.some((id) => rank(id) > rank('legendary')));
    assert.ok(high.filter((id) => id === 'legendary').length > high.length / 2);
    // The weights of a champion's item from the rarity up: at level 400 the
    // legendary 23, the mythic 7, the divine 2 (data/balance.json).
    const rng = createRng('od');
    const drawn = Array.from({ length: 3000 }, () => championItemRarityFrom('legendary', 400, rng, content));
    const share = (id) => drawn.filter((one) => one === id).length / drawn.length;
    assert.ok(Math.abs(share('legendary') - 23 / 32) < 0.04, String(share('legendary')));
    assert.ok(Math.abs(share('divine') - 2 / 32) < 0.02, String(share('divine')));
    assert.equal(championItemRarityFrom('epic', 30, createRng('x'), content), 'epic');
  });
});

describe('the Arena through the API', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on', ARENA: 'on' });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  let ala;
  let bolek;

  // A player with a character of `classId` at `level`.
  async function player(login, name, classId, level) {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name, classId, appearance: 'female' } });
    await run('UPDATE characters SET level = ?, class_level = ?, tutorial = NULL WHERE name = ?', level, level, name);
    const { id } = await first('SELECT id FROM characters WHERE name = ?', name);
    return { cookie, id };
  }
  const arena = (who) => call('GET', '/api/settlement/arena', { cookie: who.cookie });
  const fight = (who, rivalId) => call('POST', '/api/settlement/arena/fight', { cookie: who.cookie, body: { rivalId } });
  const reroll = (who) => call('POST', '/api/settlement/arena/reroll', { cookie: who.cookie });
  const defence = (who, id) => call('GET', `/api/settlement/arena/defences/${id}`, { cookie: who.cookie });
  const ratingOf = async (who) => (await first('SELECT rating FROM arena_ratings WHERE character_id = ?', who.id))?.rating;
  const rivalIds = (view) => view.rivals.map((rival) => rival.id);

  beforeEach(async () => {
    ala = await player('arenaala', 'Ala', 'warrior', 30);
    bolek = await player('arenabolek', 'Bolek', 'mage', 30);
  });

  test('it opens at the 25th level of the character', async () => {
    await run('UPDATE characters SET level = 24 WHERE id = ?', ala.id);
    const locked = await arena(ala);
    assert.equal(locked.status, 403);
    assert.equal(locked.data.error.code, 'locked');
    await run('UPDATE characters SET level = 25 WHERE id = ?', ala.id);
    const open = await arena(ala);
    assert.equal(open.status, 200, JSON.stringify(open.data).slice(0, 300));
    assert.equal(open.data.arena.rating, content.settlement.arena.rating.start);
    assert.equal(open.data.arena.fights.left, content.settlement.arena.fightsPerDay);
    assert.ok(open.data.arena.texts.fight);
    const settlement = (await call('GET', '/api/settlement', { cookie: ala.cookie })).data.settlement;
    assert.ok(settlement.places.some((place) => place.id === 'arena'));
    // The rules tell of one set of rules everywhere and name the fights of a
    // day and the moves after which the judge ends a fight, any fight's
    // (26.12.2026). They named the duel's tempo, the moves the heals fade
    // over, the reflection's cap and how much weaker the summons strike as
    // long as the duels had rules of their own (1495 A, 1498 A, 1711 A).
    const { numbers, texts } = open.data.arena;
    assert.deepEqual(Object.keys(numbers).sort(), ['moves', 'perDay', 'rerolls', 'share', 'start', 'winGold', 'winMinutes']);
    assert.equal(numbers.moves, content.balance.combat.maxActions);
    assert.match(texts.rules, /Zasady walki są takie same jak wszędzie w grze/);
    assert.deepEqual(texts.rules.match(/\{\w+\}/g), ['{perDay}', '{moves}']);
    assert.equal(texts.weaker, undefined);
    // The same numbers at any level, but the gold of a win.
    await run('UPDATE characters SET level = 100 WHERE id = ?', ala.id);
    assert.deepEqual((await arena(ala)).data.arena.numbers, { ...numbers, winGold: arenaWinGold(100, content) });
  });

  test("rivals are other accounts' characters at the Arena's level, never the player's own", async () => {
    // Ala's account gets a second character; the first waits aside, at level 40.
    await call('POST', '/api/character', { cookie: ala.cookie, body: { name: 'Alicja', classId: 'archer', appearance: 'female' } });
    await run("UPDATE characters SET level = 30, class_level = 30, tutorial = NULL WHERE name = 'Alicja'");
    await run('UPDATE characters SET level = 40 WHERE id = ?', ala.id);
    const own = await first("SELECT id FROM characters WHERE name = 'Alicja'");
    // Below the Arena's level: never a rival.
    await player('arenacezary', 'Cezary', 'archer', 10);
    const view = (await arena({ ...ala, id: own.id })).data.arena;
    assert.deepEqual(view.rivals.map((rival) => rival.name), ['Bolek']);
    assert.equal(view.rivals[0].className, content.classesById.mage.name);
    assert.deepEqual(Object.keys(view.rivals[0].stakes).sort(), ['draw', 'loss', 'win']);
    // Bolek may meet both of Ala's characters, the one aside too.
    const theirs = (await arena(bolek)).data.arena;
    assert.deepEqual(theirs.rivals.map((rival) => rival.name).sort(), ['Ala', 'Alicja']);
    // One not offered cannot be fought.
    const cezary = await first("SELECT id FROM characters WHERE name = 'Cezary'");
    const refused = await fight({ ...ala, id: own.id }, cezary.id);
    assert.equal(refused.status, 409);
    assert.equal(refused.data.error.code, 'gone');
  });

  test('rivals come from characters of a near level, those nearest in level filling the pool when too few are near (1706 A)', async () => {
    // Ala at level 30: those of levels 25 to 35 are near (10% of the level,
    // and 5 levels at least). Eleven of them beside Bolek fill the pool of
    // 12, so the three of level 60, of the same rating, are never offered.
    const { pool, count, rerollsPerDay, levelShare, levelMin } = content.settlement.arena.rivals;
    assert.deepEqual([pool, levelShare, levelMin], [12, 0.1, 5]);
    const near = ['Ada', 'Bela', 'Cyla', 'Dora', 'Ewa', 'Fela', 'Gosia', 'Hela', 'Iza', 'Jola', 'Kasia'];
    for (const [index, name] of near.entries()) await player(`arena${name.toLowerCase()}`, name, 'archer', 25 + index);
    const far = [];
    for (const name of ['Leon', 'Marek', 'Norbert']) far.push(await player(`arena${name.toLowerCase()}`, name, 'warrior', 60));
    const farIds = new Set(far.map((one) => one.id));
    const seen = new Set();
    let view = (await arena(ala)).data.arena;
    for (let draw = 0; draw <= rerollsPerDay; draw++) {
      assert.equal(rivalIds(view).length, count);
      for (const id of rivalIds(view)) seen.add(id);
      if (draw < rerollsPerDay) view = (await reroll(ala)).data.arena;
    }
    assert.ok(seen.size >= 2 * count, `${seen.size} rivals seen`);
    assert.ok(![...seen].some((id) => farIds.has(id)), 'a rival of level 60 offered to level 30');
    // One of level 60 has but two others near: those nearest in level fill
    // its pool, so it meets rivals all the same.
    const lone = (await arena(far[0])).data.arena;
    assert.equal(lone.rivals.length, count);
    assert.ok(lone.rivals.every((rival) => rival.level === 60 || rival.level >= 25));
  });

  test('a fight moves both ratings, the defender\'s by less, and the defender sees it, new once', async () => {
    await arena(ala);
    const fought = await fight(ala, bolek.id);
    assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
    const { fight: last, arena: after } = fought.data;
    const { start, attackK, defenceK } = content.settlement.arena.rating;
    const expected = { win: [attackK / 2, -defenceK / 2], loss: [-attackK / 2, defenceK / 2], draw: [0, 0] }[last.result];
    assert.deepEqual([last.change, (await ratingOf(bolek)) - start], expected);
    assert.equal(await ratingOf(ala), start + expected[0]);
    assert.equal(after.rating, start + expected[0]);
    assert.equal(after.fights.left, content.settlement.arena.fightsPerDay - 1);
    // Its log for the playback, Bolek among the foes with his look.
    assert.ok(last.fight.events.length > 0);
    assert.equal(last.fight.enemies[0].name, 'Bolek');
    assert.equal(last.fight.enemies[0].classId, 'mage');
    assert.equal(after.last.at, last.at);
    // On this week's table, first or second.
    assert.ok([1, 2].includes(after.place));
    assert.equal(after.table.rows.length, 1);
    // Bolek's next visit tells him, from his side, as new; the one after
    // still shows it among his last defences, no longer new (875).
    const seen = (await arena(bolek)).data.arena;
    assert.equal(seen.defences.length, 1);
    assert.equal(seen.defences[0].name, 'Ala');
    assert.equal(seen.defences[0].result, { win: 'loss', loss: 'win', draw: 'draw' }[last.result]);
    assert.equal(seen.defences[0].change, expected[1]);
    assert.equal(seen.defences[0].unseen, true);
    const again = (await arena(bolek)).data.arena.defences;
    assert.deepEqual(again, [{ ...seen.defences[0], unseen: false }]);
  });

  // The author, 25.12.2026: „dodaj na arenie to złoto za każdą wygraną walke”.
  test('a win brings gold at once, with the purse in the answer; a loss none, and a defence won none (0.8.78)', async () => {
    const goldOf = async (who) => (await first('SELECT gold FROM characters WHERE id = ?', who.id)).gold;
    // So many points that their owner wins whatever the seed.
    const points = (who, each) => run('UPDATE characters SET points = ? WHERE id = ?', JSON.stringify({ strength: each, endurance: each, agility: each }), who.id);
    const won = arenaWinGold(30, content);
    const { numbers, texts } = (await arena(ala)).data.arena;
    assert.deepEqual([numbers.winGold, numbers.winMinutes], [won, rules.winMinutes]);
    assert.ok(texts.winGold.includes('{gold}') && texts.gained.includes('{gold}') && texts.goldRule.includes('{minutes}'));
    await points(ala, 2000);
    const [mine, theirs] = [await goldOf(ala), await goldOf(bolek)];
    const { version } = await first('SELECT version FROM characters WHERE id = ?', ala.id);
    const win = (await fight(ala, bolek.id)).data;
    assert.equal(win.fight.result, 'win');
    assert.equal(win.fight.gold, won);
    assert.equal(win.arena.last.gold, won);
    assert.equal(await goldOf(ala), mine + won);
    assert.equal(win.character.gold, mine + won);
    // A page with the character as it was before may not save over the gold.
    assert.ok((await first('SELECT version FROM characters WHERE id = ?', ala.id)).version > version);
    // Bolek, beaten, and then the one who beats: only his own fights bring him gold.
    assert.equal(await goldOf(bolek), theirs);
    await points(ala, 0);
    await points(bolek, 2000);
    const loss = (await fight(ala, bolek.id)).data;
    assert.equal(loss.fight.result, 'loss');
    assert.equal(loss.fight.gold, 0);
    assert.equal(Object.hasOwn(loss, 'character'), false);
    assert.equal(await goldOf(ala), mine + won);
    assert.equal(await goldOf(bolek), theirs);
  });

  // Cezary, of Bolek's class and level, is rated far above Ala, Bolek and
  // Darek far below her: whatever her chances, a fight with Cezary brings
  // her rating more (a win there brings all the points, a loss none; with
  // the others a win none, a loss all).
  test('„Walcz N razy”: each fight after the first goes to the rival a fight with brings the most points on average, fought as any other (#322)', async () => {
    const cezary = await player('arenacezary', 'Cezary', 'mage', 30);
    const darek = await player('arenadarek', 'Darek', 'mage', 30);
    for (const who of [bolek, cezary, darek]) await arena(who);
    await run('UPDATE arena_ratings SET rating = 1800 WHERE character_id = ?', cezary.id);
    await run('UPDATE arena_ratings SET rating = 200 WHERE character_id IN (?, ?)', bolek.id, darek.id);
    const byId = (a, b) => a - b;
    assert.deepEqual(rivalIds((await arena(ala)).data.arena).sort(byId), [bolek.id, cezary.id, darek.id].sort(byId));
    const opening = await fight(ala, darek.id);
    assert.equal(opening.status, 200, JSON.stringify(opening.data).slice(0, 300));
    const next = await call('POST', '/api/settlement/arena/fight', { cookie: ala.cookie, body: { pick: 'best' } });
    assert.equal(next.status, 200, JSON.stringify(next.data).slice(0, 300));
    const { fight: last, arena: after } = next.data;
    assert.equal(last.rival.id, cezary.id);
    assert.equal(last.rival.name, 'Cezary');
    assert.equal(last.fight.enemies[0].name, 'Cezary');
    // Fought as any other: the day's count, both ratings moved, the defence
    // for Cezary to see.
    assert.equal(after.fights.left, content.settlement.arena.fightsPerDay - 2);
    assert.equal(last.before, opening.data.fight.after);
    assert.equal(await ratingOf(ala), last.after);
    const changes = ratingChanges(last.before, 1800, last.result, content);
    assert.equal(last.change, changes.attacker);
    assert.equal(await ratingOf(cezary), 1800 + changes.defender);
    assert.equal((await arena(cezary)).data.arena.defences[0].name, 'Ala');
    // With no fight left, none.
    await run('UPDATE arena_ratings SET fights = ? WHERE character_id = ?', content.settlement.arena.fightsPerDay, ala.id);
    const used = await call('POST', '/api/settlement/arena/fight', { cookie: ala.cookie, body: { pick: 'best' } });
    assert.equal(used.status, 409);
    assert.equal(used.data.error.code, 'used');
  });

  // A fight sent just before Monday's midnight, saved after another look
  // froze its week, would miss that week's table for good: it is refused
  // and nothing of it kept, and fought again it counts in the new week. The
  // last fight shows the ratings saved (11.11.2026).
  test('a fight is refused once its week is frozen, and the last fight shows the ratings saved', async () => {
    await arena(ala);
    const { start } = content.settlement.arena.rating;
    await run('INSERT INTO arena_weeks (character_id, week, place, rating) VALUES (?, ?, 1, ?)', bolek.id, arenaWeek(Date.now(), content).key, start);
    const refused = await fight(ala, bolek.id);
    assert.equal(refused.status, 409);
    assert.equal(refused.data.error.code, 'arena_changed');
    const record = await first('SELECT fights, week, rating FROM arena_ratings WHERE character_id = ?', ala.id);
    assert.deepEqual([record.fights, record.week, record.rating], [0, null, start]);
    assert.equal((await first('SELECT COUNT(*) AS n FROM arena_fights')).n, 0);
    await run('DELETE FROM arena_weeks');
    const fought = await fight(ala, bolek.id);
    assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
    const { fight: last, arena: view } = fought.data;
    assert.equal(last.before, start);
    assert.equal(last.after, view.rating);
    assert.equal(last.after - last.before, last.change);
    assert.deepEqual(view.last, last);
    const kept = await first('SELECT attacker_rating, defender_rating FROM arena_fights');
    assert.deepEqual([kept.attacker_rating, kept.defender_rating], [await ratingOf(ala), await ratingOf(bolek)]);
  });

  // Looks at once (two tabs, a look still on its way) when new rivals are
  // due: each shows the draw kept, so every rival shown can be fought.
  test('looks at once show the rivals stored, whichever look drew them', async () => {
    for (const name of ['Cezary', 'Darek', 'Ewa', 'Franek']) await player(`arena${name.toLowerCase()}`, name, 'archer', 30);
    for (let round = 0; round < 4; round += 1) {
      if (round > 0) await run("UPDATE arena_ratings SET rivals = '[]' WHERE character_id = ?", ala.id);
      const answers = await Promise.all([arena(ala), arena(ala), arena(ala)]);
      const stored = JSON.parse((await first('SELECT rivals FROM arena_ratings WHERE character_id = ?', ala.id)).rivals).sort();
      assert.equal(stored.length, content.settlement.arena.rivals.count);
      for (const answer of answers) assert.deepEqual(rivalIds(answer.data.arena).sort(), stored);
    }
  });

  test("the last defences: the newest first, at most the data's number, those since the last visit new (875)", async () => {
    const cezary = await player('arenacezary', 'Cezary', 'archer', 30);
    const { shown } = content.settlement.arena.defences;
    // Ala and Cezary challenge Bolek more times than the list holds, each
    // fight as on a day of its own.
    await arena(ala);
    await arena(cezary);
    const total = shown + 2;
    for (let i = 0; i < total; i++) {
      const who = i % 2 === 0 ? ala : cezary;
      await run("UPDATE arena_ratings SET day = '2000-01-01' WHERE character_id = ?", who.id);
      const fought = await fight(who, bolek.id);
      assert.equal(fought.status, 200, `fight ${i + 1}: ${JSON.stringify(fought.data).slice(0, 200)}`);
      // Bolek looks in after the first five.
      if (i === 4) assert.equal((await arena(bolek)).data.arena.defences.length, 5);
    }
    const { defences } = (await arena(bolek)).data.arena;
    const ids = (await (await db()).prepare('SELECT id FROM arena_fights WHERE defender_id = ? ORDER BY id DESC').bind(bolek.id).all()).results.map((one) => one.id);
    assert.equal(ids.length, total);
    assert.deepEqual(
      defences.map((one) => one.id),
      ids.slice(0, shown),
    );
    // New: those after the fifth, the last he saw.
    const fifth = ids[total - 5];
    assert.deepEqual(
      defences.map((one) => one.unseen),
      ids.slice(0, shown).map((id) => id > fifth),
    );
    assert.ok(defences.some((one) => one.unseen) && defences.some((one) => !one.unseen));
    assert.ok(defences.every((one) => one.replay));
  });

  test('a defence keeps its log, which only its defender may watch, from its own side (875)', async () => {
    await arena(ala);
    const { fight: last } = (await fight(ala, bolek.id)).data;
    const stored = await first('SELECT id, fight FROM arena_fights WHERE attacker_id = ? AND defender_id = ?', ala.id, bolek.id);
    assert.deepEqual(JSON.parse(stored.fight), last.fight);
    const [seen] = (await arena(bolek)).data.arena.defences;
    assert.equal(seen.id, stored.id);
    assert.equal(seen.replay, true);
    const watched = await defence(bolek, seen.id);
    assert.equal(watched.status, 200, JSON.stringify(watched.data).slice(0, 300));
    const played = watched.data.defence;
    assert.equal(played.name, 'Ala');
    assert.equal(played.result, seen.result);
    assert.equal(played.change, seen.change);
    // From Bolek's side: his character among the allies at the bottom, Ala's
    // among the foes, the result his own; the same blows.
    assert.deepEqual(played.fight.allies.map((unit) => [unit.name, unit.side]), [['Bolek', 'ally']]);
    assert.deepEqual(played.fight.enemies.map((unit) => [unit.name, unit.side]), [['Ala', 'enemy']]);
    assert.equal(played.fight.won, last.fight.won === null ? null : !last.fight.won);
    assert.deepEqual(played.fight.events, last.fight.events);
    // Nobody else's: not the attacker's, not a third character's, nor a fight
    // that is not there.
    const cezary = await player('arenacezary', 'Cezary', 'archer', 30);
    for (const [who, id] of [
      [ala, seen.id],
      [cezary, seen.id],
      [bolek, seen.id + 1000],
      [bolek, 'abc'],
    ]) {
      const refused = await defence(who, id);
      assert.equal(refused.status, 404, `${id}: ${JSON.stringify(refused.data)}`);
      assert.equal(refused.data.error.code, 'no_replay');
    }
    // A fight from before the logs were kept: on the list, without its playback.
    await run('UPDATE arena_fights SET fight = NULL WHERE id = ?', seen.id);
    const [old] = (await arena(bolek)).data.arena.defences;
    assert.equal(old.id, seen.id);
    assert.equal(old.replay, false);
    const none = await defence(bolek, seen.id);
    assert.equal(none.status, 404);
    assert.equal(none.data.error.message, content.settlement.arena.texts.noReplay);
  });

  test('"Losuj innych" draws other rivals of the pool five times a day, those not offered first, without a fight (874)', async () => {
    const others = [bolek];
    for (const [login, name, classId] of [
      ['arenacezary', 'Cezary', 'archer'],
      ['arenadarek', 'Darek', 'cleric'],
      ['arenaedek', 'Edek', 'shadow'],
      ['arenafranek', 'Franek', 'warrior'],
    ]) {
      others.push(await player(login, name, classId, 30));
    }
    const { rerollsPerDay, count } = content.settlement.arena.rivals;
    const look = (await arena(ala)).data.arena;
    assert.deepEqual(look.rerolls, { left: rerollsPerDay, perDay: rerollsPerDay });
    let offered = rivalIds(look);
    assert.equal(offered.length, count);
    for (let i = 0; i < rerollsPerDay; i++) {
      const rolled = await reroll(ala);
      assert.equal(rolled.status, 200, `draw ${i + 1}: ${JSON.stringify(rolled.data).slice(0, 300)}`);
      const now = rivalIds(rolled.data.arena);
      // Both characters not offered before come, and one of those offered
      // fills the third place.
      for (const one of others) if (!offered.includes(one.id)) assert.ok(now.includes(one.id), `draw ${i + 1}: ${one.id} not in ${now}`);
      assert.equal(now.length, count);
      assert.equal(now.filter((id) => offered.includes(id)).length, 1);
      assert.deepEqual(rolled.data.arena.rerolls, { left: rerollsPerDay - i - 1, perDay: rerollsPerDay });
      assert.equal(rolled.data.arena.fights.left, content.settlement.arena.fightsPerDay);
      offered = now;
    }
    const tired = await reroll(ala);
    assert.equal(tired.status, 409);
    assert.equal(tired.data.error.code, 'no_rerolls');
    assert.equal(tired.data.error.message, content.settlement.arena.texts.rerollsUsed);
    assert.deepEqual(rivalIds((await arena(ala)).data.arena), offered);
    // A fight draws the rivals anew without using up a draw, and the draws
    // come back on a new day.
    assert.equal((await fight(ala, offered[0])).data.arena.rerolls.left, 0);
    await run("UPDATE arena_ratings SET reroll_day = '2000-01-01' WHERE character_id = ?", ala.id);
    assert.equal((await arena(ala)).data.arena.rerolls.left, rerollsPerDay);
    const rolled = await reroll(ala);
    assert.equal(rolled.status, 200);
    assert.equal(rolled.data.arena.rerolls.left, rerollsPerDay - 1);
  });

  test('a draw that brings nobody new is refused and not counted (874)', async () => {
    // Bolek alone: the only rival there is.
    assert.deepEqual(rivalIds((await arena(ala)).data.arena), [bolek.id]);
    const alone = await reroll(ala);
    assert.equal(alone.status, 409);
    assert.equal(alone.data.error.code, 'no_others');
    assert.equal(alone.data.error.message, content.settlement.arena.texts.noOthers);
    // Three in all, all of them offered: still nobody new.
    await player('arenacezary', 'Cezary', 'archer', 30);
    await player('arenadarek', 'Darek', 'cleric', 30);
    const three = rivalIds((await arena(ala)).data.arena);
    assert.equal(three.length, 3);
    const same = await reroll(ala);
    assert.equal(same.status, 409);
    assert.equal(same.data.error.code, 'no_others');
    assert.deepEqual(rivalIds((await arena(ala)).data.arena), three);
    assert.equal((await arena(ala)).data.arena.rerolls.left, content.settlement.arena.rivals.rerollsPerDay);
    assert.equal((await first('SELECT rerolls FROM arena_ratings WHERE character_id = ?', ala.id)).rerolls, 0);
    // A fourth comes: the draw brings it, and counts.
    const edek = await player('arenaedek', 'Edek', 'shadow', 30);
    const rolled = await reroll(ala);
    assert.equal(rolled.status, 200, JSON.stringify(rolled.data).slice(0, 300));
    assert.ok(rivalIds(rolled.data.arena).includes(edek.id));
    assert.equal(rolled.data.arena.rerolls.left, content.settlement.arena.rivals.rerollsPerDay - 1);
  });

  test('five fights a day, then none until midnight', async () => {
    await arena(ala);
    for (let i = 0; i < content.settlement.arena.fightsPerDay; i++) {
      const fought = await fight(ala, bolek.id);
      assert.equal(fought.status, 200, `fight ${i + 1}: ${JSON.stringify(fought.data).slice(0, 200)}`);
      // With nobody else in the Arena, the one just fought comes back.
      assert.deepEqual(fought.data.arena.rivals.map((rival) => rival.id), [bolek.id]);
    }
    const tired = await fight(ala, bolek.id);
    assert.equal(tired.status, 409);
    assert.equal(tired.data.error.code, 'used');
    assert.equal((await arena(ala)).data.arena.fights.left, 0);
    // A new day.
    await run("UPDATE arena_ratings SET day = '2000-01-01' WHERE character_id = ?", ala.id);
    assert.equal((await arena(ala)).data.arena.fights.left, content.settlement.arena.fightsPerDay);
    assert.equal((await fight(ala, bolek.id)).status, 200);
  });

  test("a week's table is frozen once, by rating, and its reward is claimed once", async () => {
    await arena(ala);
    await arena(bolek);
    const week = '2000-01-03';
    await run('UPDATE arena_ratings SET week = ?, rating = 1100 WHERE character_id = ?', week, ala.id);
    await run('UPDATE arena_ratings SET week = ?, rating = 1050 WHERE character_id = ?', week, bolek.id);
    const view = (await arena(ala)).data.arena;
    const frozen = (await (await db()).prepare('SELECT character_id, league, place, rating FROM arena_weeks WHERE week = ? ORDER BY place').bind(week).all()).results;
    // Two characters: one league (arena-leagues.test.js).
    assert.deepEqual(frozen, [
      { character_id: ala.id, league: 1, place: 1, rating: 1100 },
      { character_id: bolek.id, league: 1, place: 2, rating: 1050 },
    ]);
    // Not on this week's table until a fight this week.
    assert.equal(view.place, null);
    const reward = arenaReward(1, 30, content);
    // The podium's item shown before it is drawn (0.7.11).
    const atLeast = (id) => ({ text: rules.texts.rewardItem.replace('{rarity}', content.raritiesById[id].name), color: content.raritiesById[id].color });
    assert.deepEqual(view.rewards.due, [{ week, place: 1, league: 1, ...reward, item: atLeast('legendary') }]);
    assert.deepEqual(view.rewards.tiers[0], { from: 1, to: 1, ...reward, item: atLeast('legendary') });
    assert.equal(view.rewards.tiers.at(-1).item, null);
    // Frozen once: a change after it moves nothing.
    await run('UPDATE arena_ratings SET rating = 900 WHERE character_id = ?', ala.id);
    await arena(bolek);
    assert.equal((await first('SELECT rating FROM arena_weeks WHERE week = ? AND character_id = ?', week, ala.id)).rating, 1100);
    const before = await first('SELECT gold, system_points FROM characters WHERE id = ?', ala.id);
    const items = async (who) => (await first('SELECT COUNT(*) AS count FROM items WHERE character_id = ?', who.id)).count;
    const itemsBefore = await items(ala);
    const claimed = await call('POST', '/api/settlement/arena/claim', { cookie: ala.cookie, body: { week } });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
    const after = await first('SELECT gold, system_points FROM characters WHERE id = ?', ala.id);
    assert.equal(after.gold - before.gold, reward.gold);
    assert.equal(after.system_points - before.system_points, reward.systemPoints);
    assert.deepEqual(claimed.data.arena.rewards.due, []);
    // The first place's item: legendary below level 50, of the warrior's
    // gear, at the character's level, into the bag, named in the toast.
    const { item } = claimed.data.reward;
    assert.equal(item.rarity, 'legendary');
    assert.equal(await items(ala), itemsBefore + 1);
    const kept = await first('SELECT slot, data FROM items WHERE id = ? AND character_id = ?', item.id, ala.id);
    assert.equal(kept.slot, null);
    const data = JSON.parse(kept.data);
    assert.equal(data.level, 30);
    assert.ok(canUse(data.base, 'warrior', content, 30), data.base);
    assert.equal(claimed.data.reward.text, `${rules.texts.claimed} ${rules.texts.itemToBag.replace('{item}', item.name)}`);
    const again = await call('POST', '/api/settlement/arena/claim', { cookie: ala.cookie, body: { week } });
    assert.equal(again.status, 409);
    assert.equal(again.data.error.code, 'no_reward');
    assert.equal((await first('SELECT gold FROM characters WHERE id = ?', ala.id)).gold, after.gold);
    assert.equal(await items(ala), itemsBefore + 1);
    // The second place's item waits for a place in the bag.
    for (let n = 0; n < content.balance.items.bagSlots; n++) {
      await run('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)', bolek.id, JSON.stringify({ base: 'chainmail', slot: 'chest', level: 10, rarity: 'common', affixes: [], armor: 5 }));
    }
    const full = await call('POST', '/api/settlement/arena/claim', { cookie: bolek.cookie, body: { week } });
    assert.equal(full.status, 409);
    assert.equal(full.data.error.code, 'bag_full');
    assert.equal(full.data.error.message, rules.texts.bagFull);
    assert.equal((await arena(bolek)).data.arena.rewards.due[0].place, 2);
    await run('DELETE FROM items WHERE id = (SELECT MAX(id) FROM items WHERE character_id = ?)', bolek.id);
    // A place in League III of a week of the four old leagues (1707 B)
    // brings half the Punkty Systemu and the whole gold.
    await run('DELETE FROM arena_leagues WHERE week = ?', week);
    await run('UPDATE arena_weeks SET league = 3 WHERE week = ? AND character_id = ?', week, bolek.id);
    const third = arenaReward(2, 30, content, leagueShare(3, null, content));
    assert.equal(third.systemPoints, Math.round(arenaReward(2, 30, content).systemPoints * 0.5));
    const due = (await arena(bolek)).data.arena.rewards.due[0];
    assert.deepEqual([due.league, due.systemPoints, due.gold], [3, third.systemPoints, third.gold]);
    const bolekBefore = await first('SELECT gold, system_points FROM characters WHERE id = ?', bolek.id);
    const second = await call('POST', '/api/settlement/arena/claim', { cookie: bolek.cookie, body: { week } });
    assert.equal(second.status, 200, JSON.stringify(second.data).slice(0, 300));
    assert.equal(second.data.reward.item.rarity, 'epic');
    const bolekAfter = await first('SELECT gold, system_points FROM characters WHERE id = ?', bolek.id);
    assert.deepEqual([bolekAfter.system_points - bolekBefore.system_points, bolekAfter.gold - bolekBefore.gold], [third.systemPoints, third.gold]);
  });

  test('a new season brings every rating back to the start (1708 A)', async () => {
    await arena(ala);
    await arena(bolek);
    const { index } = duelSeason(Date.now(), content);
    await run('UPDATE arena_ratings SET season = ?, rating = 1400 WHERE character_id = ?', index - 1, ala.id);
    await run('UPDATE arena_ratings SET season = ?, rating = 600 WHERE character_id = ?', index - 2, bolek.id);
    assert.equal((await arena(ala)).data.arena.rating, 1000);
    assert.equal(await ratingOf(bolek), 1000);
    // Once: the next look moves nothing.
    await run('UPDATE arena_ratings SET rating = 1040 WHERE character_id = ?', ala.id);
    await arena(bolek);
    assert.equal(await ratingOf(ala), 1040);
    assert.equal(await ratingOf(bolek), 1000);
  });

  test("a character removed takes its Arena along", async () => {
    await arena(ala);
    await fight(ala, bolek.id);
    assert.equal((await call('DELETE', '/api/character', { cookie: bolek.cookie })).status, 200);
    assert.equal((await first('SELECT COUNT(*) AS n FROM arena_ratings WHERE character_id = ?', bolek.id)).n, 0);
    assert.equal((await first('SELECT COUNT(*) AS n FROM arena_fights WHERE defender_id = ?', bolek.id)).n, 0);
    assert.deepEqual((await arena(ala)).data.arena.rivals, []);
  });
});

describe('the Arena where ARENA is off', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on' });

  test('nothing of it shows: no place, no unlock, no answer', async () => {
    const { cookie } = await signUp('arenaoff');
    await call('POST', '/api/character', { cookie, body: { name: 'Bez Areny', classId: 'warrior', appearance: 'male' } });
    await (await db()).prepare('UPDATE characters SET level = 40, class_level = 40, tutorial = NULL').run();
    const { data } = await call('GET', '/api/content');
    assert.ok(!data.settlementPlaces.some((place) => place.id === 'arena'));
    assert.ok(!data.unlocks.some((unlock) => unlock.id === 'arena'));
    const settlement = (await call('GET', '/api/settlement', { cookie })).data.settlement;
    assert.ok(!settlement.places.some((place) => place.id === 'arena'));
    const character = (await call('GET', '/api/character', { cookie })).data.character;
    assert.ok(!character.features.includes('arena'));
    const look = await call('GET', '/api/settlement/arena', { cookie });
    assert.equal(look.status, 404);
    assert.equal((await call('POST', '/api/settlement/arena/fight', { cookie, body: { rivalId: 1 } })).status, 404);
    assert.equal((await call('POST', '/api/settlement/arena/claim', { cookie, body: { week: '2000-01-03' } })).status, 404);
    assert.equal((await call('POST', '/api/settlement/arena/reroll', { cookie })).status, 404);
    assert.equal((await call('GET', '/api/settlement/arena/defences/1', { cookie })).status, 404);
  });
});
