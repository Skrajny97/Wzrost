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
// Its look since 13.12.2026 (the author: „Skrzynię Konta trzeba zrobić
// przyjemniejszą w obsłudze bo jest niewygodna bardzo i na pewno oddzielić
// potrawy gotowe od składników tak jak w Plecaku”): a chip for each kind of
// thing over the rest, as the Targowisko's filters, "Przedmioty" first and
// then each kind of goods the chest or the character has (KINDS), each with
// how many of it lie in the chest. "Przedmioty" shows the chest and the bag
// as the bag shows its items, tiles side by side on a wide screen and one
// over the other on a phone, an item's card under a tap with "Wyjmij" or
// "Włóż do Skrzyni Konta". A kind of goods shows the chest's and the
// character's own in one list, a line for each good with how many lie in
// the chest and how many the character has, and "Wyjmij" and "Włóż", each
// asking how many; the Spiżarnia's dishes apart from its ingredients, as in
// the bag.
//
// Talia Systemu's cards too, where the game has them (`chest.cards`;
// DECISIONS.md, "Karty Talii: Skrzynia Konta, Targowisko i Wymiana"), under
// a chip of their own: a card in the chest is a line, „Karta: Licho ×2” with
// its small picture and „Weź”, and the character's collection is under "Włóż
// kartę", its cards' faces to choose from. Both ask how many copies, with
// the card at the level the move would give. Their words come from the data
// (cards.json texts.goods), with the chest's answer. And "Włóż karty spoza
// talii" (a player's idea the author passed on, 15.12.2026), every card of
// no deck at once (putSpare).
//
// And the account's gold (`chest.gold`; DECISIONS.md, "Złoto w Skrzyni Konta
// (19.11.2026)"; the author: „dorób złoto możliwe do przenoszenia miedzy
// postaciami w skrzyni konta”): a row over the chips with the gold in the
// chest, the character's own under it, and "Włóż" and "Wyjmij", each with a
// sheet that asks how much: a field, the quick amounts and "Wszystko". Its
// words and quick amounts come from the data (camp.json chest.gold), with
// the chest's answer.
//
// And many things at once (a player's idea the author passed on, 27.11.2026:
// taking things out one by one is tedious): "Wyjmij wszystko" and "Wyjmij
// zaznaczone" over the chest's things of a chip (see takeButtons), and the
// other way (the author, 12.12.2026: „Do skrzyni konta powinna być opcja
// włóż wszystko i włóż zaznaczone.”) "Włóż wszystko" and "Włóż zaznaczone"
// over the character's own (see putButtons).

import { goldArt, herbSprite, itemSprite, materialSprite, mineralSprite, pantrySprite, potionSprite, resourceArt, scrollArt } from '../art.js';
import { cardAtLevel, cardFace, cardThumb } from '../cards.js';
import { materialIcon } from '../craft-table.js';
import { fill, h, icon } from '../dom.js';
import { countOf, formatNumber } from '../format.js';
import { t } from '../i18n.js';
import { itemIcon } from '../icons.js';
import { itemTip } from '../item-tip.js';
import { call, state, walletEntries } from '../state.js';
import { closeSheet, confirmAction, openSheet, systemPanel, toast, withButton } from '../ui.js';
import { bagItemTile, bagSortRow, bareCompare, bareOf, bareTitle, compareTable, itemDetails, itemSheet, itemTitle, levelLocked, materialTitle, sortBag, upgradeBadge, waitBadge } from './character.js';

// The chip open last, kept while the game is open: "items", a kind of goods
// (KINDS) or "card" for Talia Systemu's cards.
let openTab = 'items';

// The kinds of goods, each a chip after "Przedmioty": the bag's tabs in
// their order (screens/character.js; the potions lie among its items), then
// what the bag does not hold.
const KINDS = [
  ['potion', 'Mikstury'],
  ['material', 'Materiały'],
  ['part', 'Części'],
  ['herb', 'Zioła'],
  ['mineral', 'Minerały'],
  ['pantry', 'Spiżarnia'],
  ['scroll', 'Zwoje'],
  ['resource', 'Zasoby obozu'],
];
const kindTitle = (kind) => t(KINDS.find(([id]) => id === kind)?.[1] ?? 'Towary');

// The order of a kind's goods (the author, 16.11.2026: „Powinna też być
// opcja sortowania tych przedmiotów przy wybieraniu”): the game's, the most
// pieces first (the chest's and the character's together), or by name;
// kept on the device. The bag's items follow the bag's own "Sortuj:"
// (screens/character.js).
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

