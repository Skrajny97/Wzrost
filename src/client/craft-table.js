// The Stół rozbiórki on its building screen, in the Plecak's pockets since
// 28.12.2026 (the author: „Wszędzie tam gdzie są takie interfejsy zakładkowe i
// generyczne musimy je powoli zmieniać na kafelki itp. ładniejsze,
// przystępniejsze GUI”; pockets.js): the materials waiting, the bag's items to
// take apart, the queue of orders, the parts made and the exchange of the
// camp's resources, each with its picture, how much is in it and its name.
// Materials, items and parts are tiles, and a tap on one opens its own card;
// under the pockets stands what the table works on now. The table turns each
// material into one part of the same rarity and taken-apart items into several,
// for free, one order after another (src/engine/crafting.js). The server
// settles the queue; app.js fetches the character again when an order ends.

import { materialSprite, resourceArt } from './art.js';
import { fill, growBar, h, icon } from './dom.js';
import { countOf, formatCompact, formatCountdown, formatDecimal, formatMinutes, formatNumber, formatPocket, saleGold, timeFormat } from './format.js';
import { t } from './i18n.js';
import { chestPut } from './chest-put.js';
import { markBar, markOf, markRoom, showMarked } from './marking.js';
import { goodTile, pocketRow, POCKET_ART } from './pockets.js';
import { reorderable } from './reorder.js';
import { playSound } from './sound.js';
import { call, serverNow, state, testModeOn } from './state.js';
import { afterSheet, closeSheet, confirmAction, openSheet, systemPanel, toast, withButton } from './ui.js';
import { bagListing } from './market-sell.js';
import { bagItemTile, bagSortRow, itemSheet, partSheet, salvagePicker, sortedTiles, waitBadge } from './screens/character.js';

// A material's picture, the universal material's by its rarity (#295), a
// part's by its id, or a hammer. `material` is a part's id, a stack's key
// ("material:rare") or a material as the server shows it: its `key`, or its
// `materialId` and `rarity`.
export function materialIcon(material, size = 24) {
  const art = typeof material === 'string' ? materialSprite(material) : materialSprite(material.key ?? material.materialId, material.rarity);
  return art ?? icon('hammer', { size });
}

// Materials to the table's queue, from its screen or from the bag (the
// author: "dodac przerób tak jak przedmioty z pozycji plecaka samego").
export async function craft(body) {
  const { ordered, skipped } = await call('POST', '/api/craft/materials', body);
  playSound('build');
  const materials = skipped > 0 && countOf(skipped, 'materiał', 'materiały', 'materiałów');
  const waiting = materials && (skipped === 1 ? t('Na wyższy poziom stołu czeka: {materials}.', { materials }) : t('Na wyższy poziom stołu czekają: {materials}.', { materials }));
  toast(
    [ordered === 1 ? t('Materiał trafił na stół.') : t('Na stole: {orders}.', { orders: countOf(ordered, 'zlecenie', 'zlecenia', 'zleceń') }), waiting]
      .filter(Boolean)
      .join(' '),
  );
}

// What materials are, while there are none yet (the author's sentence),
// shown in the page's language (t(), i18n.js) where it is used.
export const MATERIALS_HINT = 'Z pokonanych stworów zdobędziesz różne materiały, które można przerobić na części do rzemiosła.';

// A material's name as a title: "Materiał rzadki".
export const materialTitle = (material) => material.label.charAt(0).toUpperCase() + material.label.slice(1);

// How many pieces of a stack of `most`: the count and "wszystkie" over a
// row of "−", a slider and "+" (the author, 13.12.2026: "trzeba zrobić tam
// suwaki obok samych plusów i minusów"), the slider as the Skrzynia
// Konta's (chest.js). Each control asks `pick` for a count; `show` puts
// the one chosen on them. Also the parts' exchange's (professions.js) and
// every merchant's buying and selling (the author, 14.12.2026: „przy
// sprzedaży i kupnie rzeczy u handlarzy powinny być suwaki poza samymi
// plusami”): `quick` names the link to the most ("najwięcej" where the
// gold sets it), or is null where a "Kup wszystkie" button does that.
export function piecesPicker(most, label, pick, quick = t('wszystkie')) {
  let shown = 1;
  const value = h('output', { class: 'fire-trade-amount', 'aria-live': 'off' });
  const slider = h('input', {
    type: 'range',
    class: 'duration-slider',
    min: 1,
    max: most,
    step: 1,
    value: 1,
    'aria-label': label,
    disabled: most <= 1,
    onInput: () => pick(Number(slider.value)),
  });
  const less = h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': t('Mniej'), text: '−', onClick: () => pick(shown - 1) });
  const more = h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': t('Więcej'), text: '+', onClick: () => pick(shown + 1) });
  const all = quick && h('button', { type: 'button', class: 'quiet-button', text: quick, onClick: () => pick(most) });
  const show = (count) => {
    shown = count;
    value.textContent = t('{count} szt.', { count: formatNumber(count) });
    slider.value = String(count);
    slider.setAttribute('aria-valuetext', value.textContent);
    slider.style.setProperty('--fill', `${((count - 1) / Math.max(1, most - 1)) * 100}%`);
    less.disabled = count <= 1;
    more.disabled = count >= most;
  };
  const node = h('div', { class: 'craft-pieces' }, h('p', { class: 'craft-pieces-head' }, value, all), h('div', { class: 'duration-row' }, less, slider, more));
  return { node, show };
}

