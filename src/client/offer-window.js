// "Do oferty", the window behind the pouch by the chat's line to write in
// (screens/community.js): what of the character's own the next message shows
// everyone in the Wymiana. In the look of the Skrzynia Konta and the Skrzynia
// Gildii (the author, 28.12.2026: „Wszędzie tam gdzie są takie interfejsy
// zakładkowe i generyczne musimy je powoli zmieniać na kafelki itp. ładniejsze,
// przystępniejsze GUI”; DECISIONS.md, "„Do oferty” w kieszeniach i kafelkach"):
// the Plecak's pockets, each with how much is in it and how many things of it
// are marked; under them the pocket's things in the bag's tiles; and at the
// bottom the bar of the marking (marking.js).
//
// A tap marks an item or takes its mark off. A good opens its own card
// (thing-card.js), as where the two sides of a Wymiana put their offers together
// (screens/trade.js), which asks how many pieces to show, all of them at first.
// The marks stay from pocket to pocket. The bar says how many of the most a
// message takes are marked (chat.itemsMax, chat.stacksMax) and which they are,
// each name on its plate, the one marked last first; a tap on one opens its
// whole card, where its mark comes off too. With no room for more the tiles
// without a mark dim, and a tap on one says why.
//
// Nothing moves: the message shows these things, and all of them stay with the
// character. The server checks them as the message goes (src/server/chat.js).

import { amountPick } from './amount-pick.js';
import { resourceArt } from './art.js';
import { chestPane, chestSortRow, packArt, pieces, sortGoods } from './chest-panes.js';
import { fill, h, icon } from './dom.js';
import { formatNumber, formatPocket } from './format.js';
import { goodsHeading, ownedGoods } from './goods.js';
import { t } from './i18n.js';
import { markBar, markOf, markRoom } from './marking.js';
import { goodArt, goodTile, pocketRow, POCKET_ART, tileGroups } from './pockets.js';
import { state } from './state.js';
import { openThing } from './thing-card.js';
import { afterSheet, closeSheet, openSheet, toast } from './ui.js';
import { bagItemTile, itemDetails, itemTitle, sortedTiles } from './screens/character.js';

// The pockets in the chests' order: the items, then each kind of goods a
// message takes (goods.js, ownedGoods). The one open last stays while the game
// is open. packArt is asked for only as it is drawn, as this module may load
// before chest-panes.js.
const OFFER_POCKETS = [
  { id: 'items', art: () => packArt() },
  { id: 'material', art: POCKET_ART.material },
  { id: 'herb', art: POCKET_ART.herb },
  { id: 'potion', art: POCKET_ART.potion },
  { id: 'mineral', art: POCKET_ART.mineral },
  { id: 'resource', art: () => resourceArt('wood', 32) },
];
let offerPocket = 'items';

const offeredItemKey = (item) => `item:${item.id}`;
const offeredGoodKey = (good) => `${good.kind}:${good.id}`;

/**
 * @param {{ items: Record<string, any>[], goods: Record<string, any>[] }} offer what the
 *   message shows now: marked as the window opens
 * @param {{ still: () => boolean, onDone: (offer: { items: Record<string, any>[], goods: Record<string, any>[] }) => void }} options
 *   `still`: whether the chat that asks is there still; `onDone` gets what the message shows
 *   from now on
 */
