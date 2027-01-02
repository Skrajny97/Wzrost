// Najazdy (src/engine/invasions.js, src/server/invasions.js; DECISIONS.md,
// „Najazdy”): in the engine, who may be invaded, how strong each side is, the
// Kara Najeźdźcy and its Wzmocnienie by trial fights, the chance and what a
// win brings, with a few real fights to see that they are fair; through the API, the free first choice and its
// paid change, the list, the attack and its limits, the last fight on the
// explorer's report, the toll or the Skrzynia Szczeliny, the Najeźdźca's
// spoils, the rewards, the rewanż, the exploration that ends without a
// fight, the echo that waits for whom nobody invades for a day, and nothing of
// it where INVASIONS is off.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { companionPower, createRng, questPeriod, simulateHunt } from '../src/engine/index.js';
import { hpGrowth } from '../src/engine/formulas.js';
import {
  explorerPower,
  foreseenSide,
  honorRank,
  honorSteps,
  invaderPenalty,
  invasionBand,
  invasionChance,
  invasionChest,
  invasionFight,
  invasionHonor,
  invasionLevels,
  invasionPower,
  invasionRatio,
  invasionReach,
  invasionRules,
  invasionSide,
  invasionSideWord,
  invasionsLeft,
  invasionStrength,
  invasionThreat,
  invasionTime,
  invasionToll,
  invasionTrials,
  levelStrength,
  tollShare,
  invasionWorth,
  sidePower,
  withToll,
} from '../src/engine/invasions.js';
import { characterRemoval } from '../src/server/characters.js';
import { readFeatures } from '../src/server/features.js';
import { unpack } from '../src/server/guild-siege.js';
import { echoAhead, echoRead, invasionNotices, settleInvasions } from '../src/server/invasions.js';
import { companionsOf, playerOf } from '../tools/difficulty-sim.mjs';
import { season, trials } from '../tools/invasions-sim.mjs';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = invasionRules(content);
const average = (list) => list.reduce((sum, one) => sum + one, 0) / list.length;
const fighter = (classId, level, name = 'Ala', model = 'realistic') => {
  const { character, equipped } = playerOf(model, classId, level, content);
  return { character, equipped, name };
};
// An exploration that ended: the shares of HP left of the explorer and its
// companions, one with nothing left fallen.
const hunt = (shares, more = {}) => ({
  result: 'success',
  areaId: 'black-tarn',
  hpEnd: Math.round(1000 * shares[0]),
  maxHp: 1000,
  gold: 5000,
  materials: { 'material:legendary': 1, 'material:common': 5, 'material:rare': 6 },
  items: [],
  potionsUsed: {},
  fights: [],
  companions: shares.slice(1).map((share, index) => ({ id: `c${index}`, hpEnd: Math.round(1000 * share), maxHp: 1000, fainted: share === 0 })),
  ...more,
});
const companions = (level, count) => companionsOf({ ...playerOf('realistic', 'warrior', level, content).plan, companions: 2 }, level, 3, content).slice(0, count).map((one, index) => ({ ...one, id: `c${index}` }));

describe('who may be invaded', () => {
  test('the band of levels is the rule itself, both ways', () => {
    for (const level of [25, 31, 60, 146, 300, 429]) {
      const { from, to } = invasionBand(level, content);
      for (let other = 1; other <= 700; other += 1) {
        assert.equal(invasionLevels(level, other, content), other >= from && other <= to, `${level} and ${other}`);
        assert.equal(invasionLevels(level, other, content), invasionLevels(other, level, content));
      }
    }
    assert.equal(invasionLevels(200, 80, content), true);
    assert.equal(invasionLevels(200, 79, content), false);
  });

  test('an exploration of an hour or more, till a minute before its end', () => {
    const now = 1_000_000;
    assert.equal(invasionTime({ minutes: 60, endsAt: now + 60_000 }, now, content), true);
    assert.equal(invasionTime({ minutes: 60, endsAt: now + 59_000 }, now, content), false);
    assert.equal(invasionTime({ minutes: 50, endsAt: now + 60_000 }, now, content), false);
  });

  test('three a day', () => {
    assert.deepEqual([0, 1, 3, 5].map((made) => invasionsLeft(made, content)), [3, 2, 0, 0]);
  });
});

describe('how strong each side is', () => {
  // Two were worth 1.73 of one and three 2.45 up to 25.12.2026, and the
  // sides of three won far more real fights than those alone.
  test('a side is as strong as its Moc together', () => {
    assert.equal(sidePower([100]), 100);
    assert.equal(sidePower([100, 100]), 200);
    assert.equal(sidePower([100, 80, 60]), 240);
  });

  test('the side of the last fight are those who still stand, with the HP and the potions left', () => {
    const party = { fighter: fighter('warrior', 120), companions: companions(120, 2), potions: { healing: 3 }, healBelow: 0.4 };
    const side = invasionSide(hunt([0.5, 0.8, 0], { potionsUsed: { healing: 1 }, manaEnd: 40 }), party);
    assert.equal(side.explorer.share, 0.5);
    assert.deepEqual(side.explorer.potions, { healing: 2 });
    assert.equal(side.explorer.mana, 40);
    assert.deepEqual(side.mates.map((mate) => [mate.companion.id, mate.share]), [['c0', 0.8]]);
    const echoes = [{ id: 7, ...fighter('mage', 130, 'Echo') }];
    const withEcho = invasionSide(hunt([1], { partners: [{ id: 7, hpEnd: 300, maxHp: 400, manaEnd: 12, fainted: false }] }), { fighter: party.fighter, echoes });
    assert.deepEqual(withEcho.mates.map((mate) => [mate.name, mate.share, mate.mana]), [['Echo', 0.75, 12]]);
  });

  test('wounds make it weaker, company stronger, and a faint to come does not show', () => {
    const own = fighter('archer', 120);
    const alone = explorerPower(hunt([1]), { fighter: own }, content);
    assert.equal(Math.round(alone), Math.round(invasionPower(own, content)));
    const worn = explorerPower(hunt([0.5]), { fighter: own }, content);
    assert.ok(Math.abs(worn / alone - Math.SQRT1_2) < 0.001);
    const party = { fighter: own, companions: companions(120, 2) };
    const full = explorerPower(hunt([1, 1, 1]), party, content);
    assert.ok(full > alone * 1.2);
    // The one that ends in a faint stands on the list as any other: neither
    // the strongest nor the weakest.
    const fainted = explorerPower(hunt([0, 0, 0], { result: 'fainted' }), party, content);
    assert.ok(fainted > full * 0.85 && fainted < full);
    assert.equal(invasionSide(hunt([0.1], { result: 'fainted' }), party), null);
    assert.equal(invasionSide(hunt([0.4], { result: 'escaped' }), party), null);
  });

  // Since 27.12.2026 the HP grows with the level (balance.statRule.hpGrowth)
  // and the Moc leaves that out, as everyone of one level has it.
  test('the HP a level gives counts as the Moc counts HP, for a Najeźdźca and for an echo', () => {
    assert.equal(levelStrength(60, 30, content), 1);
    for (const [level, than] of [[150, 100], [100, 150], [300, 120]]) {
      const hp = (at) => hpGrowth(at, content.balance);
      assert.ok(Math.abs(levelStrength(level, than, content) - Math.sqrt(hp(level) / hp(than))) < 1e-9);
      const ratio = invasionRatio({ power: 100, level }, { power: 100, level: than }, content);
      assert.ok(Math.abs(ratio - levelStrength(level, than, content) * (level / than) ** rules.strength.levels) < 1e-9);
    }
    const own = fighter('archer', 100);
    const echo = { id: 7, ...fighter('mage', 150, 'Echo') };
    const trip = hunt([1], { partners: [{ id: 7, hpEnd: 400, maxHp: 400, fainted: false }] });
    const side = explorerPower(trip, { fighter: own, echoes: [echo] }, content);
    assert.ok(Math.abs(side - invasionPower(own, content) - invasionPower(echo, content) * levelStrength(150, 100, content)) < 1e-6);
    // The companions have their explorer's level, so nothing more.
    const one = companions(100, 1);
    const withMate = (fighterOf) => explorerPower(hunt([1, 1]), { fighter: fighterOf, companions: one }, content) - explorerPower(hunt([1]), { fighter: fighterOf }, content);
    assert.ok(Math.abs(withMate(own) - companionPower(one[0], own.character, content)) < 1e-6);
  });

  // The echo nearest to a side is found by these numbers alone, kept with the
  // Szczelina and with the exploration (src/server/invasions.js, echoRead).
  test('one number of each, and their ratio is that of the invasion', () => {
    const sides = [{ power: 900, level: 60 }, { power: 2400, level: 130 }, { power: 15000, level: 310 }];
    for (const one of sides) for (const other of sides) assert.ok(Math.abs(invasionStrength(one, content) / invasionStrength(other, content) / invasionRatio(one, other, content) - 1) < 1e-12);
  });

  test('a higher level counts for a little more than its Moc', () => {
    const same = invasionRatio({ power: 100, level: 100 }, { power: 100, level: 100 }, content);
    assert.equal(same, 1);
    assert.ok(invasionRatio({ power: 100, level: 130 }, { power: 100, level: 100 }, content) > 1.15);
    assert.ok(invasionRatio({ power: 100, level: 100 }, { power: 100, level: 130 }, content) < 0.87);
  });
});

describe('the Kara Najeźdźcy and the chance', () => {
  const { edge, most, boost } = rules.penalty;

  // Below zero it strengthens (the author, 27.12.2026: „Niech kara może być
  // też ujemna, jeśli Najeźdźca jest słabszy niż Obrońca”).
  test('it leaves both with the same strength: less for one stronger, more for one weaker, as far as its limits', () => {
    assert.equal(invaderPenalty(edge, content), 0);
    for (const ratio of [0.5, 0.6, 0.8, 1, 1.3, 1.7, 2.4, 5]) {
      const penalty = invaderPenalty(ratio, content);
      assert.equal(Math.sign(penalty), Math.sign(ratio - edge), `${ratio}: ${penalty}`);
      assert.ok(Math.abs(ratio * (1 - penalty) - edge) < ratio * 0.006, `${ratio}: ${penalty}`);
    }
    assert.equal(invaderPenalty(0.01, content), -boost);
    assert.equal(invaderPenalty(1000, content), most);
  });

  test('so the chance is one in two, but past those limits', () => {
    for (const ratio of [edge / (1 + boost), 0.6, 0.85, edge, 2, 9]) assert.ok(Math.abs(invasionChance(ratio, content) - 0.5) < 1e-9, `${ratio}`);
    const past = [0.1, 0.3, edge / (1 + boost), edge / (1 - most), 12, 20].map((ratio) => invasionChance(ratio, content));
    assert.ok(past[0] < past[1] && past[1] < past[2] && past[3] < past[4] && past[4] < past[5], `${past}`);
    assert.deepEqual([0.58, 0.55, 0.5, 0.4, 0.3, 0.2, 0.1].map((chance) => invasionThreat(chance, content)), ['low', 'low', 'moderate', 'moderate', 'high', 'high', 'very-high']);
  });

  test('a side too strong or too weak is out of reach', () => {
    assert.equal(invasionReach(rules.strength.least - 0.01, content), 'strong');
    assert.equal(invasionReach(rules.strength.least, content), null);
    assert.equal(invasionReach(edge / (1 - rules.penalty.most), content), null);
    assert.equal(invasionReach((edge / (1 - rules.penalty.most)) * 1.1, content), 'weak');
  });

  test('the list says of a side whether it is weaker, similar or stronger', () => {
    assert.deepEqual([0.6, 0.7, 0.9, 1.1, 1.3, 5].map((ratio) => invasionSideWord(ratio, content)), ['stronger', 'stronger', 'similar', 'similar', 'weaker', 'weaker']);
  });
});

