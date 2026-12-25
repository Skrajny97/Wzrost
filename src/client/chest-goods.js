// The Skrzynia Konta's goods at hand on the pages (at-hand.js on the
// server; a player's idea, through the author, 22.12.2026: „Sprawić żeby
// materiały do craftu znajdujące się w skrzyni konta były dostępne do użytku
// dla wszystkich postaci bez wyciągania ich”): what the character uses up
// itself counts its own goods and the chest's together, "masz 13, w tym 8 ze
// Skrzyni Konta", and the most it can make counts both. What it gives away,
// sells or takes along still counts its own alone, so the character
// (state.character) stays as the server tells it, and only the pages that
// use goods up add the chest's (atHand).
//
// The counts come by a small request of their own, with the kinds of goods
// the page uses alone, asked for as such a page is drawn (withChest) and no
// more often than every half a minute; an answer of a work names what came
// out of the chest (`fromChest`), which state.js takes off them, and a change
// made in the chest itself asks for them anew. Below the chest's level
// nothing is asked for.

import { formatNumber } from './format.js';
import { t } from './i18n.js';
import { call, state, walletEntries } from './state.js';

const FRESH_MS = 30_000;

// Whether the chest is open to the character (its level, `chestLevel`).
export const chestOpen = () => Boolean(state.character) && state.character.level >= (state.content?.chestLevel ?? Infinity);

// How many pieces of a good the chest holds, as last told; 0 while it is
// shut to the character.
export const inChest = (kind, id) => (chestOpen() && state.chest.user === state.user?.id ? (state.chest.goods[kind]?.[id] ?? 0) : 0);

// All the pieces of a kind of goods in the chest, as last told, for a line
// that says how much lies there.
export const chestPieces = (kind) => (chestOpen() && state.chest.user === state.user?.id ? Object.values(state.chest.goods[kind] ?? {}).reduce((sum, count) => sum + count, 0) : 0);

// Asks for the kinds of goods not told lately. True once they are here and
// some of the counts of `kinds` are not as before; the parts of one page
// share the answer on its way (`waiting`).
async function askChest(kinds) {
  if (!chestOpen()) return false;
  const user = state.user?.id;
  if (state.chest.user !== user) state.chest = { user, goods: {}, at: {}, moves: 0, waiting: {} };
  const { chest } = state;
  const now = Date.now();
  const due = kinds.filter((kind) => !chest.waiting[kind] && !(now - chest.at[kind] < FRESH_MS));
  if (due.length > 0) {
    const answer = stockOf(chest, due);
    for (const kind of due) {
      chest.at[kind] = now;
      chest.waiting[kind] = answer.then((changed) => {
        delete chest.waiting[kind];
        return changed.includes(kind);
      });
    }
  }
  return (await Promise.all(kinds.map((kind) => chest.waiting[kind] ?? false))).includes(true);
}

// The chest's counts of these kinds from the server; the kinds whose counts
// changed. Without an answer, or when something left the chest while it was
// on its way, the pages keep what they have and the next look asks again.
async function stockOf(chest, kinds) {
  const { moves } = chest;
  const { stock } = await call('GET', `/api/chest/stock?kinds=${kinds.join(',')}`).catch(() => ({ stock: null }));
  if (!stock || chest.moves !== moves) {
    for (const kind of kinds) delete chest.at[kind];
    return [];
  }
  const changed = kinds.filter((kind) => JSON.stringify(chest.goods[kind] ?? {}) !== JSON.stringify(stock[kind] ?? {}));
  Object.assign(chest.goods, stock);
  return changed;
}

// Asks for the kinds of goods a sheet counts, and calls `again` once their
// counts come and are not those it was drawn with.
export const chestTold = (kinds, again) => askChest(kinds).then((changed) => changed && again());

// What `draw()` makes, a part of a page that counts goods of these kinds,
// drawn again in its place once the chest's counts come and are not those
// it was drawn with.
export function withChest(kinds, draw) {
  let node = draw();
  chestTold(kinds, () => {
    if (!node?.isConnected) return;
    const next = draw();
    if (next) node.replaceWith(next);
    else node.remove();
    node = next;
  });
  return node;
}

// The kind of goods an ingredient of a recipe is, by its group.
const kindOfGroup = (group) => ({ part: 'part', fish: 'pantry', crop: 'pantry', dish: 'pantry' })[group] ?? 'herb';
// An entry with what the character has of a good (`have`) with the chest's
// pieces added and beside it (`chest`).
const withPieces = (entry, kind) => {
  const chest = inChest(kind, entry.id);
  return chest > 0 ? { ...entry, have: entry.have + chest, chest } : entry;
};
// Goods a work brings, each with how many of it there are already (`count`):
// the chest's pieces added too (a player, 25.12.2026: „nie wiadomo co zbierać
// a co jest jeszcze”), beside it (`chest`).
const withKept = (one, kind) => {
  const chest = one.hidden ? 0 : inChest(kind, one.id);
  return chest > 0 ? { ...one, count: (one.count ?? 0) + chest, chest } : one;
};
const keptAtHand = (list, kind) => list.map((one) => withKept(one, kind));
// A scroll of the Warsztat, with those in the chest (`owned`, `chest`).
const scrollAtHand = (scroll) => {
  const chest = scroll ? inChest('scroll', scroll.id) : 0;
  return chest > 0 ? { ...scroll, owned: scroll.owned + chest, chest } : scroll;
};
// A recipe of the Pracownia or of the Kuchnia, what it makes being of the
// kind `made`, with the most of it at once counted again: by its goods and
// by the longest work (`cap`).
function recipeAtHand(recipe, cap, made) {
  if (recipe.hidden) return recipe;
  const next = { ...withKept(recipe, made) };
  if (recipe.herbs) next.herbs = recipe.herbs.map((herb) => withPieces(herb, 'herb'));
  if (recipe.ingredients) next.ingredients = recipe.ingredients.map((one) => withPieces(one, kindOfGroup(one.group)));
  const all = [...(next.herbs ?? []), ...(next.ingredients ?? [])];
  if (Number.isFinite(cap) && all.some((one) => one.chest)) next.most = Math.min(cap, ...all.map((one) => Math.floor(one.have / one.need)));
  return next;
}
// Every gem and ore of the Szlifiernia's view, wherever it stands.
function mineralsAtHand(view) {
  if (Array.isArray(view)) return view.map(mineralsAtHand);
  if (!view || typeof view !== 'object') return view;
  const next = Object.fromEntries(Object.entries(view).map(([key, value]) => [key, mineralsAtHand(value)]));
  return typeof view.have === 'number' && typeof view.id === 'string' ? withPieces(next, 'mineral') : next;
}

