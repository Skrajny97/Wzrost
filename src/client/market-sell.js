// Putting something up on the Targowisko: one sheet for every good, opened from
// "Sprzedaję" (market-screens.js), from the bag's cards ("Wystaw na
// Targowisku", bagListing; a player's proposal passed on by the author,
// 27.11.2026) and for goods back without a buyer (`again`).
//
// It says first what the thing is worth: what it, or an item like it, went for
// lately, the cheapest that stands now and what the scrapper pays (the author,
// 22.12.2026, 3173 and 3175). Then how it is sold, in plain words: a stack by
// the piece, all of it to one buyer, or by an auction; the price, filled in
// with the usual one; and what the seller gets for it. Until when, and a
// cheaper price for all of it at once, wait a tap away. The way chosen last
// stays on the device.

import { itemSprite } from './art.js';
import { fill, h, icon } from './dom.js';
import { countOf, dateTimeFormat, formatDecimal, formatNumber } from './format.js';
import { t } from './i18n.js';
import { itemIcon } from './icons.js';
import { itemDetails, itemTitleParts } from './screens/character.js';
import { cardWord, filled, goodsColor, goodsMeta, goodsSheet, hoursPicker, isCardKind, stackArt } from './screens/market.js';
import { call, serverNow, state } from './state.js';
import { openThing } from './thing-card.js';
import { afterSheet, closeSheet, openSheet, toast, withButton } from './ui.js';

const WAY_KEY = 'insight-market-way';
const savedWay = () => {
  try {
    return localStorage.getItem(WAY_KEY);
  } catch {
    return null;
  }
};
const saveWay = (way) => {
  try {
    localStorage.setItem(WAY_KEY, way);
  } catch {
    // The choice then lasts for this sheet only.
  }
};

// Gold as the Targowisko writes it, a piece's to a tenth.
export const tenth = (gold) => formatDecimal(Math.round(gold * 10) / 10);

// Words with one of their values set apart, bold: `text` a translated line with
// GOLD where it stands.
export const GOLD = '\u0001';
export function withGold(text, value) {
  const [before, after = ''] = text.split(GOLD);
  return [before, h('strong', { text: value }), after];
}

// When an offer ends, by the clock: "dziś o 19:30", "jutro o 02:20".
export function untilText(at) {
  const [now, end] = [new Date(serverNow()), new Date(at)];
  const day = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((day(end) - day(now)) / 86400000);
  const time = `${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}`;
  return days === 0 ? t('dziś o {time}', { time }) : days === 1 ? t('jutro o {time}', { time }) : dateTimeFormat.format(end);
}

// A good's or an item's head on a sheet: its picture, which `look` opens where
// it is given, its name and what it is.
export function goodsHead(goods, meta, look = null) {
  const item = goods.kind === 'item' ? goods.item : null;
  const color = item ? item.color : goodsColor(goods);
  const tint = color ? { '--rarity': color } : {};
  const art = item ? (itemSprite(item) ?? icon(itemIcon(item), { size: 32 })) : stackArt(goods, 32);
  return h(
    'div',
    { class: 'item-head' },
    look
      ? h('button', { type: 'button', class: 'item-art item-art--open', vars: tint, 'aria-label': t('{name}: szczegóły', { name: item?.name ?? goods.name }), onClick: look }, art)
      : h('span', { class: 'item-art', vars: tint }, art),
    h('div', {}, h('h2', { class: 'item-title', vars: tint }, item ? itemTitleParts(item) : goods.name), h('p', { class: 'item-meta', text: meta })),
  );
}

// A sheet about goods, the one they go up from or an offer's, whose picture at
// the top opens the game's own card of them (the author, 31.12.2026: „Przy
// wystawianiu przedmiotu jak klikam tutaj jego ikonę powinna się pojawiać karta
// tego przedmiotu”). The card, closed or left by "Wróć", gives the sheet back as
// it was, with all that was typed. `item`: the card of an item.
export function goodsWindow({ goods, meta, item = itemDetails }, ...children) {
  let looking = false;
  const stand = () => {
    looking = false;
    openSheet(head, ...children);
  };
  const look = () => {
    const under = h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--system', 'data-market': 'back', text: t('Wróć'), onClick: stand }));
    if (goods.kind === 'item') openSheet(item(goods.item), under);
    else if (isCardKind(goods.kind)) goodsSheet(goods, under);
    else openThing(goods, stackArt(goods, 28), under);
    looking = true;
    afterSheet(() => looking && stand());
  };
  const head = goodsHead(goods, meta, look);
  stand();
}
export const itemMeta = (item) => [item.rarityName, item.slotName, t('poz. {level}', { level: item.level }), item.tier?.replace(' ', '\u00a0')].filter(Boolean).join(' · ');