describe('the trial fights', () => {
  const explorer = { ...fighter('warrior', 60), share: 1 };
  const last = { explorer, mates: companions(60, 1).map((companion) => ({ companion, share: 1 })), invader: fighter('mage', 60, 'Bolek'), seed: 'trip:7' };
  const tried = (more, reckoned = 1) => invasionTrials({ ...last, ...more, reckoned }, content);
  const won = (more, penalty) => average(Array.from({ length: 60 }, (_, seed) => Number(invasionFight({ ...last, ...more, penalty, seed }, content, { record: false }).winner === 'invader')));

  test('the same look finds the same, and about the same from a wrong first guess', () => {
    const ratio = tried({});
    assert.equal(tried({}), ratio);
    for (const guess of [0.6, 1.7, 3]) assert.ok(Math.abs(Math.log(tried({}, guess) / ratio)) < 0.15, `${guess}: ${tried({}, guess)} and ${ratio}`);
  });

  test('with the penalty or the strengthening they find, either side wins as often', () => {
    const strong = { invader: fighter('warrior', 70, 'Bolek', 'best'), mates: [] };
    const weak = { invader: fighter('archer', 60, 'Bolek', 'low') };
    const penalties = [strong, weak].map((more) => invaderPenalty(tried(more), content));
    assert.ok(penalties[0] > 0.1 && penalties[1] < -0.1, `${penalties}`);
    for (const [index, more] of [strong, weak].entries()) {
      const share = won(more, penalties[index]);
      assert.ok(share > 0.2 && share < 0.8, `${penalties[index]}: ${share}`);
    }
  });

  // The author, 27.12.2026: „Dolicz mikstury obrońcy do jego siły”.
  test('the potions left and those who went along make the side stronger', () => {
    const potions = { [content.potions.filter((one) => one.effect.heal).at(-1).id]: 1, [content.potions.filter((one) => one.effect.revive).at(-1).id]: 1 };
    const ratio = tried({});
    assert.ok(tried({ explorer: { ...explorer, potions, healBelow: 0.4 } }) < ratio * 0.95);
    assert.ok(tried({ mates: [] }) > ratio * 1.05);
  });

  test('where the strengthening goes no further, the ratio says how seldom the Najeźdźca wins', () => {
    const ratio = tried({ mates: companions(60, 2).map((companion) => ({ companion, share: 1 })), invader: fighter('cleric', 40, 'Bolek', 'casual') });
    assert.equal(invaderPenalty(ratio, content), -rules.penalty.boost);
    assert.ok(invasionChance(ratio, content) < 0.2, `${invasionChance(ratio, content)}`);
  });

  test('an exploration that ends in a faint is tried as one worn as usual', () => {
    const own = fighter('archer', 60);
    const party = { fighter: own, companions: companions(60, 2), potions: { healing: 2 }, healBelow: 0.5 };
    const side = foreseenSide(hunt([0, 0, 0], { result: 'fainted', manaEnd: 0 }), party, content);
    const { usualShare } = rules.target;
    assert.deepEqual([side.explorer.share, side.explorer.mana, side.explorer.potions, side.explorer.healBelow], [usualShare, null, { healing: 2 }, 0.5]);
    assert.deepEqual(side.mates.map((mate) => mate.share), [usualShare, usualShare]);
    assert.deepEqual(foreseenSide(hunt([0.5, 1, 1]), party, content), invasionSide(hunt([0.5, 1, 1]), party));
  });
});

describe('the last fight', () => {
  const explorer = { ...fighter('warrior', 60), share: 1 };
  const invader = fighter('mage', 60, 'Bolek');

  test('the same fight for the same seed, with the HP the exploration left', () => {
    const last = { explorer: { ...explorer, share: 0.5 }, mates: companions(60, 1).map((companion) => ({ companion, share: 0.25 })), invader, penalty: 0, seed: 's' };
    const fight = invasionFight(last, content);
    assert.deepEqual(invasionFight(last, content), fight);
    assert.equal(fight.hpBefore, Math.round(fight.maxHp * 0.5));
    assert.equal(fight.fight.allies.length, 2);
    assert.equal(fight.fight.enemies.length, 1);
    assert.equal(fight.fight.won, fight.winner === 'target');
    assert.ok(fight.fight.events.length > 5);
    assert.equal(invasionFight(last, content, { record: false }).fight, null);
    // Of an echo the same but for the words of a fight nobody finished.
    assert.deepEqual(invasionFight(last, content, { echo: true }), fight);
  });

  test('the penalty takes the same share off the HP and the blows', () => {
    const enemy = (penalty) => invasionFight({ explorer, invader, penalty, seed: 'p' }, content).fight.enemies[0];
    assert.equal(enemy(0.25).maxHp, Math.round(enemy(0).maxHp * 0.75));
    const won = (penalty) => Array.from({ length: 30 }, (_, index) => invasionFight({ explorer, invader, penalty, seed: index }, content, { record: false }).winner === 'invader').filter(Boolean).length;
    assert.ok(won(0.5) < won(0));
  });

  // Until 0.8.96 the penalty came from the strengths alone: on the live
  // game's characters the defence then won 61 of 100, from 9 to 91 by the
  // form that defended (tools/summoners-fights.mjs).
  test('fair: about half, whoever is the stronger, alone or in company, against a much higher level too', () => {
    const rows = [60, 170].flatMap((level) => trials(level, 10, content, { each: 2 })).filter((row) => !row.reach);
    for (const [name, test, least] of [
      ['all', () => true, 150],
      ['a stronger one', (row) => row.ratio >= rules.penalty.edge, 60],
      ['a weaker one', (row) => row.ratio < rules.penalty.edge * 0.9, 15],
      ['alone', (row) => row.side === 'alone', 20],
      ['a much higher level', (row) => row.levels > 1.25, 40],
    ]) {
      const some = rows.filter(test);
      const kept = average(some.map((row) => row.won));
      assert.ok(some.length >= least, `${name}: ${some.length} fights`);
      assert.ok(kept > 0.33 && kept < 0.67, `${name}: defended ${kept} of ${some.length}`);
    }
  });
});

describe('what it brings', () => {
  test('an even win is worth the same whoever is the stronger, and to a Najeźdźca never more than an equal’s', () => {
    const { even } = rules.strength;
    for (const ratio of [0.5, 0.7, even, 2, 9]) for (const side of ['target', 'invader']) assert.ok(Math.abs(invasionWorth(ratio, side, content) - 1) < 1e-9, `${ratio}, ${side}`);
    assert.deepEqual(invasionHonor(even, 'target', content), { honor: rules.prize.honor, shards: rules.prize.shards.target });
    assert.deepEqual(invasionHonor(even, 'invader', content), { honor: rules.prize.honor, shards: rules.prize.shards.invader });
    // Strengthened as far as it goes and still the weaker: its rival's win is
    // worth less, and its own no more.
    assert.ok(invasionWorth(0.2, 'target', content) < 1);
    for (const ratio of [0.1, 0.3, 0.6]) {
      assert.deepEqual(invasionHonor(ratio, 'invader', content), invasionHonor(even, 'invader', content));
      assert.equal(tollShare(ratio, content), tollShare(even, content));
    }
    assert.ok(invasionHonor(0.01, 'target', content).shards >= 1);
  });

  test('the Skrzynia Szczeliny: gold, materials of the place, at times a legendary item, never mythic or divine', () => {
    const won = { ratio: rules.strength.even, level: 200, classId: 'archer', classLevel: 220, areaId: content.areas.find((area) => area.minLevel <= 200 && area.maxLevel >= 200).id };
    let items = 0;
    for (let seed = 0; seed < 400; seed += 1) {
      const chest = invasionChest({ ...won, seed }, content);
      assert.equal(Object.values(chest.materials).reduce((sum, count) => sum + count, 0), rules.chest.pieces);
      for (const key of Object.keys(chest.materials)) assert.ok(!['mythic', 'divine'].includes(key.split(':')[1]), key);
      if (chest.item) {
        items += 1;
        assert.equal(chest.item.rarity, 'legendary');
      }
    }
    assert.ok(items > 6 && items < 40, `${items} items in 400`);
    assert.deepEqual(invasionChest({ ...won, seed: 'x' }, content), invasionChest({ ...won, seed: 'x' }, content));
    // Against one too weak however strengthened, less.
    assert.ok(invasionChest({ ...won, ratio: rules.strength.even * 0.3, seed: 'x' }, content).gold < invasionChest({ ...won, seed: 'x' }, content).gold / 2);
  });

  test('a lost defence costs a tenth of the gold and of the materials, the commonest first', () => {
    const ended = hunt([1]);
    const toll = invasionToll(ended, 0.9, content);
    assert.deepEqual(toll, { gold: 500, materials: { 'material:common': 1 } });
    assert.deepEqual(withToll(ended, toll).materials, { 'material:legendary': 1, 'material:common': 4, 'material:rare': 6 });
    assert.equal(withToll(ended, toll).gold, 4500);
    assert.equal(withToll({ ...ended, gold: 100 }, toll).gold, 0);
    assert.deepEqual(invasionToll({ ...ended, result: 'fainted' }, 1, content), { gold: 0, materials: {} });
    assert.deepEqual(invasionToll(null, 1, content), { gold: 0, materials: {} });
  });

  // A player's idea (25.12.2026): the weaker the one invaded, the less it
  // brings. Of the Odłamki and the Honor a half at least stays (the author,
  // 1.01.2027: „3 - A i B”), but where the Kara can grow no more.
  test('the Kara Najeźdźcy takes as much off the gold and the materials, and at most a half of the Odłamki and the Honor', () => {
    const ended = { result: 'success', gold: 5000, materials: {} };
    const { edge, most } = rules.penalty;
    const at = (penalty) => edge / (1 - penalty);
    assert.deepEqual([0.7, 0.9, edge, 1, at(0.4), at(most)].map((ratio) => Math.round(tollShare(ratio, content) * 1000)), [100, 100, 100, 94, 60, 10]);
    assert.deepEqual([edge, at(0.4), at(most)].map((ratio) => invasionToll(ended, ratio, content).gold), [500, 300, 50]);
    const prizes = [0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.76, 0.88, most].map((penalty) => invasionHonor(at(penalty), 'invader', content));
    assert.deepEqual(prizes.map((prize) => [prize.shards, prize.honor]), [[5, 10], [5, 9], [4, 8], [3, 6], [3, 5], [3, 5], [3, 5], [3, 5], [1, 1]]);
    assert.deepEqual(invasionHonor(30, 'invader', content), { honor: 1, shards: 1 });
    // The one who defends against it loses nothing of its own prize.
    assert.deepEqual(invasionHonor(6, 'target', content), invasionHonor(edge, 'target', content));
  });

  test("Honor's ranks", () => {
    assert.equal(honorRank(0, content).rank.id, rules.ranks[0].id);
    const second = rules.ranks[1].honor;
    assert.equal(honorRank(second - 1, content).rank.id, rules.ranks[0].id);
    assert.equal(honorRank(second, content).rank.id, rules.ranks[1].id);
    assert.equal(honorRank(second / 2, content).share, 0.5);
    assert.deepEqual([honorRank(1e6, content).next, honorRank(1e6, content).share], [null, 1]);
  });

  test('the Punkty Czasu for the Honor grow with every place, one at each rank, and go on past the last', () => {
    const { steps, later } = rules.honorGifts;
    assert.deepEqual(honorSteps(0, content), steps);
    for (let index = 1; index < steps.length; index += 1) assert.ok(steps[index].timePoints > steps[index - 1].timePoints);
    for (const rank of rules.ranks.slice(1)) assert.ok(steps.some((step) => step.honor === rank.honor), rank.id);
    const last = steps.at(-1).honor;
    assert.equal(honorSteps(last - 1, content).length, steps.length);
    assert.deepEqual(honorSteps(last, content).slice(steps.length), [{ honor: last + later.every, timePoints: later.timePoints }]);
    assert.equal(honorSteps(last + 2 * later.every, content).at(-1).honor, last + 3 * later.every);
  });

  test('a month of it: a title in about a week, the steed in about three months of almost daily play, the weakest not left behind', () => {
    const { players } = season({}, content);
    const weekly = (group) => average(group.map((player) => player.shards)) / 4;
    const weakest = [...players].sort((a, b) => a.luck - b.luck).slice(0, Math.ceil(players.length / 4));
    assert.ok(weekly(weakest) > weekly(players) * 0.75);
    const weeksOf = (group) => Object.fromEntries(rules.shop.map((good) => [good.id, good.shards / weekly(group)]));
    const weeks = weeksOf(players);
    assert.ok(weeks['title-invader'] < 2 && weeks['frame-rift'] > 1.5 && weeks['aura-rift'] < 7, JSON.stringify(weeks));
    // The steed (3450 C, the author: „żeby był rzadkim trofeum”).
    const keen = players.filter((player) => player.keen);
    assert.ok(weeksOf(keen)['mount-rift'] > 10 && weeksOf(keen)['mount-rift'] < 16, JSON.stringify(weeksOf(keen)));
    // No reward's Honor makes anyone wait longer than its Odłamki.
    for (const group of [players, keen, weakest]) for (const good of rules.shop) assert.ok(good.honor / (average(group.map((player) => player.honor)) / 4) <= good.shards / weekly(group), good.id);
  });
});

