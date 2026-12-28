// The shops as tiles (#429; the author, 17.12.2026: „sklepy powinny być
// zrobione tak że są po prostu ikony przedmiotów jak w Plecaku i dopiero po
// kliknięciu danej ikony pojawia się nazwa, opcja zakupu itp.”), as the
// Lada złomiarza's since #351 (camp.js, mock-up 1864): each good a tile
// with its picture in its rarity's frame, as in the bag, and its price
// under it by a coin (by the Znak Gildii in the Kram), so it takes no word
// in any language. A tap opens under the tiles that good: its name, what it
// is and the purchase; a second tap folds it, a tap on another tile
// switches to it. The good stays open, with the count chosen on its
// slider, while the screen redraws after a purchase (`picks`, by the
// shop's name).
//
// shopTiles(shop, goods, how) gives the tiles with the good open under
// them; buyPanel(shop, good) the open good of a stack: its picture, name and
// price, what it is, how many are left today, and the slider of how many
// with "Kup wszystkie" and "Kup za", or why it cannot be bought now.

import { goldArt } from './art.js';
import { piecesPicker } from './craft-table.js';
import { fill, h } from './dom.js';
import { formatNumber } from './format.js';
import { glideIntoSight } from './fx-kit.js';
import { t } from './i18n.js';
import { withButton } from './ui.js';
import { flyToBag } from './ui-fx.js';

// The good open in each shop and the count on its slider, by the shop's
// name: { key, count }.
const picks = new Map();

// A price under a tile: the coin and the gold.
export const goldPrice = (gold) => [goldArt(12), formatNumber(gold)];

// The tiles of a shop's goods and, under them, the good open or a hint to
// tap one. `how` tells of a good: its `key`, its picture (`art`, 32 px), its
// rarity's `color` for the frame, its `price` under the tile (or its
// `caption`, its name, where the tiles are the character's own goods, as
// the Targowisko's "Wystaw", #462), whether it is `out` (sold out today,
// owned: the tile dims), the words of its tile for a screen reader
// (`label`) and its `panel` when open, or `pick(good)`, a window of its own a tap opens
// in place of a panel.
export function shopTiles(shop, goods, { key, art, color = () => null, price = () => null, caption = null, out = () => false, label, panel = null, pick = null, hint = t('Stuknij towar, żeby zobaczyć, co to jest, i go kupić.') }) {
  const box = h('div', { class: 'shop-tiles-box', 'data-shop': shop });
  function draw(glide = false) {
    const open = picks.get(shop)?.key ?? null;
    const picked = goods.find((good) => key(good) === open) ?? null;
    const part = picked ? panel(picked) : h('p', { class: 'store-hint', text: hint });
    fill(box, h('ul', { class: caption ? 'shop-tiles shop-tiles--named' : 'shop-tiles' }, goods.map((good) => tile(good, good === picked))), part);
    // A good opened low on the screen comes up into sight.
    if (glide && picked) glideIntoSight(part);
  }
  function tile(good, open) {
    const rarity = color(good);
    return h(
      'li',
      { class: caption ? 'shop-tile shop-tile--named' : 'shop-tile' },
      h(
        'button',
        {
          type: 'button',
          class: `slot slot--bag shop-tile-pick${out(good) ? ' slot--locked' : ''}`,
          vars: rarity ? { '--rarity': rarity } : {},
          'data-shop-pick': key(good),
          'aria-pressed': pick ? null : String(open),
          'aria-label': label(good),
          onClick: () => {
            if (pick) return pick(good);
            picks.set(shop, open ? null : { key: key(good), count: null });
            draw(!open);
          },
        },
        art(good),
      ),
      caption ? h('span', { class: 'shop-tile-name', 'aria-hidden': 'true', text: caption(good) }) : h('span', { class: 'shop-tile-price', 'aria-hidden': 'true' }, price(good)),
    );
  }
  draw();
  return box;
}

// A stack open under the tiles: its picture in its rarity's frame, its
// name, `meta` (its price, how many the character has), `facts` (what it
// is), `left` (how many are left today), then the slider from one up to
// `most` with `quick` for the most (or "Kup wszystkie" with `all`, the
// whole of `most` at once) and "Kup za" with the gold the count takes at
// `price` a piece; `buy(count)` makes the purchase. With `most` under one,
// `why` in place of the slider. `action(count)` names the button in place
// of "Kup za", where the panel sells or exchanges.
export function buyPanel(shop, { art, color = null, name, meta = [], facts = [], left = null, most, price, all = null, quick = t('najwięcej'), count: countLabel = t('Ile sztuk'), why, buy, action = null }) {
  const tint = color ? { '--rarity': color } : {};
  const head = h(
    'div',
    { class: 'item-head' },
    h('span', { class: 'item-art', vars: tint }, art),
    h('div', {}, h('h3', { class: 'item-title', vars: tint, text: name }), meta.length > 0 && h('p', { class: 'item-meta shop-meta' }, meta)),
  );
  const leftLine = left && h('p', { class: 'item-meta', text: left });
  if (most < 1) return h('div', { class: 'shop-pick', 'data-shop-panel': shop }, head, facts, leftLine, h('p', { class: 'store-hint', text: why }));
  const chosen = picks.get(shop);
  let count = 1;
  // What is bought flies into the bag (ui-fx.js); what is sold brings gold.
  const deal = async (pieces) => {
    await buy(pieces);
    if (!action && art) flyToBag(art);
  };
  const go = h('button', { type: 'button', class: 'button button--system', 'data-shop-go': shop, onClick: (event) => withButton(event.currentTarget, () => deal(count)) });
  const pieces = piecesPicker(most, countLabel, (next) => set(next), all ? null : quick);
  function set(next) {
    count = Math.min(most, Math.max(1, next));
    if (chosen) chosen.count = count;
    pieces.show(count);
    go.textContent = action ? action(count) : t('Kup za {gold} zł', { gold: formatNumber(count * price) });
  }
  set(chosen?.count ?? 1);
  const everything =
    all &&
    most > 1 &&
    h('button', { type: 'button', class: 'button button--system', 'data-buy-all': '', text: all, onClick: (event) => withButton(event.currentTarget, () => deal(most)) });
  return h('div', { class: 'shop-pick', 'data-shop-panel': shop }, head, facts, leftLine, everything, pieces.node, go);
}