// What the table makes of as many pieces of a stack, and how long it works on
// them: the server tells the time of the whole stack, so for a part of it about
// as much; none where the table does not take it yet.
function makesText(material, count) {
  const words = { part: material.part, count: formatNumber(count) };
  if (!(material.minutes > 0)) return t('Stół rozbiórki zrobi z tego: {part} ×{count}.', words);
  const time = formatMinutes(Math.max(1, Math.round((material.minutes * count) / material.count))).replaceAll(' ', '\u00a0');
  return count === material.count ? t('Stół rozbiórki zrobi z tego: {part} ×{count}, w {time}.', { ...words, time }) : t('Stół rozbiórki zrobi z tego: {part} ×{count}, w około {time}.', { ...words, time });
}

// A material's card, from the bag or from the table's Materiały: what it is
// and what the table makes of it, as many pieces as chosen to the table's
// queue (the author: "Powinna być mozliwosc przerobienia pojedynczej sztuki
// danego materiału nie wszystkie danej jakości") or to the scrapper
// (proposal 1: "Skup złomu kupuje materiały"), one to start with, as for
// herbs and potions; a sale once the player confirms (the author:
// "delikatne, ale zeby trzeba bylo potwierdzic").
export function materialSheet(material, start = 1) {
  const description = state.content.materials?.find((candidate) => candidate.id === material.materialId)?.description;
  const table = state.character.camp.buildings.find((building) => building.crafts);
  const crafting = state.character.crafting;
  const built = crafting?.pace > 0;
  const full = Boolean(crafting) && crafting.queue.length >= crafting.limit;
  const needs = crafting?.materials.find((one) => one.key === material.key)?.needs ?? null;
  const art = materialSprite(material.key ?? material.materialId, material.rarity);
  const title = h('h2', { class: 'item-title', vars: { '--rarity': material.color }, text: materialTitle(material) });
  const meta = h('p', { class: 'item-meta', text: t('{rarity} · {count} szt.', { rarity: material.rarityName, count: formatNumber(material.count) }) });
  let count = start;
  const price = (amount) => saleGold(material.price, amount);
  const pieces = piecesPicker(material.count, t('Ile sztuk'), (next) => set(next));
  // Into the Skrzynia Konta, the pieces chosen (#376).
  const toChest = chestPut({ kind: 'material', id: material.key, name: materialTitle(material) }, () => count);
  const makes = h('p', { class: 'sheet-text' });
  const sell = h('button', { type: 'button', class: 'button button--system' });
  const process = built
    ? h('button', {
        type: 'button',
        class: 'button button--world',
        disabled: full || needs !== null,
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            await craft({ key: material.key, count });
            closeSheet();
          }),
      })
    : table && h('a', { class: 'button button--world', href: `#/oboz/${table.id}`, onClick: closeSheet, text: t('Zbuduj Stół rozbiórki') });
  function set(next) {
    count = Math.min(material.count, Math.max(1, next));
    pieces.show(count);
    makes.textContent = makesText(material, count);
    if (built) process.textContent = t('Przerób {count} szt.', { count: formatNumber(count) });
    sell.textContent = t('Sprzedaj za {gold} złota', { gold: formatNumber(price(count)) });
    toChest?.show(count);
  }
  set(count);
  sell.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const sure = await confirmAction({
      title: t('Sprzedać materiał?'),
      text: t('Złomiarz kupi: {name} ×{count} za {gold} złota. Stół rozbiórki zrobiłby z tego: {part} ×{count}.', {
        name: materialTitle(material),
        count: formatNumber(count),
        gold: formatNumber(price(count)),
        part: material.part,
      }),
      confirmLabel: t('Sprzedaj'),
    });
    // Not sold: back to the material's card as it was, once the
    // confirmation's sheet has finished closing.
    if (!sure) return afterSheet(() => materialSheet(material, count));
    withButton(button, async () => {
      const { sold } = await call('POST', '/api/materials/sell', { key: material.key, count });
      closeSheet();
      playSound('coin');
      toast(t('Złomiarz kupił {count} szt. za {gold} złota.', { count: formatNumber(sold.count), gold: formatNumber(sold.gold) }));
    });
  });
  openSheet(
    h(
      'div',
      { class: 'item-details' },
      art ? h('div', { class: 'item-head' }, h('span', { class: 'item-art', vars: { '--rarity': material.color } }, art), h('div', {}, title, meta)) : [title, meta],
      description && h('p', { class: 'sheet-text', text: description }),
      makes,
      h('p', { class: 'sheet-text', text: t('Złomiarz płaci {price} złota za sztukę.', { price: formatDecimal(material.price) }) }),
      built && needs !== null && h('p', { class: 'system-hint', text: t('Ten materiał Stół rozbiórki przerobi od swojego poziomu {level}.', { level: needs }) }),
      built && needs === null && full && h('p', { class: 'system-hint', text: t('Kolejka stołu jest pełna ({limit} zleceń). Poczekaj, aż skończy się pierwsze.', { limit: crafting.limit }) }),
    ),
    pieces.node,
    // The Targowisko's "Wystaw" from here (bagListing), the pieces chosen above to start with.
    bagListing({ kind: 'material', key: material.key, name: materialTitle(material), rarity: material.rarity, material, count: material.count, scrap: material.price }, () => count),
    toChest?.node,
    h('div', { class: 'sheet-actions' }, process, sell),
  );
}

