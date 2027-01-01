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
//           left behind long ago.
//   goods   from `goodsFrom` on, things one uses up in place of the wood, the
//           common materials and the common items: Punkty Czasu, scrolls for
//           the Kowadło, potions and dishes among the weak ones, a gem and a
//           rare material among the fair ones.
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
  // The goods come from this level on.
  goodsFrom: 100,
  // The weak ones: a prize of Punkty Czasu of each size (50 a day in all, as
  // the Pustelnik sells 30 a day for over an hour's gold each, and a quarter of
  // the characters from level 250 buy them all), a scroll of each kind from a
  // level on, and a potion or a dish in each place left, by turns, among
  // the `newest` ones of the character's level.
  weak: {
    time: [20, 15, 10, 5],
    scrolls: [[100, 'steady-scroll'], [200, 'ward-scroll']],
    newest: 4,
  },
  // The gem and the material among the fair prizes, from a level on.
  gems: [[100, 'sapphire'], [150, 'ruby'], [200, 'diamond']],
  materials: [[100, 'legendary'], [200, 'mythic']],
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

const along = (steps, level) => steps.filter(([from]) => level >= from).at(-1)[1];

function itemFor(basis, slot, rarityId, rng, content) {
  const ladder = rng.pick(laddersOf(basis.classId, basis.classLevel, slot, content));
  return engine.generateItem({ baseId: ladder.at(-1).id, level: basis.level, rarityId }, rng, content);
}

/**
 * The day's pool of the character: `basis` as the Wheel keeps it, with
 * `places` (weakestPlaces). Today's pool where none of `changes` is asked for.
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
    return { ...prize, slot, item: itemFor(basis, slot, prize.item.rarity, rng, content) };
  };
  const top = today.filter((prize) => prize.tier === 'great' || prize.tier === 'good').map(aimed);
  let fair = today.filter((prize) => prize.tier === 'fair');
  let weak = today.filter((prize) => prize.tier === 'weak');
  const cake = { kind: 'dish', tier: 'fair', key: numbers.cake.id, count: numbers.cake.portions };
  if (goods) {
    const gem = { kind: 'gem', tier: 'fair', key: along(numbers.gems, basis.level), count: 1 };
    const material = { kind: 'material', tier: 'fair', key: engine.stackKey('material', along(numbers.materials, basis.level)), count: 1 };
    fair = [...(has('cake') ? [cake] : fair.slice(0, 1).map(aimed)), gem, material];
    const { time, scrolls, newest } = numbers.weak;
    const sure = [
      ...time.map((points) => ({ kind: 'time', tier: 'weak', key: 'time-points', count: points })),
      ...scrolls.filter(([from]) => basis.level >= from).map(([, key]) => ({ kind: 'scroll', tier: 'weak', key, count: 1 })),
    ];
    // Each potion and dish once.
    const left = Object.fromEntries([['potion', content.potions], ['dish', content.dishes]].map(([kind, list]) => [kind, list.filter((one) => one.level <= basis.level).slice(-newest)]));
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
 * for it, and `asked`, the same but with what no NPC buys counted at what it
 * would cost the character otherwise: a scroll at the smith's price, a Punkt
 * Czasu as the minute of exploring it saves.
 */
export function worthOf(prize, basis, content, numbers = NUMBERS) {
  const { sellBonus = 0, tanneryPremium = 0, level } = basis;
  // Jagna's, Zbylut's and the tanner's premiums are the same five steps.
  const over = (1 + sellBonus) * (1 + tanneryPremium);
  const both = (gold) => ({ paid: gold, asked: gold });
  if (['item', 'material', 'resource'].includes(prize.kind)) return both(engine.prizeWorth(prize, basis, content));
  if (prize.kind === 'potion') return both(prize.count * engine.potionPrice(content.potionsById[prize.key], content) * over);
  if (prize.kind === 'dish') return both(prize.count * (prize.key === numbers.cake.id ? numbers.cake.price : content.pantryById[prize.key].price) * over);
  if (prize.kind === 'gem') return both(prize.count * content.mineralsById[prize.key].price * (1 + sellBonus));
  if (prize.kind === 'scroll') return { paid: 0, asked: prize.count * content.settlement.forge[prize.key === 'ward-scroll' ? 'scroll' : 'steadyScroll'].gold };
  if (prize.kind === 'time') return { paid: 0, asked: (prize.count * engine.exploringHourGold(level, content)) / 60 };
  throw new Error(`unknown prize ${prize.kind}`);
}
