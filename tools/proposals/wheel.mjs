// A proposal for the Koło Fortuny (a player on Discord, 1.01.2027: „Aktualnie
// koło fortuny nie ma sensu w mid i late gamie”; the author: „koło fortuny
// najpierw do zaproponowania”): the day's pool as it would be drawn. Nothing
// of it is in the game. The Wheel stays the author's of 4.11.2026: one pool a
// day of fifteen prizes in four tiers, the same stakes and the same chances,
// each prize once. Four things change, each of which can go without the
// others (`changes`, all of them when none is asked for):
//
//   places  an item of the pool is for the places where the character wears
//           its weakest items, the better the prize the weaker the place, and
//           always of the best Ranga it may wear. Today the place and the
//           Ranga are drawn, so at level 200 nine items in ten are of a Ranga
//           left behind long ago. Made to measure, it is bound to the account
//           at once, as an item of the Warsztat is: a legendary of the best
//           Ranga sells for more on the Targowisko than it takes to win one.
//   goods   from `goodsFrom` on, things one uses up in place of the wood, the
//           common materials and the common items: Punkty Czasu and Odłamki
//           Rdzenia among the weak and the fair ones, potions and dishes
//           among the weak. Nobody can sell the first two. What sells was
//           left out: a scroll goes for 9000 zł and a legendary material for
//           11 000 on the Targowisko, so a spin for 300 would pay for itself
//           there, and the gems worth having are ones almost nobody can set
//           (a ruby takes Jubilerstwo 80; at levels 150-199 the middle one has 35).
//   cake    one of the three fair prizes is always the Kołacz Szczęściarza, a
//           dish nobody can cook; it stays with who won it (no Targowisko, no
//           Wymiana, no Skrzynia Konta), or a player's low characters, who spin
//           for 100 zł, would win it for the high one.
//   shoes   a free spin that gives nothing gives a horseshoe, and for `shoes`
//           of them one takes any prize of the day's pool but a mythic item,
//           or everyone would wait with them for a day that has one. Only the
//           free spin gives them, so no paid one is worth more by them.
//
// Used by tools/wheel-sim.mjs (what it gives back, by level) and by
// tools/wheel-census.mjs (on the characters of the live game). Pure: the
// caller gives the seeds.

import * as engine from '../../src/engine/index.js';

export const CHANGES = ['places', 'goods', 'cake', 'shoes'];

export const NUMBERS = {
  // The goods come from this level on: below it the items of the pool still help.
  goodsFrom: 100,
  // Beside the cake. The Labirynt gives 9 Odłamki for its third level and 16
  // for the Piekielny, the quests 2 a day, 5 a week and 12 a month; of the
  // characters from level 100 on nearly all have the Rdzeń open, and half of
  // them lack over 370 (from 150 over 980) to the last upgrade of what is in it.
  fair: { shards: 12, time: 30 },
  // Punkty Czasu of three sizes, 60 a day in all with the fair prize: the
  // Pustelnik sells 30 a day for over an hour's gold each, and a quarter of the
  // characters from level 250 buy them all. Odłamki of three, 18 a day in all
  // with the fair prize, and in the places left potions and dishes by turns,
  // among the newest ones of the level.
  weak: { time: [15, 10, 5], shards: [3, 2, 1], newest: { potion: 4, dish: 3 } },
  // What an Odłamek is counted as here, for nobody sells one: the third level
  // of the Labirynt gives 9 of them beside 45 minutes of exploring's gold.
  shardMinutes: 5,
  cake: { id: 'lucky-kolacz', name: 'Kołacz Szczęściarza', portions: 3, price: 100, bonuses: [{ kind: 'rare', value: 12 }, { kind: 'chests', value: 30 }] },
  shoes: 10,
};

// ---- The places ----

/** What the numbers of an item go by, whatever its „Jakość” and what was put into it. */
export const strengthOf = (item, content) => engine.budget(item.level, content.raritiesById[item.rarity].budget, content.balance);

// The bases a gear key may wear in a slot, a family at a time, from the first
// Ranga to the best its class level opens.
const kept = new WeakMap();
export function laddersOf(key, classLevel, slot, content) {
  if (!kept.has(content)) kept.set(content, new Map());
  const known = kept.get(content);
  const id = `${key}|${classLevel}|${slot}`;
  if (!known.has(id)) {
    const first = content.bases.filter((base) => engine.baseFamily(base) === base.id && base.slot === slot && engine.canUse(base.id, key, content));
    known.set(
      id,
      first.map((one) => content.bases.filter((base) => engine.baseFamily(base) === one.id && (base.classLevel ?? 1) <= classLevel).sort((a, b) => (a.classLevel ?? 1) - (b.classLevel ?? 1))),
    );
  }
  return known.get(id);
}