// The table's pocket shown, what is being marked in it ('materials' or 'items'),
// and the marks: each stack with the pieces chosen for it, one at first (the
// author, 13.12.2026, "Niech w Stole rozbiórki domyślnie wybiera 1 sztukę
// materiału, a nie maksymalna ilość"), and the items. Kept while the screen
// draws again, the marks till one leaves it.
let tablePocket = 'materials';
/** @type {'materials' | 'items' | null} */
let marking = null;
const markedMaterials = new Map();
const markedItems = new Set();
// The stack marked last, whose pieces the bar asks for.
let asked = null;
/** Its Przedmioty are shown next, where the automatic taking apart is set (oak.js). */
export const showTableItems = () => {
  tablePocket = 'items';
};
/** Nothing marked any more: the screen opens anew (screens/camp.js). */
export const leaveTable = () => {
  marking = null;
  asked = null;
  markedMaterials.clear();
  markedItems.clear();
};

// A material's tile, dimmed with the padlock and the table's level where it does
// not take its rarity yet.
function materialTile(material, onClick, options) {
  const tile = goodTile({ kind: 'material', key: material.key, name: materialTitle(material), count: material.count, color: material.color }, onClick, options);
  if (material.needs) {
    tile.children[0].classList.add('craft-tile--waits');
    tile.children[0].append(waitBadge({ level: material.needs }));
  }
  return tile;
}

// The Materiały: a tap on a tile opens the material's card for as many pieces
// as chosen; "Przerób zaznaczone" marks several to go to the table together
// (the author: "Dodajmy jeszcze opcje zaznaczania roznych materialow w Stole
// rozbiórki"), each an order of its own of as many pieces as chosen for it (a
// player on the chat, 6.11.2026: "nie da się wybrać ilości pojedynczego
// materiału do przerobienia, tylko wrzuca od razu wszystkie"): one at first,
// and the bar asks for the one marked last. `draw` shows the pocket anew.
function materialsPocket({ crafting, built, full }, draw) {
  if (crafting.materials.length === 0) return { body: h('p', { class: 'system-hint', text: t(MATERIALS_HINT) }) };
  const taken = crafting.materials.filter((material) => material.needs === null);
  const room = Math.max(0, crafting.limit - crafting.queue.length);
  if (marking === 'materials' && built && !full && taken.length > 0) return markMaterials({ crafting, taken, room }, draw);
  return {
    body: [
      built &&
        h(
          'div',
          { class: 'bag-actions' },
          crafting.materials.length > 1 &&
            h('button', { type: 'button', class: 'button button--world button--small', 'data-craft': 'all', disabled: full || taken.length === 0, text: t('Przerób wszystko'), onClick: (event) => processAll(event.currentTarget, taken, room) }),
          h('button', {
            type: 'button',
            class: 'button button--world button--small',
            'data-craft': 'pick',
            disabled: full || taken.length === 0,
            text: t('Przerób zaznaczone'),
            onClick: () => {
              marking = 'materials';
              draw({ marked: true });
            },
          }),
        ),
      h('ul', { class: 'bag-grid' }, crafting.materials.map((material) => materialTile(material, () => materialSheet(material)))),
      built && !full && h('p', { class: 'bag-note', text: t('Stuknij materiał, żeby przerobić albo sprzedać wybraną liczbę sztuk.') }),
      !built && h('p', { class: 'system-hint', text: t('Zbuduj stół, żeby przerabiać materiały i rozbierać przedmioty.') }),
      built && full && h('p', { class: 'system-hint', text: t('Kolejka jest pełna ({limit} zleceń). Poczekaj, aż skończy się pierwsze.', { limit: crafting.limit }) }),
    ],
  };
}

