// The goods of a character besides gold and items: its materials, minerals,
// herbs, potions and the camp's resources, as a Wymiana message on the chat
// shows them (screens/community.js; a player's request through the author,
// 13.11.2026: "oznaczanie nie tylko przedmiotów z plecaka ale także
// materiałów, żeby się nimi wymieniać"), the same goods a trade carries
// (screens/trade.js).

import { herbSprite, materialSprite, mineralSprite, pantrySprite, potionSprite, resourceArt, scrollArt } from './art.js';
import { materialIcon, materialTitle } from './craft-table.js';
import { h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { t } from './i18n.js';
import { walletEntries } from './state.js';

// The name of all the goods of a kind, as of its pocket (offer-window.js).
export const goodsHeading = (kind) =>
  ({ material: t('Materiały'), mineral: t('Minerały'), herb: t('Zioła'), potion: t('Mikstury'), resource: t('Zasoby obozu') })[kind];

// What a good is, where it has no rarity to say.
export const goodsKindName = (kind) => ({ material: t('Materiał'), mineral: t('Minerał'), herb: t('Zioło'), potion: t('Mikstura'), resource: t('Zasób obozu') })[kind];

// A good's picture, `size` pixels for a line icon where it has no sprite.
export function goodsArt(good, size) {
  switch (good.kind) {
    case 'material':
      return materialIcon(good, size);
    case 'mineral':
      return mineralSprite(good.id) ?? icon('ore', { size });
    case 'herb':
      return herbSprite(good.id) ?? icon('leaf', { size });
    case 'potion':
      return potionSprite(good.id) ?? icon('flask', { size });
    default:
      return resourceArt(good.id, size);
  }
}

// The goods the character has, kind after kind: {kind, id, name, count},
// and the rarity's colour where it has one; `key`, the same as `id`, for the
// pockets' tiles and a material's picture.
export function ownedGoods(character) {
  const resources = walletEntries(character).filter((entry) => entry.id !== 'gold' && entry.amount > 0);
  return [
    ...(character.crafting?.materials ?? []).map((material) => ({
      kind: 'material',
      id: material.key,
      materialId: material.materialId,
      name: materialTitle(material),
      count: material.count,
      color: material.color,
    })),
    ...(character.minerals ?? []).map((mineral) => ({ kind: 'mineral', id: mineral.id, name: mineral.name, count: mineral.count, color: mineral.color })),
    ...(character.herbs ?? []).map((herb) => ({ kind: 'herb', id: herb.id, name: herb.name, count: herb.count })),
    ...(character.potions ?? []).map((potion) => ({ kind: 'potion', id: potion.id, name: potion.name, count: potion.count })),
    ...resources.map((entry) => ({ kind: 'resource', id: entry.id, name: entry.name, count: entry.amount })),
  ]
    .filter((good) => good.count > 0)
    .map((good) => ({ ...good, key: good.id }));
}

// How many of a good the character has, 0 for none.
export const ownedCount = (character, kind, id) => ownedGoods(character).find((good) => good.kind === kind && good.id === id)?.count ?? 0;

// The supplies of a reward (src/engine/reward-goods.js: herbs, the
// Spiżarnia's fish, crops and dishes, potions; {kind, id, name, count}) as
// a report and a chest show them: each with its picture and how many. A
// chest of the Podbój's holds has resources, minerals, the Rzemiosło's
// parts and the Kowadło's scrolls too.
export function rewardGoodArt(good, size = 24) {
  switch (good.kind) {
    case 'herb':
      return herbSprite(good.id) ?? icon('leaf', { size });
    case 'potion':
      return potionSprite(good.id) ?? icon('flask', { size });
    case 'resource':
      return resourceArt(good.id, size);
    case 'mineral':
      return mineralSprite(good.id) ?? icon('ore', { size });
    case 'part':
      return materialSprite(good.id) ?? icon('hammer', { size });
    case 'scroll':
      return scrollArt(good.id, size);
    default:
      return pantrySprite(good.id) ?? icon('fish', { size });
  }
}

export const rewardGoodLabel = (good) => (good.count > 1 ? `${good.name} ×${formatNumber(good.count)}` : good.name);

// The supplies in a row of small pictures with their names (`className`:
// each one's own class, as its place styles it).
export const rewardGoodsRow = (goods, className) =>
  goods.map((good) => h('span', { class: className, title: good.name }, rewardGoodArt(good), h('span', { text: rewardGoodLabel(good) })));

// The supplies of an opened chest as the bag's slots (a bag-grid's
// items): each its picture and its count, its name in its title.
export const rewardGoodSlots = (goods = []) =>
  goods.map((good) =>
    h(
      'li',
      {},
      h(
        'span',
        { class: 'slot slot--bag', role: 'img', title: good.name, 'aria-label': `${good.name}, ${formatNumber(good.count)}` },
        rewardGoodArt(good),
        h('span', { class: 'slot-level', text: formatNumber(good.count) }),
      ),
    ),
  );