// The art of a good, by its kind.
function goodArt(good, size = 24) {
  switch (good.kind) {
    // A card of Talia Systemu: its small picture.
    case 'card':
    case 'effect-card':
      return cardThumb(good.face);
    case 'resource':
      return resourceArt(good.id, size);
    case 'material':
      return materialIcon(good, size);
    // The Stół rozbiórki's parts (0.3.90), as the bag draws them.
    case 'part':
      return materialIcon(good.id, size);
    case 'mineral':
      return mineralSprite(good.id) ?? icon('ore', { size });
    case 'herb':
      return herbSprite(good.id) ?? icon('leaf', { size });
    // The scrolls (1061).
    case 'scroll':
      return scrollArt(good.id, size);
    // The Spiżarnia's fish and crops (1057, 1058).
    case 'pantry':
      return pantrySprite(good.id) ?? icon('fish', { size });
    default:
      return potionSprite(good.id) ?? icon('flask', { size });
  }
}

// The character's own goods that can go into the chest, kind by kind.
function ownGoods(character) {
  // The chest's kind of the good last: a mineral's entry has its own `kind`
  // (gem or ore, professions-view.js), which went to the server in its place
  // (a player, through the author, 16.11.2026: „Skrzynia Konta z
  // niewyjaśnionego powodu nie przyjmuje minerałów i nie wyświetla
  // ikonki”).
  const of = (kind, entries) => entries.filter((entry) => entry.count > 0).map((entry) => ({ ...entry, kind }));
  return {
    resource: of(
      'resource',
      walletEntries(character)
        .filter((entry) => entry.id !== 'gold')
        .map((entry) => ({ id: entry.id, name: entry.name, count: entry.amount })),
    ),
    potion: of('potion', character.potions ?? []),
    herb: of('herb', character.herbs ?? []),
    // A material's rarity for its picture (materialIcon).
    material: of(
      'material',
      (character.crafting?.materials ?? []).map((material) => ({ id: material.key, name: materialTitle(material), count: material.count, materialId: material.materialId, rarity: material.rarity })),
    ),
    part: of('part', (character.crafting?.parts ?? []).map((part) => ({ id: part.id, name: part.name, count: part.count }))),
    mineral: of('mineral', character.minerals ?? []),
    scroll: of('scroll', character.scrollGoods ?? []),
    pantry: of('pantry', character.pantry ?? []),
  };
}

// A good of a kind as its chip lists it: the chest's pieces of it
// (`chest`, the server's good, with whose they are) and the character's own
// (`own`), either of them null; a dish of the Spiżarnia with its `group`.
function goodLines(kind, inChest, own) {
  const lines = new Map();
  const line = (good) => {
    if (!lines.has(good.id)) lines.set(good.id, { kind, id: good.id, name: good.name, group: good.group, materialId: good.materialId, rarity: good.rarity, chest: null, own: null });
    return lines.get(good.id);
  };
  for (const good of inChest) line(good).chest = good;
  for (const good of own) {
    const one = line(good);
    one.own = good;
    one.group ??= good.group;
  }
  return [...lines.values()];
}

// The bag's item a gem is being set in stays in the bag (chestView). One
// bound to the account goes in like any other (#453).
const busyItems = (chest) => new Set(chest.setting ?? []);
const puttable = (chest, item) => !busyItems(chest).has(item.id);