// The Materiały being marked: the stacks the table takes, each marked one with
// how many pieces go on it, and the bar (marking.js) with those names, how many
// of the one marked last, and "Przerób zaznaczone".
function markMaterials({ crafting, taken, room }, draw) {
  // Marks only on the stacks still there that the table takes.
  for (const [key, count] of [...markedMaterials]) {
    const stack = taken.find((material) => material.key === key);
    if (!stack) markedMaterials.delete(key);
    else if (count > stack.count) markedMaterials.set(key, stack.count);
  }
  const leave = () => {
    marking = null;
    markedMaterials.clear();
    draw();
  };
  const chosen = () => taken.filter((material) => markedMaterials.has(material.key));
  const roomNote = h('p', { class: 'region-warning', hidden: true });
  const pieces = h('div', { class: 'craft-mark-pieces' });
  const go = h('button', {
    type: 'button',
    class: 'button button--system',
    'data-craft': 'marked',
    onClick: (event) =>
      withButton(event.currentTarget, async () => {
        const marks = [...markedMaterials];
        // Out of the marking before the answer draws the screen anew; back in it
        // should the table refuse.
        marking = null;
        markedMaterials.clear();
        try {
          await craft({ keys: marks.map(([key]) => key), counts: Object.fromEntries(marks) });
        } catch (error) {
          marking = 'materials';
          for (const [key, count] of marks) markedMaterials.set(key, count);
          throw error;
        }
      }),
  });
  /** @type {Map<string, HTMLElement>} */
  const badges = new Map();
  const goText = (count) => (count > 0 ? t('Przerób zaznaczone ({count})', { count: formatNumber(count) }) : t('Przerób zaznaczone'));
  const bar = markBar({ names: () => chosen().map((material) => `${material.name} ×${formatNumber(markedMaterials.get(material.key))}`), go, goText, onCancel: leave, more: [pieces, roomNote] });
  const update = () => {
    bar.update();
    for (const [key, badge] of badges) badge.textContent = markedMaterials.has(key) ? `×${formatCompact(markedMaterials.get(key))}` : '';
    const count = markedMaterials.size;
    roomNote.hidden = count <= room;
    roomNote.textContent = t('Każdy materiał to osobne zlecenie stołu. Zaznaczone potrzebują ich: {count}, a wolne miejsca w kolejce: {room}.', { count: formatNumber(count), room: formatNumber(room) });
    if (count > room) go.disabled = true;
  };
  // How many of the stack marked last, or of one still marked.
  const askPieces = () => {
    const material = taken.find((one) => one.key === asked && markedMaterials.has(one.key)) ?? chosen().at(-1);
    asked = material?.key ?? null;
    fill(pieces);
    if (!material || material.count < 2) return;
    const picker = piecesPicker(material.count, t('Ile sztuk przerobić: {name}', { name: material.name }), (next) => {
      const count = Math.min(material.count, Math.max(1, next));
      markedMaterials.set(material.key, count);
      picker.show(count);
      update();
    });
    picker.show(markedMaterials.get(material.key));
    fill(pieces, h('p', { class: 'craft-mark-name', vars: { '--rarity': material.color }, text: material.name }), picker.node);
  };
  const tile = (material) => {
    const { pick, onClick } = markOf(markedMaterials, material.key, (key) => {
      asked = String(key);
      askPieces();
      update();
    });
    const one = materialTile(material, onClick, { pick });
    const badge = h('span', { class: 'craft-tile-chosen' });
    badges.set(material.key, badge);
    one.children[0].append(badge);
    return one;
  };
  const body = [
    h('p', { class: 'bag-note', text: t('Zaznacz materiały, które stół ma przerobić. Na dole wybierzesz, ile sztuk zaznaczonego ostatnio.') }),
    h('ul', { class: 'bag-grid salvage-grid craft-mark-grid' }, taken.map(tile)),
    crafting.materials.length > taken.length && h('p', { class: 'muted', text: t('Pozostałych materiałów stół jeszcze nie bierze: ich rzadkość wymaga jego wyższego poziomu.') }),
  ];
  askPieces();
  update();
  return { body, bar: bar.node };
}

