// What a chest shared by many characters is made of, in the look the author accepted on the
// Skrzynia Konta (3783–3785, 28.12.2026): two panes, what lies in the chest in the frame of
// the game's cards and the character's own in the Plecak's, each with its picture and how
// much is in it; an item of the chest in the bag's tile; and one "Sortuj:" for both panes.
// For the Skrzynia Konta (screens/chest.js) and the Skrzynia Gildii (guild-chest.js), whose
// pockets and tiles of goods come from pockets.js and whose marking from marking.js; and
// the character's pane alone for the chat's "Do oferty" (offer-window.js).

import { itemSprite, materialSprite } from './art.js';
import { h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { t } from './i18n.js';
import { itemIcon } from './icons.js';
import { itemTip } from './item-tip.js';
import { state } from './state.js';
import { bagMeter, bagSortRow, favoriteBadge, itemTitle, levelLocked, sortButtons, upgradeBadge, waitBadge } from './screens/character.js';

/** The Plecak's picture. */
export const packArt = () => h('img', { src: '/art/icons/space-backpack.png', alt: '', width: 32, height: 32, class: 'sprite sprite--item', draggable: 'false' });

/** How many pieces of all the goods there are. */
export const pieces = (/** @type {{ count: number }[]} */ goods) => goods.reduce((sum, good) => sum + good.count, 0);

/**
 * A pane: the chest's, or (`put`) the character's own. `places`: how many are taken of how
 * many, for the items, with their bar; `count`: how many pieces, for goods, or null;
 * `frame`: what else its frame carries, as the narrator's mark.
 * @param {{ put: boolean, title: string, places?: { used: number, capacity: number } | null, count?: number | null, art?: Node, frame?: Record<string, string> }} pane
 * @param {unknown[]} content
 */
export function chestPane({ put, title, places = null, count = null, art = put ? packArt() : materialSprite('chest'), frame = {} }, ...content) {
  const shown = places?.capacity
    ? h('span', { class: `section-count${places.used >= places.capacity ? ' section-count--full' : ''}`, text: `(${formatNumber(places.used)}/${formatNumber(places.capacity)})` })
    : count !== null && h('span', { class: 'section-count', text: t('{count} szt.', { count: formatNumber(count) }) });
  return h(
    'section',
    { class: `chest-pane ornate ${put ? 'bag--pack' : 'card'}`, 'aria-label': title, ...frame },
    h(
      'div',
      { class: 'chest-head' },
      h('span', { class: 'chest-art', 'aria-hidden': 'true' }, art),
      h('h2', { class: 'section-title' }, title, shown && [' ', shown]),
      places?.capacity && bagMeter(places.used, places.capacity),
    ),
    content,
  );
}

// The level an item of a chest waits for, as the bag's padlock shows it: its Tier's class
// level or its own above the level lock, the higher.
function waitOf(item) {
  if (!item.usable) return null;
  const { character } = state;
  const ofClass = item.wornFrom && item.wornFrom > character.classLevel ? item.wornFrom : 0;
  const ofLock = levelLocked(item, character) ? item.wearLevel : 0;
  const level = Math.max(ofClass, ofLock);
  return level > 0 ? { level } : null;
}

/**
 * An item of a chest in the bag's tile: its picture, its upgrade and the padlock with the
 * level it waits for, dimmed when the class cannot wear it; its card beside it on a computer
 * (item-tip.js). `note`: who put it in and whether this character wears it, for a reader;
 * `pick`: its mark (marking.js).
 */
export const chestItemTile = (item, note, { onClick, pick = null }) =>
  itemTip(
    h(
      'button',
      {
        type: 'button',
        class: `slot slot--bag${pick === null ? '' : ' salvage-pick'}${item.usable ? '' : ' chest-tile--other'}`,
        vars: { '--rarity': item.color },
        'aria-pressed': pick === null ? null : String(pick),
        'aria-label': [itemTitle(item), item.rarityName, item.slotName, t('poziom {level}', { level: item.level }), item.favorite && t('ulubiony'), note].filter(Boolean).join(', '),
        onClick,
      },
      itemSprite(item) ?? icon(itemIcon(item), { size: 24 }),
      upgradeBadge(item),
      waitBadge(waitOf(item)),
      favoriteBadge(item),
      pick !== null && h('span', { class: 'salvage-check', 'aria-hidden': 'true' }, icon('check', { size: 14 })),
    ),
    item,
  );

// The order of a pocket's goods (the author, 16.11.2026: „Powinna też być opcja sortowania
// tych przedmiotów przy wybieraniu”): the game's, as the server and the bag give them, the
// most pieces first, or by name; one choice for both panes, kept on the device. The items
// follow the bag's own "Sortuj:" (screens/character.js).
const GOOD_SORTS = [
  { id: 'order', label: 'Kolejność' },
  { id: 'count', label: 'Liczba' },
  { id: 'name', label: 'Nazwa' },
];
const GOOD_SORT_KEY = 'insight-chest-goods-sort';
let goodSort = 'order';
try {
  const kept = localStorage.getItem(GOOD_SORT_KEY);
  if (GOOD_SORTS.some((one) => one.id === kept)) goodSort = kept;
} catch {
  // Without storage the game's order.
}
export function sortGoods(goods) {
  if (goodSort === 'count') return [...goods].sort((a, b) => b.count - a.count);
  if (goodSort === 'name') return [...goods].sort((a, b) => a.name.localeCompare(b.name));
  return goods;
}

/** "Sortuj:" for both panes: the bag's own for the items, else GOOD_SORTS. */
export const chestSortRow = (/** @type {boolean} */ items, /** @type {() => void} */ redraw) =>
  items
    ? bagSortRow('items', redraw)
    : sortButtons({
        orders: GOOD_SORTS.map((one) => ({ id: one.id, label: t(one.label) })),
        chosen: goodSort,
        label: t('Kolejność towarów'),
        onPick: (sort) => {
          goodSort = sort;
          try {
            localStorage.setItem(GOOD_SORT_KEY, sort);
          } catch {
            // Kept while the page is open.
          }
          redraw();
        },
      });