/** The places of the character from the weakest item in them to the best, an empty one first. */
export function weakestPlaces(equipped, { classId, classLevel }, content) {
  const slots = content.slots.filter((slot) => !slot.locked && laddersOf(classId, classLevel, slot.id, content).length > 0).map((slot) => slot.id);
  const held = new Map(equipped.map((item) => [item.slot, strengthOf(item, content)]));
  return [...slots].sort((a, b) => (held.get(a) ?? 0) - (held.get(b) ?? 0));
}

// ---- The pool ----

function itemFor(basis, slot, rarityId, rng, content) {
  const ladder = rng.pick(laddersOf(basis.classId, basis.classLevel, slot, content));
  return engine.generateItem({ baseId: ladder.at(-1).id, level: basis.level, rarityId }, rng, content);
}

/**
 * The day's pool of the character: `basis` as the Wheel keeps it, with
 * `places` (weakestPlaces), and `coreOpen` false where its Rdzeń is shut.
 * Today's pool where none of `changes` is asked for.
 */
export function proposedPrizes(basis, seed, day, content, changes = CHANGES, numbers = NUMBERS) {
  const today = engine.wheelPrizes(basis, seed, day, content);
  const has = (change) => changes.includes(change);
  const rng = engine.createRng(`${seed}:wheel-proposal:${day}`);
  const goods = has('goods') && basis.level >= numbers.goodsFrom;
  let place = 0;
  const aimed = (prize) => {
    if (prize.kind !== 'item' || !has('places')) return prize;
    const slot = basis.places[place % basis.places.length];
    place += 1;
    return { ...prize, slot, item: { ...itemFor(basis, slot, prize.item.rarity, rng, content), bound: true } };
  };
  const top = today.filter((prize) => prize.tier === 'great' || prize.tier === 'good').map(aimed);
  let fair = today.filter((prize) => prize.tier === 'fair');
  let weak = today.filter((prize) => prize.tier === 'weak');
  const cake = { kind: 'dish', tier: 'fair', key: numbers.cake.id, count: numbers.cake.portions };
  if (goods) {
    const open = basis.coreOpen !== false;
    const time = (tier) => (count) => ({ kind: 'time', tier, key: 'time-points', count });
    const shards = (tier) => (count) => ({ kind: 'shards', tier, key: 'shards', count });
    fair = [has('cake') ? cake : aimed(fair[0]), open ? shards('fair')(numbers.fair.shards) : aimed(fair[1]), time('fair')(numbers.fair.time)];
    const sure = [...numbers.weak.time.map(time('weak')), ...(open ? numbers.weak.shards.map(shards('weak')) : [])];
    // Each potion and dish once.
    const left = Object.fromEntries([['potion', content.potions], ['dish', content.dishes]].map(([kind, list]) => [kind, list.filter((one) => one.level <= basis.level).slice(-numbers.weak.newest[kind])]));
    const supplies = Array.from({ length: weak.length - sure.length }, (_, index) => {
      const kind = index % 2 === 0 ? 'potion' : 'dish';
      const one = rng.pick(left[kind]);
      left[kind] = left[kind].filter((other) => other !== one);
      return { kind, tier: 'weak', key: one.id, count: 1 };
    });
    weak = [...sure, ...supplies];
  } else {
    fair = has('cake') ? [cake, ...fair.slice(1).map(aimed)] : fair.map(aimed);
    weak = weak.map(aimed);
  }
  return [...top, ...fair, ...weak];
}

// ---- What a prize is worth ----

/**
 * What a prize is worth in gold: `paid`, the most an NPC pays the character
 * for it, and `asked`, the same but with what nobody buys counted as the
 * exploring it stands for: a Punkt Czasu as the minute it saves, an Odłamek
 * Rdzenia as `shardMinutes`.
 */
export function worthOf(prize, basis, content, numbers = NUMBERS) {
  const { sellBonus = 0, tanneryPremium = 0, level } = basis;
  // Jagna's, Zbylut's and the tanner's premiums are the same five steps.
  const over = (1 + sellBonus) * (1 + tanneryPremium);
  const both = (gold) => ({ paid: gold, asked: gold });
  if (['item', 'material', 'resource'].includes(prize.kind)) return both(engine.prizeWorth(prize, basis, content));
  if (prize.kind === 'potion') return both(prize.count * engine.potionPrice(content.potionsById[prize.key], content) * over);
  if (prize.kind === 'dish') return both(prize.count * (prize.key === numbers.cake.id ? numbers.cake.price : content.pantryById[prize.key].price) * over);
  const minutes = { time: 1, shards: numbers.shardMinutes }[prize.kind];
  if (minutes) return { paid: 0, asked: (prize.count * minutes * engine.exploringHourGold(level, content)) / 60 };
  throw new Error(`unknown prize ${prize.kind}`);
}