// The privilege Automatyczna rozbiórka (3369; crafting.js on the server):
// the rarities whose finds go from an exploration's report to the table by
// themselves, each a tap; null without it.
function autoScrap() {
  const { auto } = state.character.crafting;
  if (!auto) return null;
  const chosen = new Set(auto.chosen);
  const toggle = (id) => (event) =>
    withButton(event.currentTarget, async () => {
      if (!chosen.delete(id)) chosen.add(id);
      const answer = await call('POST', '/api/craft/auto', { rarities: [...chosen] });
      state.character = answer.character;
    });
  return h(
    'section',
    { class: 'oak-choice', 'data-choice': 'quick-scrap', 'aria-label': t('Automatyczna rozbiórka') },
    h('h3', { class: 'section-title', text: t('Automatyczna rozbiórka') }),
    h('p', { class: 'craft-note', text: t('Wybierz rzadkości. Takie łupy z eksploracji trafią od razu na stół, a nie do plecaka.') }),
    h(
      'div',
      { class: 'oak-choice-kinds' },
      auto.rarities.map(({ id, name, color, takes }) => h('button', { type: 'button', class: 'rarity-option', 'aria-pressed': String(chosen.has(id)), disabled: !takes && !chosen.has(id), vars: { '--rarity': color }, text: name, onClick: toggle(id) })),
    ),
  );
}

// The Przedmioty: the bag's items to take apart from the table's own screen too
// (the author: "rozbieranie przedmiotów dostepne tez z pozycji stolu
// rozbiorki"), in the bag's tiles, a tap on one opening its card with
// "Rozbierz"; and the bag's "Rozbierz kilka" (salvagePicker) to mark several,
// with its bar.
function itemsPocket({ built }, draw) {
  const bag = state.character.bag.filter((item) => item.salvage);
  for (const id of [...markedItems]) if (!bag.some((item) => item.id === id)) markedItems.delete(id);
  if (!built) return { body: h('p', { class: 'system-hint', text: t('Zbuduj stół, żeby przerabiać materiały i rozbierać przedmioty.') }) };
  if (bag.length === 0) return { body: [autoScrap(), h('p', { class: 'system-hint', text: t('W plecaku nie ma przedmiotów do rozbiórki. Łupy z wypraw trafiają do plecaka.') })] };
  const twice = state.character.oak?.twice && h('p', { class: 'bag-note', text: t('Pierwszy rozebrany dziś przedmiot da dwa razy więcej części.') });
  if (marking === 'items') {
    const onCancel = () => {
      marking = null;
      markedItems.clear();
      draw();
    };
    // Out of the marking once the items are on their way, back in it should the
    // table refuse them.
    const onSent = (/** @type {boolean} */ taken) => {
      marking = taken ? null : 'items';
    };
    const { nodes, bar, update } = salvagePicker(markedItems, { onCancel, onSent });
    update();
    return { body: [twice, h('p', { class: 'bag-note', text: t('Zaznacz przedmioty z plecaka, które stół ma rozebrać. Ponowne stuknięcie odznacza przedmiot.') }), nodes], bar };
  }
  const takes = (item) => item.salvage.minutes !== null;
  const tile = (item) => {
    const one = h('li', {}, bagItemTile(item, { onClick: () => itemSheet(item, { equipped: false }) }));
    if (!takes(item)) one.children[0].classList.add('craft-tile--waits');
    return one;
  };
  return {
    body: [
      autoScrap(),
      twice,
      h(
        'div',
        { class: 'bag-actions' },
        h('button', {
          type: 'button',
          class: 'button button--world button--small',
          'data-craft': 'pick',
          disabled: !bag.some(takes),
          text: t('Rozbierz kilka'),
          onClick: () => {
            marking = 'items';
            draw({ marked: true });
          },
        }),
      ),
      bag.length > 1 && bagSortRow('items', () => draw()),
      h('ul', { class: 'bag-grid' }, sortedTiles('items', bag, tile)),
      !bag.every(takes) && h('p', { class: 'muted', text: t('Przyciemnionych stół jeszcze nie bierze: ich rzadkość wymaga wyższego poziomu Stołu rozbiórki.') }),
    ],
  };
}

// An order as its row names it: "Skóra wilka ×12".
const orderLabel = (order) => (order.count > 1 ? `${order.name} ×${formatNumber(order.count)}` : order.name);

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

// What else goes with orders leaving the queue: the gems and ores
// jewellery gave at once, the patterns their items taught, and what the
// quests and the Próby Gildii counted for an order made before the work of
// the table counted at its end (`counted`); a newer order counted nothing.
function goingBack(orders, confirm) {
  const minerals = new Map();
  for (const order of orders) for (const { name, count } of order.minerals) minerals.set(name, (minerals.get(name) ?? 0) + count);
  const patterns = [...new Set(orders.flatMap((order) => order.patterns))];
  return [
    minerals.size > 0 && filled(confirm.minerals, { minerals: [...minerals].map(([name, count]) => `${name} ×${formatNumber(count)}`).join(', ') }),
    patterns.length > 0 && filled(patterns.length === 1 ? confirm.pattern : confirm.patterns, { patterns: patterns.join(', ') }),
    orders.some((order) => order.counted) && (state.character.guildTag ? confirm.countedGuild : confirm.counted),
  ];
}

