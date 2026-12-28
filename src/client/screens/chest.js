// The Skrzynia Konta in the camp (src/server/chest.js): what all the
// account's characters share. At home only, as every change of the bag. An
// item from another character is worn from its own level and the
// Encyklopedia leaves it out, as one from a Wymiana.
//
// The author, 12.11.2026: „Skrzynia Konta powinna pozwalać przekładać też
// mikstury, rośliny, wszystko, nawet zasoby, ale miec kłódkę i być
// zablokowana do 20 poziomu postaci” (mock-ups 843). A chest the character
// cannot open yet (`chest.locked`, its level) shows only when it opens.
//
// Its look since 28.12.2026 (the author: „Wszędzie tam gdzie są takie
// interfejsy zakładkowe i generyczne musimy je powoli zmieniać na kafelki
// itp. ładniejsze, przystępniejsze GUI”; DECISIONS.md, "Skrzynia Konta w
// kieszeniach i kafelkach"): the row of the Plecak's pockets, as in the
// Skrzynia Gildii (pockets.js), each with how much of it lies in the chest,
// and under it two panes in the tiles of the bag: what lies in the chest and
// the character's own, side by side on a wide screen and one over the other
// on a phone. A tap on a tile opens the card of the thing itself: an item's
// with "Wyjmij" or "Włóż do Skrzyni Konta", a good's (thing-card.js) with how
// many pieces and "Wyjmij" or "Włóż". The Spiżarnia's dishes stand apart from
// its ingredients, as in the bag (the author, 13.12.2026: „oddzielić potrawy
// gotowe od składników tak jak w Plecaku”).
//
// Talia Systemu's cards too, where the game has them (`chest.cards`;
// DECISIONS.md, "Karty Talii: Skrzynia Konta, Targowisko i Wymiana"), in a
// pocket of their own: a card in the chest is a tile, and the character's
// collection is under "Włóż kartę", its cards' faces to choose from. Both ask
// how many copies, with the card at the level the move would give. Their words
// come from the data (cards.json texts.goods), with the chest's answer. And
// "Włóż karty spoza talii" (a player's idea the author passed on, 15.12.2026),
// every card of no deck at once (putSpare).
//
// And the account's gold (`chest.gold`; DECISIONS.md, "Złoto w Skrzyni Konta
// (19.11.2026)"; the author: „dorób złoto możliwe do przenoszenia miedzy
// postaciami w skrzyni konta”): a row over the pockets with the gold in the
// chest, the character's own under it, and "Włóż" and "Wyjmij", each with a
// sheet that asks how much: a field, the quick amounts and "Wszystko". Its
// words and quick amounts come from the data (camp.json chest.gold), with
// the chest's answer.
//
// And many things at once (a player's idea the author passed on, 27.11.2026:
// taking things out one by one is tedious): "Wyjmij wszystko" and "Wyjmij
// zaznaczone" over the chest's things of a pocket, and the other way (the
// author, 12.12.2026: „Do skrzyni konta powinna być opcja włóż wszystko i
// włóż zaznaczone.”) "Włóż wszystko" and "Włóż zaznaczone" over the
// character's own (see manyButtons).

import { amountPick } from '../amount-pick.js';
import { encyclopediaArt, goldArt, itemSprite, materialSprite, resourceArt } from '../art.js';
import { cardAtLevel, cardFace } from '../cards.js';
import { fill, h, icon } from '../dom.js';
import { countOf, formatNumber, formatPocket } from '../format.js';
import { screenRoom } from '../fx-kit.js';
import { ownGoods } from '../guild-chest.js';
import { t } from '../i18n.js';
import { itemIcon } from '../icons.js';
import { itemTip } from '../item-tip.js';
import { dishesApart, goodArt, goodTile, pocketRow, POCKET_ART, tileGroups } from '../pockets.js';
import { call, state, walletEntries } from '../state.js';
import { openThing } from '../thing-card.js';
import { closeSheet, confirmAction, openSheet, systemPanel, toast, withButton } from '../ui.js';
import { bagItemTile, bagMeter, bagSortRow, bareCompare, bareOf, bareTitle, compareTable, itemDetails, itemSheet, itemTitle, levelLocked, sortButtons, sortedTiles, upgradeBadge, waitBadge } from './character.js';

// The pockets in the Plecak's order, the scrolls with the parts, as both come
// from the Warsztat (guild-chest.js), then what the bag does not hold: the
// camp's resources and Talia Systemu's cards. The one open last stays while
// the game is open.
const packArt = () => h('img', { src: '/art/icons/space-backpack.png', alt: '', width: 32, height: 32, class: 'sprite sprite--item', draggable: 'false' });
const POCKETS = [
  { id: 'items', name: 'Przedmioty', kinds: [], art: packArt },
  { id: 'materials', name: 'Materiały', kinds: ['material'], art: POCKET_ART.material },
  { id: 'parts', name: 'Części i zwoje', kinds: ['part', 'scroll'], art: POCKET_ART.part },
  { id: 'herbs', name: 'Zioła', kinds: ['herb'], art: POCKET_ART.herb },
  { id: 'potions', name: 'Mikstury', kinds: ['potion'], art: POCKET_ART.potion },
  { id: 'minerals', name: 'Minerały', kinds: ['mineral'], art: POCKET_ART.mineral },
  { id: 'pantry', name: 'Spiżarnia', kinds: ['pantry'], art: POCKET_ART.pantry },
  { id: 'resources', name: 'Zasoby obozu', kinds: ['resource'], art: () => resourceArt('wood', 32) },
  { id: 'cards', name: 'Karty', kinds: ['card', 'effect-card'], art: () => h('span', { class: 'trade-cards-back' }) },
];
let openPocket = 'items';