// Three prices side by side: a name and the gold, or a dash.
export const prices = (list) =>
  h(
    'div',
    { class: `mk-worth mk-worth--${list.length}` },
    list.map(([name, gold]) => h('div', {}, h('span', { text: name }), h('strong', { text: gold === null || gold === undefined ? '—' : t('{gold} zł', { gold: tenth(gold) }) }))),
  );

// A count between "−" and "+", typed too: { element, set(count) }.
export function counter(id, label, start, most, onChange) {
  const input = h('input', { type: 'number', id, class: 'trade-number', min: '1', max: String(most), step: '1', inputmode: 'numeric', 'aria-label': label, onInput: () => tell() });
  input.value = String(start);
  const typed = () => (/^\d+$/.test(input.value.trim()) ? Number(input.value) : 0);
  const step = (sign, name) => h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': name, text: sign < 0 ? '−' : '+', onClick: () => set(typed() + sign) });
  const less = step(-1, t('Mniej'));
  const more = step(1, t('Więcej'));
  function tell() {
    const count = typed();
    less.disabled = count <= 1;
    more.disabled = count >= most;
    onChange(count);
  }
  function set(count) {
    input.value = String(Math.min(most, Math.max(1, count)));
    tell();
  }
  return { element: h('div', { class: 'market-pieces-row' }, less, input, more), set, read: typed, tell };
}

// The ways a good goes up: their names and, in plain words, who buys.
const ways = (stack) =>
  [
    stack && { id: 'pieces', name: t('Na sztuki'), said: t('Każdy kupi tyle, ile chce. Reszta czeka na następnych.') },
    stack ? { id: 'fixed', name: t('W całości'), said: t('Jedna osoba kupuje wszystko od razu.') } : { id: 'fixed', name: t('Stała cena'), said: t('Kto pierwszy zapłaci, ten kupuje.') },
    { id: 'auction', name: t('Licytacja'), said: t('Kupuje ten, kto da najwięcej do końca czasu.') },
  ].filter(Boolean);

// The price to start with: the usual one where enough of such things went to
// tell, else the cheapest that stands now, else none. A stack's is a piece's.
const SURE = 3;
const suggested = (worth, stack) => {
  const usual = worth.usual && (stack || worth.usual.count >= SURE) ? worth.usual.gold : null;
  return usual ?? worth.cheapest ?? null;
};