// "Przerób wszystko" after a question naming the materials it takes (the
// author, 15.12.2026: „"Przerób wszystko" musi mieć okienko potwierdzające
// po kliknięciu tego przycisku, że na pewno chce się wszystko przerobić”).
// Each stack is an order of its own, so with less room in the queue than
// stacks the rest stay as they are (orderMaterials).
async function processAll(button, taken, room) {
  const sure = await confirmAction({
    title: t('Przerobić wszystko?'),
    text: [
      t('Stół rozbiórki przerobi wszystkie te materiały: {list}.', { list: taken.map((material) => `${material.name} ×${formatNumber(material.count)}`).join(', ') }),
      taken.length > room && t('Każdy materiał to osobne zlecenie stołu, a wolne miejsca w kolejce: {room}. Pozostałe materiały poczekają.', { room: formatNumber(room) }),
    ]
      .filter(Boolean)
      .join(' '),
    confirmLabel: t('Przerób wszystko'),
  });
  if (!sure) return;
  await withButton(button, () => craft({ all: true }));
}

// "Usuń z kolejki" (the author: „nie wiem czy jest sens karania za takie
// pomyłki”): after a question, the order leaves the queue and all it took
// comes back; the one at work loses its work so far, and those after it
// come sooner.
async function cancelOrder(crafting, order) {
  const { confirm } = crafting.texts;
  const index = crafting.queue.indexOf(order);
  const sure = await confirmAction({
    title: confirm.title,
    text: [
      // Items from the Przechowalnia go back there (storage.js).
      filled(order.stored ? confirm.backStored : confirm.back, { what: orderLabel(order) }),
      index === 0 && confirm.running,
      index < crafting.queue.length - 1 && confirm.later,
      ...goingBack([order], confirm),
    ]
      .filter(Boolean)
      .join(' '),
    confirmLabel: confirm.yes,
    cancelLabel: confirm.no,
  });
  if (!sure) return;
  await call('POST', '/api/craft/cancel', { id: order.id });
  toast(filled(order.stored ? crafting.texts.doneStored : crafting.texts.done, { what: orderLabel(order) }));
}

// "Usuń wszystkie": every order that can leave, at once, after a question.
async function cancelAll(crafting) {
  const { confirm } = crafting.texts;
  const leaving = crafting.queue.filter((order) => order.cancellable);
  const sure = await confirmAction({
    title: confirm.titleAll,
    text: [
      filled(leaving.some((order) => order.stored) ? confirm.backAllStored : confirm.backAll, { count: formatNumber(leaving.length) }),
      crafting.queue[0].cancellable && confirm.runningAll,
      leaving.length < crafting.queue.length && confirm.kept,
      ...goingBack(leaving, confirm),
    ]
      .filter(Boolean)
      .join(' '),
    confirmLabel: confirm.yes,
    cancelLabel: confirm.no,
  });
  if (!sure) return;
  const { cancelled, stored } = await call('POST', '/api/craft/cancel', { all: true });
  toast(filled(stored > 0 ? crafting.texts.doneAllStored : crafting.texts.doneAll, { count: formatNumber(cancelled) }));
}

// An order waiting dragged by its ≡ to a new place, or moved by the arrows
// on it (the author's 905 C, after a player's note: „Do zrobienia w stole
// do rozbiórki jakiś shuffle w kolejce”; reorder.js): it goes right before
// the order now after it, or last. The server counts the "Gotowe o" anew
// (moveOrder in crafting.js), and the page draws the queue again from its
// answer, the arrows' focus still on the order moved.
async function moveQueued(row, next, { keyboard }) {
  const id = row.dataset.order;
  try {
    await call('POST', '/api/craft/move', { id, before: next?.dataset.order ?? null });
  } catch (error) {
    toast(error.message);
    throw error;
  }
  if (keyboard) document.querySelector(`.craft-row[data-order="${CSS.escape(id)}"] .craft-handle`)?.focus();
}