describe('through the API', () => {
  const { server, call, db, signUp } = useServer({ SETTLEMENT: 'on', ARENA: 'on', INVASIONS: 'on', TEST_CLOCK: 'on' });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  // Tomorrow's noon in Poland, so that no test crosses midnight and the
  // sessions, made now, still hold.
  const NOON = Math.floor(Date.now() / 86_400_000) * 86_400_000 + 86_400_000 + 11 * 3_600_000;
  const HOUR = 3_600_000;
  let ala;
  let bolek;

  // A player with a realistic character of the class and level.
  async function player(login, name, classId, level) {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name, classId, appearance: 'female' }, now: NOON });
    const { character, equipped } = playerOf('realistic', classId, level, content);
    const { id } = await first('SELECT id FROM characters WHERE name = ?', name);
    await run(
      'UPDATE characters SET level = ?, class_level = ?, points = ?, skills = ?, evolution = ?, hp = 9999999, hp_at = 0, tutorial = NULL WHERE id = ?',
      level,
      character.classLevel,
      JSON.stringify(character.points),
      JSON.stringify(character.skills),
      character.evolution ?? null,
      id,
    );
    await run('DELETE FROM items WHERE character_id = ?', id);
    for (const item of equipped) await run('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 0)', id, item.slot, JSON.stringify(item));
    return { cookie, id, name, level };
  }
  const gate = (who, open, now = NOON) => call('POST', '/api/invasions/gate', { cookie: who.cookie, body: { open }, now });
  const look = async (who, now = NOON) => (await call('GET', '/api/invasions', { cookie: who.cookie, now })).data.invasions;
  const attack = (who, target, now = NOON, more = {}) => call('POST', '/api/invasions/attack', { cookie: who.cookie, body: { id: target.id, ...more }, now });
  const card = (who, target, now = NOON) => call('GET', `/api/invasions/targets/${target.id}`, { cookie: who.cookie, now });
  // An exploration of a place well below the character's level, so that it
  // ends as planned.
  async function explore(who, now = NOON, minutes = 60) {
    const area = content.areas.filter((one) => one.maxLevel <= who.level - 8).at(-1);
    const answer = await call('POST', '/api/hunts', { cookie: who.cookie, body: { areaId: area.id, minutes }, now });
    assert.equal(answer.status, 201, JSON.stringify(answer.data));
    return first('SELECT * FROM activities WHERE character_id = ?', who.id);
  }
  const claim = async (who, now) => (await call('POST', '/api/hunts/claim', { cookie: who.cookie, body: {}, now })).data.report;
  // The kept exploration of a character with its end changed.
  async function ended(who, change) {
    const { hunt: kept } = await first('SELECT hunt FROM hunt_runs WHERE character_id = ?', who.id);
    const changed = { ...JSON.parse(kept), ...change };
    await run('UPDATE hunt_runs SET hunt = ? WHERE character_id = ?', JSON.stringify(changed), who.id);
    return changed;
  }
  // The Najeźdźca's fighter made far too strong or too weak, and neither
  // penalised nor strengthened, so that a test knows who wins and what.
  async function sure(target, winner) {
    const { id, invader } = await first('SELECT id, invader FROM invasions WHERE target_id = ? AND settled_at IS NULL', target.id);
    const kept = JSON.parse(invader);
    const strong = playerOf('realistic', 'warrior', winner === 'invader' ? 300 : 25, content);
    kept.fighter = { ...kept.fighter, character: { ...strong.character, level: kept.fighter.character.level }, equipped: winner === 'invader' ? strong.equipped : [] };
    await run('UPDATE invasions SET invader = ?, ratio = ? WHERE id = ?', JSON.stringify(kept), rules.penalty.edge, id);
    return id;
  }

  beforeEach(async () => {
    ala = await player('najala', 'Ala', 'warrior', 60);
    bolek = await player('najbolek', 'Bolek', 'archer', 60);
  });

  test('the first choice is free and a change costs, but not while an exploration runs', async () => {
    const before = await look(ala);
    assert.deepEqual([before.open, before.targets, before.left, before.honor, before.shards], [null, [], 3, 0, 0]);
    // The dot on the Walka until it is made.
    const dot = async () => (await call('GET', '/api/character', { cookie: ala.cookie, now: NOON })).data.invasionNews;
    assert.equal(await dot(), 'choice');
    assert.equal((await gate(ala, false)).data.invasions.open, false);
    assert.equal(await dot(), 0);
    const { price } = rules;
    assert.equal((await gate(ala, true)).data.error.code, 'pointsError');
    await run('UPDATE characters SET system_points = ?1, system_points_paid = ?1 WHERE id = ?2', price + 7, ala.id);
    const opened = await gate(ala, true);
    assert.equal(opened.data.invasions.open, true);
    assert.equal(opened.data.character.systemPoints, 7);
    // Of the points bought for money no more are left than there are.
    assert.equal((await first('SELECT system_points_paid FROM characters WHERE id = ?', ala.id)).system_points_paid, 7);
    await run('UPDATE characters SET system_points = ? WHERE id = ?', price, ala.id);
    await explore(ala);
    assert.equal((await gate(ala, false)).data.error.code, 'gateBusy');
    assert.equal((await look(ala)).busy, true);
    assert.equal((await gate(ala, 'tak')).status, 400);
  });

  test('from the Arena’s level', async () => {
    await run('UPDATE characters SET level = 24 WHERE id = ?', ala.id);
    const answer = await call('GET', '/api/invasions', { cookie: ala.cookie, now: NOON });
    assert.deepEqual([answer.status, answer.data.error.code], [403, 'locked']);
  });

  test('the levels the rules tell of: the band, and no level above the game’s top one', async () => {
    const told = async (level) => {
      await run('UPDATE characters SET level = ? WHERE id = ?', level, ala.id);
      const { from, to } = (await look(ala)).numbers;
      return [from, to];
    };
    assert.deepEqual(await told(60), Object.values(invasionBand(60, content)));
    assert.deepEqual(await told(486), [invasionBand(486, content).from, content.balance.progression.maxLevel]);
  });

  test('the list: open Szczeliny on an exploration, of others, near in level, outside the guild and unblocked', async () => {
    await gate(ala, true);
    await explore(bolek);
    // Bolek's is not open.
    assert.equal((await look(ala)).targets.length, 0);
    await gate(bolek, true);
    // Opened, with the exploration already under way (the next test).
    assert.equal((await look(ala)).targets.length, 1);
    await run('DELETE FROM activities');
    await explore(bolek);
    const [target] = (await look(ala)).targets;
    assert.deepEqual([target.id, target.name, target.level, target.party, target.revenge], [bolek.id, 'Bolek', 60, [], false]);
    // How strong its side is by the strengths alone.
    const [own, { power }] = [invasionPower(fighter('warrior', 60), content), await first('SELECT power FROM rift_trips')];
    assert.equal(target.side, invasionSideWord(own / power, content));
    assert.equal(target.endsAt, NOON + HOUR);
    assert.ok(target.area.name);
    // Nothing of what the exploration will bring or how it ends.
    assert.ok(!JSON.stringify(target).includes('hp'));
    // Out of the band, in the guild, blocked, and at the last minute.
    await run('UPDATE rift_trips SET level = 20');
    assert.equal((await look(ala)).targets.length, 0);
    await run('UPDATE rift_trips SET level = 60');
    await run("INSERT INTO guilds (id, name, name_key, tag, created_at) VALUES (5, 'Dąb', 'dąb', 'DB', 1)");
    for (const who of [ala, bolek]) await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, 5, 'member', 2)", who.id);
    assert.equal((await look(ala)).targets.length, 0);
    await run('DELETE FROM guild_members');
    const users = await Promise.all([ala, bolek].map(async (who) => (await first('SELECT user_id FROM characters WHERE id = ?', who.id)).user_id));
    for (const [from, to] of [users, [...users].reverse()]) {
      await run("INSERT INTO chat_blocks (user_id, blocked_id, name, created_at) VALUES (?, ?, 'x', 1)", from, to);
      assert.equal((await look(ala)).targets.length, 0);
      await run('DELETE FROM chat_blocks');
    }
    assert.equal((await look(ala, NOON + HOUR - 30_000)).targets.length, 0);
    assert.equal((await look(ala)).targets.length, 1);
  });

  // The penalty of the card is the trial fights' of the two very sides, the
  // same at every look, and the one the last fight goes by.
  test('the card tries the two sides against each other, and the attack goes by what it showed', async () => {
    for (const who of [ala, bolek]) await gate(who, true);
    await explore(bolek);
    const { status, data } = await card(ala, bolek);
    assert.equal(status, 200, JSON.stringify(data));
    const { target } = data;
    assert.deepEqual((await card(ala, bolek)).data.target, target);
    assert.deepEqual([target.id, target.name, target.party, target.chance], [bolek.id, 'Bolek', [], 50]);
    assert.ok(target.penalty >= -100 && target.penalty <= 90, `${target.penalty}`);
    assert.equal(target.toll, Math.round(1000 * rules.toll * (1 - Math.max(0, target.penalty) / 100)) / 10);
    // Nothing of what the exploration will bring or how it ends.
    assert.ok(!JSON.stringify(target).includes('hp'));
    // Weaker than it was: another number, so the attack waits for a new look.
    await run("UPDATE items SET slot = NULL WHERE character_id = ? AND slot IN ('head', 'hands')", ala.id);
    const weaker = (await card(ala, bolek)).data.target;
    assert.ok(weaker.penalty < target.penalty, `${weaker.penalty} and ${target.penalty}`);
    const refused = await attack(ala, bolek, NOON, { penalty: target.penalty });
    assert.deepEqual([refused.status, refused.data.error.code], [409, 'changedError']);
    const sent = await attack(ala, bolek, NOON, { penalty: weaker.penalty });
    assert.equal(sent.status, 200, JSON.stringify(sent.data));
    const [coming] = sent.data.invasions.underway;
    assert.equal(coming.penalty, weaker.penalty);
    const { ratio } = await first('SELECT ratio FROM invasions');
    assert.equal(Math.round(100 * invaderPenalty(ratio, content)), weaker.penalty);
    // On the report, and in the results of both, in the words of what it was.
    await run('UPDATE invasions SET ratio = 0.6');
    const report = await claim(bolek, NOON + HOUR + 1000);
    assert.equal(report.invasion.texts.penalty, 'Wzmocnienie Najeźdźcy: +57% HP i siły ciosów.');
    for (const who of [ala, bolek]) assert.equal((await look(who, NOON + HOUR + 2000)).history[0].penalty, -57);
  });

  test('a card of an exploration nobody may invade any more says so', async () => {
    for (const who of [ala, bolek]) await gate(who, true);
    assert.deepEqual([(await card(ala, bolek)).status, (await card(ala, { id: 'x' })).status], [409, 409]);
    await explore(bolek);
    assert.equal((await card(ala, bolek, NOON + HOUR - 30_000)).data.error.code, 'goneError');
    // One that will end in a faint has a card as any other.
    await ended(bolek, { result: 'fainted' });
    const { target } = (await card(ala, bolek)).data;
    assert.ok(target.penalty >= -100 && target.penalty <= 90);
    await gate(await player('najcela', 'Cela', 'mage', 60), false);
  });

  test('an exploration already under way comes onto the list as its Szczelina first opens (24.12.2026)', async () => {
    await gate(ala, true);
    const trip = await explore(bolek);
    assert.deepEqual((await look(ala)).targets, []);
    assert.equal((await gate(bolek, true)).status, 200);
    const { targets } = await look(ala);
    assert.deepEqual(targets.map((one) => [one.id, one.endsAt]), [[bolek.id, trip.ends_at]]);
    // With the strength of one that set out with its Szczelina open.
    const { power } = await first('SELECT power FROM rift_trips WHERE character_id = ?', bolek.id);
    assert.ok(power > 100, `${power}`);
    const attacked = await attack(ala, targets[0]);
    assert.equal(attacked.status, 200, JSON.stringify(attacked.data).slice(0, 200));
    // The card of who one meets, from the fights to come too.
    assert.equal(attacked.data.invasions.underway[0].other.card, true);
    // Left shut, nothing is written down.
    const cela = await player('najcela', 'Cela', 'mage', 60);
    await explore(cela);
    await gate(cela, false);
    assert.equal(await first('SELECT 1 FROM rift_trips WHERE character_id = ?', cela.id), null);
  });

  test('an exploration that will end in a faint stands on the list as any other', async () => {
    await gate(bolek, true);
    await explore(bolek);
    const { power } = await first('SELECT power FROM rift_trips WHERE character_id = ?', bolek.id);
    const { character, equipped } = playerOf('realistic', 'archer', 60, content);
    const usual = invasionPower({ character, equipped, name: 'Bolek' }, content);
    assert.ok(power > usual * 0.6 && power <= usual * 1.01, `${power} of ${usual}`);
  });

  test('a won invasion: the last fight on the report, the toll taken, and the spoils claimed once', async () => {
    for (const who of [ala, bolek]) await gate(who, true);
    await explore(bolek);
    const kept = await ended(bolek, { gold: 3000, materials: { 'material:common': 12, 'material:epic': 3 } });
    assert.equal(kept.result, 'success');
    const made = await attack(ala, bolek);
    assert.equal(made.status, 200, JSON.stringify(made.data));
    assert.equal(made.data.invasions.left, 2);
    assert.deepEqual(made.data.invasions.underway.map((one) => [one.other.name, one.result, one.at]), [['Bolek', 'coming', NOON + HOUR]]);
    // The same exploration has no place for another, and it cannot be
    // broken off.
    const cela = await player('najcela', 'Cela', 'mage', 60);
    await gate(cela, true);
    assert.equal((await attack(cela, bolek)).data.error.code, 'goneError');
    const broken = await call('POST', '/api/hunts/cancel', { cookie: bolek.cookie, body: {}, now: NOON + 1000 });
    assert.deepEqual([broken.status, broken.data.error.code], [409, 'breakError']);
    await sure(bolek, 'invader');

    const gold = (await first('SELECT gold FROM characters WHERE id = ?', bolek.id)).gold;
    const report = await claim(bolek, NOON + HOUR + 1000);
    assert.equal(report.invasion.won, false);
    assert.deepEqual([report.invasion.gold, report.invasion.materials.map((one) => [one.key, one.count])], [300, [['material:common', 2]]]);
    const last = report.fights.at(-1);
    assert.deepEqual([last.invasion, last.won, last.enemies[0].name, report.keyFight.index], [true, false, 'Ala', report.fights.length - 1]);
    assert.ok(last.events.length > 0);
    assert.match(report.entries.at(-1).text, /Szczelina/);
    assert.equal(report.summary.gold, 2700);
    // The summary of the long view counts it too (3448-3).
    assert.equal(report.summary.fights, report.fights.length);
    assert.equal(report.result, 'success');
    assert.equal(report.summary.penalty, 0);
    const after = await first('SELECT gold, materials FROM characters WHERE id = ?', bolek.id);
    assert.equal(after.gold, gold + 2700);
    assert.equal(JSON.parse(after.materials)['material:common'], 10);

    // The Najeźdźca's part waits, with its dot.
    const character = await call('GET', '/api/character', { cookie: ala.cookie, now: NOON + HOUR + 2000 });
    assert.equal(character.data.invasionNews, 1);
    const [won] = (await look(ala, NOON + HOUR + 2000)).history;
    assert.deepEqual([won.side, won.result, won.waiting, won.gold], ['invader', 'won', true, 300]);
    const fight = await call('GET', `/api/invasions/fights/${won.id}`, { cookie: ala.cookie, now: NOON + HOUR + 2000 });
    // The Najeźdźca watches it from its own side.
    assert.equal(fight.data.fight.won, true);
    assert.deepEqual([fight.data.fight.allies.map((one) => one.name), fight.data.fight.enemies.map((one) => one.name)], [['Ala'], ['Bolek']]);
    assert.equal((await call('GET', `/api/invasions/fights/${won.id}`, { cookie: cela.cookie, now: NOON + HOUR + 2000 })).status, 404);
    const mine = (await first('SELECT gold FROM characters WHERE id = ?', ala.id)).gold;
    const take = () => call('POST', '/api/invasions/claim', { cookie: ala.cookie, body: { id: won.id }, now: NOON + HOUR + 3000 });
    const [one, two] = await Promise.all([take(), take()]);
    assert.deepEqual([one.status, two.status].sort(), [200, 409]);
    const taken = await first('SELECT c.gold, c.materials, r.honor, r.shards, r.won FROM characters c JOIN rifts r ON r.character_id = c.id WHERE c.id = ?', ala.id);
    assert.deepEqual([taken.gold - mine, JSON.parse(taken.materials)['material:common'], taken.honor, taken.shards, taken.won], [300, 2, won.honor, won.shards, 1]);
    assert.equal((await look(ala, NOON + HOUR + 4000)).history[0].waiting, false);
  });

  test('a won defence brings the Skrzynia Szczeliny, the Honor and the Odłamki with the report', async () => {
    for (const who of [ala, bolek]) await gate(who, true);
    await explore(bolek);
    await ended(bolek, { gold: 1000, materials: {}, items: [] });
    await attack(ala, bolek);
    await sure(bolek, 'target');
    await run('UPDATE invasions SET ratio = 2');
    // The cron settles it before anyone looks.
    await server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(NOON + HOUR + 30_000) });
    const settled = await first('SELECT winner, settled_at, prize FROM invasions');
    assert.deepEqual([settled.winner, settled.settled_at], ['target', NOON + HOUR + 30_000]);
    const report = await claim(bolek, NOON + 2 * HOUR);
    const { invasion } = report;
    assert.equal(invasion.won, true);
    assert.equal(invasion.texts.penalty, 'Kara Najeźdźcy: −53% HP i siły ciosów.');
    assert.ok(invasion.gold > 0 && invasion.honor > 0 && invasion.shards > 0);
    assert.equal(invasion.materials.reduce((sum, one) => sum + one.count, 0), rules.chest.pieces);
    assert.equal(report.summary.gold, 1000 + invasion.gold);
    const rift = await first('SELECT honor, shards, defended FROM rifts WHERE character_id = ?', bolek.id);
    assert.deepEqual([rift.honor, rift.shards, rift.defended], [invasion.honor, invasion.shards, 1]);
    // The one who lost it has nothing to take, only the news.
    const lost = await look(ala, NOON + 2 * HOUR);
    assert.deepEqual([lost.history[0].result, lost.history[0].waiting, lost.shards], ['lost', true, 0]);
    assert.equal((await look(ala, NOON + 2 * HOUR)).history[0].waiting, false);
    assert.equal((await call('POST', '/api/invasions/claim', { cookie: ala.cookie, body: { id: lost.history[0].id }, now: NOON + 2 * HOUR })).status, 409);
  });

  test('the echoes of a Przymierze stand beside the explorer in the last fight', async () => {
    for (const who of [ala, bolek]) await gate(who, true);
    const cela = await player('najcela', 'Cela', 'cleric', 60);
    const invited = await call('POST', '/api/party/invite', { cookie: bolek.cookie, body: { name: 'Cela' }, now: NOON });
    assert.equal(invited.status, 200, JSON.stringify(invited.data));
    assert.equal((await call('POST', '/api/party/accept', { cookie: cela.cookie, body: { partyId: invited.data.party.id }, now: NOON })).status, 200);
    const alone = invasionPower(fighter('archer', 60), content);
    const area = content.areas.filter((one) => one.maxLevel <= 52).at(-1);
    const went = await call('POST', '/api/party/hunt', { cookie: bolek.cookie, body: { areaId: area.id, minutes: 60 }, now: NOON });
    assert.equal(went.status, 201, JSON.stringify(went.data));
    // Only the explorer's own trip is on the list, stronger by its echo.
    const trips = (await (await db()).prepare('SELECT character_id, power, party FROM rift_trips').all()).results;
    assert.deepEqual(trips.map((one) => [one.character_id, JSON.parse(one.party).map((mate) => [mate.kind, mate.name, mate.classId])]), [[bolek.id, [['echo', 'Cela', 'cleric']]]]);
    assert.ok(trips[0].power > alone);
    // Too strong for one alone, perhaps: made one that is within reach.
    await run('UPDATE rift_trips SET power = ?', Math.round(alone));
    assert.equal((await attack(ala, bolek)).status, 200);
    const report = await claim(bolek, NOON + HOUR + 1000);
    const last = report.fights.at(-1);
    assert.equal(last.invasion, true);
    assert.deepEqual([last.allies.map((one) => one.name), last.enemies.map((one) => one.name)], [['Bolek', 'Cela'], ['Ala']]);
    // Whose echo went has nothing of it.
    assert.equal(await first('SELECT 1 FROM rifts WHERE character_id = ?', cela.id), null);
  });

  test('the notices: to the Najeźdźca how it went, to the explorer in place of the end of its exploration, none at night', async () => {
    readFeatures({ ARENA: 'on', SETTLEMENT: 'on', INVASIONS: 'on', PACE: 'data' });
    for (const who of [ala, bolek]) await gate(who, true);
    await explore(bolek);
    await attack(ala, bolek);
    await sure(bolek, 'invader');
    const at = NOON + HOUR + 30_000;
    await server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(at) });
    // No phone, no notice.
    assert.equal((await invasionNotices(await db(), at - 60_000, at)).size, 0);
    const users = {};
    for (const who of [ala, bolek]) {
      users[who.name] = (await first('SELECT user_id FROM characters WHERE id = ?', who.id)).user_id;
      await run("INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, 'x', 'x', 1)", `https://example.com/${who.name}`, users[who.name]);
    }
    const due = await invasionNotices(await db(), at - 60_000, at);
    const { texts } = rules;
    assert.deepEqual(due.get(users.Ala), [{ tag: 'invasion', url: '#/najazdy', at, title: texts.pushWonTitle, body: texts.pushWonBody.replace('{name}', 'Bolek') }]);
    assert.deepEqual(due.get(users.Bolek), [{ tag: 'hunt', url: '#/walka', at, title: texts.pushDefenceLostTitle, body: texts.pushDefenceLostBody }]);
    // Not twice, and not between eleven in the evening and seven.
    assert.equal((await invasionNotices(await db(), at, at + 60_000)).size, 0);
    await run('UPDATE invasions SET settled_at = settled_at + ?', 11 * HOUR);
    assert.equal((await invasionNotices(await db(), at + 11 * HOUR - 60_000, at + 11 * HOUR)).size, 0);
  });

  test('a Najeźdźca whose character is gone still fights, and an explorer gone takes the invasion along', async () => {
    const cela = await player('najcela', 'Cela', 'mage', 60);
    for (const who of [ala, bolek, cela]) await gate(who, true);
    await explore(bolek);
    await attack(ala, bolek);
    await sure(bolek, 'target');
    const statements = characterRemoval(await db(), ala.id, NOON + 1000);
    await (await db()).batch(statements);
    assert.equal(await first('SELECT 1 FROM rifts WHERE character_id = ?', ala.id), null);
    assert.equal((await first('SELECT invader_id FROM invasions')).invader_id, null);
    const report = await claim(bolek, NOON + HOUR + 1000);
    assert.deepEqual([report.invasion.won, report.invasion.invader.name, report.fights.at(-1).enemies[0].name], [true, 'Ala', 'Ala']);
    assert.equal((await look(bolek, NOON + HOUR + 2000)).history[0].other.name, 'Ala');
    // The other way round: Cela invades Bolek, who goes away.
    await explore(bolek, NOON + 2 * HOUR);
    assert.equal((await attack(cela, bolek, NOON + 2 * HOUR + 1000)).status, 200);
    await (await db()).batch(characterRemoval(await db(), bolek.id, NOON + 2 * HOUR + 2000));
    assert.equal((await first('SELECT COUNT(*) AS count FROM invasions')).count, 0);
    assert.equal(await first('SELECT 1 FROM rift_trips'), null);
    const after = await look(cela, NOON + 3 * HOUR + 60_000);
    assert.deepEqual([after.left, after.underway, after.history], [3, [], []]);
  });

  test('an exploration that ends in a faint has no last fight, and the invasion comes back', async () => {
    for (const who of [ala, bolek]) await gate(who, true);
    await explore(bolek);
    await ended(bolek, { result: 'fainted' });
    await attack(ala, bolek);
    assert.equal((await look(ala)).left, 2);
    const report = await claim(bolek, NOON + HOUR + 1000);
    assert.equal(report.invasion, undefined);
    assert.ok(report.fights.every((fight) => !fight.invasion));
    const after = await look(ala, NOON + HOUR + 2000);
    assert.deepEqual([after.left, after.history[0].result, after.honor], [3, 'none', 0]);
  });

  // ---- The echo from the Szczelina (the author, 1.01.2027: „3 - A i B”) ----

  const CRON = { cron: '* * * * *' };
  const minute = async (at) => server.getWorker().scheduled({ ...CRON, scheduledTime: new Date(at) });
  const news = async (who, now) => (await call('GET', '/api/character', { cookie: who.cookie, now })).data;
  const echoes = async () => (await (await db()).prepare('SELECT * FROM invasions ORDER BY id').all()).results;
  // The Szczelina open long enough for an echo, whose character is known by
  // its strength on the one scale (as it set out once).
  async function rift(who, { due = true, strength = 1000 } = {}) {
    await gate(who, true);
    await run('UPDATE rifts SET echo_from = ?, strength = ? WHERE character_id = ?', due ? NOON : NOON + 24 * HOUR, strength, who.id);
  }
  // So far below or above everyone that no handicap helps.
  async function hopeless(who) {
    await run('UPDATE characters SET level = 25, class_level = 25 WHERE id = ?', who.id);
    await run('DELETE FROM items WHERE character_id = ?', who.id);
  }
  async function unbeatable(who) {
    const { character, equipped } = playerOf('best', 'warrior', 330, content);
    await run('UPDATE characters SET class_id = ?, level = 330, class_level = ?, points = ?, skills = ?, evolution = ? WHERE id = ?', 'warrior', character.classLevel, JSON.stringify(character.points), JSON.stringify(character.skills), character.evolution ?? null, who.id);
    await run('DELETE FROM items WHERE character_id = ?', who.id);
    for (const item of equipped) await run('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 0)', who.id, item.slot, JSON.stringify(item));
  }

  test('an echo waits for whom nobody has invaded for a day, at the end of an exploration that ends then or later, once a day', async () => {
    for (const who of [ala, bolek]) await gate(who, true);
    const DAY = 24 * HOUR;
    assert.deepEqual((await look(bolek)).echo, { from: NOON + DAY, when: 'later' });
    // Within the first day there is none. Setting out writes down how strong
    // the character is, for those who will meet its echo.
    for (const who of [ala, bolek]) {
      await explore(who);
      assert.equal((await news(who, NOON)).character.activity.echo, undefined);
      assert.equal((await claim(who, NOON + HOUR + 1000)).invasion, undefined);
    }
    const strengths = (await (await db()).prepare('SELECT strength FROM rifts').all()).results.map((one) => one.strength);
    assert.ok(strengths.every((one) => one > 100), `${strengths}`);
    assert.deepEqual(await echoes(), []);

    // It sets out before the day is over and ends after it.
    const now = NOON + DAY - HOUR / 2;
    await explore(bolek, now);
    assert.equal((await news(bolek, now)).character.activity.echo, true);
    assert.deepEqual((await look(bolek, now)).echo, { from: NOON + DAY, when: 'here' });
    // Nobody waits for it yet, so it may be called back.
    await minute(now + HOUR / 2);
    assert.deepEqual(await echoes(), []);
    await minute(now + HOUR + 20_000);
    const [met] = await echoes();
    assert.deepEqual([met.target_id, met.invader_id, met.echo, met.settled_at, met.cellar, met.revenge], [bolek.id, null, ala.id, now + HOUR + 20_000, 0, 0]);
    assert.ok(['target', 'invader'].includes(met.winner) && met.fight);
    // Of the echo only what the report and the page say of it.
    assert.deepEqual(Object.keys(JSON.parse(met.invader)).sort(), ['fighter', 'level', 'look']);
    assert.deepEqual(JSON.parse(met.invader).fighter, { name: 'Ala' });
    // Not twice.
    await minute(now + HOUR + 80_000);
    assert.equal((await echoes()).length, 1);

    const report = await claim(bolek, now + HOUR + 120_000);
    const { invasion } = report;
    assert.deepEqual([invasion.echo, invasion.won, invasion.invader.name, invasion.invader.level], [true, met.winner === 'target', 'Ala', 60]);
    const last = report.fights.at(-1);
    assert.deepEqual([last.invasion, last.echo, last.enemies.map((one) => one.name), last.allies.map((one) => one.name)], [true, true, ['Ala'], ['Bolek']]);
    assert.match(report.entries.at(-1).text, /wychodzi z niej echo: Ala, .*, poz\. 60\./);
    // The next one a day from the end of that exploration.
    assert.deepEqual((await look(bolek, now + 2 * HOUR)).echo, { from: now + HOUR + DAY, when: 'later' });
    await explore(bolek, now + 2 * HOUR);
    assert.equal((await news(bolek, now + 2 * HOUR)).character.activity.echo, undefined);
    assert.equal((await claim(bolek, now + 3 * HOUR + 1000)).invasion, undefined);
    assert.equal((await echoes()).length, 1);
    assert.equal((await look(bolek, now + 26 * HOUR)).echo.when, 'next');
  });

  test('a won echo brings what a won defence does, and whose echo it was hears nothing of it', async () => {
    for (const who of [ala, bolek]) await rift(who);
    await hopeless(ala);
    await explore(bolek);
    await ended(bolek, { gold: 1000, materials: {}, items: [] });
    const before = { rift: await first('SELECT * FROM rifts WHERE character_id = ?', ala.id), row: await first('SELECT * FROM characters WHERE id = ?', ala.id) };
    // Claimed before the cron has come: fought with the report.
    const report = await claim(bolek, NOON + HOUR + 1000);
    const [met] = await echoes();
    assert.deepEqual([met.winner, met.echo, met.settled_at, met.target_done_at], ['target', ala.id, NOON + HOUR + 1000, NOON + HOUR + 1000]);
    const { invasion } = report;
    assert.deepEqual([invasion.echo, invasion.won, invasion.texts.title, invasion.texts.prize, invasion.texts.revenge], [true, true, 'Echo pokonane', 'Skrzynia Szczeliny', null]);
    assert.equal(invasion.texts.penalty, 'Echo wzmocnione: +100% HP i siły ciosów.');
    assert.deepEqual([invasion.honor, invasion.shards], Object.values(invasionHonor(met.ratio, 'target', content)));
    assert.equal(invasion.materials.reduce((sum, one) => sum + one.count, 0), rules.chest.pieces);
    assert.equal(report.summary.gold, 1000 + invasion.gold);
    const mine = await first('SELECT honor, shards, defended, won FROM rifts WHERE character_id = ?', bolek.id);
    assert.deepEqual(mine, { honor: invasion.honor, shards: invasion.shards, defended: 1, won: 0 });
    // Among the last fights, to be watched again, with the card of its owner.
    const [past] = (await look(bolek, NOON + 2 * HOUR)).history;
    assert.deepEqual([past.side, past.echo, past.result, past.other.name, past.other.card, past.revengeUntil, past.waiting], ['target', true, 'won', 'Ala', true, undefined, false]);
    const fight = await call('GET', `/api/invasions/fights/${past.id}`, { cookie: bolek.cookie, now: NOON + 2 * HOUR });
    assert.deepEqual([fight.data.fight.allies[0].name, fight.data.fight.enemies[0].name], ['Bolek', 'Ala']);

    // Ala has nothing of it: no row changed, no fight, no dot.
    assert.deepEqual(await first('SELECT * FROM rifts WHERE character_id = ?', ala.id), before.rift);
    assert.deepEqual(await first('SELECT * FROM characters WHERE id = ?', ala.id), before.row);
    assert.deepEqual((await look(ala, NOON + 2 * HOUR)).history, []);
    assert.equal((await news(ala, NOON + 2 * HOUR)).invasionNews, 0);
    assert.equal((await call('GET', `/api/invasions/fights/${past.id}`, { cookie: ala.cookie, now: NOON + 2 * HOUR })).status, 404);

    // Her character gone, the fight stays with her name.
    await (await db()).batch(characterRemoval(await db(), ala.id, NOON + 3 * HOUR));
    const [kept] = (await look(bolek, NOON + 3 * HOUR)).history;
    assert.deepEqual([kept.other.name, kept.other.level, kept.other.card, kept.echo], ['Ala', 25, undefined, true]);
  });

  test('a lost echo costs nothing, and there is no rewanż for it', async () => {
    for (const who of [ala, bolek]) await rift(who);
    await unbeatable(ala);
    await explore(bolek);
    await ended(bolek, { gold: 3000, materials: { 'material:common': 12 }, items: [] });
    const users = {};
    for (const who of [ala, bolek]) {
      users[who.name] = (await first('SELECT user_id FROM characters WHERE id = ?', who.id)).user_id;
      await run("INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, 'x', 'x', 1)", `https://example.com/${who.name}`, users[who.name]);
    }
    const at = NOON + HOUR + 30_000;
    await minute(at);
    // The word of it in place of the exploration's end, to the explorer alone.
    readFeatures({ ARENA: 'on', SETTLEMENT: 'on', INVASIONS: 'on', PACE: 'data' });
    const due = await invasionNotices(await db(), at - 60_000, at);
    assert.deepEqual([...due], [[users.Bolek, [{ tag: 'hunt', url: '#/walka', at, title: rules.texts.pushEchoLostTitle, body: 'Wygrywa echo: Ala. Nic nie tracisz, a walka jest w raporcie.' }]]]);
    const gold = (await first('SELECT gold FROM characters WHERE id = ?', bolek.id)).gold;
    const report = await claim(bolek, NOON + 2 * HOUR);
    const { invasion } = report;
    assert.deepEqual([invasion.echo, invasion.won, invasion.gold, invasion.materials, invasion.item, invasion.honor], [true, false, 0, [], null, undefined]);
    assert.deepEqual([invasion.texts.title, invasion.texts.prize, invasion.texts.revenge, invasion.texts.noLoss], ['Echo wygrywa', null, null, 'bez strat']);
    assert.match(invasion.texts.text, /nic nie tracisz/);
    assert.equal(report.summary.gold, 3000);
    const after = await first('SELECT c.gold, c.materials, r.honor, r.shards, r.defended FROM characters c JOIN rifts r ON r.character_id = c.id WHERE c.id = ?', bolek.id);
    assert.deepEqual([after.gold - gold, JSON.parse(after.materials)['material:common'], after.honor, after.shards, after.defended], [3000, 12, 0, 0, 0]);
    const [lost] = (await look(bolek, NOON + 2 * HOUR)).history;
    assert.deepEqual([lost.result, lost.echo, lost.revengeUntil], ['lost', true, undefined]);
    // Ala explores: no rewanż on Bolek's list, and an invasion of hers today
    // is one of his three, whatever her echo did.
    await run('UPDATE characters SET level = 60 WHERE id = ?', ala.id);
    await run('UPDATE rift_trips SET level = 60');
    await explore(ala, NOON + 2 * HOUR);
    assert.deepEqual((await look(bolek, NOON + 2 * HOUR)).targets.filter((one) => one.revenge), []);
  });

  test('a Najeźdźca goes first, and puts the echo off by a day; the day’s limit of invasions leaves echoes out', async () => {
    for (const who of [ala, bolek]) await rift(who);
    await explore(bolek);
    assert.equal((await news(bolek, NOON)).character.activity.echo, true);
    assert.equal((await attack(ala, bolek)).status, 200);
    // Nothing tells the explorer of it: an echo still waits if nobody came.
    assert.equal((await news(bolek, NOON + 1000)).character.activity.echo, true);
    await minute(NOON + HOUR + 20_000);
    const report = await claim(bolek, NOON + HOUR + 60_000);
    assert.deepEqual([report.invasion.echo, report.invasion.invader.name, report.fights.filter((one) => one.invasion).length], [undefined, 'Ala', 1]);
    assert.deepEqual((await echoes()).map((one) => [one.invader_id, one.echo]), [[ala.id, null]]);
    assert.deepEqual((await look(bolek, NOON + 2 * HOUR)).echo, { from: NOON + 25 * HOUR, when: 'later' });

    // Three echoes of the same day stand in nobody's way.
    await run('DELETE FROM invasions');
    const { day } = { day: questPeriod('daily', NOON, content).key };
    for (const seed of ['a', 'b', 'c']) await run("INSERT INTO invasions (target_id, seed, echo, day, created_at, ratio, invader, winner, settled_at, invader_done_at, target_done_at) VALUES (?, ?, ?, ?, 1, 1, '{\"fighter\":{\"name\":\"Ala\"}}', 'target', 1, 1, 1)", bolek.id, seed, ala.id, day);
    await explore(bolek, NOON + 2 * HOUR);
    assert.equal((await look(ala, NOON + 2 * HOUR)).targets.length, 1);
    assert.equal((await attack(ala, bolek, NOON + 2 * HOUR)).status, 200);
  });

  test('no echo with the Szczelina shut, for a short or a quick exploration, nor at the end of a faint or a retreat: that one waits for the next', async () => {
    await rift(ala);
    // Shut.
    await gate(bolek, false);
    await explore(bolek);
    assert.equal((await look(bolek)).echo, null);
    assert.equal((await news(bolek, NOON)).character.activity.echo, undefined);
    assert.equal((await claim(bolek, NOON + HOUR + 1000)).invasion, undefined);
    await run('UPDATE rifts SET open = 1, echo_from = 0 WHERE character_id = ?', bolek.id);
    // Under an hour.
    let now = NOON + 2 * HOUR;
    const area = content.areas.filter((one) => one.maxLevel <= 52).at(-1);
    assert.equal((await call('POST', '/api/hunts', { cookie: bolek.cookie, body: { areaId: area.id, minutes: 30 }, now })).status, 201);
    assert.equal((await news(bolek, now)).character.activity.echo, undefined);
    assert.equal((await look(bolek, now)).echo.when, 'next');
    assert.equal((await claim(bolek, now + HOUR)).invasion, undefined);
    // A quick one, or one for the wanted poster, which nobody may invade either.
    const ahead = (options, from = 10) => echoAhead({ kind: 'hunt', minutes: 60, ends_at: 10, options: JSON.stringify(options) }, from);
    assert.deepEqual([ahead({}), ahead({ quick: 'quick' }), ahead({ quarry: { id: 'x' } }), ahead({}, 11), ahead({}, null), echoAhead(null, 10)], [true, false, false, false, false, false]);
    // A faint or a retreat.
    for (const result of ['fainted', 'escaped']) {
      now += 2 * HOUR;
      await explore(bolek, now);
      assert.ok((await first('SELECT strength FROM rift_trips WHERE character_id = ?', bolek.id)).strength > 100);
      await ended(bolek, { result });
      await minute(now + HOUR + 20_000);
      assert.equal((await claim(bolek, now + HOUR + 60_000)).invasion, undefined, result);
    }
    assert.deepEqual(await echoes(), []);
    // The next that ends well has it, and until then it may be called back.
    now += 2 * HOUR;
    await explore(bolek, now);
    assert.equal((await call('POST', '/api/hunts/cancel', { cookie: bolek.cookie, body: {}, now: now + 1000 })).status, 200);
    await explore(bolek, now + 2000);
    assert.equal((await claim(bolek, now + HOUR + 3000)).invasion.echo, true);
    // One that will end in a faint is known as it sets out: it has no strength
    // written down, so nobody looks for its echo, and the page says what it
    // would of any other.
    now += 2 * HOUR;
    await run('DELETE FROM items WHERE character_id = ?', bolek.id);
    await run('UPDATE characters SET hp = 1, hp_at = ? WHERE id = ?', now, bolek.id);
    await run('UPDATE rifts SET echo_from = 0 WHERE character_id = ?', bolek.id);
    const hard = content.areas.filter((one) => one.minLevel <= 60 && one.maxLevel >= 60).at(-1);
    assert.equal((await call('POST', '/api/hunts', { cookie: bolek.cookie, body: { areaId: hard.id, minutes: 60 }, now })).status, 201);
    assert.notEqual((await first('SELECT faint_at FROM hunt_runs WHERE character_id = ?', bolek.id)).faint_at, null);
    assert.equal((await first('SELECT strength FROM rift_trips WHERE character_id = ?', bolek.id)).strength, null);
    assert.equal((await news(bolek, now)).character.activity.echo, true);
    // Until the Wieści z wyprawy have told it.
    assert.deepEqual([(await look(bolek, now)).echo.when, (await look(bolek, now + HOUR - 1000)).echo.when], ['here', 'next']);
    assert.equal((await claim(bolek, now + HOUR + 1000)).invasion, undefined);
  });

  test('the cron fights an echo in the language of its explorer, who alone reads it', async () => {
    for (const who of [ala, bolek]) await rift(who);
    // Each is the other's echo.
    for (const who of [ala, bolek]) await explore(who);
    await run("UPDATE users SET language = 'en' WHERE id = (SELECT user_id FROM characters WHERE id = ?)", ala.id);
    readFeatures({ ARENA: 'on', SETTLEMENT: 'on', INVASIONS: 'on', ENGLISH: 'on', PACE: 'data' });
    await settleInvasions(await db(), NOON + HOUR + 20_000);
    const logs = Object.fromEntries(await Promise.all((await echoes()).map(async (one) => [one.target_id, (await unpack(one.fight)).events.map((event) => event.text ?? '').join(' ')])));
    assert.match(logs[ala.id], /loses/);
    assert.match(logs[bolek.id], /traci/);
    assert.ok(!/traci/.test(logs[ala.id]) && !/loses/.test(logs[bolek.id]));
  });

  // The Szczeliny of before the echoes (migration 0393): a day from the last
  // fight or from the opening, and no echo for an exploration under way then.
  test('the day counts from the last fight of before the echoes too, and not for an exploration under way', async () => {
    const cela = await player('najcela', 'Cela', 'mage', 60);
    const day = 24 * HOUR;
    await run('INSERT INTO rifts (character_id, open, chosen_at, changed_at) VALUES (?, 1, 1, ?), (?, 1, 1, NULL), (?, 1, 1, NULL)', ala.id, 10 * day, bolek.id, cela.id);
    const old = (seed, winner, at) => run("INSERT INTO invasions (target_id, seed, day, created_at, ratio, invader, winner, settled_at) VALUES (?, ?, 'x', 1, 1, '{}', ?, ?)", bolek.id, seed, winner, at);
    await old('a', 'invader', 20 * day);
    await old('b', 'none', 30 * day);
    await run("INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start) VALUES (?, 'hunt', 'windfalls-edge', 60, 1, ?, 'c', 1)", cela.id, 40 * day);
    const [moved] = readFileSync(new URL('../migrations/0393_rift_echoes.sql', import.meta.url), 'utf8').match(/^UPDATE rifts[^;]*/m);
    await run(moved);
    const from = async (who) => (await first('SELECT echo_from FROM rifts WHERE character_id = ?', who.id)).echo_from;
    assert.deepEqual([await from(ala), await from(bolek), await from(cela)], [11 * day, 21 * day, 40 * day + 1]);
  });

  // It is something more: whatever is wrong with the other character, the
  // report comes.
  test('an echo that cannot be fought never stands in the way of the report', async () => {
    for (const who of [ala, bolek]) await rift(who);
    await run("UPDATE characters SET class_id = 'nobody' WHERE id = ?", ala.id);
    await explore(bolek);
    await minute(NOON + HOUR + 20_000);
    const report = await claim(bolek, NOON + HOUR + 60_000);
    assert.deepEqual([report.result, report.invasion], ['success', undefined]);
    assert.deepEqual(await echoes(), []);
    // And the next one still waits.
    assert.equal((await look(bolek, NOON + 2 * HOUR)).echo.when, 'next');
  });

  test('whose echo it is: the nearest in strength, of any guild, not met lately, never of the same account or of one blocked', async () => {
    const others = [];
    for (const [index, name] of ['Cela', 'Darek', 'Ewa'].entries()) others.push(await player(`najecho${index}`, name, ['mage', 'cleric', 'shadow'][index], 60));
    const [cela, darek, ewa] = others;
    await rift(bolek);
    await explore(bolek);
    const { strength } = await first('SELECT strength FROM rift_trips WHERE character_id = ?', bolek.id);
    const even = rules.strength.even * strength;
    for (const [who, times] of [[ala, 3], [cela, 1.1], [darek, 1 / 1.3], [ewa, 1.7]]) await rift(who, { strength: even * times });
    const found = async () => (await echoRead(await db(), bolek.id, (await first('SELECT seed FROM activities WHERE character_id = ?', bolek.id)).seed).first())?.name;
    assert.equal(await found(), 'Cela');
    // Of its own guild too.
    await run("INSERT INTO guilds (id, name, name_key, tag, created_at) VALUES (5, 'Dąb', 'dąb', 'DB', 1)");
    for (const who of [bolek, cela]) await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, 5, 'member', 2)", who.id);
    assert.equal(await found(), 'Cela');
    const account = async (who) => (await first('SELECT user_id FROM characters WHERE id = ?', who.id)).user_id;
    const [mine, hers] = [await account(bolek), await account(cela)];
    for (const [from, to] of [[mine, hers], [hers, mine]]) {
      await run("INSERT INTO chat_blocks (user_id, blocked_id, name, created_at) VALUES (?, ?, 'x', 1)", from, to);
      assert.equal(await found(), 'Darek');
      await run('DELETE FROM chat_blocks');
    }
    await run("UPDATE characters SET user_id = ?, role = 'aside' WHERE id = ?", mine, cela.id);
    assert.equal(await found(), 'Darek');
    await run("UPDATE characters SET user_id = ?, role = 'player' WHERE id = ?", hers, cela.id);
    await run('UPDATE rifts SET open = 0 WHERE character_id = ?', cela.id);
    assert.equal(await found(), 'Darek');
    await run('UPDATE rifts SET open = 1 WHERE character_id = ?', cela.id);
    // One who has not set out since has no strength yet.
    await run('UPDATE rifts SET strength = NULL WHERE character_id = ?', cela.id);
    assert.equal(await found(), 'Darek');
    await run('UPDATE rifts SET strength = ? WHERE character_id = ?', even * 1.1, cela.id);
    // Day after day another, as long as there are others.
    const met = [];
    let now = NOON;
    for (let day = 0; day < 5; day += 1) {
      const report = await claim(bolek, now + HOUR + 1000);
      met.push(report.invasion.invader.name);
      now += 26 * HOUR;
      await explore(bolek, now);
      await run('UPDATE rift_trips SET strength = ?', strength);
    }
    assert.deepEqual(met, ['Cela', 'Darek', 'Ewa', 'Ala', 'Cela']);
    // One too weak for the Wzmocnienie to make even comes only after all the
    // others, met lately or not.
    await run('UPDATE rifts SET strength = ? WHERE character_id = ?', even * 0.49, darek.id);
    await run('UPDATE rifts SET open = 0 WHERE character_id IN (?, ?)', ala.id, ewa.id);
    assert.equal(await found(), 'Cela');
    await run('UPDATE rifts SET open = 0 WHERE character_id = ?', cela.id);
    assert.equal(await found(), 'Darek');
    await run('UPDATE rifts SET open = 1 WHERE character_id = ?', cela.id);
    // And the same one again where there is nobody else.
    await run('UPDATE rifts SET open = 0 WHERE character_id NOT IN (?, ?)', bolek.id, cela.id);
    assert.equal(await found(), 'Cela');
    await run('UPDATE rifts SET open = 0 WHERE character_id <> ?', bolek.id);
    assert.equal(await found(), undefined);
    assert.equal((await claim(bolek, now + HOUR + 1000)).invasion, undefined);
  });

  test('the day’s limits: three made, three received, the same two once, and a rewanż outside them', async () => {
    await gate(ala, true);
    const others = [];
    for (const [index, name] of ['Cela', 'Darek', 'Ewa', 'Franek'].entries()) {
      const one = await player(`najlim${index}`, name, ['mage', 'cleric', 'shadow', 'warrior'][index], 60);
      await gate(one, true);
      await explore(one, NOON, 120);
      others.push(one);
    }
    const franek = others[3];
    for (const one of others.slice(0, 3)) assert.equal((await attack(ala, one)).status, 200, one.name);
    assert.equal((await attack(ala, franek)).data.error.code, 'noneLeft');
    // The same two only once a day, whoever attacks.
    await explore(ala);
    assert.ok(!(await look(others[0])).targets.some((one) => one.id === ala.id));
    assert.equal((await attack(others[0], ala)).data.error.code, 'goneError');
    // Three on Ala's explorations a day; Franek wins his.
    const [gustaw, halina] = [await player('najgust', 'Gustaw', 'mage', 60), await player('najhal', 'Halina', 'cleric', 60)];
    for (const one of [bolek, gustaw, halina]) await gate(one, true);
    let now = NOON;
    for (const [index, comer] of [franek, bolek, gustaw].entries()) {
      if (index > 0) await explore(ala, now);
      assert.equal((await attack(comer, ala, now + 1000)).status, 200, comer.name);
      await sure(ala, index === 0 ? 'invader' : 'target');
      now += HOUR + 10_000;
      await claim(ala, now);
      now += 10_000;
    }
    await explore(ala, now);
    assert.equal((await look(halina, now + 1000)).targets.some((one) => one.id === ala.id), false);

    // Franek beat Ala today, so she may take a rewanż, though her day's
    // invasions are gone and they have met.
    await claim(franek, now);
    await explore(franek, now + 2000);
    const lostTo = async (who, name, at) => (await look(who, at)).history.find((one) => one.side === 'target' && one.other.name === name);
    const before = await look(ala, now + 3000);
    assert.deepEqual(before.targets.map((one) => [one.name, one.revenge]), [['Franek', true]]);
    assert.equal((await lostTo(ala, 'Franek', now + 3000)).revengeUntil, NOON + HOUR + 10_000 + rules.limits.revengeHours * HOUR);
    const taken = await attack(ala, franek, now + 4000);
    assert.equal(taken.status, 200, JSON.stringify(taken.data));
    assert.equal(taken.data.invasions.left, 0);
    assert.equal(taken.data.invasions.targets.length, 0);
    // One rewanż for a lost defence, and none for a lost rewanż.
    assert.equal((await lostTo(ala, 'Franek', now + 5000)).revengeUntil, undefined);
    await sure(franek, 'invader');
    now += HOUR + 60_000;
    const avenged = await claim(franek, now);
    assert.deepEqual([avenged.invasion.won, avenged.invasion.texts.revenge], [false, null]);
    assert.equal((await lostTo(franek, 'Ala', now + 1000)).revengeUntil, undefined);
    await claim(ala, now + 1000);
    await explore(ala, now + 2000);
    assert.equal((await look(franek, now + 3000)).targets.some((one) => one.id === ala.id), false);
    // The next day they are all back.
    assert.equal((await look(ala, NOON + 24 * HOUR)).left, 3);
  });

  test('a target far too strong or too weak cannot be invaded', async () => {
    for (const who of [ala, bolek]) await gate(who, true);
    await explore(bolek);
    for (const times of [10, 0.04]) {
      const { power } = await first('SELECT power FROM rift_trips');
      await run('UPDATE rift_trips SET power = ?', Math.round(power * times));
      const view = await look(ala);
      assert.deepEqual([view.targets.length, view.beyond], [0, 1]);
      assert.equal((await attack(ala, bolek)).data.error.code, 'goneError');
      await run('UPDATE rift_trips SET power = ?', power);
    }
  });

  // The author, 28.12.2026: „Za kolejne poziomy Honoru i Rangi w Nagrodach z
  // Najazdu powinny być do odebrania rosnące Punkty Czasu”.
  test('the Punkty Czasu for the Honor: a dot while they wait, all of them at once, each once', async () => {
    const { steps } = rules.honorGifts;
    const take = () => call('POST', '/api/invasions/honor', { cookie: ala.cookie, now: NOON });
    const dot = async () => (await call('GET', '/api/character', { cookie: ala.cookie, now: NOON })).data.invasionNews;
    assert.equal((await take()).data.error.code, 'nothingError', 'before the first choice');
    await gate(ala, true);
    assert.deepEqual([(await look(ala)).honorGifts.waiting, await dot(), (await take()).status], [0, 0, 409]);
    // The Honor it has already counts too.
    await run('UPDATE rifts SET honor = ? WHERE character_id = ?', steps[1].honor + 1, ala.id);
    const { honorGifts } = await look(ala);
    const due = steps[0].timePoints + steps[1].timePoints;
    assert.deepEqual([honorGifts.waiting, await dot()], [due, 1]);
    assert.deepEqual(honorGifts.steps.slice(0, 3).map((step) => step.state), ['waiting', 'waiting', 'ahead']);
    assert.equal(honorGifts.steps[1].rank, rules.ranks[1].name[1]);
    const points = () => first('SELECT time_points FROM characters WHERE id = ?', ala.id);
    const before = (await points()).time_points;
    // Two taps at once pay once.
    const taps = await Promise.all([take(), take()]);
    assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409], JSON.stringify(taps.map((one) => one.data.error)));
    const taken = taps.find((one) => one.status === 200).data;
    assert.deepEqual([taken.points, taken.invasions.honorGifts.waiting, taken.invasionNews], [due, 0, 0]);
    assert.equal((await points()).time_points - before, due);
    assert.equal((await take()).status, 409);
    // The next place alone, once its Honor is there.
    await run('UPDATE rifts SET honor = ? WHERE character_id = ?', steps[2].honor, ala.id);
    assert.equal((await take()).data.points, steps[2].timePoints);
  });

  test('the rewards: the Odłamki and the Honor they ask for, a title to wear', async () => {
    await gate(ala, true);
    const title = rules.shop.find((good) => good.kind === 'title');
    const buy = (id) => call('POST', '/api/invasions/buy', { cookie: ala.cookie, body: { id }, now: NOON });
    assert.equal((await buy(title.id)).data.error.code, 'shopError');
    await run('UPDATE rifts SET shards = ?, honor = 2000 WHERE character_id = ?', title.shards + 5, ala.id);
    const bought = await buy(title.id);
    assert.equal(bought.status, 200, JSON.stringify(bought.data));
    assert.equal(bought.data.invasions.shards, 5);
    assert.equal(bought.data.invasions.shop.find((good) => good.id === title.id).owned, true);
    assert.equal((await buy(title.id)).status, 409);
    const worn = await call('POST', '/api/achievements/title', { cookie: ala.cookie, body: { id: title.id }, now: NOON });
    assert.equal(worn.status, 200, JSON.stringify(worn.data));
    assert.equal((await call('GET', '/api/profile/Ala', { cookie: bolek.cookie, now: NOON })).data.profile.title, title.name[1]);
    assert.equal((await look(ala)).shop.find((good) => good.id === title.id).worn, true);
  });

  test('the frame, the aura and the steed: bought once for the Odłamki, worn and taken off like those of the Sklep Systemu', async () => {
    await gate(ala, true);
    const at = NOON + 60_000;
    const send = (path, body) => call('POST', path, { cookie: ala.cookie, body, now: at });
    const [frame, aura, steed] = ['frame', 'aura', 'mountSkin'].map((kind) => rules.shop.find((good) => good.kind === kind));
    const all = frame.shards + aura.shards + steed.shards;
    await run('UPDATE rifts SET shards = ?, honor = ? WHERE character_id = ?', all, steed.honor - 1, ala.id);
    // Not without its Honor, and the steed not without a mount to dress.
    assert.equal((await send('/api/invasions/buy', { id: steed.id })).data.error.code, 'shopError');
    await run('UPDATE rifts SET honor = ? WHERE character_id = ?', steed.honor, ala.id);
    assert.equal((await look(ala, at)).shop.find((good) => good.id === steed.id).noMount, true);
    assert.equal((await send('/api/invasions/buy', { id: steed.id })).data.error.code, 'shopError');
    await run(`UPDATE characters SET settlement = json_set(COALESCE(settlement, '{}'), '$.mount', 1) WHERE id = ?`, ala.id);
    for (const good of [frame, aura, steed]) {
      assert.equal((await send('/api/cosmetics/buy', { id: good.id })).data.error.code, 'event_only', 'never for the Punkty Systemu');
      const bought = await send('/api/invasions/buy', { id: good.id });
      assert.equal(bought.status, 200, JSON.stringify(bought.data));
      assert.equal((await send('/api/invasions/buy', { id: good.id })).status, 409, `${good.id} twice`);
      const worn = await send('/api/cosmetics/wear', { kind: good.kind, id: good.id });
      assert.equal(worn.status, 200, JSON.stringify(worn.data));
      assert.equal(worn.data.character.cosmetics[good.kind], good.id);
      const mine = (await look(ala, at)).shop.find((one) => one.id === good.id);
      assert.deepEqual([mine.owned, mine.worn, mine.noMount], [true, true, undefined]);
    }
    assert.equal((await look(ala, at)).shards, 0);
    const { profile } = (await call('GET', '/api/profile/Ala', { cookie: bolek.cookie, now: at })).data;
    assert.deepEqual([profile.frame, profile.aura], [frame.id, aura.id]);
    assert.equal((await send('/api/cosmetics/wear', { kind: 'aura', id: null })).data.character.cosmetics.aura, null);
    assert.equal((await look(ala, at)).shop.find((one) => one.id === aura.id).worn, false);
  });
});