// The order of a pocket's goods (the author, 16.11.2026: „Powinna też być
// opcja sortowania tych przedmiotów przy wybieraniu”): the game's, as the
// server and the bag give them, the most pieces first, or by name; one choice
// for both panes, kept on the device. The items follow the bag's own
// "Sortuj:" (screens/character.js).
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
function sortGoods(goods) {
  if (goodSort === 'count') return [...goods].sort((a, b) => b.count - a.count);
  if (goodSort === 'name') return [...goods].sort((a, b) => a.name.localeCompare(b.name));
  return goods;
}

// The frame of a good of the chest, which the server tells by its rarity
// alone: a material's or a part's, a card's from its face, and a mineral's as
// the character knows it.
function colorOf({ kind, id, rarity, face }) {
  const { content, character } = state;
  if (kind === 'mineral') return [...(character.minerals ?? []), ...(character.professions?.mining?.minerals ?? [])].find((one) => one.id === id)?.color;
  const of = rarity ?? (kind === 'part' ? content.parts?.find((one) => one.id === id)?.rarity : null);
  return face?.color ?? content.rarities.find((one) => one.id === of)?.color;
}

// The character's own goods of a kind; the camp's resources are in no pocket of
// the bag, which the Skrzynia Gildii knows alone.
const ownOf = (kind) =>
  kind === 'resource'
    ? walletEntries(state.character).filter(({ id, amount }) => id !== 'gold' && amount > 0).map(({ id, name, amount }) => ({ kind, key: id, name, count: amount }))
    : ownGoods(kind);

const goodKey = (good) => `${good.kind}:${good.key}`;
const pieces = (goods) => goods.reduce((sum, good) => sum + good.count, 0);