// The orders, the first one at work with its countdown; `ticks` gets its
// update. Each that can leave the queue has "Usuń z kolejki", and two or
// more such have "Usuń wszystkie" under them. While two or more wait, each
// of them has its ≡ to move it (moveQueued), with a line on how under them;
// the order at work stays first.
function queueCard(crafting, ticks) {
  const [first, ...waiting] = crafting.queue;
  const { texts } = crafting;
  const moving = waiting.length > 1;
  const countdown = h('strong', { class: 'craft-countdown' });
  const progress = h('div', { class: 'bar-fill bar-fill--gold' });
  ticks.push((now) => {
    countdown.textContent = formatCountdown(first.endsAt - now);
    const done = (now - first.startsAt) / (first.endsAt - first.startsAt);
    growBar(progress, done);
  });
  const cancel = (order) =>
    order.cancellable
      ? h('button', {
          type: 'button',
          class: 'craft-cancel',
          text: texts.cancel,
          'aria-label': `${texts.cancel}: ${orderLabel(order)}`,
          onClick: (event) => withButton(event.currentTarget, () => cancelOrder(crafting, order)),
        })
      : h('span', { class: 'item-meta', text: texts.old });
  const handle = (order) =>
    h('button', {
      type: 'button',
      class: 'craft-handle',
      text: '≡',
      'aria-label': filled(texts.move, { what: orderLabel(order) }),
      'aria-keyshortcuts': 'ArrowUp ArrowDown',
    });
  const row = (order, extra, moves = false) =>
    h(
      'li',
      { class: moves ? 'craft-row craft-row--moves' : 'craft-row', 'data-order': order.id },
      moves && handle(order),
      h('span', { class: 'craft-art' }, order.materialId ? materialIcon(order) : icon('hammer', { size: 24 })),
      h(
        'span',
        { class: 'craft-text' },
        h('span', { class: 'item-name', vars: { '--rarity': order.color }, text: orderLabel(order) }),
        h('span', {
          class: 'item-meta',
          text: `${order.kind === 'material' ? t('przeróbka') : t('rozbiórka')} · ${t('daje: {what}', { what: `${order.part} ×${formatNumber(order.parts)}` })}`,
        }),
        // Its time and its button in one line, the button below on a narrow screen.
        h('span', { class: 'craft-foot' }, extra, cancel(order)),
      ),
    );
  const leaving = crafting.queue.filter((order) => order.cancellable).length;
  const list = h(
    'ol',
    { class: 'craft-list' },
    row(first, h('span', { class: 'craft-progress' }, h('div', { class: 'bar' }, progress), countdown)),
    waiting.map((order) => row(order, h('span', { class: 'item-meta', text: t('Gotowe o {time}', { time: timeFormat.format(new Date(order.endsAt)) }) }), moving)),
  );
  if (moving) reorderable(list, { row: '.craft-row--moves', handle: '.craft-handle', onDrop: moveQueued });
  return h(
    'section',
    { class: 'craft-card', 'aria-label': t('Kolejka ({count} z {limit})', { count: crafting.queue.length, limit: crafting.limit }) },
    list,
    moving && h('p', { class: 'craft-note', text: texts.moveHint }),
    leaving > 1 &&
      h('button', {
        type: 'button',
        class: 'button button--world',
        text: texts.cancelAll,
        onClick: (event) => withButton(event.currentTarget, () => cancelAll(crafting)),
      }),
    testSkip(),
  );
}

// Test mode only: every order ends at once.
function testSkip() {
  if (!state.user.testMode || !testModeOn()) return null;
  return h(
    'div',
    { class: 'test-tools' },
    h('p', { class: 'test-tools-text', text: t('Tryb testowy: kolejka skończy się od razu.') }),
    h('button', {
      type: 'button',
      class: 'button button--test',
      text: t('Pomiń czas'),
      onClick: (event) => withButton(event.currentTarget, () => call('POST', '/api/test/skip-craft')),
    }),
  );
}

// The Części: a tile for each kind, those the character has none of dimmed; a
// tap opens its card, as in the bag.
const partsPocket = (crafting) => [
  h(
    'ul',
    { class: 'bag-grid' },
    crafting.parts.map((part) => {
      const tile = goodTile({ kind: 'part', key: part.id, name: part.name, count: part.count, color: part.color }, () => partSheet(part));
      if (part.count === 0) tile.children[0].classList.add('craft-tile--none');
      return tile;
    }),
  ),
  h('p', { class: 'bag-note', text: t('Z części zrobisz przedmioty w Rzemiośle, w Systemowym Warsztacie.') }),
];

// What the table works on now, under the pockets but in the queue, which has it
// first: the order, what it gives, when it is ready and its countdown; a tap
// opens the queue.
function nowRow([first], ticks, onClick) {
  const countdown = h('strong', { class: 'craft-countdown' });
  const progress = h('div', { class: 'bar-fill bar-fill--gold' });
  ticks.push((now) => {
    countdown.textContent = formatCountdown(first.endsAt - now);
    growBar(progress, (now - first.startsAt) / (first.endsAt - first.startsAt));
  });
  return h(
    'button',
    { type: 'button', class: 'craft-row craft-now', 'aria-label': t('Na stole: {what}', { what: orderLabel(first) }), onClick },
    h('span', { class: 'craft-art' }, first.materialId ? materialIcon(first) : icon('hammer', { size: 24 })),
    h(
      'span',
      { class: 'craft-text' },
      h('span', { class: 'craft-now-head' }, h('span', { class: 'item-name', vars: { '--rarity': first.color }, text: orderLabel(first) }), countdown),
      h('span', { class: 'item-meta', text: `${t('daje: {what}', { what: `${first.part} ×${formatNumber(first.parts)}` })} · ${t('Gotowe o {time}', { time: timeFormat.format(new Date(first.endsAt)) })}` }),
      h('span', { class: 'bar' }, progress),
    ),
  );
}