// An echo beyond the Brama (guild-map.js) is no exploration of its
// character's: nobody can invade it, nor does it stand in anybody's way.
describe('beside the Mapa za Bramą', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on', ARENA: 'on', INVASIONS: 'on', GUILD_GATE: 'on', GUILD_DEN: 'on', GUILD_MAP: 'on', TEST_CLOCK: 'on' });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();

  test('a team on its way is on no list, and its characters explore and invade as ever', async () => {
    const monday = questPeriod('weekly', Date.UTC(2027, 0, 12, 12), content).startsAt;
    let now = monday - 3 * 24 * 3_600_000;
    const cookies = {};
    const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body, now });
    const ok = ({ status, data }) => {
      assert.ok(status < 300, JSON.stringify(data).slice(0, 300));
      return data;
    };
    for (const [login, name] of [['ada', 'Ada'], ['borys', 'Borys'], ['ewa', 'Ewa']]) {
      ({ cookie: cookies[login] } = await signUp(login));
      ok(await as(login, 'POST', '/api/character', { name, classId: 'warrior', appearance: 'female' }));
      await run('UPDATE characters SET level = 40, class_level = 40, gold = 5000, hp = 999999, tutorial = NULL, created_at = ?, seen_at = ? WHERE name = ?', monday - 30 * 24 * 3_600_000, now, name);
    }
    ok(await as('ada', 'POST', '/api/guild/found', { name: 'Piątka', tag: 'PI' }));
    ok(await as('ada', 'POST', '/api/guild/invite', { name: 'Borys' }));
    ok(await as('borys', 'POST', '/api/guild/accept', { guildId: ok(await as('borys', 'GET', '/api/guild')).invites[0].guildId }));
    await run("INSERT INTO guild_maps (guild_id, week, starts, land_id, bands, map, created_at) VALUES (999, '2027-01-04', 0, 'windfalls', '[]', '{\"places\":[],\"doors\":[]}', ?)", monday - 7 * 24 * 3_600_000);
    now = monday + 11 * 3_600_000;
    await run('UPDATE characters SET seen_at = ?', now);
    for (const login of ['ada', 'borys', 'ewa']) ok(await as(login, 'POST', '/api/invasions/gate', { open: true }));
    ok(await as('ada', 'GET', '/api/guild/map'));
    ok(await as('ada', 'POST', '/api/guild/map/seat', { place: 1, vote: 'guild' }));
    assert.equal(ok(await as('borys', 'POST', '/api/guild/map/seat', { place: 1, vote: 'guild' })).map.fives[0].state, 'road');

    const list = async (login) => ok(await as(login, 'GET', '/api/invasions')).invasions;
    const { id } = await first("SELECT id FROM characters WHERE name = 'Ada'");
    assert.equal((await first('SELECT COUNT(*) AS count FROM rift_trips')).count, 0);
    assert.deepEqual((({ targets, beyond }) => [targets, beyond])(await list('ewa')), [[], 0]);
    assert.equal((await as('ewa', 'POST', '/api/invasions/attack', { id })).data.error.code, 'goneError');
    // Ada's own exploration goes on the list while her echo is away, and she
    // is free to change her mind about the Szczelina before it.
    assert.equal((await list('ada')).busy, false);
    ok(await as('ada', 'POST', '/api/hunts', { areaId: content.areas.filter((one) => one.maxLevel <= 30).at(-1).id, minutes: 60 }));
    const view = await list('ewa');
    assert.equal(view.targets.length + view.beyond, 1);
  });
});