// `onBack` leads back to the camp's board.
export function mountChest(container, onBack) {
  let chest = null;
  // "Wyjmij zaznaczone" or, `put`, "Włóż zaznaczone" (manyButtons): the pocket
  // whose things are being marked and the marks (an item's id, a good's
  // "kind:key"), null outside it; and the bar's sum, redrawn on each mark.
  let marking = null;
  let updateBar = () => {};
  // Why the chest did not come, in place of "Wczytywanie…".
  let failed = null;

  async function load() {
    try {
      ({ chest } = await call('GET', '/api/chest'));
    } catch (error) {
      failed = error.message;
      toast(error.message);
    }
    render();
  }

  // --- The pockets --------------------------------------------------------

  // The chest's goods of the kinds of a pocket, as its tiles take them; those
  // from the account's other characters (`others`) the card tells apart.
  const goodsIn = (kinds) => chest.goods.filter((good) => kinds.includes(good.kind)).map((good) => ({ ...good, key: good.id, color: colorOf(good), others: good.count - good.own }));

  // The pockets with something in the chest or on the character, "Przedmioty"
  // always: each with the chest's things of it and the character's own.
  const pocketsNow = (character) =>
    POCKETS.map((pocket) => ({
      ...pocket,
      inside: pocket.id === 'items' ? [...chest.items].reverse() : goodsIn(pocket.kinds),
      own: pocket.id === 'items' ? character.bag : pocket.id === 'cards' ? (chest.cards?.own ?? []) : pocket.kinds.flatMap(ownOf),
    })).filter(({ id, inside, own }) => id === 'items' || inside.length + own.length > 0);

  // How much of a pocket lies in the chest, on it: its items out of the
  // chest's places, its goods' pieces.
  const pocketRowOf = (pockets, chosen) =>
    pocketRow({
      pockets: pockets.map(({ id, name, art, inside }) => ({
        id,
        name: t(name),
        art,
        words: formatNumber(id === 'items' ? inside.length : pieces(inside)),
        count: id === 'items' ? [`${formatNumber(inside.length)}/`, h('wbr'), formatNumber(chest.slots)] : formatPocket(pieces(inside)),
      })),
      chosen: chosen.id,
      label: t('Kieszenie Skrzyni Konta'),
      look: 'chest-pockets',
      onPick: (id) => {
        openPocket = id;
        marking = null;
        render();
      },
    });

  // "Sortuj:" for both panes: the bag's own for the items, else GOOD_SORTS.
  const sortRow = ({ id }) =>
    id === 'items'
      ? bagSortRow('items', render)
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
            render();
          },
        });

  // --- The two panes ------------------------------------------------------

  // A mark of the pane being marked (`key`) on its tile, and the bar's sum.
  const markOf = (key) => ({
    pick: marking.marked.has(key),
    onClick: (event) => {
      if (marking.marked.has(key)) marking.marked.delete(key);
      else marking.marked.add(key);
      event.currentTarget.setAttribute('aria-pressed', String(marking.marked.has(key)));
      updateBar();
    },
  });

  // The things of a pane one may move, each with its key and its name: what
  // lies in the chest, or (`put`) the character's own, but the item a gem is
  // being set in, which stays in the bag (chestView). One bound to the account
  // goes in like any other (#453).
  function movable({ id, inside, own }, put) {
    if (id !== 'items') return (put ? own : inside).map((good) => ({ key: goodKey(good), name: `${good.name} ×${formatNumber(good.count)}` }));
    const setting = new Set(put ? chest.setting : []);
    return (put ? own : inside).filter((item) => !setting.has(item.id)).map((item) => ({ key: item.id, name: itemTitle(item) }));
  }

  // The tiles of a pane: the items as the bag has them, or the goods, the
  // Spiżarnia's dishes and the scrolls under titles of their own. While they
  // are being marked, only those one may move.
  function tilesOf(pocket, character, put) {
    const mark = marking?.put === put;
    if (pocket.id === 'items') {
      const free = new Set(movable(pocket, put).map(({ key }) => key));
      const items = (put ? pocket.own : pocket.inside).filter((item) => !mark || free.has(item.id));
      const tap = (item) => (mark ? markOf(item.id) : { onClick: () => (put ? itemSheet(item, { equipped: false, chest: shown }) : chestItemSheet(item, character)) });
      return h('ul', { class: 'bag-grid' }, sortedTiles('items', items, (item) => h('li', {}, put ? bagItemTile(item, tap(item)) : chestTile(item, character, tap(item)))));
    }
    // The cards in the server's order: they have no "Sortuj:".
    const goods = pocket.id === 'cards' ? pocket.inside : sortGoods(put ? pocket.own : pocket.inside);
    const of = (kind) => goods.filter((good) => good.kind === kind);
    const groups = pocket.id === 'pantry' ? dishesApart(goods) : pocket.id === 'parts' ? [[t('Części'), of('part')], [t('Zwoje'), of('scroll')]] : [[null, goods]];
    return tileGroups(groups, (good) => (pocket.id === 'cards' ? cardSheet(good, false) : goodSheet(good, put)), mark ? markTile : undefined);
  }
  const markTile = (good) => {
    const { pick, onClick } = markOf(goodKey(good));
    return goodTile(good, onClick, { pick });
  };

  // The bag's item put in from its own card (itemSheet).
  const shown = (answer) => {
    ({ chest } = answer);
    render();
  };

  // One of the panes: its picture, whose it is and how much is in it, the
  // buttons for many at once, and its tiles; an empty one says so. While its
  // things are being marked, the line that says what will happen in place of
  // the buttons.
  function pane(pocket, character, put) {
    const { id } = pocket;
    const things = put ? pocket.own : pocket.inside;
    const places = id !== 'items' ? null : put ? { used: character.bagUsed ?? things.length, capacity: character.bagCapacity } : { used: things.length, capacity: chest.slots };
    const collection = put && id === 'cards';
    const title = !put ? t('W skrzyni') : collection ? filled(words().collection, { count: formatNumber(things.length) }) : id === 'resources' ? t('Twoje zasoby') : t('Plecak');
    const count = places?.capacity
      ? h('span', { class: `section-count${places.used >= places.capacity ? ' section-count--full' : ''}`, text: `(${formatNumber(places.used)}/${formatNumber(places.capacity)})` })
      : !places && !collection && things.length > 0 && h('span', { class: 'section-count', text: t('{count} szt.', { count: formatNumber(pieces(things)) }) });
    return h(
      'section',
      // The narrator points at the chest's on the first look (narrator.js).
      { class: `chest-pane ornate ${put ? 'bag--pack' : 'card'}`, 'aria-label': title, ...(!put && { 'data-guide': 'account-chest' }) },
      h(
        'div',
        { class: 'chest-head' },
        h('span', { class: 'chest-art', 'aria-hidden': 'true' }, !put ? materialSprite('chest') : ['resources', 'cards'].includes(id) ? pocket.art() : packArt()),
        h('h2', { class: 'section-title' }, title, count && [' ', count]),
        places?.capacity && bagMeter(places.used, places.capacity),
      ),
      collection
        ? ownCards(things)
        : things.length === 0
          ? h('p', { class: 'muted', text: emptyText(id, put) })
          : [marking ? h('p', { class: 'bag-note', text: markingText(id, put) }) : manyButtons(pocket, put), tilesOf(pocket, character, put)],
    );
  }

  const emptyText = (id, put) =>
    id === 'items'
      ? put
        ? t('W plecaku nie ma przedmiotów.')
        : t('Skrzynia jest pusta. Włóż do niej przedmiot z plecaka.')
      : id === 'cards'
        ? t('W skrzyni nie ma kart.')
        : put
          ? id === 'resources'
            ? t('Nie masz teraz zasobów obozu.')
            : t('Ta kieszeń plecaka jest pusta.')
          : t('Ta kieszeń skrzyni jest pusta.');

  const markingText = (id, put) =>
    id === 'items'
      ? put
        ? t('Wybierz przedmioty do włożenia. Ponowny wybór odznacza przedmiot.')
        : t('Wybierz przedmioty do wyjęcia. Ponowny wybór odznacza przedmiot.')
      : put
        ? t('Wybierz towary do włożenia. Wejdą w całości, ze wszystkimi sztukami. Ponowny wybór odznacza towar.')
        : t('Wybierz towary do wyjęcia. Wyjdą w całości, ze wszystkimi sztukami. Ponowny wybór odznacza towar.');

  // --- Przedmioty ---------------------------------------------------------

  // An item of the chest in the bag's tile: its picture, its upgrade and
  // the padlock with the level it waits for, dimmed when the class cannot
  // wear it; its card beside it on a computer (item-tip.js).
  function chestTile(item, character, { onClick, pick = null }) {
    const wait = waitOf(item, character);
    return itemTip(
      h(
        'button',
        {
          type: 'button',
          class: `slot slot--bag${pick === null ? '' : ' salvage-pick'}${item.usable ? '' : ' chest-tile--other'}`,
          vars: { '--rarity': item.color },
          'aria-pressed': pick === null ? null : String(pick),
          'aria-label': [itemTitle(item), item.rarityName, item.slotName, t('poziom {level}', { level: item.level }), note(item, character)].filter(Boolean).join(', '),
          onClick,
        },
        itemSprite(item) ?? icon(itemIcon(item), { size: 24 }),
        upgradeBadge(item),
        waitBadge(wait),
        pick !== null && h('span', { class: 'salvage-check', 'aria-hidden': 'true' }, icon('check', { size: 14 })),
      ),
      item,
    );
  }

  // The level an item of the chest waits for, as the bag's padlock shows
  // it: its Tier's class level or its own above the level lock, the higher.
  function waitOf(item, character) {
    if (!item.usable) return null;
    const ofClass = item.wornFrom && item.wornFrom > character.classLevel ? item.wornFrom : 0;
    const ofLock = levelLocked(item, character) ? item.wearLevel : 0;
    const level = Math.max(ofClass, ofLock);
    return level > 0 ? { level } : null;
  }

  // An item's card from the chest, as the Skrzynia Gildii's (guild-chest.js):
  // its properties, who put it in and whether this character wears it, how
  // it compares with what the character wears in its place, and "Wyjmij".
  function chestItemSheet(item, character) {
    const worn = character.equipment?.[item.slot] ?? null;
    openSheet(
      itemDetails({ ...item, price: undefined }),
      h('p', { class: 'sheet-text chest-sheet-note', text: note(item, character) }),
      // "Bez ulepszeń" over it where one of the two has an upgrade (bareCompare).
      item.usable &&
        (worn
          ? bareCompare((off) => compareTable(bareOf(item, off), bareOf(worn, off), off ? { title: bareTitle(t('Porównanie z założonym')) } : {}), item.upgrade > 0 || worn.upgrade > 0)
          : h('p', { class: 'muted', text: t('W miejscu „{slot}” postać nic teraz nie nosi.', { slot: item.slotName }) })),
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet }),
        h('button', {
          type: 'button',
          class: 'button button--system',
          'data-chest-item-take': String(item.id),
          text: t('Wyjmij'),
          onClick: (event) =>
            withButton(event.currentTarget, async () => {
              ({ chest } = await call('POST', '/api/chest/take', { id: item.id }));
              closeSheet();
              toast(t('{name}: w plecaku.', { name: item.name }));
              render();
            }),
        }),
      ),
    );
  }

  // --- Goods --------------------------------------------------------------

  // A good's card under a tap on its tile (the author, 28.12.2026: „kliknięcie
  // danego przedmiotu powinno otwierać pełną jego kartę z gry, a nie tworzymy
  // nowe ekrany”): what it is and what it gives (thing-card.js), how many there
  // are on both sides, with the chest's pieces from other characters, which the
  // Encyklopedia does not count, and how many to take out or (`put`) to put in:
  // a slider with a button for one more or less and "wszystkie" (amount-pick.js).
  function goodSheet(good, put) {
    const inside = goodsIn([good.kind]).find(({ key }) => key === good.key);
    const own = ownOf(good.kind).find(({ key }) => key === good.key);
    const go = h('button', { type: 'button', class: 'button button--system' });
    const amount = amountPick(good.count, {
      label: put ? t('Ile sztuk włożyć') : t('Ile sztuk wyjąć'),
      onChange: (count) => {
        go.textContent = put ? t('Włóż {count} szt.', { count: formatNumber(count) }) : t('Wyjmij {count} szt.', { count: formatNumber(count) });
      },
    });
    go.addEventListener('click', (event) =>
      withButton(event.currentTarget, async () => {
        const count = amount.count();
        ({ chest } = await call('POST', put ? '/api/chest/goods/put' : '/api/chest/goods/take', { kind: good.kind, id: good.key, count }));
        closeSheet();
        toast(put ? t('{name}: {count} szt. w Skrzyni Konta.', { name: good.name, count: formatNumber(count) }) : t('{name}: {count} szt. u postaci.', { name: good.name, count: formatNumber(count) }));
        render();
      }),
    );
    openThing(good, goodArt(good, 28), [
      h(
        'div',
        { class: 'chest-sheet-counts' },
        h('p', { class: 'chest-counts' }, h('span', { text: t('W skrzyni: {count}', { count: formatNumber(inside?.count ?? 0) }) }), h('span', { text: t('Masz: {count}', { count: formatNumber(own?.count ?? 0) }) })),
        inside?.others > 0 && h('p', { class: 'chest-note', text: t('{count} szt. od innych postaci', { count: formatNumber(inside.others) }) }),
        put && h('p', { class: 'chest-note', text: t('To, co włożysz, czeka w Skrzyni Konta na każdą postać tego konta.') }),
      ),
      amount.parts,
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }), go),
    ]);
  }

  // --- Many things at once ------------------------------------------------
  //
  // "Wyjmij wszystko" and "Wyjmij zaznaczone" (a player's idea the author
  // passed on, 27.11.2026: taking things out one by one is tedious;
  // DECISIONS.md, "Skrzynia konta: wyjmij wszystko i zaznaczone
  // (27.11.2026)") over the chest's things of a pocket. "Wyjmij wszystko"
  // takes out all of them, the goods whole (a player through the author,
  // 13.12.2026: „W skrzyni konta pod każdą kategorią materiały itd powinna
  // być opcja wyjmij wszystko aby móc zabrać wszystko z konkretnej
  // kategorii”). "Wyjmij zaznaczone" turns the pane into the bag's "Zaznacz do
  // sprzedaży" (character.js): a tap marks a tile with the frame, the glow and
  // the tick of "Rozbierz kilka", and the bar at the bottom of the screen says
  // how many are marked, with "Anuluj" and the take-out. One request either way
  // (takeManyFromChest on the server): what fits in the bag comes out, in
  // the chest's order, and the message says how many of how many.
  //
  // And the other way (the author, 12.12.2026: „Do skrzyni konta powinna
  // być opcja włóż wszystko i włóż zaznaczone.”): "Włóż wszystko" and "Włóż
  // zaznaczone" over the character's own of a pocket (but the cards, which keep
  // "Włóż kartę"), marked in the same way. One request (putManyInChest on the
  // server): the goods whole, the items in the bag's order while the chest has
  // places, and the message says how many of how many.

  // The two buttons of a pane; both off with nothing to move or no place in the
  // chest for an item.
  function manyButtons(pocket, put) {
    const keys = movable(pocket, put).map(({ key }) => key);
    const items = pocket.id === 'items';
    const off = keys.length === 0 || (put && items && chest.items.length >= chest.slots);
    const button = (which, text, onClick) => h('button', { type: 'button', class: 'button button--world button--small', [put ? 'data-chest-put' : 'data-chest-take']: which, disabled: off, text, onClick });
    return h(
      'div',
      { class: 'bag-actions' },
      button('all', put ? t('Włóż wszystko') : t('Wyjmij wszystko'), (event) => (put ? putMany : takeMany)(event.currentTarget, items ? { all: 'items' } : { goods: keys })),
      button('pick', put ? t('Włóż zaznaczone') : t('Wyjmij zaznaczone'), () => {
        marking = { pocket: pocket.id, put, marked: new Set() };
        render();
        // The pane right under the top bar, so that the bar at the bottom hides
        // no tile one is to mark (#408).
        const marked = container.querySelector('.chest-pane');
        marked.style.scrollMarginTop = `${screenRoom().top + 12}px`;
        marked.scrollIntoView?.({ block: 'start' });
      }),
    );
  }

  // The bar at the bottom of the screen while marking, as the bag's sale bar:
  // how many are marked and, as their tiles have no room for names, which;
  // "Anuluj", and "Wyjmij zaznaczone" or "Włóż zaznaczone" with their number.
  function markBar(pocket, put) {
    const things = movable(pocket, put);
    const marked = () => things.filter(({ key }) => marking.marked.has(key));
    const sum = h('p', { class: 'sale-bar-sum', role: 'status' });
    const names = h('p', { class: 'chest-bar-names' });
    const go = h('button', {
      type: 'button',
      class: 'button button--system',
      [put ? 'data-chest-put' : 'data-chest-take']: 'marked',
      onClick: (event) => {
        const keys = marked().map(({ key }) => key);
        return (put ? putMany : takeMany)(event.currentTarget, pocket.id === 'items' ? { items: keys } : { goods: keys });
      },
    });
    updateBar = () => {
      const chosen = marked();
      const count = chosen.length;
      sum.textContent = count > 0 ? t('Zaznaczone: {count}', { count: formatNumber(count) }) : t('Nic jeszcze nie zaznaczono.');
      names.textContent = chosen.map(({ name }) => name).join(', ');
      go.textContent = put
        ? count > 0
          ? t('Włóż zaznaczone ({count})', { count: formatNumber(count) })
          : t('Włóż zaznaczone')
        : count > 0
          ? t('Wyjmij zaznaczone ({count})', { count: formatNumber(count) })
          : t('Wyjmij zaznaczone');
      go.disabled = count === 0;
    };
    updateBar();
    const cancel = () => {
      marking = null;
      render();
    };
    return h('div', { class: 'sale-bar' }, h('div', { class: 'sale-bar-head' }, sum, h('button', { type: 'button', class: 'button button--world button--small', text: t('Anuluj'), onClick: cancel })), names, go);
  }

  // Many things out in one request (`body`: { all } of the items, or
  // { items } or { goods }); the message says how many came out, and of how
  // many when the bag had no room for some. A chest changed meanwhile (409)
  // is read again, with the marks of what is still in it.
  function takeMany(button, body) {
    const items = (body.all ?? (body.items ? 'items' : 'goods')) === 'items';
    return withButton(button, async () => {
      let taken;
      try {
        ({ chest, taken } = await call('POST', '/api/chest/take-many', body));
      } catch (error) {
        if (error.status === 409) await load();
        throw error;
      }
      marking = null;
      toast(
        taken.count < taken.of
          ? t('Wyjęto {count} z {all}. Reszta została w Skrzyni, bo w plecaku zabrakło miejsca.', { count: formatNumber(taken.count), all: formatNumber(taken.of) })
          : t('Wyjęto {what}.', { what: items ? countOf(taken.count, 'przedmiot', 'przedmioty', 'przedmiotów') : countOf(taken.count, 'towar', 'towary', 'towarów') }),
      );
      render();
    });
  }

  // Many things in in one request (`body`: { all } of the items, or
  // { items } or { goods }), as takeMany the other way; the message says
  // how many went in, and of how many when the chest had no place for some
  // items.
  function putMany(button, body) {
    const items = (body.all ?? (body.items ? 'items' : 'goods')) === 'items';
    return withButton(button, async () => {
      let put;
      try {
        ({ chest, put } = await call('POST', '/api/chest/put-many', body));
      } catch (error) {
        if (error.status === 409) await load();
        throw error;
      }
      marking = null;
      toast(
        put.count < put.of
          ? t('Włożono {count} z {all}. Reszta została w plecaku, bo w Skrzyni zabrakło miejsca.', { count: formatNumber(put.count), all: formatNumber(put.of) })
          : t('Włożono {what}.', { what: items ? countOf(put.count, 'przedmiot', 'przedmioty', 'przedmiotów') : countOf(put.count, 'towar', 'towary', 'towarów') }),
      );
      render();
    });
  }

  // --- Talia Systemu's cards -------------------------------------------

  const words = () => chest.cards?.texts ?? {};
  const filled = (text, vars) => String(text ?? '').replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
  // A level from copies, up to the top.
  const levelOf = (copies) => Math.max(1, Math.min(chest.cards.maxLevel, copies));

  // The character's own cards: "Włóż kartę", which opens the collection to
  // choose from, and "Włóż karty spoza talii", the cards of no deck all at once.
  function ownCards(own) {
    const spare = chest.cards?.spare ?? { count: 0 };
    if (own.length === 0) return h('p', { class: 'muted', text: words().pickEmpty });
    return h(
      'div',
      { class: 'bag-actions' },
      h('button', { type: 'button', class: 'button button--world button--small', text: words().put, onClick: pickSheet }),
      spare.count > 0 && h('button', { type: 'button', class: 'button button--world button--small', 'data-chest-put': 'spare-cards', text: filled(words().putSpare, { count: formatNumber(spare.count) }), onClick: (event) => putSpare(event.currentTarget) }),
    );
  }

  // "Włóż kartę": the collection's faces, the creatures' first and then the
  // effect cards, each with its copies; a card a match running now plays
  // says so and stays.
  function pickSheet() {
    const own = chest.cards.own;
    const grid = (entries) =>
      h(
        'div',
        { class: 'tcard-grid chest-card-grid' },
        entries.map((entry) =>
          h(
            'div',
            { class: 'chest-card-pick' },
            cardFace(entry.face, {
              marks: { dim: entry.busy },
              label: `${entry.cardName}, ${entry.busy ? words().busy : filled(words().copies, { count: formatNumber(entry.copies) })}`,
              onClick: () => (entry.busy ? toast(words().inMatch) : cardSheet(entry, true)),
            }),
            h('span', { class: `chest-card-copies${entry.busy ? ' chest-card-copies--busy' : ''}`, text: entry.busy ? words().busy : filled(words().copies, { count: formatNumber(entry.copies) }) }),
          ),
        ),
      );
    const creatures = own.filter((entry) => entry.kind === 'card');
    const effects = own.filter((entry) => entry.kind === 'effect-card');
    openSheet(
      h('h2', { class: 'sheet-title', text: words().put }),
      h('p', { class: 'sheet-text', text: words().pickText }),
      creatures.length > 0 && grid(creatures),
      effects.length > 0 && [h('h3', { class: 'profile-section', text: words().pickEffects }), grid(effects)],
    );
  }

  // "Włóż karty spoza talii" (the author passed on a player's idea,
  // 15.12.2026: „Powinna być opcja "włóż wszystkie karty które nie są w
  // talii"”): the question with how many cards and copies go in and, when it
  // falls, the collection's bonus now and after (the server's `spare`), then
  // one request (putManyInChest { all: 'cards' }); a chest changed meanwhile
  // (409) is read again.
  async function putSpare(button) {
    const { spare } = chest.cards;
    const { now, after } = spare.bonus;
    const percent = (share) => formatNumber(Math.round(share * 100));
    const sure = await confirmAction({
      title: words().putSpareTitle,
      text: [
        filled(words().putSpareText, { count: formatNumber(spare.count), copies: formatNumber(spare.copies) }),
        (after.xp < now.xp || after.gold < now.gold) &&
          (after.xp > 0 || after.gold > 0
            ? filled(words().putSpareBonus, { xp: percent(now.xp), gold: percent(now.gold), xpAfter: percent(after.xp), goldAfter: percent(after.gold) })
            : filled(words().putSpareBonusGone, { xp: percent(now.xp), gold: percent(now.gold) })),
      ]
        .filter(Boolean)
        .join(' '),
      confirmLabel: words().putSpareButton,
    });
    if (!sure) return;
    await withButton(button, async () => {
      let put;
      try {
        ({ chest, put } = await call('POST', '/api/chest/put-many', { all: 'cards' }));
      } catch (error) {
        if (error.status === 409) await load();
        throw error;
      }
      toast(filled(words().putSpareDone, { count: formatNumber(put.count), copies: formatNumber(put.copies) }));
      render();
    });
  }

  // How many copies of a card to put in (`put`: an entry of the collection)
  // or to take out (a card of the chest), as goodSheet asks for goods: the
  // card's face at the level the move would give, whose copies they are, what
  // the move does to the collection and to the decks the card is in, and the
  // button.
  function cardSheet(card, put) {
    const most = put ? card.copies : card.count;
    const have = put ? card.copies : card.have;
    const show = h('div', { class: 'chest-card-show' });
    const after = h('p', { class: 'sheet-text chest-card-after' });
    const warn = h('p', { class: 'region-warning chest-card-warn' });
    const go = h('button', { type: 'button', class: 'button button--system' });
    const whose = put ? null : card.own >= card.count ? words().own : card.own > 0 ? filled(words().ownSome, { count: formatNumber(card.own) }) : words().others;
    // The decks a card put in whole leaves incomplete.
    const decks = put ? (card.decks ?? []).map((deck) => (deck.name ? `„${deck.name}”` : String(deck.slot))) : [];
    const amount = amountPick(most, {
      label: put ? t('Ile sztuk włożyć') : t('Ile sztuk wyjąć'),
      onChange: (count) => {
        if (put) {
          const left = have - count;
          fill(show, cardFace(card.face));
          after.textContent = left > 0 ? filled(words().putLeft, { level: levelOf(left) }) : words().putAll;
          warn.hidden = left > 0 || decks.length === 0;
          warn.textContent = decks.length > 1 ? filled(words().putDecks, { decks: decks.join(', ') }) : filled(words().putDeck, { deck: decks[0] ?? '' });
          go.textContent = filled(words().putButton, { count: formatNumber(count) });
          return;
        }
        const level = levelOf(have + count);
        fill(show, cardFace(cardAtLevel(card.face, level)));
        after.textContent =
          have >= chest.cards.maxLevel
            ? filled(words().takeTop, { level: chest.cards.maxLevel })
            : have > 0
              ? filled(words().takeHave, { have: levelOf(have), level })
              : filled(words().takeNew, { level });
        warn.hidden = true;
        go.textContent = filled(words().takeButton, { count: formatNumber(count) });
      },
    });
    go.addEventListener('click', (event) =>
      withButton(event.currentTarget, async () => {
        const count = amount.count();
        ({ chest } = await call('POST', put ? '/api/chest/goods/put' : '/api/chest/goods/take', { kind: card.kind, id: card.id, count }));
        closeSheet();
        toast(put ? filled(words().putDone, { name: card.cardName, count: formatNumber(count) }) : filled(words().takeDone, { name: card.cardName, level: levelOf(have + count) }));
        render();
      }),
    );
    openSheet(
      h('h2', { class: 'sheet-title chest-sheet-title' }, h('span', { text: card.cardName })),
      show,
      h('p', {
        class: 'sheet-text',
        text: put ? filled(words().putHave, { count: formatNumber(card.copies), level: levelOf(card.copies) }) : `${filled(words().takeChest, { count: formatNumber(card.count) })} · ${whose}`,
      }),
      amount.parts,
      after,
      warn,
      // Copies of another character: the level, not the Encyklopedia.
      !put && card.own < card.count && h('p', { class: 'muted chest-card-rule', text: words().rule }),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }), go),
    );
  }

  // --- Gold --------------------------------------------------------------

  const goldWords = () => chest.gold.texts;
  const withGold = (text, gold) => filled(text, { gold: formatNumber(gold) });
  // The character's gold as the server counts it: whole.
  const ownGold = () => Math.max(0, Math.floor(state.character.gold ?? 0));

  // The row over the pockets: the gold in the chest, the character's own
  // under it, and the two buttons, each off while there is nothing to move.
  function goldRow() {
    const words = goldWords();
    return h(
      'section',
      { class: 'card chest-gold', 'aria-label': words.title },
      h(
        'div',
        { class: 'chest-gold-inner' },
        h('span', { class: 'chest-gold-art', 'aria-hidden': 'true' }, goldArt(32)),
        h(
          'span',
          { class: 'chest-gold-text' },
          h('span', { class: 'chest-gold-title', text: words.title }),
          h('span', { class: 'chest-gold-amount', text: formatNumber(chest.gold.amount) }),
          h('span', { class: 'chest-note', text: withGold(words.own, ownGold()) }),
        ),
        h(
          'span',
          { class: 'chest-gold-actions' },
          h('button', { type: 'button', class: 'button button--world button--small', 'data-chest-gold': 'put', text: words.put, disabled: ownGold() < 1, onClick: () => goldSheet(true) }),
          h('button', { type: 'button', class: 'button button--world button--small', 'data-chest-gold': 'take', text: words.take, disabled: chest.gold.amount < 1, onClick: () => goldSheet(false) }),
        ),
      ),
    );
  }

  // "Włóż złoto" (`put`) or "Wyjmij złoto": both numbers, a field for the
  // amount with the quick amounts and "Wszystko" under it, and the button
  // with the amount, off until the amount is a whole number from 1 up to
  // what there is (a line under the field says what is wrong). The request
  // carries the chest's gold the sheet showed (`seen`): when the chest moved
  // meanwhile, the server says so and the chest is read again.
  function goldSheet(put) {
    const words = goldWords();
    const seen = chest.gold.amount;
    const most = put ? ownGold() : seen;
    const input = h('input', {
      type: 'number',
      id: 'chest-gold-amount',
      class: 'trade-number chest-gold-number',
      min: '1',
      max: String(most),
      step: '1',
      inputmode: 'numeric',
      placeholder: '0',
      'aria-label': words.amount,
    });
    const warn = h('p', { class: 'region-warning chest-gold-warn', 'aria-live': 'polite' });
    const go = h('button', { type: 'button', class: 'button button--system' });
    const typed = () => (input.value.trim() === '' ? null : Number(input.value));
    function update() {
      const amount = typed();
      const whole = Number.isSafeInteger(amount) && amount >= 1;
      const fits = whole && amount <= most;
      go.disabled = !fits;
      go.textContent = fits ? withGold(put ? words.putButton : words.takeButton, amount) : put ? words.putTitle : words.takeTitle;
      warn.hidden = amount === null || fits;
      const short = put ? (most > 0 ? withGold(words.errors.notEnough, most) : words.errors.none) : most > 0 ? withGold(words.errors.notInChest, most) : words.errors.empty;
      warn.textContent = whole ? short : words.errors.invalid;
    }
    const set = (amount) => {
      input.value = String(amount);
      update();
    };
    input.addEventListener('input', update);
    const quick = (text, amount, extra = '') =>
      h('button', { type: 'button', class: `button button--world button--small chest-gold-quick${extra}`, text, disabled: amount < 1 || amount > most, onClick: () => set(amount) });
    update();
    go.addEventListener('click', (event) =>
      withButton(event.currentTarget, async () => {
        const amount = typed();
        try {
          ({ chest } = await call('POST', put ? '/api/chest/gold/put' : '/api/chest/gold/take', { amount, seen }));
        } catch (error) {
          // The chest is not as the sheet showed it: read again, the sheet
          // closed, so the next try starts from what is there now.
          if (error.status === 409) {
            closeSheet();
            await load();
          }
          throw error;
        }
        closeSheet();
        toast(withGold(put ? words.putDone : words.takeDone, amount));
        render();
      }),
    );
    openSheet(
      h('h2', { class: 'sheet-title chest-sheet-title' }, h('span', { class: 'potion-pick-art' }, goldArt(28)), h('span', { text: put ? words.putTitle : words.takeTitle })),
      h('p', { class: 'chest-gold-both' }, h('span', { text: withGold(words.own, ownGold()) }), h('span', { text: withGold(words.inChest, seen) })),
      h('p', { class: 'sheet-text', text: put ? words.putText : words.takeText }),
      h(
        'div',
        { class: 'chest-gold-field' },
        input,
        h(
          'div',
          { class: 'chest-gold-quicks' },
          chest.gold.quick.map((amount) => quick(formatNumber(amount), amount)),
          quick(words.all, most, ' chest-gold-quick--all'),
        ),
      ),
      warn,
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }), go),
    );
  }

  // --- The screen ----------------------------------------------------------

  // The chest open: the gold, the pockets with "Sortuj:", the two panes, or
  // while marking the one being marked, with its bar.
  function openChest(character) {
    const pockets = pocketsNow(character);
    const pocket = pockets.find(({ id }) => id === openPocket) ?? pockets[0];
    if (marking) {
      const there = new Set(movable(pocket, marking.put).map(({ key }) => key));
      for (const key of marking.marked) if (!there.has(key)) marking.marked.delete(key);
      if (there.size === 0 || marking.pocket !== pocket.id) marking = null;
    }
    const [row, caption] = pocketRowOf(pockets, pocket);
    const several = pocket.id !== 'cards' && Math.max(pocket.inside.length, pocket.own.length) > 1;
    return [
      chest.gold && goldRow(),
      h(
        'div',
        { class: 'chest-body' },
        row,
        h('div', { class: 'chest-tools' }, caption, several && !marking && sortRow(pocket)),
        h('div', { class: 'chest-panes' }, marking ? pane(pocket, character, marking.put) : [pane(pocket, character, false), pane(pocket, character, true)]),
      ),
      h(
        'ul',
        { class: 'chest-rules' },
        // What lies in the chest is at hand for the works, the services and the
        // builds (at-hand.js on the server), but for the potions, which are drunk
        // from the bag, and the cards.
        pocket.inside.length > 0 && !['items', 'potions', 'cards'].includes(pocket.id) && rule(materialSprite('chest'), t('Tego, co leży w skrzyni, nie musisz wyjmować. Praca, ulepszanie i budowa same po to sięgną, gdy postaci czegoś zabraknie.')),
        // The author's words: "Encyklopedia nie zaliczy przedmiotu: [...]".
        rule(encyclopediaArt(20), t('Encyklopedia nie zaliczy przedmiotu ani towaru od innej postaci: liczy się tylko to, co postać sama zdobędzie albo wytworzy.')),
      ),
      marking && markBar(pocket, marking.put),
    ];
  }

  // A rule of the chest under it, by its picture.
  const rule = (art, text) => h('li', { class: 'chest-rule' }, h('span', { class: 'chest-rule-art', 'aria-hidden': 'true' }, art), h('span', { text }));

  function render() {
    const character = state.character;
    fill(
      container,
      h(
        'div',
        { class: 'page-heading page-heading--back' },
        h(
          'div',
          { class: 'page-heading-text' },
          h('h1', { class: 'page-title', tabindex: '-1', text: t('Skrzynia Konta') }),
          h('p', { class: 'page-subtitle', text: t('Wspólna dla postaci na koncie') }),
        ),
        h('button', { type: 'button', class: 'button button--system back-button', onClick: onBack }, icon('back', { size: 20 }), t('Powrót')),
      ),
      !chest || !character
        ? h('p', { class: 'muted', text: failed ?? t('Wczytywanie…') })
        : chest.locked
          ? systemPanel(t('Skrzynia Konta otworzy się na {level}. poziomie postaci.', { level: chest.locked.level }))
          : openChest(character),
    );
  }

  // Who put the item in, and whether this character wears it at once.
  function note(item, character) {
    const from = item.own ? t('Twój przedmiot') : item.from ? t('Od postaci {name}', { name: item.from }) : t('Od postaci, której już nie ma');
    const wear = !item.usable
      ? t('nie dla tej klasy')
      : item.wornFrom && item.wornFrom > character.classLevel
        ? t('założysz od poziomu klasy {level}', { level: item.wornFrom })
        : levelLocked(item, character)
          ? t('założysz od {level}. poziomu postaci albo klasy', { level: item.wearLevel })
          : null;
    return [from, wear].filter(Boolean).join(' · ');
  }

  render();
  load();
  return { update: render };
}