// The character with the chest's goods among its own, for the pages where
// it uses them up or brings more of them: the camp's resources, the parts,
// the recipes with their ingredients and what they make, the gems and ores,
// the herbs, the fish, the crops and the scrolls. Itself while the chest is
// shut.
export function atHand(character) {
  if (!chestOpen()) return character;
  const { crafting, professions } = character;
  const next = { ...character, resources: Object.fromEntries((state.content.resources ?? []).map(({ id }) => [id, (character.resources?.[id] ?? 0) + inChest('resource', id)])) };
  if (crafting?.parts) next.crafting = { ...crafting, parts: crafting.parts.map((part) => ({ ...part, count: part.count + inChest('part', part.id), chest: inChest('part', part.id) })) };
  if (professions) {
    const { gathering, brewing, mining, fishing, farming, cooking, jewelcrafting, workshop } = professions;
    next.professions = {
      ...professions,
      ...(gathering && { gathering: { ...gathering, herbs: keptAtHand(gathering.herbs, 'herb') } }),
      ...(mining && { mining: { ...mining, minerals: keptAtHand(mining.minerals, 'mineral') } }),
      ...(fishing && { fishing: { ...fishing, fish: keptAtHand(fishing.fish, 'pantry') } }),
      ...(farming && { farming: { ...farming, crops: keptAtHand(farming.crops, 'pantry') } }),
      ...(brewing && { brewing: { ...brewing, recipes: brewing.recipes.map((recipe) => recipeAtHand(recipe, brewing.cap, 'potion')) } }),
      ...(cooking && { cooking: { ...cooking, dishes: cooking.dishes.map((dish) => recipeAtHand(dish, cooking.cap, 'pantry')) } }),
      ...(jewelcrafting && { jewelcrafting: mineralsAtHand(jewelcrafting) }),
      ...(workshop && { workshop: { ...workshop, scroll: scrollAtHand(workshop.scroll), steadyScroll: scrollAtHand(workshop.steadyScroll) } }),
    };
  }
  return next;
}

// A need of materials of a rarity ({ rarity, count, have, takes }, the
// engine's rarityNeedView) with the chest's: `takes` names the material once
// both have enough.
export function needAtHand(need) {
  const key = need && `material:${need.rarity}`;
  const chest = need ? inChest('material', key) : 0;
  if (chest === 0) return need;
  const have = need.have + chest;
  const material = state.content.materials?.[0];
  const name = material?.names?.[need.rarity] ?? material?.name;
  return { ...need, have, chest, takes: need.takes ?? (have >= need.count && name ? [{ key, materialId: material.id, label: name, count: need.count }] : null) };
}

// How many of a good the character has, with the chest's said: "13", "13, w
// tym 8 ze Skrzyni Konta", or "8 w Skrzyni Konta" with none of its own.
export function haveText(have, chest) {
  const words = { count: formatNumber(have), chest: formatNumber(chest ?? 0) };
  return !chest ? words.count : chest === have ? t('{count} w Skrzyni Konta', words) : t('{count}, w tym {chest} ze Skrzyni Konta', words);
}

// What an action takes out of the chest: "Ze Skrzyni Konta: 4 × Mięta.", or
// '' for nothing. `uses`: each good's name, the pieces the action takes
// (`count`), those at hand (`have`) and the chest's among them (`chest`).
export function chestUse(uses) {
  const taken = uses.map((one) => ({ name: one.name, count: Math.min(one.chest ?? 0, Math.max(0, one.count - (one.have - (one.chest ?? 0)))) })).filter((one) => one.count > 0);
  return taken.length > 0 ? t('Ze Skrzyni Konta: {goods}.', { goods: taken.map((one) => `${formatNumber(one.count)} × ${one.name}`).join(', ') }) : '';
}

// The same for a cost: the camp's resources of it ({ wood: 40, ... }; its
// gold is the character's own) and a need of materials (needAtHand).
const titled = (text) => text.charAt(0).toUpperCase() + text.slice(1);
export const costUse = (cost, need = null) =>
  chestUse([
    ...walletEntries(atHand(state.character))
      .filter(({ id }) => id !== 'gold' && cost[id] > 0)
      .map(({ id, name, amount }) => ({ name, count: cost[id], have: amount, chest: inChest('resource', id) })),
    ...(need?.takes && need.chest ? [{ name: titled(need.takes[0].label), count: need.count, have: need.have, chest: need.chest }] : []),
  ]);