// The exchange's picture: one resource over another.
const exchangeArt = () => h('span', { class: 'craft-exchange-art' }, resourceArt('wood', 22), resourceArt('stone', 22));
const queueArt = () => h('img', { src: '/art/icons/build-queue.png', alt: '', width: 32, height: 32, class: 'sprite', draggable: 'false' });
const packArt = () => h('img', { src: '/art/icons/space-backpack.png', alt: '', width: 32, height: 32, class: 'sprite', draggable: 'false' });

// The table's section of its building screen: its pockets, what it works on now
// and what is in the pocket chosen. `exchange`: the rate and the view of the
// Wymiana zasobów (screens/camp.js), where the table has it.
export function craftTableSection(ticks, { exchange = null } = {}) {
  const crafting = state.character.crafting;
  const built = crafting.pace > 0;
  const full = crafting.queue.length >= crafting.limit;
  const items = state.character.bag.filter((item) => item.salvage).length;
  const pieces = crafting.materials.reduce((sum, material) => sum + material.count, 0);
  const parts = crafting.parts.reduce((sum, part) => sum + part.count, 0);
  const table = { crafting, built, full };
  // The countdowns of what is drawn now.
  const tableTicks = [];
  ticks.push((now) => {
    for (const update of tableTicks) update(now);
  });
  const queue = () =>
    crafting.queue.length > 0 ? queueCard(crafting, tableTicks) : h('p', { class: 'system-hint', text: t('Kolejka jest pusta. Przerób materiały albo rozbierz przedmioty, a zlecenia staną tutaj.') });
  const pockets = [
    { id: 'materials', name: t('Materiały'), art: POCKET_ART.material, count: formatPocket(pieces), words: formatNumber(pieces), show: (draw) => materialsPocket(table, draw) },
    { id: 'items', name: t('Przedmioty'), art: packArt, count: formatPocket(items), words: formatNumber(items), show: (draw) => itemsPocket(table, draw) },
    { id: 'queue', name: t('Kolejka'), art: queueArt, count: `${formatNumber(crafting.queue.length)}/${formatNumber(crafting.limit)}`, words: `${formatNumber(crafting.queue.length)}/${formatNumber(crafting.limit)}`, show: () => ({ body: queue() }) },
    { id: 'parts', name: t('Części'), art: POCKET_ART.part, count: formatPocket(parts), words: formatNumber(parts), show: () => ({ body: partsPocket(crafting) }) },
    exchange && { id: 'exchange', name: t('Wymiana'), art: exchangeArt, count: t('{count} za 1', { count: formatNumber(exchange.rate) }), words: t('{count} za 1', { count: formatNumber(exchange.rate) }), show: () => ({ body: exchange.view() }) },
  ].filter(Boolean);
  const section = h('section', { class: 'card ornate craft-table', 'aria-label': t('Stół rozbiórki') });
  const whole = h('div', { class: 'craft-whole' }, section);
  function draw({ marked = false } = {}) {
    const chosen = pockets.find(({ id }) => id === tablePocket) ?? pockets[0];
    if (marking !== chosen.id) marking = null;
    tableTicks.length = 0;
    const { body, bar = null } = chosen.show(draw);
    fill(
      section,
      pocketRow({
        pockets,
        chosen: chosen.id,
        label: t('Stół rozbiórki'),
        look: 'craft-pockets',
        named: true,
        onPick: (id) => {
          tablePocket = id;
          marking = null;
          draw();
        },
      }),
      crafting.queue.length > 0 &&
        chosen.id !== 'queue' &&
        !marking &&
        nowRow(crafting.queue, tableTicks, () => {
          tablePocket = 'queue';
          draw();
        }),
      h('div', { class: 'craft-body' }, body),
    );
    fill(whole, bar ? markRoom(section, bar) : section);
    for (const update of tableTicks) update(serverNow());
    if (marked) showMarked(section.querySelector('.craft-body'), { whole: section, bar: 280 });
  }
  draw();
  return [
    built &&
      crafting.materials.length === 0 &&
      crafting.queue.length === 0 &&
      items === 0 &&
      systemPanel(t('Stół czeka na materiały i przedmioty z plecaka. Zdobędziesz je na wyprawach.')),
    whole,
  ];
}
