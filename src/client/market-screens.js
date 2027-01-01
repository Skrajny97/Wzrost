// The Targowisko in the Osada, from square to square (the author, 22.12.2026:
// „przerobić targowisko by wyglądało i działało bardziej intuicyjnie”; the
// mock-ups 3173–3175; DECISIONS.md, "Targowisko od nowa"): one question on each
// screen, each at an address of its own, so the phone's "back" leads one step
// up:
//
// - #/osada/market: "Co chcesz zrobić?", four squares, and what waits;
// - …/buy: "Czego szukasz?": what is better than the character's own, the
//   places of the gear, and the kinds of goods;
// - …/better and …/items/<slot>: the offers of items in a list (3174 B), the
//   best first, with what it changes (its Moc in the tryb uproszczony, the
//   numbers of its place without it), the price and the time left; …/items
//   alone those of every place;
// - …/auctions: all that is sold by an auction, items and goods in one list;
// - …/goods/<kind>: a tile a good, with the lowest price of a piece;
// - …/find: anything by its name;
// - …/sell: the bag, each thing with what it usually sells for;
// - …/mine: what waits, the character's own offers, its bids, its history;
// - …/merchants: Gościwit and the wandering trader.
//
// Each screen is asked of the server by itself (market-pages.js) and kept, so
// "Powrót" shows it at once while the server says what changed. Those that count
// what is better are asked the way "Bez ulepszeń i kamieni" has it
// (compare-bare.js), and anew once the box on an offer's sheet is changed, so
// that a list and its sheets say the same. The Osada's screen
// (screens/settlement.js) mounts all of it once and keeps it through its own
// redraws.

import { goldArt, herbSprite, itemSprite, materialSprite, mineralSprite, pantrySprite, potionSprite, scrollArt } from './art.js';
import { ALL, categoriesOf, inCategory, shownCategory } from './categories.js';
import { sureToBind } from './binding.js';
import { alwaysFollowBare, compareBare } from './compare-bare.js';
import { costOf, mostOf } from './market-plan.js';
import { counter, GOLD, goodsHead, goodsWindow, itemMeta, prices, sellSheet, tenth, untilText, withGold } from './market-sell.js';
import { fill, h, icon } from './dom.js';
import { square } from './explore-compact.js';
import { countOf, dateTimeFormat, formatDecimal, formatNumber, tradePace } from './format.js';
import { t } from './i18n.js';
import { tradeAcorn } from './oak.js';
import { itemIcon } from './icons.js';
import { detailsFold, powerBox, signedPower, simpleMode } from './power.js';
import { cardWord, goodsColor, goodsFacts, goodsMeta, goodsSheet, itemEntry, left, numberField, setCards, stackArt } from './screens/market.js';
import { anyImproved, bagSortRow, bareOf, byTiers, itemTitle, rackedText, slotGem, sortBag, sortsByTier, upgradeBadge } from './screens/character.js';
import { buyPanel } from './shop-tiles.js';
import { squareDoors } from './square-doors.js';
import { call, serverNow, state } from './state.js';
import { closeSheet, openSheet, systemPanel, toast, withButton } from './ui.js';

export const MARKET = '#/osada/market';

// How many offers of items a list starts with: a phone's screen of them; "Pokaż
// kolejne" adds a page of the server's.
const ROWS = 10;

// The kinds of goods as tiles, in their order, each with a picture for it.
const KINDS = [
  ['herb', 'Zioła'],
  ['potion', 'Mikstury'],
  ['material', 'Materiały'],
  ['mineral', 'Minerały'],
  ['part', 'Części'],
  ['scroll', 'Zwoje'],
  ['pantry', 'Spiżarnia'],
  ['card', 'Karty'],
];
const kindName = (kind) => (kind === 'card' ? cardWord('marketTab') || t('Karty') : t(KINDS.find(([id]) => id === kind)?.[1] ?? 'Towary'));

const slotsOf = () => state.content.slots.filter((slot) => !slot.locked);

// Whether the Targowisko has a page at `tab` and `sub` of its address.
export function marketPage(tab, sub) {
  if (tab === 'items') return !sub || slotsOf().some((slot) => slot.id === sub);
  if (tab === 'goods') return KINDS.some(([kind]) => kind === sub);
  return ['buy', 'better', 'auctions', 'find', 'sell', 'mine', 'merchants'].includes(tab) && !sub;
}
// The pages that count what is better than what is worn, or by how much: the
// start (no tab) and those of "Kupuję" with items on them.
const COUNTING = [null, 'buy', 'better', 'items', 'auctions', 'find'];
// Where "Powrót" of a page leads.
const parentOf = ({ tab }) => (['items', 'better', 'auctions', 'goods', 'find'].includes(tab) ? `${MARKET}/buy` : MARKET);

// --- What the player chose, kept on the device ------------------------------

// The offers' orders: the best for the one shopping first; by the price; the
// soonest to end or the newest first (players' remarks, 11 and 17.11.2026); by
// the item's level (22.12.2026) or its Tier (25.12.2026).
const SORTS = [
  ['best', 'Najlepsze'],
  ['cheap', 'Najtańsze'],
  ['dear', 'Najdroższe'],
  ['ends', 'Kończące się'],
  ['new', 'Najnowsze'],
  ['high', 'Od najwyższego poziomu'],
  ['tier', 'Od najwyższej Rangi'],
  ['low', 'Od najniższego poziomu'],
];
// Those that order goods too, over a list that mixes them with items.
const MIXED_SORTS = ['ends', 'cheap', 'dear', 'new'];
const SORT_KEY = 'insight-market-sort';
// The levels of the items looked for: "mine" for "Na mój poziom", "40-80" for
// from and to (either may be missing), or nothing.
const LEVEL_KEY = 'insight-market-level';
function kept(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function keep(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The choice then lasts for this visit only.
  }
}
const savedSort = () => (SORTS.some(([id]) => id === kept(SORT_KEY)) ? kept(SORT_KEY) : 'best');
function savedLevel() {
  const saved = kept(LEVEL_KEY);
  const [, from, to] = /^(\d*)-(\d*)$/.exec(saved ?? '') ?? [];
  return { level: saved === 'mine' ? 'mine' : null, from: Number(from) || null, to: Number(to) || null };
}
const saveLevel = ({ level, from, to }) => keep(LEVEL_KEY, level ?? (from || to ? `${from ?? ''}-${to ?? ''}` : ''));

// --- Small parts ------------------------------------------------------------

const REASONS = { won: 'wygrana licytacja', bought: 'kupione', returned: 'nikt nie kupił', sold: 'sprzedane' };
const BACK = { rest: 'reszta wróciła do Ciebie', withdrawn: 'wycofane' };
const EVENTS = { sold: 'sprzedane', bought: 'kupione', won: 'wygrana licytacja', lost: 'przegrana licytacja', expired: 'wróciło bez kupca', withdrawn: 'wycofane' };

const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const gold = (value) => t('{gold} zł', { gold: formatNumber(value) });
// A price where there is little room: "2,3 mln", "189 tys.", else in full.
const shortGold = (value) => (value >= 1e6 ? t('{gold} mln', { gold: formatDecimal(Math.floor(value / 1e5) / 10) }) : value >= 1e5 ? t('{gold} tys.', { gold: formatNumber(Math.floor(value / 1e3)) }) : formatNumber(value));
const coin = (text, className = '') => h('span', { class: `mk-gold ${className}`.trim() }, goldArt(12), text);

const colorOf = (goods) => (goods.kind === 'item' ? goods.item.color : goodsColor(goods));
const nameOf = (goods) => (goods.kind === 'item' ? itemTitle(goods.item) : goods.name);
const artOf = (goods, size = 32) => (goods.kind === 'gold' ? goldArt(24) : goods.kind === 'item' ? (itemSprite(goods.item) ?? icon(itemIcon(goods.item), { size })) : stackArt(goods, size));
const tint = (color) => (color ? { '--rarity': color } : {});
const slotArt = (goods, ...more) => h('span', { class: 'slot', vars: tint(colorOf(goods)) }, artOf(goods), more);

const chip = (text, pressed, onClick, id = null) => h('button', { type: 'button', class: 'market-filter', 'data-chip': id, 'aria-pressed': String(pressed), text, onClick });
const label = (text, more = null) => h('p', { class: 'mk-label' }, h('span', { text }), more);
const card = (...parts) => h('section', { class: 'card ex-card mk-card' }, h('div', { class: 'ex-body' }, parts));

// One line of a list: the picture, two lines of words, and what stands at the
// end of it; `under` both, a line of its own. With `onClick` all of it is a button.
const row = ({ goods, name = nameOf(goods), words, under = null, bar = null, end = null, onClick = null, id = null, free = false }) =>
  h(
    onClick ? 'button' : 'div',
    { ...(onClick && { type: 'button', onClick }), class: `mk-row${free ? ' mk-row--free' : ''}${under ? ' mk-row--under' : ''}`, 'data-row': id },
    slotArt(goods),
    h('span', { class: 'mk-row-words' }, h('strong', { vars: tint(colorOf(goods)), text: name }), h('span', {}, words), bar !== null && h('span', { class: 'mk-bar', 'aria-hidden': 'true' }, h('span', { vars: { '--part': `${Math.round(bar * 100)}%` } }))),
    end && h('span', { class: 'mk-row-end' }, end),
    under,
  );
const rows = (list) => h('ul', { class: 'mk-rows' }, list.filter(Boolean).map((one) => h('li', {}, one)));

// Moc belongs to the tryb uproszczony alone (the author, 22.12.2026: „Targowisko
// pokazuje teraz moc nawet pomimo wyłączenia trybu uproszczonego - nie powinno
// tak być”). Without it a line says what an item changes against what is worn
// (`worn`, null for nothing), in at most two numbers, { label, change }: the
// one of its place, the damage of a weapon and the armour of armour, with the
// greatest of the others that goes the other way, if one does; of jewellery
// the greatest gain and the greatest loss.
const ARMOURED = ['head', 'chest', 'hands', 'feet'];
const mainLine = (item) => (item.slot === 'weapon' ? 'damage' : ARMOURED.includes(item.slot) || item.family === 'shield' ? 'armor' : null);
function differences(item, worn) {
  const names = new Map([...(worn?.lines ?? []), ...(item.lines ?? [])].map((one) => [one.id, one.label]));
  const value = (of, id) => of?.lines?.find((one) => one.id === id)?.value ?? 0;
  const changes = [...names].map(([id, name]) => ({ id, label: name, change: Math.round((value(item, id) - value(worn, id)) * 10) / 10 })).filter((one) => one.change !== 0);
  const main = changes.find((one) => one.id === mainLine(item));
  const rest = changes.filter((one) => one !== main).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  const first = main ?? rest[0];
  if (!first) return [];
  const others = rest.filter((one) => one !== first);
  const second = others.find((one) => one.change > 0 !== first.change > 0) ?? others[0];
  return [first, second].filter(Boolean);
}
// The same numbers of an item as it is: "Pancerz +45".
function mainNumbers(item) {
  const lines = item.lines ?? [];
  const main = lines.find((one) => one.id === mainLine(item));
  return (main ? [main] : [...lines].sort((a, b) => b.value - a.value).slice(0, 2)).map((one) => `${one.label} ${one.text}`).join(' · ');
}