// `onBack` leads back to the camp's board.
export function mountChest(container, onBack) {
  let chest = null;
  // "Wyjmij zaznaczone" (takeButtons) and "Włóż zaznaczone" (putButtons,
  // `put`): the chip whose things are being marked and the marks (an
  // item's id, a good's "kind:id"), null outside it; and the bar's sum,
  // redrawn on each mark.
  let marking = null;
  let updateBar = () => {};

  async function load() {
    try {
      ({ chest } = await call('GET', '/api/chest'));
      render();
    } catch (error) {
      toast(error.message);
    }
  }

  // How many pieces of a good to put in or take out: a slider with a
  // button for one more or less and "wszystkie", as the Duch budowniczego's
  // sale (builder-spirit.js). `put` says which way.
  function amountSheet(good, put) {
    const most = good.count;
    let count = most;
    const value = h('output', { class: 'fire-trade-amount', 'aria-live': 'off' });
    const go = h('button', { type: 'button', class: 'button button--system' });
    const slider = h('input', {
      type: 'range',
      class: 'duration-slider fire-trade-slider',
      min: 1,
      max: most,
      step: 1,
      value: count,
      'aria-label': put ? t('Ile sztuk włożyć') : t('Ile sztuk wyjąć'),
      disabled: most <= 1,
      onInput: () => set(Number(slider.value)),
    });
    const stepButton = (sign, label) =>
      h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': label, text: sign < 0 ? '−' : '+', onClick: () => set(count + sign) });
    const less = stepButton(-1, t('O sztukę mniej'));
    const more = stepButton(1, t('O sztukę więcej'));
    function set(next) {
      count = Math.min(most, Math.max(1, next));
      slider.value = String(count);
      slider.setAttribute('aria-valuetext', t('{count} szt.', { count: formatNumber(count) }));
      slider.style.setProperty('--fill', `${((count - 1) / Math.max(1, most - 1)) * 100}%`);
      value.textContent = t('{count} szt.', { count: formatNumber(count) });
      go.textContent = put ? t('Włóż {count} szt.', { count: formatNumber(count) }) : t('Wyjmij {count} szt.', { count: formatNumber(count) });
      less.disabled = count <= 1;
      more.disabled = count >= most;
    }
    set(count);
    go.addEventListener('click', (event) =>
      withButton(event.currentTarget, async () => {
        ({ chest } = await call('POST', put ? '/api/chest/goods/put' : '/api/chest/goods/take', { kind: good.kind, id: good.id, count }));
        closeSheet();
        toast(put ? t('{name}: {count} szt. w Skrzyni Konta.', { name: good.name, count: formatNumber(count) }) : t('{name}: {count} szt. u postaci.', { name: good.name, count: formatNumber(count) }));
        render();
      }),
    );
    openSheet(
      h('h2', { class: 'sheet-title chest-sheet-title' }, h('span', { class: 'potion-pick-art' }, goodArt(good, 28)), h('span', { text: good.name })),
      h('p', {
        class: 'sheet-text',
        text: put ? t('Masz {count} szt. Włożone czekają w Skrzyni Konta na każdą postać tego konta.', { count: formatNumber(most) }) : t('W Skrzyni Konta: {count} szt.', { count: formatNumber(most) }),
      }),
      h('p', { class: 'fire-trade-pick' }, value),
      h('div', { class: 'duration-row' }, less, slider, more),
      h('p', { class: 'builder-spirit-quick' }, h('button', { type: 'button', class: 'quiet-button', text: t('wszystkie'), onClick: () => set(most) })),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }), go),
    );
  }

  // --- Przedmioty ---------------------------------------------------------

  // A mark of the list being marked (`key`) on its tile, and the bar's sum.
  const markOf = (key) => ({
    pick: marking.marked.has(key),
    onClick: (event) => {
      if (marking.marked.has(key)) marking.marked.delete(key);
      else marking.marked.add(key);
      event.currentTarget.setAttribute('aria-pressed', String(marking.marked.has(key)));
      updateBar();
    },
  });

  // The chest's two panes: what lies in it and the bag, each a grid of the
  // bag's tiles with the buttons for many at once over it. While one of
  // them is being marked, it alone, with the bar under it.
  function itemsTab(character) {
    const room = chest.slots - chest.items.length;
    const picking = marking?.tab === 'items' && !marking.put;
    const putting = marking?.tab === 'items' && marking.put;
    const busy = busyItems(chest);
    const bag = sortBag('items', character.bag);
    const ready = bag.filter((item) => !busy.has(item.id));
    const used = character.bagUsed ?? character.bag.length;
    const capacity = character.bagCapacity;
    const inChest = h(
      'section',
      // The narrator points here on the first look (narrator.js).
      { class: 'card chest-section chest-pane', 'aria-label': t('W skrzyni'), 'data-guide': 'account-chest' },
      h('div', { class: 'chest-head' }, h('span', { class: 'chest-art' }, materialSprite('chest')), h('h2', { class: 'section-title', text: t('W skrzyni · {count} / {slots}', { count: chest.items.length, slots: chest.slots }) })),
      chest.items.length === 0
        ? h('p', { class: 'muted', text: t('Skrzynia jest pusta. Włóż do niej przedmiot z plecaka.') })
        : [
            picking ? h('p', { class: 'bag-note', text: t('Wybierz przedmioty do wyjęcia. Ponowny wybór odznacza przedmiot.') }) : takeButtons('items', { all: 'items' }),
            h(
              'ul',
              { class: 'bag-grid chest-grid' },
              chest.items.map((item) => h('li', {}, chestTile(item, character, picking ? markOf(item.id) : { onClick: () => chestItemSheet(item, character) }))),
            ),
          ],
    );
    const inBag = h(
      'section',
      { class: 'card chest-section chest-pane', 'aria-label': t('Plecak') },
      h(
        'div',
        { class: 'chest-head' },
        h('span', { class: 'chest-art chest-art--icon', 'aria-hidden': 'true' }, icon('pouch', { size: 26 })),
        h(
          'h2',
          { class: 'section-title' },
          `${t('Plecak')} `,
          capacity && h('span', { class: `section-count${used >= capacity ? ' section-count--full' : ''}`, text: `(${formatNumber(used)}/${formatNumber(capacity)})` }),
        ),
      ),
      character.bag.length > 1 && !putting && bagSortRow('items', render),
      character.bag.length === 0
        ? h('p', { class: 'muted', text: t('W plecaku nie ma przedmiotów.') })
        : [
            putting ? h('p', { class: 'bag-note', text: t('Wybierz przedmioty do włożenia. Ponowny wybór odznacza przedmiot.') }) : putButtons('items', { all: 'items' }, room <= 0 || ready.length === 0),
            h(
              'ul',
              { class: 'bag-grid chest-grid' },
              (putting ? ready : bag).map((item) =>
                h(
                  'li',
                  {},
                  bagItemTile(
                    item,
                    putting
                      ? markOf(item.id)
                      : {
                          onClick: () =>
                            itemSheet(item, {
                              equipped: false,
                              chest: (answer) => {
                                ({ chest } = answer);
                                render();
                              },
                            }),
                        },
                  ),
                ),
              ),
            ),
          ],
    );
    return [
      h('div', { class: 'chest-panes' }, picking ? inChest : putting ? inBag : [inChest, inBag]),
      picking ? markBar(chest.items, (item) => item.id, (ids) => ({ items: ids })) : putting ? markBar(ready, (item) => item.id, (ids) => ({ items: ids }), true) : null,
    ];
  }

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

  const goodKey = (good) => `${good.kind}:${good.id}`;

  // A kind's lines in the order chosen (GOOD_SORTS): the game's is the
  // data's (the chest's `order`), the materials by rarity.
  function sortLines(lines, kind) {
    const order = chest.order?.[kind] ?? [];
    const rarities = state.content.rarities ?? [];
    const rank = (line) => {
      const at = kind === 'material' ? rarities.findIndex((one) => one.id === line.rarity) : order.indexOf(line.id);
      return at < 0 ? Number.MAX_SAFE_INTEGER : at;
    };
    const all = (line) => (line.chest?.count ?? 0) + (line.own?.count ?? 0);
    const game = (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name);
    if (goodSort === 'count') return [...lines].sort((a, b) => all(b) - all(a) || game(a, b));
    if (goodSort === 'name') return [...lines].sort((a, b) => a.name.localeCompare(b.name));
    return [...lines].sort(game);
  }

  // A good's line: its art and name, how many lie in the chest and how many
  // the character has (with the chest's pieces from other characters, which
  // the Encyklopedia does not count), and "Wyjmij" and "Włóż", each off
  // while there is nothing to move.
  function goodLine(line) {
    const inChest = line.chest?.count ?? 0;
    const mine = line.own?.count ?? 0;
    const others = line.chest ? line.chest.count - line.chest.own : 0;
    return h(
      'li',
      { class: 'chest-row chest-good-row' },
      h(
        'span',
        { class: 'chest-good' },
        h('span', { class: 'potion-pick-art' }, goodArt(line, 32)),
        h(
          'span',
          { class: 'chest-item' },
          h('span', { class: 'chest-good-name', text: line.name }),
          h(
            'span',
            { class: 'chest-counts' },
            h('span', { class: `chest-count${inChest > 0 ? '' : ' chest-count--none'}`, text: t('W skrzyni: {count}', { count: formatNumber(inChest) }) }),
            h('span', { class: `chest-count${mine > 0 ? '' : ' chest-count--none'}`, text: t('Masz: {count}', { count: formatNumber(mine) }) }),
          ),
          others > 0 && h('span', { class: 'chest-note', text: t('{count} szt. od innych postaci', { count: formatNumber(others) }) }),
        ),
      ),
      h(
        'span',
        { class: 'chest-good-actions' },
        h('button', { type: 'button', class: 'button button--system button--small', text: t('Wyjmij'), disabled: inChest === 0, onClick: () => amountSheet(line.chest, false) }),
        h('button', { type: 'button', class: 'button button--world button--small', text: t('Włóż'), disabled: mine === 0, onClick: () => amountSheet(line.own, true) }),
      ),
    );
  }

  // A kind of goods: the buttons for many at once, "Sortuj:", and its
  // lines, the Spiżarnia's dishes apart from its ingredients (the author,
  // 13.12.2026, as the bag's pantryGrid). While the chest's goods of it are
  // marked to come out, only those, and the character's own while they are
  // marked to go in, with the bar under them.
  function goodsTab(character, kind) {
    const inChest = chest.goods.filter((good) => good.kind === kind);
    const own = ownGoods(character)[kind] ?? [];
    const picking = marking?.tab === kind && !marking.put;
    const putting = marking?.tab === kind && marking.put;
    const lines = sortLines(goodLines(kind, inChest, own), kind).filter((line) => (picking ? line.chest : putting ? line.own : true));
    const groups =
      kind === 'pantry'
        ? [
            [t('Potrawy'), lines.filter((line) => line.group === 'dish')],
            [t('Składniki'), lines.filter((line) => line.group !== 'dish')],
          ].filter(([, list]) => list.length > 0)
        : [[null, lines]];
    const row = (line) => {
      if (!marking) return goodLine(line);
      const good = picking ? line.chest : line.own;
      return pickRow(goodKey(good), {
        art: goodArt(good, 32),
        label: t('{name}, {count} szt.', { name: good.name, count: formatNumber(good.count) }),
        words: [h('span', { class: 'chest-item' }, h('span', { class: 'chest-good-name', text: good.name })), h('span', { class: 'chest-good-count', text: `×${formatNumber(good.count)}` })],
      });
    };
    return [
      h(
        'section',
        { class: 'card chest-section chest-goods', 'aria-label': kindTitle(kind) },
        h('h2', { class: 'section-title', text: kindTitle(kind) }),
        picking
          ? h('p', { class: 'bag-note', text: t('Wybierz towary do wyjęcia. Wyjdą w całości, ze wszystkimi sztukami. Ponowny wybór odznacza towar.') })
          : putting
            ? h('p', { class: 'bag-note', text: t('Wybierz towary do włożenia. Wejdą w całości, ze wszystkimi sztukami. Ponowny wybór odznacza towar.') })
            : h(
                'div',
                { class: 'chest-goods-actions' },
                takeButtons(kind, { goods: inChest.map(goodKey) }, inChest.length === 0),
                putButtons(kind, { goods: own.map(goodKey) }, own.length === 0),
              ),
        // What lies here is at hand for the works, the services and the
        // builds (at-hand.js on the server), but for the potions, which are
        // drunk from the bag.
        !marking && kind !== 'potion' && inChest.length > 0 && h('p', { class: 'bag-note', text: t('Tego, co tu leży, nie musisz wyjmować. Praca, ulepszanie i budowa same po to sięgną, gdy postaci czegoś zabraknie.') }),
        !marking && lines.length > 1 && goodSortRow(),
        groups.map(([title, list]) => [title && h('h3', { class: 'bag-group-title', text: title }), h('ul', { class: 'chest-list chest-goods-list' }, list.map(row))]),
      ),
      picking ? markBar(inChest, goodKey, (keys) => ({ goods: keys })) : putting ? markBar(own, goodKey, (keys) => ({ goods: keys }), true) : null,
    ];
  }

  // --- Many things at once ------------------------------------------------
  //
  // "Wyjmij wszystko" and "Wyjmij zaznaczone" (a player's idea the author
  // passed on, 27.11.2026: taking things out one by one is tedious;
  // DECISIONS.md, "Skrzynia konta: wyjmij wszystko i zaznaczone
  // (27.11.2026)") over the chest's things of a chip. "Wyjmij wszystko"
  // takes out all of them, the goods whole (a player through the author,
  // 13.12.2026: „W skrzyni konta pod każdą kategorią materiały itd powinna
  // być opcja wyjmij wszystko aby móc zabrać wszystko z konkretnej
  // kategorii”: each kind has its chip now). "Wyjmij zaznaczone" turns the
  // list into the bag's "Zaznacz do sprzedaży" (character.js): each thing in
  // the bag's tile, which a tap marks with the frame, the glow and the tick
  // of "Rozbierz kilka", and the bar at the bottom of the screen with how
  // many are marked, "Anuluj" and the take-out. One request either way
  // (takeManyFromChest on the server): what fits in the bag comes out, in
  // the chest's order, and the message says how many of how many.
  //
  // And the other way (the author, 12.12.2026: „Do skrzyni konta powinna
  // być opcja włóż wszystko i włóż zaznaczone.”): "Włóż wszystko" and "Włóż
  // zaznaczone" over the character's own of a chip, the bag's items or a
  // kind of its goods (but the cards, which keep "Włóż kartę"), marked in
  // the same way. One request (putManyInChest on the server): the goods
  // whole, the items in the bag's order while the chest has places, and the
  // message says how many of how many.

  // `body` asks for all of them; both off when there is nothing (`none`).
  const takeButtons = (tab, body, none = false) =>
    h(
      'div',
      { class: 'bag-actions' },
      h('button', { type: 'button', class: 'button button--system button--small', 'data-chest-take': 'all', disabled: none, text: t('Wyjmij wszystko'), onClick: (event) => takeMany(event.currentTarget, body) }),
      h('button', {
        type: 'button',
        class: 'button button--system button--small',
        'data-chest-take': 'pick',
        disabled: none,
        text: t('Wyjmij zaznaczone'),
        onClick: () => {
          marking = { tab, marked: new Set() };
          render();
        },
      }),
    );

  // As takeButtons the other way; both off while there is nothing to put in
  // or the chest has no place for an item (`off`).
  const putButtons = (tab, body, off = false) =>
    h(
      'div',
      { class: 'bag-actions' },
      h('button', { type: 'button', class: 'button button--world button--small', 'data-chest-put': 'all', disabled: off, text: t('Włóż wszystko'), onClick: (event) => putMany(event.currentTarget, body) }),
      h('button', {
        type: 'button',
        class: 'button button--world button--small',
        'data-chest-put': 'pick',
        disabled: off,
        text: t('Włóż zaznaczone'),
        onClick: () => {
          marking = { tab, marked: new Set(), put: true };
          render();
        },
      }),
    );

  // A thing of the list to mark (`key`): its picture in the bag's tile,
  // which holds the mark, as in "Rozbierz kilka", and its words beside it,
  // a tap on which marks it too.
  function pickRow(key, { art, color = null, label, words }) {
    const tile = h(
      'button',
      {
        type: 'button',
        class: 'slot slot--bag salvage-pick',
        vars: color ? { '--rarity': color } : {},
        'aria-pressed': String(marking.marked.has(key)),
        'aria-label': label,
        onClick: () => {
          if (marking.marked.has(key)) marking.marked.delete(key);
          else marking.marked.add(key);
          tile.setAttribute('aria-pressed', String(marking.marked.has(key)));
          updateBar();
        },
      },
      art,
      h('span', { class: 'salvage-check', 'aria-hidden': 'true' }, icon('check', { size: 14 })),
    );
    return h('li', { class: 'chest-row chest-row--pick' }, tile, h('span', { class: 'chest-pick-words', onClick: () => tile.click() }, words));
  }

  // The bar at the bottom of the screen while marking, as the bag's sale
  // bar: how many of `things` are marked, "Anuluj" and "Wyjmij zaznaczone"
  // (or, `put`, "Włóż zaznaczone") with their number, which sends `request`
  // of their keys.
  function markBar(things, keyOf, request, put = false) {
    const marked = () => things.map(keyOf).filter((key) => marking.marked.has(key));
    const sum = h('p', { class: 'sale-bar-sum', role: 'status' });
    const go = h('button', {
      type: 'button',
      class: 'button button--system',
      [put ? 'data-chest-put' : 'data-chest-take']: 'marked',
      onClick: (event) => (put ? putMany : takeMany)(event.currentTarget, request(marked())),
    });
    updateBar = () => {
      const count = marked().length;
      sum.textContent = count > 0 ? t('Zaznaczone: {count}', { count: formatNumber(count) }) : t('Nic jeszcze nie zaznaczono.');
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
    return h('div', { class: 'sale-bar' }, h('div', { class: 'sale-bar-head' }, sum, h('button', { type: 'button', class: 'button button--world button--small', text: t('Anuluj'), onClick: cancel })), go);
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

  // "Sortuj:" over a kind's goods, in the look of the bag's.
  const goodSortRow = () =>
    h(
      'div',
      { class: 'bag-sort' },
      h('span', { class: 'bag-sort-label', text: t('Sortuj:') }),
      h(
        'div',
        { class: 'segmented bag-sort-options bag-sort-options--3', role: 'group', 'aria-label': t('Kolejność towarów') },
        GOOD_SORTS.map((one) =>
          h(
            'button',
            {
              type: 'button',
              class: 'segmented-option',
              'aria-pressed': goodSort === one.id,
              onClick: () => {
                goodSort = one.id;
                try {
                  localStorage.setItem(GOOD_SORT_KEY, one.id);
                } catch {
                  // Kept while the page is open.
                }
                render();
              },
            },
            t(one.label),
          ),
        ),
      ),
    );

  // --- Talia Systemu's cards -------------------------------------------

  const words = () => chest.cards?.texts ?? {};
  const isCard = (good) => good.kind === 'card' || good.kind === 'effect-card';
  const filled = (text, vars) => String(text ?? '').replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
  // A level from copies, up to the top.
  const levelOf = (copies) => Math.max(1, Math.min(chest.cards.maxLevel, copies));

  // Under a card in the chest: whose copies they are, and the level the
  // character has it at (or that it has none).
  function cardNote(good) {
    const whose = good.own >= good.count ? words().own : good.own > 0 ? filled(words().ownSome, { count: formatNumber(good.own) }) : words().others;
    const have = good.have > 0 ? filled(words().haveLevel, { level: levelOf(good.have) }) : words().haveNone;
    return `${whose} · ${have}`;
  }

  // A card's row in the chest: its small picture, its name over the note,
  // its copies, and "Weź".
  const cardRow = (good) =>
    h(
      'li',
      { class: 'chest-row' },
      h(
        'span',
        { class: 'chest-good' },
        h('span', { class: 'potion-pick-art' }, goodArt(good)),
        h('span', { class: 'chest-item' }, h('span', { class: 'chest-good-name', text: good.name }), h('span', { class: 'chest-note', text: cardNote(good) })),
        h('span', { class: 'chest-good-count', text: `×${formatNumber(good.count)}` }),
      ),
      h('button', { type: 'button', class: 'button button--system button--small', text: words().take, onClick: () => cardSheet(good, false) }),
    );

  // The cards' chip: those in the chest, with the buttons for many at once,
  // then the character's collection's count and "Włóż kartę", which opens
  // the collection to choose from.
  function cardsTab() {
    const title = words().group ?? t('Karty');
    const inChest = chest.goods.filter(isCard);
    const picking = marking?.tab === 'card';
    const own = chest.cards?.own ?? [];
    const spare = chest.cards?.spare ?? { count: 0 };
    return [
      h(
        'section',
        { class: 'card chest-section chest-goods', 'aria-label': title },
        h('h2', { class: 'section-title', text: title }),
        inChest.length === 0
          ? h('p', { class: 'muted', text: t('W skrzyni nie ma kart.') })
          : [
              picking ? h('p', { class: 'bag-note', text: t('Wybierz towary do wyjęcia. Wyjdą w całości, ze wszystkimi sztukami. Ponowny wybór odznacza towar.') }) : takeButtons('card', { goods: inChest.map(goodKey) }),
              h(
                'ul',
                { class: 'chest-list chest-goods-list' },
                inChest.map((good) =>
                  picking
                    ? pickRow(goodKey(good), {
                        art: goodArt(good, 32),
                        label: t('{name}, {count} szt.', { name: good.name, count: formatNumber(good.count) }),
                        words: [
                          h('span', { class: 'chest-item' }, h('span', { class: 'chest-good-name', text: good.name }), h('span', { class: 'chest-note', text: cardNote(good) })),
                          h('span', { class: 'chest-good-count', text: `×${formatNumber(good.count)}` }),
                        ],
                      })
                    : cardRow(good),
                ),
              ),
            ],
        // The cards keep "Włóż kartę" (putManyInChest on the server).
        chest.cards &&
          !picking &&
          h(
            'div',
            { class: 'chest-row chest-cards-row' },
            h(
              'span',
              { class: 'chest-good' },
              h('span', { class: 'potion-pick-art chest-cards-back', 'aria-hidden': 'true' }),
              h('span', { class: 'chest-item' }, h('span', { class: 'chest-good-name', text: own.length > 0 ? filled(words().collection, { count: formatNumber(own.length) }) : words().pickEmpty })),
            ),
            own.length > 0 && h('button', { type: 'button', class: 'button button--world button--small', 'data-guide': 'chest-put-card', text: words().put, onClick: pickSheet }),
          ),
        // "Włóż karty spoza talii": the cards of no deck, all at once.
        chest.cards &&
          !picking &&
          spare.count > 0 &&
          h(
            'div',
            { class: 'bag-actions' },
            h('button', {
              type: 'button',
              class: 'button button--world button--small',
              'data-chest-put': 'spare-cards',
              text: filled(words().putSpare, { count: formatNumber(spare.count) }),
              onClick: (event) => putSpare(event.currentTarget),
            }),
          ),
      ),
      picking ? markBar(inChest, goodKey, (keys) => ({ goods: keys })) : null,
    ];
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
  // or to take out (a card of the chest), as amountSheet asks for goods: the
  // card's face at the level the move would give, what it does to the
  // collection and to the decks the card is in, and the button.
  function cardSheet(card, put) {
    const most = put ? card.copies : card.count;
    const have = put ? card.copies : card.have;
    let count = most;
    const show = h('div', { class: 'chest-card-show' });
    const after = h('p', { class: 'sheet-text chest-card-after' });
    const warn = h('p', { class: 'region-warning chest-card-warn' });
    const value = h('output', { class: 'fire-trade-amount', 'aria-live': 'off' });
    const go = h('button', { type: 'button', class: 'button button--system' });
    const slider = h('input', {
      type: 'range',
      class: 'duration-slider fire-trade-slider',
      min: 1,
      max: most,
      step: 1,
      value: count,
      'aria-label': put ? t('Ile sztuk włożyć') : t('Ile sztuk wyjąć'),
      disabled: most <= 1,
      onInput: () => set(Number(slider.value)),
    });
    const stepButton = (sign, label) =>
      h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': label, text: sign < 0 ? '−' : '+', onClick: () => set(count + sign) });
    const less = stepButton(-1, t('O sztukę mniej'));
    const more = stepButton(1, t('O sztukę więcej'));
    // The decks a card put in whole leaves incomplete.
    const decks = put ? (card.decks ?? []).map((deck) => (deck.name ? `„${deck.name}”` : String(deck.slot))) : [];
    function set(next) {
      count = Math.min(most, Math.max(1, next));
      slider.value = String(count);
      slider.setAttribute('aria-valuetext', t('{count} szt.', { count: formatNumber(count) }));
      slider.style.setProperty('--fill', `${((count - 1) / Math.max(1, most - 1)) * 100}%`);
      value.textContent = t('{count} szt.', { count: formatNumber(count) });
      less.disabled = count <= 1;
      more.disabled = count >= most;
      if (put) {
        const left = have - count;
        fill(show, cardFace(card.face));
        after.textContent = left > 0 ? filled(words().putLeft, { level: levelOf(left) }) : words().putAll;
        warn.hidden = left > 0 || decks.length === 0;
        warn.textContent = decks.length > 1 ? filled(words().putDecks, { decks: decks.join(', ') }) : filled(words().putDeck, { deck: decks[0] ?? '' });
        go.textContent = filled(words().putButton, { count: formatNumber(count) });
      } else {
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
      }
    }
    set(count);
    go.addEventListener('click', (event) =>
      withButton(event.currentTarget, async () => {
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
        text: put ? filled(words().putHave, { count: formatNumber(card.copies), level: levelOf(card.copies) }) : filled(words().takeChest, { count: formatNumber(card.count) }),
      }),
      h('p', { class: 'fire-trade-pick' }, value),
      h('div', { class: 'duration-row' }, less, slider, more),
      h('p', { class: 'builder-spirit-quick' }, h('button', { type: 'button', class: 'quiet-button', text: t('wszystkie'), onClick: () => set(most) })),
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

  // The row over the chips: the gold in the chest, the character's own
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
          h('button', { type: 'button', class: 'button button--system button--small', 'data-chest-gold': 'take', text: words.take, disabled: chest.gold.amount < 1, onClick: () => goldSheet(false) }),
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

  // The chips: "Przedmioty" with the chest's items and places, then each
  // kind of goods the chest or the character has, with how many goods of it
  // lie in the chest, and the cards where the game has them.
  function chipsOf(character) {
    const own = ownGoods(character);
    const kinds = KINDS.map(([id]) => ({ id, title: kindTitle(id), inChest: chest.goods.filter((good) => good.kind === id).length, own: own[id].length })).filter(
      (one) => one.inChest > 0 || one.own > 0,
    );
    const cards = chest.goods.filter(isCard).length;
    return [
      { id: 'items', title: t('Przedmioty'), count: `${formatNumber(chest.items.length)}/${formatNumber(chest.slots)}` },
      ...kinds.map((one) => ({ id: one.id, title: one.title, count: one.inChest > 0 ? formatNumber(one.inChest) : null })),
      ...(cards > 0 || (chest.cards?.own ?? []).length > 0 ? [{ id: 'card', title: words().group ?? t('Karty'), count: cards > 0 ? formatNumber(cards) : null }] : []),
    ];
  }

  const chipRow = (chips, tab) =>
    h(
      'div',
      { class: 'market-filters chest-tabs', role: 'tablist', 'aria-label': t('Skrzynia Konta') },
      chips.map((one) =>
        h(
          'button',
          {
            type: 'button',
            class: 'market-filter',
            role: 'tab',
            'aria-selected': String(one.id === tab),
            'data-chest-tab': one.id,
            onClick: () => {
              if (one.id === tab) return;
              openTab = one.id;
              marking = null;
              render();
            },
          },
          one.title,
          one.count && [' ', h('span', { class: 'market-filter-count', text: one.count })],
        ),
      ),
    );

  // What can be marked now (`marking`): the chest's things of its chip to
  // take out, the character's own to put in.
  function markable(character) {
    if (!chest || chest.locked || !character) return [];
    const { tab, put } = marking;
    if (tab === 'items') return put ? character.bag.filter((item) => puttable(chest, item)).map((item) => item.id) : chest.items.map((item) => item.id);
    if (put) return (ownGoods(character)[tab] ?? []).map(goodKey);
    return chest.goods.filter((good) => (tab === 'card' ? isCard(good) : good.kind === tab)).map(goodKey);
  }

  function render() {
    const character = state.character;
    const tabs = Boolean(chest && !chest.locked && Array.isArray(chest.goods) && character);
    const chips = tabs ? chipsOf(character) : [];
    const tab = chips.some((one) => one.id === openTab) ? openTab : 'items';
    if (marking) {
      const there = new Set(markable(character));
      for (const key of marking.marked) if (!there.has(key)) marking.marked.delete(key);
      if (there.size === 0 || marking.tab !== tab) marking = null;
    }
    const [body, bar] = !chest || chest.locked || !character ? [null, null] : tab === 'card' ? cardsTab() : tab === 'items' ? itemsTab(character) : goodsTab(character, tab);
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
      chest?.locked
        ? systemPanel(t('Skrzynia Konta otworzy się na {level}. poziomie postaci.', { level: chest.locked.level }))
        : [
            // The author's words: "Encyklopedia nie zaliczy przedmiotu: [...]".
            systemPanel(
              tabs
                ? t('Encyklopedia nie zaliczy przedmiotu ani towaru od innej postaci: liczy się tylko to, co postać sama zdobędzie albo wytworzy.')
                : t('Encyklopedia nie zaliczy przedmiotu: liczy się tylko to, co postać sama zdobędzie albo wytworzy.'),
            ),
            chest?.gold && goldRow(),
            body && h('div', { class: 'chest-body' }, tabs && chipRow(chips, tab), body),
            bar,
          ],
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