describe('without INVASIONS', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on', ARENA: 'on' });

  test('nothing of it shows and an exploration writes nothing of it', async () => {
    const { cookie } = await signUp('najoff');
    await call('POST', '/api/character', { cookie, body: { name: 'Bez Najazdow', classId: 'warrior', appearance: 'male' } });
    await (await db()).prepare('UPDATE characters SET level = 40, class_level = 40, tutorial = NULL').run();
    assert.equal((await call('GET', '/api/content', { cookie })).data.invasions, false);
    for (const [method, path, body] of [
      ['GET', '/api/invasions'],
      ['POST', '/api/invasions/gate', { open: true }],
      ['POST', '/api/invasions/attack', { id: 1 }],
      ['POST', '/api/invasions/claim', { id: 1 }],
      ['POST', '/api/invasions/buy', { id: 'title-invader' }],
      ['GET', '/api/invasions/fights/1'],
      ['GET', '/api/invasions/targets/1'],
    ]) assert.equal((await call(method, path, { cookie, body })).status, 404, path);
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: content.areas[0].id, minutes: 60 } })).status, 201);
    assert.equal((await (await db()).prepare('SELECT COUNT(*) AS count FROM rift_trips').first()).count, 0);
    assert.equal((await call('GET', '/api/character', { cookie })).data.invasionNews, 0);
    assert.equal((await call('POST', '/api/hunts/cancel', { cookie, body: {} })).status, 200);
  });
});

// The engine's own exploration, as the server keeps it, gives a last fight.
test('a real exploration’s end goes into the last fight', () => {
  const own = fighter('cleric', 60);
  const area = content.areas.find((one) => one.minLevel <= 40 && one.maxLevel >= 40);
  const mates = companions(60, 2);
  const made = simulateHunt({ ...own, hp: 1e9, areaId: area.id, minutes: 60, seed: 'real', companions: mates }, content);
  assert.equal(made.result, 'success');
  const side = invasionSide(made, { fighter: own, companions: mates });
  const ratio = invasionRatio({ power: invasionPower(fighter('mage', 70), content), level: 70 }, { power: explorerPower(made, { fighter: own, companions: mates }, content), level: 60 }, content);
  const fight = invasionFight({ ...side, invader: fighter('mage', 70, 'Bolek'), penalty: invaderPenalty(ratio, content), seed: createRng('x').int(0, 9) }, content);
  assert.ok(['target', 'invader'].includes(fight.winner));
  assert.equal(fight.fight.allies.length, 1 + side.mates.length);
});