// The whole of an item on a sheet: its numbers, the comparisons and who can
// wear it.
const itemFacts = (item, how = {}) => itemEntry({ ...item, price: undefined }, 'market', new Set(), { notes: false, fold: false, ...how });

export function mountMarket(container, { at: startAt, open, swap, back, place, resident, host, onWaiting }) {
  let at = startAt;
  // The page it was opened from.
  let from = null;
  let gone = false;
  let failure = null;
  let asks = 0;
  let searching = false;
  let timer = null;
  let clocks = [];
  let shownAt = serverNow();
  let simple = simpleMode();
  // The screens the server gave, by their address.
  const pages = new Map();
  // The search over the items and over the goods, for this visit; its order and
  // the levels stay on the device.
  const look = { all: false, every: true, who: 'me', classId: null, way: null, tier: null, rarity: null, sort: savedSort(), ...savedLevel(), limit: null };
  const shelf = { sort: 'name', rarity: null, limit: null };
  // The auctions' own: the soonest to end first.
  const lots = { kind: null, classId: null, tier: null, rarity: null, level: null, from: null, to: null, sort: 'ends', limit: null };
  // What a search changes on the screen on show, and whether its items are all
  // there are or only those for the character: those of every place are all,
  // until one asks for less.
  const searched = () => (at.tab === 'goods' ? shelf : at.tab === 'auctions' ? lots : look);
  const wide = () => at.tab === 'items' && (at.sub ? look.all : look.every);
  let bagCategory = ALL;
  let bagShown = null;
  let wanted = '';

  const address = () => `${at.tab ?? ''}/${at.sub ?? ''}`;
  const page = () => pages.get(address()) ?? null;
  const go = (hash) => (event) => open(event, hash);

  // Whether the screen the address names counts what is better.
  const counting = () => COUNTING.includes(at.tab ?? null);

  // What the server is asked for it, a screen that counts with the word of "Bez
  // ulepszeń i kamieni", which the server does not keep.
  function asked() {
    const { tab, sub } = at;
    const filled = (values) => Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null && value !== undefined && value !== ''));
    const bare = counting() && compareBare() && { upgrades: 'off' };
    if (tab === 'items' || tab === 'better') {
      const all = wide();
      return filled({
        at: 'items',
        slot: sub,
        fit: tab === 'better' ? 'better' : all ? 'all' : 'near',
        who: tab === 'better' ? look.who : null,
        classId: all ? look.classId : null,
        way: look.way,
        level: look.level,
        from: look.from,
        to: look.to,
        tier: look.tier,
        rarity: look.rarity,
        sort: look.sort,
        limit: look.limit ?? ROWS,
        ...bare,
      });
    }
    if (tab === 'goods') return filled({ at: 'goods', kind: sub, ...shelf });
    if (tab === 'auctions') return filled({ at: 'auctions', ...lots, limit: lots.limit ?? ROWS, ...bare });
    if (tab === 'find') return filled({ at: 'find', q: wanted, ...bare });
    return { at: tab ?? 'home', ...bare };
  }

  function take(screen) {
    if (screen.cards !== undefined) setCards(screen.cards);
    pages.set(address(), screen);
    if (screen.waiting) onWaiting(screen.waiting.sold + screen.waiting.returned + screen.waiting.won + screen.waiting.bought);
    if (screen.parcels) onWaiting(screen.parcels.length);
    // The choices with nothing left in them gave way.
    if (screen.at === 'items') Object.assign(look, { way: screen.view.way, tier: screen.view.tier, rarity: screen.view.rarity }, at.tab === 'better' && { who: screen.view.who });
    if (screen.at === 'goods') shelf.rarity = screen.view.rarity;
    if (screen.at === 'auctions') Object.assign(lots, { kind: screen.view.kind, tier: screen.view.tier, rarity: screen.view.rarity });
  }

  async function load() {
    const ask = ++asks;
    const where = address();
    searching = true;
    try {
      const { screen } = await call('GET', `/api/market/screen?${new URLSearchParams(asked())}`);
      if (gone || ask !== asks || where !== address()) return;
      take(screen);
      failure = null;
    } catch (error) {
      if (gone || ask !== asks) return;
      searching = false;
      // With the screen already there it stays, and the game asks again in half
      // a minute (as the Osada does).
      if (page()) {
        render();
        clearTimeout(timer);
        timer = setTimeout(load, 30000);
        return;
      }
      failure = error;
    }
    searching = false;
    render();
  }

  // An action's answer is the screen on which it was done, after it; the others
  // are asked anew when they open. What someone else took meanwhile, or what
  // costs more by now, closes the sheet and shows the offers as they are. An
  // answer that comes once its page was left (a slow connection): the page on
  // show stays as it is and is asked anew, where up to 0.8.66 it gave way to
  // "Wczytywanie Targowiska…" that nothing ended.
  async function send(path, body, done = null) {
    const where = address();
    let answer;
    try {
      answer = await call('POST', path, { ...body, at: asked() });
    } catch (error) {
      if (error.status === 409 || error.status === 404) {
        closeSheet();
        load();
      }
      throw error;
    }
    asks += 1;
    searching = false;
    const shown = where === address() ? null : page();
    pages.clear();
    if (where === address()) take(answer.screen);
    else if (shown) pages.set(address(), shown);
    closeSheet();
    if (done) toast(typeof done === 'function' ? done(answer) : done);
    if (!gone) render();
    if (!gone && where !== address()) load();
    return answer;
  }
  const act = (button, path, body, done) => withButton(button, () => send(path, body, done));

  // A change of a search: the controls show it at once over the list as it was,
  // dimmed, until the server's answer.
  function search(change = {}) {
    Object.assign(searched(), { limit: null }, change);
    searching = true;
    render();
    load();
  }

  // "Bez ulepszeń i kamieni" changed on a sheet over the page: every screen kept
  // was counted the other way. The one on show stays, dimmed, until the server's
  // answer, if it counts at all; the others are asked as they open.
  const letGo = alwaysFollowBare(() => {
    const shown = page();
    pages.clear();
    if (shown) pages.set(address(), shown);
    if (!counting()) return;
    searching = true;
    render();
    load();
  });

  // --- Clocks ---------------------------------------------------------------

  const soon = (until) => {
    const minutes = Math.ceil(Math.max(0, until - serverNow()) / 60000);
    return minutes >= 600 ? `${Math.floor(minutes / 60)} h` : left(until);
  };
  function clock(until) {
    const element = h('span', { text: soon(until) });
    clocks.push({ element, at: until });
    return element;
  }
  const deadlines = (screen) => [...(screen?.offers?.map?.((offer) => offer.endsAt) ?? []), screen?.merchant?.endsAt, screen?.wanderer && (screen.wanderer.goods ? screen.wanderer.endsAt : screen.wanderer.startsAt)].filter(Boolean);
  function tick() {
    clearTimeout(timer);
    if (gone) return;
    const now = serverNow();
    if (deadlines(page()).some((until) => until <= now && until > shownAt)) {
      load();
      return;
    }
    clocks = clocks.filter(({ element }) => element.isConnected);
    for (const { element, at: until } of clocks) element.textContent = soon(until);
    timer = setTimeout(tick, 30000);
  }

  // --- Offers ---------------------------------------------------------------

  const priceOf = (offer) => offer.buyNow ?? offer.minBid;

  // Who the offers are looked at for, 'me' or a companion's id, and what they
  // wear in a slot.
  const shopper = () => page()?.view?.who ?? 'me';
  const wornBy = (who, slot) => (who === 'me' ? (state.character.equipment?.[slot] ?? null) : ((page()?.team ?? []).find((one) => one.id === who)?.wear.find((place) => place.slot === slot)?.item ?? null));

  // Whether an offer's number is without what was put into it and into the item
  // worn in its place: as the list on show was counted (the server's `bare`, so
  // that one of before the box was changed still says what it is), where there is
  // anything to take off. An offer for an empty place counts as it is.
  function stripped(offer) {
    const { item } = offer.goods;
    if (!page()?.bare || !item || !offer.wearers?.includes(shopper())) return false;
    const worn = wornBy(shopper(), item.slot);
    return Boolean(worn) && anyImproved(item, worn);
  }

  // What an offered item changes for them against what they wear, without the
  // tryb uproszczony; null in it, or for what they cannot put on.
  function numbers(offer) {
    const { item } = offer.goods;
    if (simpleMode() || !offer.wearers?.includes(shopper())) return null;
    const off = stripped(offer);
    const worn = wornBy(shopper(), item.slot);
    const changes = differences(bareOf(item, off), worn && bareOf(worn, off));
    return h(
      'span',
      { class: 'mk-diffs' },
      changes.length === 0
        ? h('span', { text: t('bez różnicy') })
        : changes.map((one) => h('span', {}, `${one.label} `, h('span', { class: one.change > 0 ? 'mk-good' : 'mk-bad', text: `${one.change > 0 ? '+' : '−'}${formatDecimal(Math.abs(one.change))}` }))),
    );
  }

  // What keeps the one an offered item is looked at for from putting it on:
  // 'class' (never theirs), 'classLevel' (its Ranga asks for more) or 'level'
  // (its own level does); null where they can.
  function whatStops(offer) {
    const who = shopper();
    if (offer.wearers?.includes(who)) return null;
    if (who === 'me') return offer.equipBlock === 'class_level' ? 'classLevel' : offer.equipBlock === 'item_level' ? 'level' : 'class';
    const from = offer.wearFrom?.find((one) => one.id === who);
    return !from || from.never ? 'class' : from.classLevel ? 'classLevel' : 'level';
  }

  // What it does for them: the change of Moc in the tryb uproszczony, or that
  // it is for another class.
  function change(offer) {
    const stopped = whatStops(offer);
    if (!stopped && !simpleMode()) return null;
    if (offer.power) return h('span', { class: `mk-change verdict--${offer.power.change > 0 ? 'better' : offer.power.change < 0 ? 'worse' : 'same'}`, text: signedPower(offer.power.change) });
    return stopped === 'class' ? h('span', { class: 'mk-note', text: t('dla innej klasy') }) : null;
  }

  // From which level it is worn, at every item (a player, 27.12.2026: a list
  // told only the item's own level): by the item's level, or by its Ranga
  // where that asks for more or is what stops them; red while it does.
  function wornFrom(offer) {
    const { item } = offer.goods;
    const stopped = whatStops(offer);
    const byClass = stopped === 'classLevel' || (item.classLevel ?? 0) > (item.wearLevel ?? 0);
    const level = byClass ? item.classLevel : item.wearLevel;
    if (!level) return null;
    return h('span', { class: `mk-note${stopped === 'level' || stopped === 'classLevel' ? ' mk-bad' : ''}`, text: byClass ? t('od poz. klasy {level}', { level }) : t('od poz. {level}', { level }) });
  }

  // The same in whole sentences, for its window: both of what it asks for,
  // the one that stops them as a warning.
  function asksFor(offer) {
    const { item } = offer.goods;
    const stopped = whatStops(offer);
    const line = (text, stops) => h('p', { class: stops ? 'region-warning' : 'mk-note', text });
    return [
      stopped === 'class' && !offer.wearers?.length && line(t('Twoja klasa nie może go używać.'), true),
      item.wearLevel && line(t('Założysz go od {level}. poziomu postaci albo klasy.', { level: item.wearLevel }), stopped === 'level'),
      item.classLevel && line(t('Jego Ranga wymaga {level}. poziomu klasy.', { level: item.classLevel }), stopped === 'classLevel'),
    ];
  }

  // How the character's bid on an offer stands, or null without one.
  const bidding = (offer) => (offer.leading ? h('span', { class: 'mk-good', text: t('prowadzisz') }) : offer.myBid ? h('span', { class: 'mk-bad', text: t('przebito Cię') }) : null);

  function itemRow(offer) {
    const { item } = offer.goods;
    const until = clock(offer.endsAt);
    const bids = bidding(offer);
    return row({
      goods: offer.goods,
      id: `offer:${offer.id}`,
      words: [t('poz. {level}', { level: item.level }), ' · ', bids ? [bids, ', '] : offer.buyNow ? `${t('jeszcze')} ` : `${t('licytacja')}, `, until],
      under: numbers(offer),
      end: [change(offer), wornFrom(offer), coin(offer.buyNow ? shortGold(offer.buyNow) : t('od {gold}', { gold: shortGold(offer.minBid) }))],
      onClick: () => offerSheet(offer),
    });
  }

  // An auction in the list of them all: what to bid, over how long is left.
  function auctionRow(offer) {
    const { goods } = offer;
    const single = goods.kind === 'item';
    const asks = offer.leading ? offer.bid : offer.minBid;
    const bids = bidding(offer);
    return row({
      goods,
      id: `offer:${offer.id}`,
      name: `${nameOf(goods)}${goods.count > 1 ? ` ×${formatNumber(goods.count)}` : ''}`,
      words: [single ? t('poz. {level}', { level: goods.item.level }) : goodsMeta(goods), ' · ', bids && [bids, ', '], clock(offer.endsAt)],
      under: single ? numbers(offer) : null,
      end: [single && change(offer), single ? wornFrom(offer) : goods.count > 1 && h('span', { class: 'mk-note', text: t('{gold} za szt.', { gold: tenth(asks / goods.count) }) }), coin(offer.leading ? shortGold(asks) : t('od {gold}', { gold: shortGold(asks) }))],
      onClick: () => (single ? offerSheet(offer) : stackBidSheet(offer)),
    });
  }

  // When it ends and who sells it.
  const ends = (offer) => h('p', { class: 'mk-facts' }, withGold(t('Koniec: {when} (za {time})', { when: GOLD, time: left(offer.endsAt) }), untilText(offer.endsAt)), h('span', { class: 'mk-note', text: t('Wystawia {name}', { name: offer.seller }) }));

  // A bid: how much, at least so much; and what it means.
  function bidParts(offer) {
    if (offer.fixed || offer.own) return null;
    if (offer.leading) return h('p', { class: 'mk-total' }, t('Prowadzisz: {gold} zł.', { gold: formatNumber(offer.bid) }));
    const field = numberField('market-bid', offer.bid ? t('Przebij, co najmniej {gold} zł', { gold: formatNumber(offer.minBid) }) : t('Licytuj, co najmniej {gold} zł', { gold: formatNumber(offer.minBid) }), offer.minBid, offer.minBid, Math.max(offer.minBid, state.character.gold));
    const short = state.character.gold < offer.minBid || (offer.buyNow && offer.minBid >= offer.buyNow);
    return [
      field.element,
      h('p', { class: 'mk-note', text: t('Złoto odchodzi od razu, a wraca, gdy ktoś Cię przebije. Kto da najwięcej do końca, ten kupuje.') }),
      h('button', {
        type: 'button',
        class: `button ${offer.buyNow ? 'button--world' : 'button--system'}`,
        disabled: Boolean(short),
        text: t('Licytuj'),
        onClick: (event) => {
          let amount;
          try {
            amount = field.read();
          } catch (error) {
            toast(error.message);
            return;
          }
          act(event.currentTarget, '/api/market/bid', { offerId: offer.id, amount }, (answer) => t('Prowadzisz: {gold} zł.', { gold: formatNumber(answer.bid.amount) }));
        },
      }),
    ];
  }

  // The button that buys at once, with the price on it: no second question
  // (3175), and never for more than it says.
  function buyButton(offer, done) {
    if (!offer.buyNow) return null;
    const short = offer.buyNow - state.character.gold;
    return [
      h('button', {
        type: 'button',
        class: 'button button--system',
        'data-market': 'buy',
        disabled: short > 0,
        text: t('Kup za {gold} zł', { gold: formatNumber(offer.buyNow) }),
        onClick: (event) => withButton(event.currentTarget, async () => done(await send('/api/market/buy', { offerId: offer.id, price: offer.buyNow }))),
      }),
      short > 0 && h('p', { class: 'mk-total', text: t('Brakuje Ci {gold} zł.', { gold: formatNumber(short) }) }),
    ];
  }

  // An offer of an item: is it better, until when, what it costs.
  function offerSheet(offer, team = page()?.team ?? []) {
    const { item } = offer.goods;
    const who = page()?.view?.who ?? 'me';
    const wears = offer.wearers?.length > 0;
    const facts = itemFacts(item, { wearers: offer.wearers, wearFrom: offer.wearFrom, team, first: who, follows: wears && simpleMode() });
    const box = wears && simpleMode() ? powerBox(() => call('GET', `/api/market/power?offerId=${offer.id}`), { team, first: who, details: facts }) : null;
    const sale = [ends(offer), h('div', { class: 'mk-buttons' }, buyButton(offer, (answer) => boughtSheet(offer, answer.bought.waits)), bidParts(offer))];
    openSheet(
      goodsHead(offer.goods, itemMeta(item)),
      asksFor(offer),
      // Without the tryb uproszczony all its numbers and the comparisons, as on
      // the bag's card: under the price and the bid, which they would push out
      // of sight.
      wears && !box ? [sale, h('div', { class: 'mk-item' }, facts)] : [box ? box.box : detailsFold(t('Wszystkie liczby'), facts), sale],
    );
    box?.start();
  }

  // An item bought: in the bag, to put on at once, or waiting where the bag is
  // full.
  function boughtSheet({ goods: { item }, wearers }, waits) {
    // The newest of the bag is the one that came.
    const got = waits ? null : [...(state.character.bag ?? [])].sort((a, b) => b.id - a.id)[0];
    const wearable = got && wearers?.includes('me') && (page()?.view?.who ?? 'me') === 'me';
    const wear = async (event) => {
      const button = event.currentTarget;
      if (!(await sureToBind(got))) return null;
      return withButton(button, async () => {
        const { racked } = await call('POST', `/api/items/${got.id}/equip`);
        closeSheet();
        toast(racked ? rackedText(racked) : t('Założone: {name}.', { name: itemTitle(got) }));
        pages.clear();
        load();
      });
    };
    openSheet(
      h('div', { class: 'mk-done' }, h('span', { class: 'slot mk-slot-big', vars: tint(item.color) }, artOf({ kind: 'item', item }, 48)), h('h2', { class: 'sheet-title', text: t('Kupione!') }), h('p', { class: 'sheet-text', text: waits ? t('Plecak jest pełny, więc {name} czeka w „Moje oferty”.', { name: itemTitle(item) }) : t('{name} leży w plecaku.', { name: itemTitle(item) }) })),
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { type: 'button', class: 'button button--world', text: t('Kupuję dalej'), onClick: closeSheet }),
        wearable && h('button', { type: 'button', class: 'button button--system', 'data-market': 'wear', text: t('Załóż'), onClick: wear }),
      ),
    );
  }

  // --- One offer of goods ---------------------------------------------------

  const openOffer = (id) => async (event) =>
    withButton(event.currentTarget, async () => {
      const { screen } = await call('GET', `/api/market/screen?${new URLSearchParams({ at: 'offer', id })}`);
      if (screen.cards !== undefined) setCards(screen.cards);
      if (!screen.offer) {
        toast(t('Tej oferty już nie ma.'));
        load();
      } else if (screen.offer.pieces) piecesSheet(screen);
      else stackBidSheet(screen.offer);
    });
  const came = (name, count, price) => t('Kupione: {name} ×{count} za {gold} zł.', { name, count: formatNumber(count), gold: formatNumber(price) });

  // One sold by the piece: how many of them, for how much.
  function piecesSheet({ offer, have, usual }) {
    const { goods, pieces } = offer;
    const money = state.character.gold;
    const most = mostOf(offer, money);
    const total = h('p', { class: 'mk-total', 'aria-live': 'polite' });
    let wanted = 0;
    const buy = h('button', {
      type: 'button',
      class: 'button button--system',
      'data-market': 'buy-goods',
      onClick: (event) => act(event.currentTarget, '/api/market/buy', { offerId: offer.id, count: wanted, price: costOf(offer, wanted) }, ({ bought }) => came(goods.name, bought.count, bought.price)),
    });
    const amount = counter('market-pieces', t('Ile sztuk'), Math.min(10, Math.max(1, most)), goods.count, (count) => {
      wanted = count;
      const cost = count > 0 && count <= goods.count ? costOf(offer, count) : null;
      const short = cost !== null && cost > money;
      const says =
        count === 0
          ? t('Wpisz, ile sztuk kupujesz.')
          : cost === null
            ? t('W tej ofercie jest {count} szt.', { count: formatNumber(goods.count) })
            : short
              ? t('Brakuje Ci {gold} zł.', { gold: formatNumber(cost - money) })
              : // More pieces for no more gold: all of an offer may be cheaper
                // than so many of its pieces.
                count < goods.count && offer.buyNow <= cost
                ? t('Za {gold} zł kupisz nawet {count} szt.', { gold: formatNumber(offer.buyNow), count: formatNumber(goods.count) })
                : null;
      total.hidden = says === null;
      total.textContent = says ?? '';
      buy.disabled = cost === null || short;
      buy.textContent = cost === null ? t('Kup') : t('Kup {count} szt. za {gold} zł', { count: formatNumber(count), gold: formatNumber(cost) });
    });
    const quick = [1, 10, 100, 1000].filter((count) => count < most);
    goodsWindow(
      { goods, meta: [goodsMeta(goods), t('masz {count}', { count: formatNumber(have) })].filter(Boolean).join(' · ') },
      prices([
        [t('Cena za szt.'), pieces.price],
        [t('Zwykle za szt.'), usual?.gold ?? null],
      ]),
      detailsFold(t('Co to jest?'), goodsFacts(goods)),
      ends(offer),
      label(t('Ile sztuk?'), h('span', { text: t('z {count}', { count: formatNumber(goods.count) }) })),
      amount.element,
      most > 1 &&
        h(
          'div',
          { class: 'market-filters mk-chips mk-chips--center', role: 'group', 'aria-label': t('Ile sztuk') },
          quick.map((count) => chip(formatNumber(count), false, () => amount.set(count), `count-${count}`)),
          chip(most === goods.count ? t('Wszystkie ({count})', { count: formatNumber(most) }) : t('Na ile Cię stać ({count})', { count: formatNumber(most) }), false, () => amount.set(most), 'count-most'),
        ),
      total,
      h('div', { class: 'mk-buttons' }, buy),
    );
    amount.tell();
  }
  // One sold only as a whole, or an auction.
  const stackBidSheet = (offer) => goodsWindow({ goods: offer.goods, meta: `${goodsMeta(offer.goods)} · ${t('{count} szt.', { count: formatNumber(offer.goods.count) })}` }, detailsFold(t('Co to jest?'), goodsFacts(offer.goods)), ends(offer), h('div', { class: 'mk-buttons' }, buyButton(offer, () => toast(came(offer.goods.name, offer.goods.count, offer.buyNow))), bidParts(offer)));

  // --- The screens ----------------------------------------------------------

  const heading = (title, subtitle) =>
    h(
      'div',
      { class: 'page-heading page-heading--back' },
      h('div', { class: 'page-heading-text' }, h('h1', { class: 'page-title', tabindex: '-1', text: title }), subtitle && h('p', { class: 'page-subtitle', text: subtitle })),
      h('button', { type: 'button', class: 'button button--system back-button', onClick: () => back(at.tab ? parentOf(at) : null) }, icon('back', { size: 20 }), t('Powrót')),
    );
  const waitWords = () => h('p', { class: 'muted', text: t('Wczytywanie Targowiska…') });
  const results = (...parts) => h('div', { class: `market-results${searching ? ' market-results--busy' : ''}`, 'aria-busy': String(searching) }, parts);
  const collect = (event) =>
    act(event.currentTarget, '/api/market/collect', {}, ({ collected }) => {
      const said = collected.gold > 0 ? t('Odebrane: {gold} zł.', { gold: formatNumber(collected.gold) }) : t('Odebrane.');
      return collected.left > 0 ? `${said} ${t('Reszta poczeka, aż zrobisz miejsce w plecaku: {parcels}.', { parcels: countOf(collected.left, 'paczka', 'paczki', 'paczek') })}` : said;
    });

  function home() {
    const screen = page();
    if (!screen) return [heading(place.name, t('Co chcesz zrobić?')), host(), waitWords()];
    const { waiting, numbers, better, offers, bids, merchants } = screen;
    const free = Math.max(0, numbers.limit - numbers.open);
    const what = [waiting.sold > 0 && t('sprzedane: {count}', { count: waiting.sold }), waiting.won > 0 && t('wygrane: {count}', { count: waiting.won }), waiting.bought > 0 && t('kupione: {count}', { count: waiting.bought }), waiting.returned > 0 && t('wróciło: {count}', { count: waiting.returned })].filter(Boolean);
    return [
      heading(place.name, t('Co chcesz zrobić?')),
      what.length > 0 &&
        h(
          'section',
          { class: 'mk-wait' },
          h('div', { class: 'mk-wait-words' }, h('strong', {}, waiting.gold > 0 ? [coin(formatNumber(waiting.gold), 'mk-gold--big'), ' ', t('czeka na Ciebie')] : t('Coś na Ciebie czeka')), h('span', { text: what.join(', ') })),
          h('button', { type: 'button', class: 'button button--system', 'data-market': 'collect', text: t('Odbierz'), onClick: collect }),
        ),
      host(),
      h(
        'div',
        { class: 'mk-doors' },
        squareDoors(
          [
            { id: 'buy', art: 'market-buy', name: t('Kupuję'), hash: `${MARKET}/buy`, note: offers === 0 ? t('nikt nic nie wystawia') : better > 0 ? t('lepsze niż Twoje: {count}', { count: formatNumber(better) }) : t('ofert: {count}', { count: formatNumber(offers) }) },
            { id: 'sell', art: 'market-sell', name: t('Sprzedaję'), hash: `${MARKET}/sell`, note: free > 0 ? t('wolne miejsca: {free} z {all}', { free, all: numbers.limit }) : t('miejsca zajęte: {all} z {all}', { all: numbers.limit }) },
            { id: 'mine', art: 'market-mine', name: t('Moje oferty'), hash: `${MARKET}/mine`, note: bids.outbid > 0 ? t('przebito Twoją ofertę') : t('wystawione: {count}', { count: numbers.open }), dot: bids.outbid > 0 ? t('przebito Twoją ofertę') : null },
            { id: 'merchants', art: 'market-merchants', name: t('Kupcy'), hash: `${MARKET}/merchants`, note: merchants.wanderer ? t('dziś jest wędrowny handlarz') : t('nowy towar co dzień') },
          ],
          { label: place.name, guide: 'market-door', open },
        ),
      ),
      h('p', { class: 'mk-foot' }, h('button', { type: 'button', class: 'quiet-button', 'data-guide': 'market-how', onClick: () => rules(screen) }, icon('help', { size: 16 }), t('Jak to działa?'))),
    ];
  }

  // The rules in one window: what was "Jak to działa?" over the old lists.
  function rules({ numbers, trade }) {
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Jak to działa?') }),
      h(
        'ul',
        { class: 'ex-facts' },
        [
          t('Kupujesz od razu za podaną cenę albo licytujesz. Kto da najwięcej do końca czasu, ten kupuje. Gdy ktoś Cię przebije, złoto od razu wraca.'),
          t('To, co kupisz od razu, trafia prosto do plecaka. Gdy nie ma w nim miejsca, czeka w „Moje oferty”. Tam czeka też to, co wygrasz, i zapłata za sprzedaż.'),
          t('Oferta stoi od {from} do {to} godzin, tyle, ile wybierze wystawiający.', { from: countOf(numbers.minHours, 'godziny', 'godzin', 'godzin'), to: numbers.hours }),
          t('Gdy coś sprzedasz, Targowisko bierze {fee}% ceny.', { fee: formatDecimal(numbers.fee * 100) }),
          `${t('Handel na Targowisku poprawia relację z Gościwitem: dziś {today} z {daily} punktów.', { today: trade.today, daily: trade.daily })}${tradePace(trade)}`,
          t('Postacie z jednego konta nie kupują od siebie.'),
        ].map((text) => h('li', { text })),
      ),
      tradeAcorn(trade),
    );
  }

  // "Kupuję": what is better than one's own, the places of the gear with the
  // first item of the character's class for each, and the kinds of goods. A
  // square counts what a tap on it lists (a player's report, 23.12.2026: „Karty
  // ofert 3, a po kliknięciu w Karty są tylko 2 oferty”): a place what its list
  // opens with, "Dla mnie" or, for one who asked for them here, "Wszystkie"; a
  // kind of goods its tiles, one a good however many offers of it stand.
  function buy() {
    const screen = page();
    if (!screen) return [heading(t('Kupuję'), t('Czego szukasz?')), waitWords()];
    if (screen.offers === 0) return [heading(t('Kupuję'), t('Czego szukasz?')), card(h('p', { class: 'mk-empty', text: t('Nikt nic teraz nie wystawia. Zajrzyj później albo wystaw coś swojego.') }), h('a', { class: 'button button--world', href: `${MARKET}/sell`, text: t('Sprzedaję'), onClick: go(`${MARKET}/sell`) }))];
    const tile = ({ id, art, name, value, good = false, off = false, hash }) => square({ id, art, name, value, href: hash, onClick: go(hash), className: `mk-square${good ? ' mk-square--good' : ''}${off ? ' mk-square--off' : ''}` }).element;
    return [
      heading(t('Kupuję'), t('Czego szukasz?')),
      card(
        h(
          'a',
          { class: `mk-hero${screen.better === 0 ? ' mk-hero--none' : ''}`, href: `${MARKET}/better`, onClick: go(`${MARKET}/better`) },
          screen.best.length > 0 && h('span', { class: 'mk-hero-art', 'aria-hidden': 'true' }, screen.best.map((item) => h('span', { class: 'slot', vars: tint(item.color) }, itemSprite(item)))),
          h('span', { class: 'mk-hero-words' }, h('strong', { text: t('Dla Ciebie') }), h('span', { class: screen.better > 0 ? 'mk-good' : 'mk-note', text: screen.better > 0 ? t('lepsze niż Twoje: {count}', { count: formatNumber(screen.better) }) : t('Nic lepszego od tego, co nosisz.') })),
          icon('chevron', { size: 20 }),
        ),
        h(
          'div',
          { class: 'mk-grid mk-grid--two' },
          tile({ id: 'auctions', art: goldArt(32), name: t('Licytacje'), value: t('ofert: {count}', { count: formatNumber(screen.auctions) }), off: screen.auctions === 0, hash: `${MARKET}/auctions` }),
          tile({ id: 'items', art: materialSprite('chest'), name: t('Wszystkie przedmioty'), value: t('ofert: {count}', { count: formatNumber(screen.items) }), off: screen.items === 0, hash: `${MARKET}/items` }),
        ),
        label(t('Do założenia')),
        h(
          'div',
          { class: 'mk-grid mk-grid--five' },
          screen.slots.map((slot) => {
            const name = state.content.slotsById?.[slot.id]?.name ?? state.content.slots.find((one) => one.id === slot.id).name;
            const inList = look.all ? slot.offers : slot.near;
            return tile({ id: slot.id, art: slot.base ? itemSprite(slot) : icon(slot.id, { size: 26 }), name, value: slot.better > 0 ? t('lepsze: {count}', { count: slot.better }) : t('ofert: {count}', { count: inList }), good: slot.better > 0, off: slot.better === 0 && inList === 0, hash: `${MARKET}/items/${slot.id}` });
          }),
          tile({ id: 'find', art: icon('search', { size: 26 }), name: t('Wyszukaj'), value: t('po nazwie'), hash: `${MARKET}/find` }),
        ),
        label(t('Towary')),
        h(
          'div',
          { class: 'mk-grid mk-grid--four' },
          screen.kinds.map((kind) => tile({ id: kind.id, art: kindArt(kind.id), name: kindName(kind.id), value: t('ofert: {count}', { count: formatNumber(kind.offers) }), off: kind.offers === 0, hash: `${MARKET}/goods/${kind.id}` })),
        ),
      ),
    ];
  }

  // The offers of items in a list (3174 B).
  function items() {
    const screen = page();
    const slot = at.sub && state.content.slots.find((one) => one.id === at.sub);
    const team = screen?.team ?? [];
    const mate = team.find((one) => one.id === look.who) ?? null;
    const title = slot ? slot.name : at.tab === 'better' ? (mate ? mate.name : t('Dla Ciebie')) : t('Przedmioty');
    const all = wide();
    const show = (value) => search({ [slot ? 'all' : 'every']: value, ...(!value && { classId: null }) });
    if (!screen) return [heading(title), waitWords()];
    const { offers, counts, found, view, near, people, page: size, most } = screen;
    const better = counts.better;
    const worn = slot && state.character.equipment?.[slot.id];
    const filters = chosenFilters(look);
    return [
      heading(title, better > 0 ? (mate ? t('lepsze niż to, co nosi: {count}', { count: formatNumber(better) }) : t('lepsze niż Twoje: {count}', { count: formatNumber(better) })) : mate ? t('Nic lepszego od tego, co nosi.') : t('Nic lepszego od tego, co nosisz.')),
      card(
        worn && wornRow(worn, screen),
        narrowed(
          at.tab === 'better'
            ? people.length > 1 && people.map((one) => chip(`${one.id === 'me' ? t('Ty') : (team.find((mateOne) => mateOne.id === one.id)?.name ?? '')} ${formatNumber(one.better)}`, view.who === one.id, () => search({ who: one.id }), `who-${one.id}`))
            : [chip(t('Dla mnie'), !all, () => all && show(false), 'near'), chip(t('Wszystkie'), all, () => !all && show(true), 'all')],
          screen,
          look,
        ),
        results(
          offers.length === 0
            ? h('p', { class: 'mk-empty', text: nothing(filters) })
            : [
                rows(offers.map(itemRow)),
                legend(offers, mate, true),
              ],
          offers.length === 0 && at.tab === 'items' && !all && counts.all > 0 && h('button', { type: 'button', class: 'button button--world', text: t('Pokaż wszystkie'), onClick: () => show(true) }),
          offers.length === 0 && filters > 0 && h('button', { type: 'button', class: 'button button--world', text: t('Wyczyść filtry'), onClick: clearFilters }),
          moreOffers(found, offers.length, size, most, () => search({ limit: offers.length + size })),
        ),
      ),
    ];
  }
  // What the character wears in the place of the list, with its own numbers as the
  // list counts them: without its upgrades and its gem (`bare`) they say so and
  // stand under its name, as those out of the tryb uproszczony do; its Moc as it
  // is stands beside the name.
  function wornRow(item, { worn: power, bare }) {
    const off = Boolean(bare && item.bareLines);
    const beside = simpleMode() && !off;
    const own = simpleMode() ? power !== null && t('Moc {power}', { power: formatNumber(power) }) : mainNumbers(bareOf(item, off));
    const words = own && off ? `${t('Bez ulepszeń i kamieni')}: ${own}` : own;
    return h(
      'div',
      { class: 'mk-worn' },
      slotArt({ kind: 'item', item }),
      h('span', {}, t('Nosisz: '), h('strong', { vars: tint(item.color), text: itemTitle(item) }), words && !beside && h('span', { class: 'mk-note mk-worn-numbers', text: words })),
      words && beside && h('span', { class: 'mk-note', text: words }),
    );
  }
  function nothing(filters) {
    if (filters > 0) return t('Nic tu nie pasuje do wybranych filtrów.');
    if (at.tab === 'better') return [t('Nikt nie wystawia teraz nic lepszego.'), page()?.bare && comparedBare()].filter(Boolean).join(' ');
    return wide() ? t('Nikt nie wystawia teraz takiego przedmiotu.') : t('Nikt nie wystawia teraz nic, co możesz założyć i co jest blisko Twojego poziomu.');
  }
  const moreOffers = (found, shown, size, most, onMore) =>
    found > shown &&
    (shown < most
      ? h('button', { type: 'button', class: 'button button--world', text: t('Pokaż kolejne ({count})', { count: formatNumber(found - shown) }), onClick: onMore })
      : h('p', { class: 'mk-note', text: t('Widać pierwsze {shown} z {found} ofert. Zawęź wyszukiwanie, żeby zobaczyć resztę.', { shown: formatNumber(shown), found: formatNumber(found) }) }));

  const comparedBare = () => t('Porównujemy bez ulepszeń i kamieni.');

  // What the numbers of the lines mean: in the tryb uproszczony the Moc of the
  // first that is better, without it the differences and, where the list counts
  // what is better (`better`), by what. Where any of them is without upgrades and
  // gems (stripped), that too: such an item put on at once may do less than its
  // number says, as its sheet tells.
  function legend(offers, mate = null, better = false) {
    const off = offers.some(stripped);
    if (simpleMode()) {
      const gains = offers.filter((offer) => offer.power?.change > 0);
      const gain = gains.find(stripped) ?? gains[0];
      if (!gain) return off && h('p', { class: 'mk-legend', text: comparedBare() });
      return h('p', { class: 'mk-legend' }, h('span', { class: 'mk-good', text: signedPower(gain.power.change) }), ' ', mate ? t('to o tyle więcej Mocy niż to, co nosi {name}.', { name: mate.name }) : t('to o tyle więcej Mocy niż to, co nosisz.'), off && ` ${comparedBare()}`);
    }
    if (!offers.some((offer) => offer.wearers?.includes(shopper()))) return null;
    return h('p', {
      class: 'mk-legend',
      text: [
        mate ? t('Liczby to różnica wobec tego, co nosi {name}.', { name: mate.name }) : t('Liczby to różnica wobec tego, co nosisz.'),
        off && comparedBare(),
        better && !off && (mate ? t('„Lepsze” to przedmioty, z którymi {name} będzie mieć więcej siły w walce.', { name: mate.name }) : t('„Lepsze” to przedmioty, z którymi będziesz mieć więcej siły w walce.')),
        better && off && (mate ? t('„Lepsze” to przedmioty, z którymi {name} będzie mieć więcej siły w walce przy takich samych ulepszeniach.', { name: mate.name }) : t('„Lepsze” to przedmioty, z którymi będziesz mieć więcej siły w walce przy takich samych ulepszeniach.')),
      ]
        .filter(Boolean)
        .join(' '),
    });
  }

  // Every auction there is, of one kind or all (players' remark, 22.12.2026: to
  // bid, one had to look into each good of each kind).
  function auctions() {
    const screen = page();
    const top = heading(t('Licytacje'), t('Kto da więcej?'));
    if (!screen) return [top, waitWords()];
    const { offers, counts, found, page: size, most } = screen;
    if (counts.all === 0) return [top, card(h('p', { class: 'mk-empty', text: t('Nikt nie wystawia teraz nic na licytację.') }))];
    const filters = chosenFilters(lots);
    const kinds = [['item', t('Przedmioty')], ...KINDS.map(([kind]) => [kind, kindName(kind)])].filter(([kind]) => counts.kinds[kind] > 0);
    const only = (kind) => search({ ...noFilters, kind, sort: MIXED_SORTS.includes(lots.sort) ? lots.sort : 'ends' });
    return [
      top,
      card(
        kinds.length > 1 &&
          h(
            'div',
            { class: 'mk-scroll', role: 'group', 'aria-label': t('Rodzaj towaru') },
            chip(`${t('Wszystko')} ${formatNumber(counts.all)}`, !lots.kind, () => lots.kind && only(null), 'kind-any'),
            kinds.map(([kind, name]) => chip(`${name} ${formatNumber(counts.kinds[kind])}`, lots.kind === kind, () => lots.kind !== kind && only(kind), `kind-${kind}`)),
          ),
        narrowed(null, screen, lots),
        results(
          offers.length === 0 ? h('p', { class: 'mk-empty', text: nothing(filters) }) : [rows(offers.map(auctionRow)), legend(offers)],
          offers.length === 0 && filters > 0 && h('button', { type: 'button', class: 'button button--world', text: t('Wyczyść filtry'), onClick: clearFilters }),
          moreOffers(found, offers.length, size, most, () => search({ limit: offers.length + size })),
        ),
      ),
    ];
  }

  // --- The search -----------------------------------------------------------

  const noFilters = { classId: null, way: null, tier: null, rarity: null, level: null, from: null, to: null };
  const chosenFilters = (view) => [view.way, view.tier, view.rarity, view.classId, view.level || view.from || view.to].filter(Boolean).length;
  function clearFilters() {
    if (searched() === look) saveLevel(noFilters);
    search(noFilters);
  }

  // The chips over a list: whose or which offers (`first`), then what narrows
  // it: the rarity and the Tier in sight (players' remark, 22.12.2026), the
  // rest under "Filtry". On a phone each of the two has a row of its own.
  function narrowed(first, screen, view) {
    const { counts, tiers } = screen;
    const rarity = state.content.rarities.find((one) => one.id === view.rarity);
    const tier = tiers.find((one) => one.id === view.tier);
    const rest = chosenFilters({ ...view, rarity: null, tier: null });
    const opens = (id, name, chosen, options, pick) =>
      (chosen || options.length > 0) &&
      h('button', { type: 'button', class: 'market-filter mk-choice', 'data-chip': id, 'aria-pressed': String(Boolean(chosen)), 'aria-label': chosen ? `${name}: ${chosen}` : name, onClick: () => choiceSheet(id, name, options, pick) }, chosen ?? name, icon('chevron', { size: 14 }));
    return h(
      'div',
      { class: 'mk-narrow' },
      first && h('div', { class: 'market-filters mk-chips', role: 'group', 'aria-label': t('Które oferty') }, first),
      h(
        'div',
        { class: 'market-filters mk-chips', role: 'group', 'aria-label': t('Filtry') },
        opens(
          'rarity',
          t('Rzadkość'),
          rarity && capital(rarity.name),
          state.content.rarities.filter((one) => counts.rarities?.[one.id] > 0).map((one) => ({ id: one.id, name: capital(one.name), color: one.color, count: counts.rarities[one.id], picked: one.id === view.rarity })),
          (id) => search({ rarity: id }),
        ),
        opens(
          'tier',
          t('Ranga'),
          tier?.name,
          tiers.filter((one) => counts.tiers?.[one.id] > 0).map((one) => ({ id: one.id, name: one.name, more: one.classLevel > 1 && t('od poz. klasy {level}', { level: one.classLevel }), count: counts.tiers[one.id], picked: one.id === view.tier })),
          (id) => search({ tier: id }),
        ),
        chip(rest > 0 ? t('Filtry: {count}', { count: rest }) : t('Filtry'), rest > 0, () => filterSheet(screen, view), 'filters'),
      ),
    );
  }

  // One choice of the search alone: a tap makes it at once.
  function choiceSheet(id, name, options, pick) {
    const option = (value, text, picked, words = null, color = null) =>
      h(
        'button',
        { type: 'button', class: 'ex-line mk-option', 'data-option': value ?? 'any', 'aria-pressed': String(picked), onClick: () => { closeSheet(); pick(value); } },
        h('span', { class: 'ex-line-name', vars: tint(color), text }),
        words && h('span', { class: 'ex-line-value', text: words }),
        picked && icon('check', { size: 18 }),
      );
    openSheet(
      h('h2', { class: 'sheet-title', text: name }),
      h(
        'div',
        { class: 'mk-options', role: 'group', 'aria-label': name },
        option(null, id === 'tier' ? t('Każdy') : t('Każda'), !options.some((one) => one.picked)),
        options.map((one) => option(one.id, one.name, one.picked, [one.more, t('ofert: {count}', { count: formatNumber(one.count) })].filter(Boolean).join(' · '), one.color)),
      ),
    );
  }

  // The rest of the search in one window: made there, shown on "Pokaż".
  // `view`: whose it is, the items' (look) or the auctions' (lots), where only
  // items have a level and a class.
  function filterSheet({ near }, view) {
    const gear = view === look || view.kind === 'item';
    const draft = { ...view };
    const body = h('div', { class: 'ex-window mk-filters' });
    const from = numberField('market-level-from', t('Od poziomu'), view.from, 1, 9999);
    const to = numberField('market-level-to', t('Do poziomu'), view.to, 1, 9999);
    let range = Boolean(view.from || view.to);
    const group = (name, options, picked, pick) =>
      options.length > 1 && h('div', { role: 'group', 'aria-label': name }, h('p', { class: 'mk-label', text: name }), h('div', { class: 'market-filters' }, options.map(([id, text]) => chip(text, id === picked, () => { pick(id); draw(); }, `${id}`))));
    const draw = () =>
      fill(
        body,
        (view === look ? wide() : gear) && group(t('Klasa'), [[null, t('Każda')], ...state.content.classes.map((cls) => [cls.id, cls.name])], draft.classId, (id) => (draft.classId = id)),
        gear && group(t('Poziom'), [['any', t('Każdy')], ['mine', t('Na mój: {from}–{to}', near)], ['range', t('Od–do')]], range ? 'range' : draft.level === 'mine' ? 'mine' : 'any', (id) => {
          range = id === 'range';
          draft.level = id === 'mine' ? 'mine' : null;
        }),
        range && h('div', { class: 'mk-range' }, from.element, to.element),
        view === look && group(t('Sprzedaż'), [[null, t('Każda')], ['fixed', t('Tylko „Kup teraz”')], ['auction', t('Licytacja')]], draft.way, (id) => (draft.way = id)),
        group(t('Najpierw'), SORTS.filter(([id]) => gear || MIXED_SORTS.includes(id)).map(([id, name]) => [id, t(name)]), draft.sort, (id) => (draft.sort = id)),
      );
    draw();
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Filtry') }),
      body,
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { type: 'button', class: 'button button--world', text: t('Wyczyść'), onClick: () => { closeSheet(); clearFilters(); } }),
        h('button', {
          type: 'button',
          class: 'button button--system',
          text: t('Pokaż'),
          onClick: () => {
            let [low, high] = [null, null];
            try {
              if (range) [low, high] = [from.read(true), to.read(true)];
            } catch (error) {
              toast(error.message);
              return;
            }
            const level = { level: range ? null : draft.level, from: low && high && low > high ? high : low, to: low && high && low > high ? low : high };
            if (view === look) {
              keep(SORT_KEY, draft.sort);
              saveLevel(level);
            }
            closeSheet();
            search({ classId: draft.classId, way: draft.way, sort: draft.sort, ...level });
          },
        }),
      ),
    );
  }

  // The offers of goods of one kind, a tile each: the same good stands there as
  // many times as it is offered, each with its own price and count (the author,
  // 26.12.2026: „to ma się wyświetlać jako osobne kafelki tego samego”).
  const offerTile = ({ id, goods, from, bid, whole, seller }) => {
    const count = formatNumber(goods.count);
    return h(
      'button',
      {
        type: 'button',
        class: 'mk-good-tile',
        'data-offer': id,
        'aria-label': bid ? t('{name}: licytacja od {gold} zł za sztukę, {count} szt., wystawia {seller}', { name: goods.name, gold: tenth(from), count, seller }) : t('{name}: {gold} zł za sztukę, {count} szt., wystawia {seller}', { name: goods.name, gold: tenth(from), count, seller }),
        onClick: openOffer(id),
      },
      slotArt(goods),
      h('strong', { text: goods.name }),
      coin(bid ? t('od {gold}', { gold: tenth(from) }) : from >= 1e5 ? shortGold(Math.round(from)) : tenth(from)),
      h('span', { class: 'mk-note', text: whole ? t('całe {count} szt.', { count }) : t('{count} szt.', { count }) }),
      bid && h('span', { class: 'mk-note', text: t('licytacja') }),
      h('span', { class: 'mk-note mk-tile-seller', text: seller }),
    );
  };
  function goodsOfKind() {
    const screen = page();
    const title = kindName(at.sub);
    if (!screen) return [heading(title, t('Cena za sztukę')), waitWords()];
    const { goods, found, counts, view, page: size } = screen;
    const rarities = state.content.rarities.filter((rarity) => counts.rarities[rarity.id] > 0);
    return [
      heading(title, t('Cena za sztukę')),
      card(
        found > 0 &&
          h(
            'div',
            { class: 'market-filters mk-chips', role: 'group', 'aria-label': t('Kolejność') },
            [
              ['name', t('A–Z')],
              ['cheap', t('Najtańsze')],
              ['many', t('Najwięcej')],
            ].map(([id, name]) => chip(name, view.sort === id, () => search({ sort: id }), `sort-${id}`)),
          ),
        rarities.length > 1 &&
          h('div', { class: 'market-filters mk-chips', role: 'group', 'aria-label': t('Rzadkość') }, chip(t('Każda'), !view.rarity, () => search({ rarity: null }), 'rarity-any'), rarities.map((rarity) => chip(capital(rarity.name), view.rarity === rarity.id, () => search({ rarity: rarity.id }), `rarity-${rarity.id}`))),
        results(found === 0 ? h('p', { class: 'mk-empty', text: t('Nikt nie wystawia teraz takich towarów.') }) : h('div', { class: 'mk-goods' }, goods.map(offerTile)), moreOffers(found, goods.length, size, Infinity, () => search({ limit: goods.length + size }))),
      ),
    ];
  }

  // "Szukaj": the field stays while the answers under it change.
  let finder = null;
  function find() {
    if (!finder) {
      const found = h('div', { class: 'mk-found' });
      let waits = null;
      const input = h('input', {
        type: 'search',
        id: 'market-find',
        class: 'mk-find',
        maxlength: '40',
        autocomplete: 'off',
        placeholder: t('Np. dziurawiec albo korona'),
        'aria-label': t('Nazwa'),
        onInput: () => {
          wanted = input.value.trim();
          clearTimeout(waits);
          waits = setTimeout(load, 300);
        },
      });
      input.value = wanted;
      finder = { parts: [heading(t('Wyszukaj'), t('Wpisz nazwę albo jej początek')), card(input, found)], found, input };
    }
    const screen = page();
    const { found } = finder;
    if (!screen || wanted.length < 2) fill(found);
    else if (screen.goods.length === 0 && screen.offers.length === 0) fill(found, h('p', { class: 'mk-empty', text: searching ? t('Szukam…') : t('Nikt nie wystawia teraz nic o takiej nazwie.') }));
    else fill(found, screen.goods.length > 0 && h('div', { class: 'mk-goods' }, screen.goods.map(offerTile)), screen.offers.length > 0 && rows(screen.offers.map(itemRow)));
    return finder.parts;
  }

  // "Sprzedaję": the bag, each thing with what it usually sells for, or what
  // the scrapper pays; an item with its upgrade, its stars and the gem set in
  // it, and its items in the bag's own order ("Sortuj:"; two graczy,
  // 25.12.2026).
  const sellKind = (goods) => (goods.kind === 'effect-card' ? 'card' : goods.kind === 'pantry' ? (goods.group === 'dish' ? 'dish' : 'ingredient') : goods.kind);
  const sellKinds = () => [{ id: 'item', name: t('Przedmioty') }, ...KINDS.filter(([kind]) => kind !== 'pantry' && kind !== 'card').map(([id, name]) => ({ id, name: t(name) })), { id: 'dish', name: t('Potrawy') }, { id: 'ingredient', name: t('Składniki') }, { id: 'card', name: kindName('card') }];
  const BAG_PAGE = 40;
  function sell() {
    const screen = page();
    const title = t('Sprzedaję');
    if (!screen) return [heading(title, t('Co wystawiasz?')), waitWords()];
    const { numbers } = screen;
    const goods = [...sortBag('items', screen.items).map((item) => ({ kind: 'item', tier: item.tier, item, scrap: item.price, usual: item.usual })), ...screen.stacks];
    if (goods.length === 0) return [heading(title, t('Co wystawiasz?')), card(h('p', { class: 'mk-empty', text: t('W plecaku nie ma nic do wystawienia. Założonych i przypisanych przedmiotów się nie wystawia.') }))];
    const full = numbers.open >= numbers.limit;
    const categories = categoriesOf(goods, sellKind, sellKinds());
    const chosen = shownCategory(bagCategory, categories);
    const shown = inCategory(goods, sellKind, chosen);
    const size = bagShown ?? BAG_PAGE;
    const tile = (one) => {
      const usual = one.usual?.gold ?? null;
      const price = usual ?? one.scrap ?? null;
      return h(
        'button',
        {
          type: 'button',
          class: `mk-bag-tile${one.busy || full ? ' mk-bag-tile--off' : ''}`,
          'data-sell-pick': one.kind === 'item' ? `item:${one.item.id}` : `${one.kind}:${one.key}`,
          'aria-label': `${nameOf(one)}${one.item?.gem ? `, ${one.item.gem.name}` : ''}${one.count > 1 ? `, ${formatNumber(one.count)}` : ''}${usual !== null ? `, ${t('zwykle {gold} zł', { gold: tenth(usual) })}` : ''}`,
          onClick: (event) => {
            if (one.busy) return toast(cardWord('inMatch'));
            if (full) return toast(t('Masz już {count} ofert na Targowisku. Wystawisz więcej, gdy któraś się skończy.', { count: formatNumber(numbers.limit) }));
            withButton(event.currentTarget, () => sellSheet(one, numbers, { send: listed }));
          },
        },
        slotArt(one, one.count > 1 && h('span', { class: 'slot-level', text: formatNumber(one.count) }), one.kind === 'item' && [upgradeBadge(one.item), slotGem(one.item.gem)]),
        price === null ? h('span', { class: 'mk-note', text: '—' }) : coin(price >= 1e5 ? shortGold(Math.round(price)) : one.kind === 'item' ? formatNumber(Math.round(price)) : tenth(price), usual === null ? 'mk-gold--scrap' : ''),
      );
    };
    // By Tier each Tier's items under its name, and the rest after them.
    const tiles = (list) => {
      if (!sortsByTier('items')) return list.map(tile);
      const items = list.filter((one) => one.kind === 'item');
      const rest = list.filter((one) => one.kind !== 'item');
      return [...byTiers(items, tile, 'div'), items.length > 0 && rest.length > 0 && h('div', { class: 'bag-tier', text: t('Inne towary') }), ...rest.map(tile)];
    };
    return [
      heading(title, full ? t('Wszystkie miejsca zajęte') : t('Co wystawiasz?')),
      card(
        full && h('p', { class: 'region-warning', text: t('Masz już {count} ofert na Targowisku. Wystawisz więcej, gdy któraś się skończy.', { count: formatNumber(numbers.limit) }) }),
        categories.length > 1 && h('div', { class: 'mk-scroll', role: 'group', 'aria-label': t('Rodzaj towaru') }, [{ id: ALL, name: t('Wszystko'), count: goods.length }, ...categories].map((one) => chip(`${one.name} ${formatNumber(one.count)}`, one.id === chosen, () => { bagCategory = one.id; bagShown = null; render(); }, `bag-${one.id}`))),
        shown.filter((one) => one.kind === 'item').length > 1 && bagSortRow('items', render),
        h('div', { class: 'mk-bag' }, tiles(shown.slice(0, size))),
        h('p', { class: 'mk-legend', text: t('Złota cena: za tyle zwykle sprzedają gracze. Szara: tyle da złomiarz.') }),
        shown.length > size && h('button', { type: 'button', class: 'button button--world', text: t('Pokaż kolejne ({count})', { count: formatNumber(shown.length - size) }), onClick: () => { bagShown = size + BAG_PAGE; render(); } }),
      ),
    ];
  }
  const listed = (button, body) =>
    withButton(button, async () => {
      const answer = await call('POST', '/api/market/list', { ...body, at: { at: 'mine' } });
      closeSheet();
      toast(t('Wystawione na Targowisku.'));
      pages.clear();
      pages.set('mine/', answer.screen);
      // "Moje oferty" once in the history, whichever way it was reached.
      if (from?.tab === 'mine') back(`${MARKET}/mine`);
      else swap(`${MARKET}/mine`);
    });

  // "Moje oferty": what waits, with what the gold is for; what stands; the free
  // places; and the bids, the history and the places a tap away.
  function mine() {
    const screen = page();
    const title = t('Moje oferty');
    if (!screen) return [heading(title), waitWords()];
    const { parcels, offers, numbers, bids } = screen;
    const sum = parcels.filter((parcel) => parcel.goods.kind === 'gold').reduce((all, parcel) => all + parcel.goods.count, 0);
    const free = Math.max(0, numbers.limit - offers.length);
    // At another price: its sheet, with the prices it had.
    const anew = (parcel) => sellSheet({ ...parcel.goods, ...(parcel.goods.kind === 'item' && { scrap: parcel.goods.item.price }) }, numbers, { again: parcel.relist, send: (button, body) => act(button, '/api/market/relist', { ...body, parcel: parcel.id }, t('Wystawione na Targowisku.')) });
    const again = (parcel) => (event) =>
      withButton(event.currentTarget, () => {
        const { relist } = parcel;
        // Goods of an offer too old to say what it asked.
        if (relist.startPrice === null) return anew(parcel);
        return send('/api/market/relist', { parcel: parcel.id, startPrice: relist.startPrice, buyNow: relist.buyNow, ...(relist.piecePrice && { piecePrice: relist.piecePrice }), hours: relist.hours }, t('Wystawione z tą samą ceną.'));
      });
    const waiting = (parcel) => {
      const goods = parcel.of ?? parcel.goods;
      const words = parcel.reason === 'sold' && parcel.listed ? t('sprzedane {count} z {listed} szt.', { count: formatNumber(goods.count), listed: formatNumber(parcel.listed) }) : goods.kind !== 'gold' && goods.count > 1 && parcel.reason !== 'returned' ? `${t(REASONS[parcel.reason])}, ${t('{count} szt.', { count: formatNumber(goods.count) })}` : t(BACK[parcel.back] ?? REASONS[parcel.reason]);
      return h(
        'div',
        { class: 'mk-parcel' },
        row({
          goods,
          id: `parcel:${parcel.id}`,
          name: goods.kind === 'gold' ? t('Zapłata za sprzedaż') : `${nameOf(goods)}${goods.count > 1 && parcel.reason === 'returned' ? ` ×${formatNumber(goods.count)}` : ''}`,
          words,
          end: parcel.goods.kind === 'gold' ? coin(formatNumber(parcel.goods.count), 'mk-gold--big') : null,
          onClick: goods.kind === 'gold' ? null : () => (parcel.relist && free > 0 ? anew(parcel) : showGoods(goods)),
        }),
        parcel.relist && h('button', { type: 'button', class: 'button button--world button--small', 'data-market': 'again', disabled: free < 1, text: t('Wystaw znów'), onClick: again(parcel) }),
      );
    };
    const stands = (offer) => {
      const { pieces } = offer;
      const gone = pieces ? pieces.listed - offer.goods.count : 0;
      return row({
        goods: offer.goods,
        id: `mine:${offer.id}`,
        name: `${nameOf(offer.goods)}${!pieces && offer.goods.count > 1 ? ` ×${formatNumber(offer.goods.count)}` : ''}`,
        words: pieces ? t('sprzedane {count} z {listed} szt.', { count: formatNumber(gone), listed: formatNumber(pieces.listed) }) : offer.bid ? t('najwyższa oferta z {bids}', { bids: countOf(offer.bids, 'licytacji', 'licytacji', 'licytacji') }) : offer.fixed ? t('jeszcze nikt nie kupił') : t('jeszcze nikt nie licytuje'),
        bar: pieces ? gone / pieces.listed : null,
        end: [coin(pieces ? t('{gold} za szt.', { gold: shortGold(pieces.price) }) : shortGold(offer.bid ?? offer.buyNow ?? offer.startPrice)), h('span', { class: 'mk-note' }, offer.keep ? t('do skutku') : clock(offer.endsAt))],
        onClick: () => ownSheet(offer),
      });
    };
    return [
      heading(title, t('Wystawione: {count} z {all}', { count: offers.length, all: numbers.limit })),
      card(
        parcels.length > 0 && [label(t('Czeka na Ciebie')), rows(parcels.map(waiting)), h('button', { type: 'button', class: 'button button--system', 'data-market': 'collect', text: sum > 0 ? t('Odbierz {gold} zł', { gold: formatNumber(sum) }) : t('Odbierz wszystko'), onClick: collect })],
        label(t('Na sprzedaż')),
        offers.length > 0 && rows(offers.map(stands)),
        free > 0 && h('a', { class: 'mk-row mk-row--free', href: `${MARKET}/sell`, onClick: go(`${MARKET}/sell`) }, h('span', { class: 'mk-plus', 'aria-hidden': 'true', text: '+' }), h('span', { text: offers.length > 0 ? t('Wystaw coś jeszcze (wolne miejsca: {free})', { free }) : t('Wystaw coś (wolne miejsca: {free})', { free }) })),
        h(
          'div',
          { class: 'ex-squares' },
          square({ id: 'bids', art: goldArt(32), name: t('Licytuję'), value: bids.outbid > 0 ? t('przebito Cię') : formatNumber(bids.bids), dot: bids.outbid > 0, onClick: (event) => withButton(event.currentTarget, bidsSheet) }).element,
          square({ id: 'history', art: scrollArt('encyclopedia', 32), name: t('Historia'), value: t('Twój handel'), onClick: (event) => withButton(event.currentTarget, historySheet) }).element,
          square({ id: 'places', art: materialSprite('chest'), name: t('Miejsca'), value: `${offers.length} / ${numbers.limit}`, onClick: () => placesSheet(screen) }).element,
        ),
      ),
    ];
  }
  // What a thing is, on a sheet of its own.
  const showGoods = (goods) => (goods.kind === 'item' ? openSheet(goodsHead(goods, itemMeta(goods.item)), itemFacts(goods.item)) : goodsSheet(goods));

  // One's own offer: what it is, what it has brought, and taking it back.
  function ownSheet(offer) {
    const { goods, pieces } = offer;
    const partly = pieces && goods.count < pieces.listed;
    const facts = [
      pieces ? t('Sztuka: {piece} zł · całość: {gold} zł', { piece: formatNumber(pieces.price), gold: formatNumber(offer.buyNow) }) : offer.fixed ? t('Cena: {gold} zł', { gold: formatNumber(offer.buyNow) }) : offer.bid ? t('Najwyższa oferta: {gold} zł', { gold: formatNumber(offer.bid) }) : t('Licytacja od {gold} zł', { gold: formatNumber(offer.startPrice) }),
      !offer.fixed && offer.buyNow && t('„Kup teraz”: {gold} zł', { gold: formatNumber(offer.buyNow) }),
      partly && t('Sprzedane: {count} z {listed} szt. za {gold} zł', { count: formatNumber(pieces.listed - goods.count), listed: formatNumber(pieces.listed), gold: formatNumber(pieces.takings) }),
      offer.keep ? t('Do skutku: gdy nikt nie kupi, oferta przedłuży się sama.') : t('Koniec: {when} (za {time})', { when: untilText(offer.endsAt), time: left(offer.endsAt) }),
    ].filter(Boolean);
    goodsWindow(
      { goods, meta: goods.kind === 'item' ? itemMeta(goods.item) : `${goodsMeta(goods)} · ${t('{count} szt.', { count: formatNumber(goods.count) })}`, item: (one) => [goodsHead(goods, itemMeta(one)), itemFacts(one)] },
      h('ul', { class: 'ex-facts' }, facts.map((text) => h('li', { text }))),
      detailsFold(goods.kind === 'item' ? t('Wszystkie liczby') : t('Co to jest?'), goods.kind === 'item' ? itemFacts(goods.item) : goodsFacts(goods)),
      offer.bid
        ? h('p', { class: 'mk-total', text: t('Ktoś licytuje, więc oferta zostaje do końca.') })
        : [
            h('p', { class: 'mk-note', text: partly ? t('Gdy ją wycofasz, wróci do Ciebie to, co zostało: {count} szt.', { count: formatNumber(goods.count) }) : t('Gdy ją wycofasz, towar wróci do Ciebie.') }),
            h('div', { class: 'mk-buttons' }, h('button', { type: 'button', class: 'button button--world', 'data-market': 'cancel', text: t('Wycofaj'), onClick: (event) => act(event.currentTarget, '/api/market/cancel', { offerId: offer.id }, t('Oferta wycofana.')) })),
          ],
    );
  }

  // The auctions the character bids on, the outbid first.
  async function bidsSheet() {
    const { screen } = await call('GET', '/api/market/screen?at=bids');
    if (screen.cards !== undefined) setCards(screen.cards);
    const list = [...screen.offers].sort((a, b) => Number(a.leading) - Number(b.leading));
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Licytuję') }),
      list.length === 0
        ? h('p', { class: 'mk-empty', text: t('Nie licytujesz teraz żadnej oferty.') })
        : rows(
            list.map((offer) =>
              row({
                goods: offer.goods,
                id: `bid:${offer.id}`,
                name: `${nameOf(offer.goods)}${offer.goods.count > 1 ? ` ×${formatNumber(offer.goods.count)}` : ''}`,
                words: [h('span', { class: offer.leading ? 'mk-good' : 'mk-bad', text: offer.leading ? t('prowadzisz') : t('przebito Cię') }), ' · ', soon(offer.endsAt)],
                end: [coin(shortGold(offer.leading ? offer.bid : offer.minBid)), !offer.leading && h('span', { class: 'mk-note', text: t('Twoja: {gold} zł', { gold: shortGold(offer.myBid) }) })],
                onClick: () => (offer.goods.kind === 'item' ? offerSheet(offer, screen.team) : stackBidSheet(offer)),
              }),
            ),
          ),
    );
  }

  // The Rejestr of the character's trade (the author, 10.11.2026: "Zbudować
  // rejestr na targowisku sprzedanych i odebranych przedmiotów (oraz wygranych
  // w licytacjach)"), all of it, what was sold or what was bought.
  async function historySheet() {
    const register = await call('GET', '/api/market/log');
    const list = h('div', {});
    const chips = h('div', { class: 'market-filters mk-chips', role: 'group', 'aria-label': t('Co pokazać') });
    const KINDS_OF = { all: () => true, sold: (one) => ['sold', 'expired', 'withdrawn'].includes(one.event), bought: (one) => ['bought', 'won', 'lost'].includes(one.event) };
    let shown = 'all';
    const entry = (one) => {
      const goods = one.goods;
      const who = one.with ? (one.event === 'lost' ? t('wygrywa {name}', { name: one.with }) : one.with) : one.many ? t('kilku graczy') : null;
      const said = one.event === 'sold' && one.listed ? t('sprzedane {count} z {listed} szt.', { count: formatNumber(goods.count), listed: formatNumber(one.listed) }) : ['expired', 'withdrawn'].includes(one.event) && one.listed ? `${t(EVENTS[one.event])}, ${t('reszta')}` : t(EVENTS[one.event] ?? one.event);
      const sum = one.event === 'sold' ? (one.gold ?? one.price) : one.event === 'bought' || one.event === 'won' ? -one.price : null;
      return row({
        goods,
        id: `log:${one.id}`,
        name: goods.kind === 'gold' ? gold(goods.count) : `${nameOf(goods)}${goods.count > 1 && !(one.event === 'sold' && one.listed) ? ` ×${formatNumber(goods.count)}` : ''}`,
        words: [said, who, one.event === 'lost' && t('Twoja: {gold} zł, wygrała {price} zł', { gold: formatNumber(one.gold ?? 0), price: formatNumber(one.price) })].filter(Boolean).join(' · '),
        end: [sum !== null && h('span', { class: `mk-sum${sum > 0 ? ' mk-good' : ''}`, text: `${sum > 0 ? '+' : '−'}${shortGold(Math.abs(sum))}` }), h('span', { class: 'mk-note', text: dateTimeFormat.format(new Date(one.at)) })],
        onClick: goods.kind === 'gold' || (goods.kind === 'item' && !goods.item) ? null : () => showGoods(goods),
      });
    };
    const draw = () => {
      const some = register.log.filter(KINDS_OF[shown]);
      fill(chips, [['all', t('Wszystko')], ['sold', t('Sprzedane')], ['bought', t('Kupione')]].map(([id, name]) => chip(name, shown === id, () => { shown = id; draw(); }, `history-${id}`)));
      fill(list, some.length === 0 ? h('p', { class: 'mk-empty', text: t('Nic tu jeszcze nie ma.') }) : rows(some.map(entry)));
    };
    draw();
    openSheet(h('h2', { class: 'sheet-title', text: t('Historia') }), register.log.length > 0 && chips, list, h('p', { class: 'mk-note', text: t('Najnowsze na górze, do {count} ostatnich wpisów, od wersji {version}.', { count: formatNumber(register.limit), version: register.since }) }));
  }

  function placesSheet({ numbers, trade }) {
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Miejsca na oferty') }),
      h('p', { class: 'sheet-text', text: t('Naraz wystawisz {count}.', { count: countOf(numbers.limit, 'ofertę', 'oferty', 'ofert') }) }),
      h('p', { class: 'sheet-text', text: t('Każdy kolejny stopień relacji z Gościwitem daje miejsce na jeszcze jedną ofertę.') }),
      h('p', { class: 'sheet-text', text: `${t('Handel na Targowisku poprawia relację z Gościwitem: dziś {today} z {daily} punktów.', { today: trade.today, daily: trade.daily })}${tradePace(trade)}` }),
      tradeAcorn(trade),
    );
  }

  // "Kupcy": Gościwit's goods of the day, and the wandering trader on his. His gifts, his
  // cards and the relation with him are on his card, on the first page (home).
  function merchants() {
    const screen = page();
    const title = t('Kupcy');
    if (!screen) return [heading(title), waitWords()];
    const { merchant, wanderer } = screen;
    const tile = (good, goods, out, sheet) =>
      h('button', { type: 'button', class: `mk-bag-tile${out ? ' mk-bag-tile--off' : ''}`, 'data-stall': good.id, 'aria-label': `${nameOf(goods)}: ${gold(good.price)}`, onClick: () => sheet(good) }, slotArt(goods), coin(shortGold(good.price)));
    return [
      heading(title, t('Nowy towar co dzień')),
      card(
        label(t('Dziś u Gościwita'), h('span', {}, t('nowe za '), clock(merchant.endsAt))),
        h('div', { class: 'mk-bag', 'data-shop': 'merchant' }, merchant.goods.map((good) => tile(good, good, good.left < 1, merchantSheet))),
        label(t('Wędrowny handlarz'), wanderer.goods && h('span', {}, t('odejdzie za '), clock(wanderer.endsAt))),
        wanderer.goods
          ? h('div', { class: 'mk-bag', 'data-shop': 'wanderer' }, wanderer.goods.map((good) => tile(good, { kind: 'item', item: good.item }, good.bought, wandererSheet)))
          : wanderer.startsAt > serverNow()
            ? h('p', { class: 'muted' }, t('Przychodzi raz w tygodniu na jeden dzień. Będzie za '), clock(wanderer.startsAt), '.')
            : // The author's words (1.11.2026).
              h('p', { class: 'muted', text: t('W tym tygodniu już go tu nie uświadczysz. Wyczekuj w kolejnym.') }),
      ),
      h('p', { class: 'mk-foot' }, h('button', { type: 'button', class: 'quiet-button', 'data-market': 'about', onClick: about }, icon('help', { size: 16 }), t('O Gościwicie i jego cenach'))),
    ];
  }
  function about() {
    const { merchant } = page();
    openSheet(
      h('h2', { class: 'sheet-title', text: `${resident.name}, ${resident.title}` }),
      h('p', { class: 'sheet-text', text: resident.story }),
      h('p', { class: 'settlement-greeting', text: t('„{line}”', { line: resident.greeting }) }),
      h('p', { class: 'muted', text: t('Towar i ceny zmieniają się codziennie. Na wyższych poziomach postaci ceny materiałów i ziół rosną.') }),
      // The relation with him lowers his prices (287 A) and slows the rise of
      // his material and herb prices with the level (1658, #428).
      h('p', {
        class: 'muted',
        text:
          merchant.discount > 0
            ? t('Dzięki relacji z Gościwitem ceny są niższe o {discount}%, a ceny materiałów i ziół rosną z poziomem o {slower}% wolniej.', { discount: formatDecimal(merchant.discount * 100), slower: formatDecimal(merchant.slower * 100) })
            : t('Z lepszą relacją z Gościwitem ceny będą niższe, a ceny materiałów i ziół będą wolniej rosnąć z poziomem.'),
      }),
    );
  }
  function merchantSheet(good) {
    const most = Math.min(good.left, Math.floor(state.character.gold / good.price));
    const words = { count: formatNumber(most), gold: formatNumber(most * good.price) };
    openSheet(
      buyPanel('merchant', {
        art: stackArt(good, 32),
        color: goodsColor(good),
        name: good.name,
        meta: [h('strong', { class: 'shop-price', text: t('{gold} złota za sztukę', { gold: formatNumber(good.price) }) }), h('span', { text: goodsMeta(good) })],
        facts: goodsFacts(good),
        left: good.left > 0 ? t('Dziś jeszcze {left} szt.', { left: formatNumber(good.left) }) : null,
        most,
        price: good.price,
        all: most === good.left ? t('Kup wszystkie ({count} szt.) za {gold} zł', words) : t('Kup {count} szt. za {gold} zł', words),
        why: good.left < 1 ? t('Na dziś wykupione.') : t('Brakuje złota: jedna sztuka kosztuje {gold} złota.', { gold: formatNumber(good.price) }),
        buy: (count) => send('/api/market/resident', { from: 'merchant', id: good.id, count, price: count * good.price }, ({ bought }) => t('Kupione: {name} ×{count}.', { name: bought.name, count: formatNumber(bought.count) })),
      }),
    );
  }
  function wandererSheet(good) {
    const { item } = good;
    const team = page()?.team ?? [];
    const wears = good.wearers?.length > 0;
    const facts = itemFacts(item, { wearers: good.wearers, wearFrom: good.wearFrom, team, follows: wears && simpleMode() });
    const box = wears && simpleMode() ? powerBox(() => call('GET', `/api/market/power?wanderer=${encodeURIComponent(good.id)}`), { team, details: facts }) : null;
    const short = good.price - state.character.gold;
    openSheet(
      goodsHead({ kind: 'item', item }, itemMeta(item)),
      box ? box.box : wears ? h('div', { class: 'mk-item' }, facts) : detailsFold(t('Wszystkie liczby'), facts),
      good.bought
        ? h('p', { class: 'mk-total', text: t('Kupione') })
        : h(
            'div',
            { class: 'mk-buttons' },
            h('button', { type: 'button', class: 'button button--system', 'data-market': 'wanderer', disabled: short > 0, text: t('Kup za {gold} zł', { gold: formatNumber(good.price) }), onClick: (event) => act(event.currentTarget, '/api/market/resident', { from: 'wanderer', id: good.id, price: good.price }, ({ bought }) => t('{name}: w plecaku.', { name: bought.name })) }),
            short > 0 && h('p', { class: 'mk-total', text: t('Brakuje Ci {gold} zł.', { gold: formatNumber(short) }) }),
          ),
    );
    box?.start();
  }

  const SCREENS = { buy, better: items, items, auctions, goods: goodsOfKind, find, sell, mine, merchants };

  function render() {
    if (gone) return;
    clearTimeout(timer);
    clocks = [];
    if (at.tab !== 'find') finder = null;
    if (failure && !page()) {
      fill(container, heading(place.name), systemPanel(failure.message));
      return;
    }
    fill(container, ...[(SCREENS[at.tab] ?? home)()].flat().filter(Boolean));
    shownAt = serverNow();
    timer = setTimeout(tick, 30000);
  }

  // The tab, or the app, on show again after a while: others bought and put up
  // meanwhile, so the page is asked anew (a player's report, 23.12.2026: „Nie
  // aktualizuje się widok ilości ofert w Kupuję w Targowisku”). Until then the
  // numbers on its squares were those of the moment it was left.
  const onShow = () => {
    if (!gone && document.visibilityState === 'visible') load();
  };
  document.addEventListener('visibilitychange', onShow);

  render();
  load();
  return {
    // Another page of the Targowisko's own (settlement.js follows the address).
    go(next) {
      if (next.tab === at.tab && next.sub === at.sub) return;
      from = at;
      at = next;
      failure = null;
      // A class is looked for only among all the items there are.
      Object.assign(look, { limit: null, who: 'me', ...(!wide() && { classId: null }) });
      lots.limit = null;
      Object.assign(shelf, { limit: null, rarity: null });
      searching = false;
      render();
      load();
      if (at.tab === 'find') finder?.input.focus();
    },
    // Redraws from what it has, as the character changes. The tryb uproszczony
    // switched, it asks anew: the mode also gives out the character's points, so
    // what was counted before is no longer so.
    refresh: (next = {}) => {
      if (next.resident) resident = next.resident;
      const switched = simple !== simpleMode();
      simple = simpleMode();
      if (switched) pages.clear();
      render();
      if (switched) load();
    },
    unmount() {
      gone = true;
      letGo();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onShow);
    },
  };
}

// The picture of a kind of goods on its square: one of them.
const KIND_ARTS = {
  herb: () => herbSprite('st-johns-wort'),
  potion: () => potionSprite('healing'),
  material: () => materialSprite('material', 'epic'),
  mineral: () => mineralSprite('ruby'),
  part: () => materialSprite('fittings'),
  scroll: () => scrollArt('ward-scroll', 32),
  pantry: () => pantrySprite('carp'),
  card: () => h('span', { class: 'mk-card-art', 'aria-hidden': 'true' }),
};
const kindArt = (kind) => KIND_ARTS[kind]?.() ?? icon('pouch', { size: 26 });