// The sheet. `goods`: { kind: 'item', item, scrap } or a stack { kind, key, name,
// count, scrap, … }; `numbers` the Targowisko's (listingNumbers on the server);
// `pieces` how many to start with; `again` the prices goods back from an offer had
// (relistView), which then go up whole; `send(button, body)` puts it up.
export async function sellSheet(goods, numbers, { send, pieces = goods.count, again = null }) {
  const stack = goods.kind !== 'item' && goods.count > 1;
  const single = goods.kind === 'item';
  let worth = { usual: null, cheapest: null, days: null };
  try {
    worth = (await call('GET', `/api/market/screen?${new URLSearchParams({ at: 'worth', ...(single ? { itemId: goods.item.id ?? goods.itemId } : { kind: goods.kind, key: goods.key }) })}`)).screen;
  } catch {
    // The sheet stands without them; the player types the price.
  }
  const innkeeper = goods.kind === 'pantry';
  const known = [
    [single ? t('Podobne zwykle') : t('Zwykle za szt.'), worth.usual?.gold ?? null],
    [t('Najtaniej teraz'), worth.cheapest],
    [innkeeper ? t('U karczmarza') : t('U złomiarza'), goods.scrap ?? null],
  ];
  const sold = !worth.days
    ? null
    : !worth.usual
      ? single
        ? t('W ostatnich {days} dniach nikt nie sprzedał podobnego przedmiotu.', { days: worth.days })
        : t('W ostatnich {days} dniach nikt tego nie sprzedał.', { days: worth.days })
      : single
        ? t('W {days} dni sprzedano {items} ({rarity}, poz. {from}–{to}).', { days: worth.days, items: countOf(worth.usual.count, 'podobny przedmiot', 'podobne przedmioty', 'podobnych przedmiotów'), rarity: goods.item.rarityName, from: worth.usual.from, to: worth.usual.to })
        : t('W {days} dni sprzedano {count} szt.', { days: worth.days, count: formatNumber(worth.usual.count) });

  // How many go up: goods back from an offer all of them, as they were.
  let count = single ? 1 : again ? goods.count : Math.min(goods.count, Math.max(1, pieces));
  const amount = stack && !again ? counter('market-count', t('Ile sztuk'), count, goods.count, (next) => ((count = next), show())) : null;
  const list = ways(stack);
  const againWay = again && (again.piecePrice ? 'pieces' : again.buyNow !== null && again.startPrice >= again.buyNow ? 'fixed' : 'auction');
  const wanted = againWay ?? savedWay() ?? list[0].id;
  let way = list.some((one) => one.id === wanted) ? wanted : list[0].id;
  const buttons = list.map((one) =>
    h('button', {
      type: 'button',
      class: 'segmented-option',
      'data-way': one.id,
      text: one.name,
      onClick: () => {
        way = one.id;
        if (!again) saveWay(way);
        show();
      },
    }),
  );
  const said = h('p', { class: 'mk-said' });

  // A price typed stays; until then it follows the way and the count.
  const field = (id, label, value) => {
    const input = h('input', { type: 'number', id, class: 'trade-number', min: '1', max: String(numbers.maxPrice), step: '1', inputmode: 'numeric', onInput: () => tell() });
    input.value = value === null || value === undefined ? '' : String(value);
    const name = h('label', { class: 'trade-field-label', for: id, text: label });
    const note = h('span', { class: 'mk-note' });
    return { element: h('div', { class: 'trade-field' }, h('span', { class: 'mk-field-name' }, name, note), input), input, name, note };
  };
  const price = field('market-price', t('Cena (zł)'), null);
  let touched = false;
  price.input.addEventListener('input', () => (touched = true));
  const instant = field('market-buy-now', t('„Kup teraz” (zł, może zostać puste)'), againWay === 'auction' ? again.buyNow : null);
  const whole = field('market-whole', t('Cena za wszystko (zł)'), again?.piecePrice && again.buyNow < again.piecePrice * goods.count ? again.buyNow : null);
  const gets = h('p', { class: 'mk-total', 'aria-live': 'polite' });
  const warn = h('p', { class: 'region-warning mk-warn', 'aria-live': 'polite' });
  const one = suggested(worth, !single);
  const filledIn = () => {
    if (again && way === againWay) return way === 'pieces' ? again.piecePrice : way === 'auction' ? again.startPrice : again.buyNow;
    if (one === null) return null;
    return Math.max(1, Math.round(single || way === 'pieces' ? one : one * Math.max(1, count)));
  };

  // Until when, by the clock; the hours a tap away.
  const until = h('span', { class: 'ex-line-value' });
  const picker = hoursPicker(numbers, again?.hours ?? null, (hours) => (until.textContent = t('{when} ({hours} h)', { when: untilText(serverNow() + hours * 3600000), hours })));
  const fold = (id, name, value, element) => {
    element.hidden = true;
    const line = h('button', { type: 'button', class: 'ex-line mk-line', 'data-sell-fold': id, 'aria-expanded': 'false', onClick: () => { element.hidden = !element.hidden; line.setAttribute('aria-expanded', String(!element.hidden)); } }, h('span', { class: 'ex-line-name', text: name }), value, icon('chevron', { size: 18 }));
    return line;
  };
  const untilLine = fold('until', t('Do kiedy'), until, picker.element);
  // Do skutku, a privilege of the brotherhoods' oak: until somebody buys it.
  const keep = numbers.keep ? h('input', { type: 'checkbox', class: 'avoid-rare-box', id: 'market-keep' }) : null;
  const keepLine = keep && h('label', { class: 'mk-keep', for: 'market-keep' }, keep, h('span', { text: t('Wystawiaj automatycznie do czasu sprzedania') }));
  const wholeValue = h('span', { class: 'ex-line-value' });
  const wholeLine = fold('whole', t('Taniej za całość'), wholeValue, whole.element);
  if (whole.input.value) whole.element.hidden = false;

  // All copies of a card put up while decks hold it: they lose it
  // (DECISIONS.md, "Karty Talii: Skrzynia Konta, Targowisko i Wymiana").
  const decks = isCardKind(goods.kind) && !again ? (goods.decks ?? []) : [];
  const decksWarn = decks.length > 0 && h('p', { class: 'sheet-text warn-text', text: decks.length > 1 ? filled(cardWord('putDecks'), { decks: decks.join(', ') }) : filled(cardWord('putDeck'), { deck: decks[0] }) });

  const button = h('button', { type: 'button', class: 'button button--system', 'data-sell': 'put-up', onClick: (event) => put(event.currentTarget) });
  const typed = (input) => (/^\d+$/.test(input.value.trim()) && Number(input.value) >= 1 ? Number(input.value) : null);

  function tell() {
    const gold = typed(price.input);
    const split = way === 'pieces' && count > 1;
    const all = split ? typed(whole.input) : null;
    const sum = gold === null ? null : split ? gold * count : gold;
    // The Targowisko's fee is counted once on all the offer takes.
    const net = (value) => value - Math.ceil(value * numbers.fee);
    fill(
      gets,
      sum === null
        ? ''
        : withGold(
            way === 'auction'
              ? t('Dostaniesz co najmniej {gold}, już po opłacie {fee}%.', { gold: GOLD, fee: formatDecimal(numbers.fee * 100) })
              : split
                ? t('Dostaniesz {gold}, gdy sprzeda się wszystko (po opłacie {fee}%).', { gold: GOLD, fee: formatDecimal(numbers.fee * 100) })
                : t('Dostaniesz {gold}, już po opłacie {fee}%.', { gold: GOLD, fee: formatDecimal(numbers.fee * 100) }),
            t('{gold} zł', { gold: formatNumber(Math.max(0, net(sum))) }),
          ),
    );
    // Beside the price, how it stands to the usual one.
    const usual = worth.usual && (single || way === 'pieces' ? worth.usual.gold : worth.usual.gold * count);
    const part = usual && gold !== null && way !== 'auction' ? gold / usual : null;
    price.note.textContent = part === null ? '' : part > 1.15 ? t('o {part}% drożej niż zwykle', { part: formatNumber(Math.round((part - 1) * 100)) }) : part < 0.85 ? t('o {part}% taniej niż zwykle', { part: formatNumber(Math.round((1 - part) * 100)) }) : t('tyle co zwykle');
    whole.note.textContent = all !== null ? t('W całości sztuka wychodzi po {gold} zł.', { gold: tenth(all / count) }) : '';
    wholeValue.textContent = all !== null ? t('{gold} zł', { gold: formatNumber(all) }) : t('opcjonalnie');
    warn.textContent = all !== null && sum !== null && sum < all ? t('Osobno wszystkie sztuki kosztują {gold} zł, czyli mniej niż całość. Za całość kupujący też zapłaci tylko tyle.', { gold: formatNumber(sum) }) : '';
    warn.hidden = !warn.textContent;
    if (decksWarn) decksWarn.hidden = count !== goods.count;
    button.textContent = stack ? t('Wystaw {count} szt.', { count: formatNumber(Math.max(0, count)) }) : t('Wystaw');
    button.disabled = !single && (count < 1 || count > goods.count);
  }
  function show() {
    // A single piece has no pieces to be sold by.
    const now = way === 'pieces' && count === 1 ? 'fixed' : way;
    for (const each of buttons) {
      each.setAttribute('aria-pressed', String(each.dataset.way === way));
    }
    said.textContent = list.find((each) => each.id === now)?.said ?? '';
    price.name.textContent = now === 'pieces' ? t('Cena za sztukę (zł)') : now === 'auction' ? t('Licytacja od (zł)') : stack ? t('Cena za wszystko (zł)') : t('Cena (zł)');
    if (!touched) {
      const value = filledIn();
      price.input.value = value === null ? '' : String(value);
    }
    instant.element.hidden = now !== 'auction';
    picker.name(now === 'auction' ? t('Czas licytacji') : t('Czas oferty'));
    wholeLine.hidden = now !== 'pieces';
    if (now !== 'pieces') whole.element.hidden = true;
    tell();
  }
  function put(target) {
    const { maxPrice } = numbers;
    const range = (input, name, optional = false) => {
      if (optional && input.value.trim() === '') return null;
      const gold = typed(input);
      if (gold === null || gold > maxPrice) throw new Error(t('{label}: wpisz od {least} do {most}.', { label: name, least: 1, most: formatNumber(maxPrice) }));
      return gold;
    };
    let body;
    try {
      if (!single && (count < 1 || count > goods.count)) throw new Error(t('{label}: wpisz od {least} do {most}.', { label: t('Ile sztuk'), least: 1, most: formatNumber(goods.count) }));
      const gold = range(price.input, price.name.textContent);
      const split = way === 'pieces' && count > 1;
      if (split && gold * count > maxPrice) throw new Error(t('Wszystkie sztuki razem mogą kosztować najwyżej {gold} zł. Obniż cenę za sztukę albo wystaw mniej.', { gold: formatNumber(maxPrice) }));
      body = {
        kind: goods.kind,
        ...(single ? { itemId: goods.item.id ?? goods.itemId } : { key: goods.key, count }),
        ...(split ? { piecePrice: gold, buyNow: range(whole.input, whole.name.textContent, true) } : way === 'auction' ? { startPrice: gold, buyNow: range(instant.input, instant.name.textContent, true) } : { startPrice: gold, buyNow: gold }),
        hours: picker.read(),
        ...(keep?.checked && { keep: true }),
      };
    } catch (error) {
      toast(error.message);
      return;
    }
    send(target, body);
  }

  goodsWindow(
    { goods, meta: single ? itemMeta(goods.item) : [goodsMeta(goods), again ? t('{count} szt.', { count: formatNumber(goods.count) }) : t('masz {count}', { count: formatNumber(goods.count) })].filter(Boolean).join(' · ') },
    prices(known),
    sold && h('p', { class: 'mk-sold', text: sold }),
    amount && h('div', { class: 'mk-count' }, h('span', { class: 'trade-field-label', text: t('Ile sztuk') }), amount.element),
    decksWarn,
    h('div', { class: `segmented${list.length === 3 ? ' segmented--three' : ''}`, role: 'group', 'aria-label': t('Jak sprzedajesz') }, buttons),
    said,
    price.element,
    instant.element,
    gets,
    warn,
    h('div', { class: 'mk-under' }, untilLine, picker.element, stack && wholeLine, stack && whole.element),
    keepLine,
    h('div', { class: 'mk-buttons' }, button),
  );
  amount?.tell();
  show();
}

// "Wystaw na Targowisku" on a card of the bag (a player's proposal passed on by
// the author, 27.11.2026: „brak możliwości wystawienia przedmiotu bezpośrednio
// z menu plecaka”): the same sheet over the bag, with the goods of the card.
// `goods` as sellSheet's; `pieces()` the count chosen on the card. With every
// offer the character may have open, the button is disabled and says why.
export function bagListing(goods, pieces = () => goods.count) {
  const numbers = state.character?.market;
  if (!numbers) return null;
  const full = numbers.open >= numbers.limit;
  const send = (button, body) =>
    withButton(button, async () => {
      await call('POST', '/api/market/list', { ...body, at: { at: 'home' } });
      closeSheet();
      toast(t('Wystawione na Targowisku.'));
    });
  return [
    full && h('p', { class: 'muted', text: t('Masz już {count} ofert na Targowisku. Wystawisz więcej, gdy któraś się skończy.', { count: formatNumber(numbers.limit) }) }),
    h('button', {
      type: 'button',
      class: 'button button--world',
      disabled: full,
      text: t('Wystaw na Targowisku'),
      onClick: (event) => withButton(event.currentTarget, () => sellSheet(goods, numbers, { send, pieces: pieces() })),
    }),
  ];
}
