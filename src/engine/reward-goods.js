// @ts-check
// The professions' goods in rewards (DECISIONS.md, "Zapasy w nagrodach";
// the author, 10.12.2026: „Wszędzie nagrodami są materiały ze stworów a
// mogłyby przecież być wszelkie inne przedmioty - zioła, mikstury, potrawy,
// ryby, plony”): beside the creatures' materials, the Wieże's floors and the
// guild's chests give pieces of supplies. Each piece is of a kind drawn by
// its weight (data/professions.json rewardGoods.kinds), one of the kind's
// `newest` goods a character of the level knows (the goods' own levels, as
// the Profesje give them), so many of it as the kind's count draws. Herbs
// go to the herbs, fish, crops and dishes to the Spiżarnia, potions to the
// bag, where they take room (the server: what does not fit is lost, and the
// words say so). The Encyklopedia counts the herbs and potions held, as any
// other (the author: „niech i odblokowuje”). Where the server's pace says so
// (`onlyOpen`, pace.js) a kind comes only once the profession that makes it is
// open to a character of the level, and the others come in its place.
// Pure: the seed is the server's.

import { professionOpen } from './professions.js';
import { createRng } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ herbs: Record<string, number>, pantry: Record<string, number>, potions: Record<string, number> }} RewardGoods The goods by where they go, each by id. */
/** @typedef {{ kind: string, id: string, name: string, count: number }} RewardGood One good of a reward, as a page shows it. */

// Where the goods of a kind are listed in the content, and where a
// character keeps them.
const LISTS = /** @type {Record<string, string>} */ ({ herb: 'herbs', fish: 'fish', crop: 'crops', dish: 'dishes', potion: 'potions' });
const STORES = /** @type {Record<string, 'herbs' | 'pantry' | 'potions'>} */ ({ herb: 'herbs', fish: 'pantry', crop: 'pantry', dish: 'pantry', potion: 'potions' });

// The part of the content that names the profession a kind comes from.
const WORKS = /** @type {Record<string, string>} */ ({ herb: 'gathering', fish: 'fishing', crop: 'farming', dish: 'cooking', potion: 'brewing' });

/** @returns {RewardGoods} */
export const emptyRewardGoods = () => ({ herbs: {}, pantry: {}, potions: {} });

// Whether goods hold nothing.
/**
 * @param {RewardGoods} goods
 */
export const rewardGoodsEmpty = (goods) => [goods.herbs, goods.pantry, goods.potions].every((store) => Object.keys(store).length === 0);

// `pieces` pieces of supplies for a character of `level`, drawn from `seed`:
// the same seed, the same goods.
/**
 * @param {{ level: number, pieces: number, seed: string | number }} options
 * @param {Content} content
 * @returns {RewardGoods}
 */
export function rewardGoods({ level, pieces, seed }, content) {
  const goods = emptyRewardGoods();
  const rules = content.rewardGoods;
  if (!rules || !(pieces > 0)) return goods;
  const open = (/** @type {string} */ kind) => !rules.onlyOpen || professionOpen(content.professionsById[content[WORKS[kind]].profession], level, content);
  const kinds = rules.kinds
    .filter((/** @type {{ kind: string }} */ { kind }) => open(kind))
    .map((/** @type {{ kind: string, weight: number, count: [number, number] }} */ kind) => ({
      ...kind,
      known: /** @type {{ id: string, level: number }[]} */ (content[LISTS[kind.kind]] ?? []).filter((good) => good.level <= level).slice(-rules.newest),
    }))
    .filter((/** @type {{ known: unknown[] }} */ kind) => kind.known.length > 0);
  if (kinds.length === 0) return goods;
  const rng = createRng(`${seed}:goods`);
  for (let piece = 0; piece < pieces; piece++) {
    const kind = rng.weighted(kinds);
    const good = rng.pick(kind.known);
    const store = goods[STORES[kind.kind]];
    store[good.id] = (store[good.id] ?? 0) + rng.int(kind.count[0], kind.count[1]);
  }
  return goods;
}

// The goods as a page shows them: herbs, then the Spiżarnia's, then the
// potions, each with its name.
/**
 * @param {RewardGoods} goods
 * @param {Content} content
 * @returns {RewardGood[]}
 */
export function rewardGoodsList(goods, content) {
  /** @type {[string, Record<string, number>, Record<string, { name: string }>][]} */
  const stores = [
    ['herb', goods.herbs, content.herbsById],
    ['pantry', goods.pantry, content.pantryById],
    ['potion', goods.potions, content.potionsById],
  ];
  return stores.flatMap(([kind, store, byId]) =>
    Object.entries(store)
      .filter(([, count]) => count > 0)
      .map(([id, count]) => ({ kind, id, name: byId[id]?.name ?? id, count })),
  );
}

// The goods in words, as the materials are: "żywokost ×3, pieczona rzepa".
// In Polish each name starts small, as inside a sentence (all the goods'
// first words are common ones, and "balsam Jagny" keeps its capital).
/**
 * @param {RewardGoods} goods
 * @param {Content} content
 * @returns {string}
 */
export const rewardGoodsText = (goods, content) =>
  rewardGoodsList(goods, content)
    .map((good) => {
      const name = content.language === 'en' ? good.name : good.name.charAt(0).toLowerCase() + good.name.slice(1);
      return good.count > 1 ? `${name} ×${good.count}` : name;
    })
    .join(', ');