export function openOfferWindow({ items, goods }, { still, onDone }) {
  const { itemsMax, stacksMax } = state.content.chat;
  const { character } = state;
  // All there is to show, by its key, in the order the message will have it.
  const things = new Map([
    ...(character.bag ?? []).map((item) => [offeredItemKey(item), { item, name: itemTitle(item), color: item.color, have: 1 }]),
    ...ownedGoods(character).map((good) => [offeredGoodKey(good), { good, name: good.name, color: good.color, have: good.count }]),
  ]);
  // The marks, the last one at the end, each with how many pieces: of what the
  // message showed already as much as the character still has.
  const marked = new Map(
    [...items.map((item) => [offeredItemKey(item), 1]), ...goods.map((good) => [offeredGoodKey(good), good.count])]
      .filter(([key]) => things.has(key))
      .map(([key, count]) => [key, Math.min(count, things.get(key).have)]),
  );
  const had = marked.size > 0;
  const countOf = (ofItems) => [...marked.keys()].filter((key) => Boolean(things.get(key).item) === ofItems).length;
  const full = (ofItems) => countOf(ofItems) >= (ofItems ? itemsMax : stacksMax);
  const fullText = (ofItems) =>
    ofItems
      ? t('Jedna wiadomość pokaże najwyżej {count} przedmioty. Odznacz któryś, żeby dodać inny.', { count: itemsMax })
      : t('Jedna wiadomość pokaże najwyżej {count} rodzajów towarów. Odznacz któryś, żeby dodać inny.', { count: stacksMax });

  // --- The bar --------------------------------------------------------------

  const go = h('button', {
    type: 'button',
    class: 'button button--system',
    onClick: () => {
      const shown = [...things].filter(([key]) => marked.has(key));
      closeSheet();
      onDone({
        items: shown.flatMap(([, { item }]) => item ?? []),
        goods: shown.flatMap(([key, { good }]) => (good ? { ...good, count: marked.get(key) } : [])),
      });
    },
  });
  // A marked thing's name, on the plate that opens what it names.
  const plate = (key) => {
    const { item, name, color } = things.get(key);
    const words = item ? name : `${name} ×${formatNumber(marked.get(key))}`;
    const vars = color ? { '--rarity': color } : undefined;
    return h('button', { type: 'button', class: 'name-button', vars, 'aria-haspopup': 'dialog', 'aria-label': t('{name}: szczegóły', { name: words }), onClick: () => openCard(key) }, h('span', { class: 'item-name', vars, text: words }));
  };
  const bar = markBar({
    names: () => [...marked.keys()].reverse().map(plate),
    go,
    goText: (count) => {
      if (count === 0) return had ? t('Wyczyść ofertę') : t('Dodaj do oferty');
      return had ? t('Zmień ofertę ({count})', { count }) : t('Dodaj do oferty ({count})', { count });
    },
    sumText: () => t('Przedmioty: {items} z {itemsMax} · Towary: {goods} z {goodsMax}', { items: countOf(true), itemsMax, goods: countOf(false), goodsMax: stacksMax }),
    onCancel: closeSheet,
  });

  // --- The pockets and the tiles ----------------------------------------------

  const inPocket = (id) => [...things].filter(([, { item, good }]) => (id === 'items' ? item : good?.kind === id));
  const pockets = OFFER_POCKETS.filter(({ id }) => id === 'items' || inPocket(id).length > 0);
  const chosenPocket = () => pockets.find(({ id }) => id === offerPocket) ?? pockets[0];
  // On each pocket's picture how many things of it are marked.
  const ticks = new Map(pockets.map(({ id }) => [id, h('span', { class: 'trade-pocket-chosen', role: 'img' })]));
  const body = h('div', { class: 'chest-body' });

  // What a mark changes: the bar, the pockets' ticks and whether there is room for more.
  function update() {
    for (const [id, tick] of ticks) {
      const count = inPocket(id).filter(([key]) => marked.has(key)).length;
      tick.hidden = count === 0;
      tick.setAttribute('aria-label', t('Zaznaczone: {count}', { count }));
      fill(tick, icon('check', { size: 10 }), count);
    }
    body.classList.toggle('chat-offer-full', full(chosenPocket().id === 'items'));
    bar.update();
    if (had) go.disabled = false;
  }

  /** @type {Map<string, HTMLElement>} */
  const tiles = new Map();
  // The bar grows with the names in it: the tile just marked stays over it.
  function overBar(key) {
    const tile = tiles.get(key);
    const under = tile ? tile.getBoundingClientRect().bottom + 10 - bar.node.getBoundingClientRect().top : 0;
    if (under > 0) room.closest('dialog').scrollTop += under;
  }
  const itemTile = (item) => {
    const key = offeredItemKey(item);
    const { pick, onClick } = markOf(marked, key, () => {
      update();
      overBar(key);
    });
    const tile = bagItemTile(item, { pick, onClick: (event) => (marked.has(key) || !full(true) ? onClick(event) : toast(fullText(true))) });
    tiles.set(key, tile);
    return h('li', {}, tile);
  };
  // A marked good's tile says how many pieces of it the message will show.
  const offeredTile = (good) => {
    const key = offeredGoodKey(good);
    const place = goodTile({ ...good, count: marked.get(key) ?? good.count }, () => openCard(key), { pick: marked.has(key) });
    tiles.set(key, place.children[0]);
    return place;
  };

  function draw() {
    const { id: chosen, art } = chosenPocket();
    const ofItems = chosen === 'items';
    const inside = inPocket(chosen).map(([, { item, good }]) => item ?? good);
    const own = chosen === 'resource' ? { title: t('Twoje zasoby'), art: art() } : { title: t('Plecak') };
    const amount = ofItems ? { places: { used: character.bagUsed ?? inside.length, capacity: character.bagCapacity } } : { count: pieces(inside) };
    const [row, caption] = pocketRow({
      pockets: pockets.map(({ id, art: picture }) => {
        const count = inPocket(id).reduce((sum, [, { have }]) => sum + have, 0);
        return { id, name: id === 'items' ? t('Przedmioty') : goodsHeading(id), art: picture, count: formatPocket(count), words: formatNumber(count), mark: ticks.get(id) };
      }),
      chosen,
      label: t('Zawartość plecaka'),
      onPick: (id) => {
        offerPocket = id;
        draw();
      },
    });
    tiles.clear();
    fill(
      body,
      row,
      h('div', { class: 'chest-tools' }, caption, inside.length > 1 && chestSortRow(ofItems, draw)),
      h(
        'div',
        { class: 'chest-panes' },
        chestPane(
          { put: true, ...own, ...amount },
          inside.length === 0
            ? h('p', { class: 'muted', text: t('W plecaku nie ma przedmiotów. Założonych nie pokażesz.') })
            : ofItems
              ? h('ul', { class: 'bag-grid' }, sortedTiles('items', inside, itemTile))
              : tileGroups([[null, sortGoods(inside)]], null, offeredTile),
        ),
      ),
    );
    update();
  }

  // --- The window and the card of a thing ---------------------------------------

  const room = markRoom(
    [
      h('h2', { class: 'sheet-title chat-sheet', text: t('Do oferty') }),
      h('p', { class: 'sheet-text', text: t('Wiadomość pokaże do {items} przedmiotów i do {goods} rodzajów towarów. Wszystko zostaje u Ciebie.', { items: itemsMax, goods: stacksMax }) }),
      body,
    ],
    bar.node,
  );
  room.classList.add('chat-offer');
  // The thing whose card is open, and how far down the window was then.
  let card = null;
  let from = 0;
  function show() {
    const seen = card;
    card = null;
    draw();
    openSheet(room).scrollTop = from;
    if (!seen) return;
    tiles.get(seen)?.focus({ preventScroll: true });
    overBar(seen);
  }

  const cardButton = (text, onClick, look = 'world') => h('button', { type: 'button', class: `button button--${look}`, text, onClick });
  // Marked as the chat's own, a card closes with it, as the window does (community.js).
  const actions = (...buttons) => h('div', { class: 'sheet-actions chat-sheet' }, buttons);
  const backButton = () => cardButton(t('Wróć do listy'), show);
  const offButton = (key) =>
    cardButton(t('Odznacz'), () => {
      marked.delete(key);
      show();
    });
  // Under what a good is: how many pieces, or that there is no room for one more kind.
  function howManyOf(key) {
    const { have } = things.get(key);
    const on = marked.has(key);
    if (!on && full(false)) return [h('p', { class: 'region-warning', text: fullText(false) }), actions(backButton())];
    const amount = amountPick(have, { label: t('Ile sztuk pokazać'), start: marked.get(key) ?? have, typed: true });
    // Marked anew, so that it is the last one.
    const mark = () => {
      marked.delete(key);
      marked.set(key, amount.count());
      show();
    };
    return [amount.parts, actions(on ? offButton(key) : backButton(), cardButton(on ? t('Zmień') : t('Zaznacz'), mark, 'system'))];
  }
  // A thing's whole card, a good's with how many pieces to show. However the card
  // closes, the window comes back.
  function openCard(key) {
    const { item, good } = things.get(key);
    from = room.closest('dialog')?.scrollTop ?? 0;
    card = key;
    const dialog = item ? openSheet(itemDetails(item), actions(offButton(key), backButton())) : openThing(good, goodArt(good, 28), howManyOf(key));
    dialog.scrollTop = 0;
    afterSheet(() => {
      if (card === key && still()) show();
    });
  }

  show();
}
