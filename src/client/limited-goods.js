// What the Sklep Systemu sells only until some day (the author, 22.12.2026:
// „osobna zakładka, wyświetlana na samej górze "Limitowane"”): the goods the
// server names in the character's view (limitedGoods, src/server/
// limited-goods.js: each cosmetic's id, its price and the Polish midnight it
// leaves the shop at, the soonest first), for the shop's tab „Limitowane”
// (screens/shop.js), the label on the cards wherever the shop shows them,
// and the dot on the shop's stall in the top bar while some of them are new
// to the player.

import { h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { language, t } from './i18n.js';
import { call, serverNow, state } from './state.js';

const ZONE = 'Europe/Warsaw';
const DAY = 86400000;
// The last days, when the label counts them down after the date.
const COUNTED_DAYS = 3;

// The goods on sale now, those past their midnight left out before the
// server's next word.
const goodsNow = () => {
  const now = serverNow();
  return (state.character?.limitedGoods ?? []).filter((good) => good.endsAt > now);
};

// The limited sale of the cosmetic `id`, or null.
export const limitedGood = (id) => goodsNow().find((good) => good.id === id) ?? null;

// The goods the shop always sells, cheaper now (src/engine/friday-sale.js;
// the author, 22.12.2026: „w piątki robić rabaty ogólne na rzeczy w sklepie
// systemu, które najrzadziej schodzą”), until the midnight their discount
// ends at.
const loweredNow = () => {
  const now = serverNow();
  return (state.character?.loweredGoods ?? []).filter((good) => good.endsAt > now);
};

// The sale the cosmetic `id` is in now, limited or lowered, or null: its
// price now, and the full one where it is lowered.
export const saleOf = (id) => limitedGood(id) ?? loweredNow().find((good) => good.id === id) ?? null;

// Whether the character is of the line of evolution an outfit was made for
// (`line`, the line's first form); any may have and wear one made for none.
export const ofLine = (item, character) => !item.line || (character.formLooks ?? []).some((look) => look.id === item.line);

// Whether the shop has the item for the character: an outfit only for its
// own class, and one made for a line of evolution for that line alone
// (ofLine), or for who has it already; an item of an event, of a season or with days of its own on
// sale only while the server sells it (the winter goods in December, the
// winter set in its days), and after it where the character has it, to wear
// it and take it off; what comes with others (`needs`) once it has them.
export function inShop(item, character) {
  if (item.kind === 'outfit' && item.classId && item.classId !== character.classId) return false;
  if (character.cosmetics.owned.includes(item.id)) return true;
  if (item.needs) return false;
  if (!ofLine(item, character)) return false;
  return item.event || item.season || item.sale ? limitedGood(item.id) !== null : true;
}

// The limited items the shop has for the character, the owned ones too, in
// the server's order.
export function limitedItems(character) {
  const items = state.content?.cosmetics?.items ?? [];
  return goodsNow()
    .map((good) => items.find((item) => item.id === good.id))
    .filter((item) => item && inShop(item, character));
}

// What is cheaper now and the character does not have yet (the author,
// 22.12.2026: „poza kategorią Limitowane zrobić jeszcze kategorię
// "Przecenione"”), for the shop's tab of that name: the greatest discount
// first, then the one whose price goes back sooner, then the server's order.
export function loweredItems(character) {
  const items = state.content?.cosmetics?.items ?? [];
  const lowered = loweredNow()
    .map((good) => items.find((item) => item.id === good.id))
    .filter((item) => item && inShop(item, character));
  return [...limitedItems(character), ...lowered]
    .filter((item) => saleOf(item.id).was && !character.cosmetics.owned.includes(item.id))
    .sort((a, b) => saleOf(b.id).percent - saleOf(a.id).percent || saleOf(a.id).endsAt - saleOf(b.id).endsAt);
}

// A lowered price (discounts.js) in one short line: the full one crossed
// out, the one now and by how much it is lowered; nothing where `good` has
// no discount.
export const priceWas = (good) =>
  good?.was ? h('span', { class: 'price-was' }, h('span', { class: 'visually-hidden', text: t('Cena przed obniżką:') }), h('s', { text: formatNumber(good.was) })) : null;
export const priceNow = (good) => (good?.was ? h('span', { text: t('{count} PS', { count: formatNumber(good.price) }) }) : null);
export const priceCut = (good) => (good?.was ? h('span', { class: 'chip price-cut', text: `−${good.percent}%` }) : null);

// Buys the cosmetic for the price the player agreed to. Where a discount is
// over since, the server buys nothing and tells the new price (409), and the
// page takes the prices as they are now (call in state.js).
export const buyAt = (id, price) => call('POST', '/api/cosmetics/buy', { id, price });

// The lowest price of the thirty days before the discount, which the law on
// prices wants beside a lowered one.
export const priceLowest = (good, tag = 'p') =>
  good?.was ? h(tag, { class: 'price-lowest', text: t('Najniższa cena z 30 dni przed obniżką: {count} PS', { count: formatNumber(good.lowest) }) }) : null;

// The Polish day of a moment, as a number of days.
function dayNumber(at) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: ZONE })
      .formatToParts(new Date(at))
      .map((part) => [part.type, Number(part.value)]),
  );
  return Date.UTC(parts.year, parts.month - 1, parts.day) / DAY;
}

// Until when a good can be bought, always with its last day (the author,
// 22.12.2026: „wraz z datą oczywiście (tak jak wszystkich produktów)”):
// „Do 31 grudnia”, in the last three days with how many are left after
// today, and on the last one that it is the last. An owned one, which stays
// with the character for good, says only how long the shop sells it.
export function limitedWords(endsAt, { owned = false, now = serverNow() } = {}) {
  const date = new Intl.DateTimeFormat(language() === 'en' ? 'en-GB' : 'pl-PL', { day: 'numeric', month: 'long', timeZone: ZONE }).format(new Date(endsAt - 1));
  if (owned) return t('W sprzedaży do {date}', { date });
  const count = dayNumber(endsAt - 1) - dayNumber(now);
  if (count <= 0) return t('Do {date}, ostatni dzień', { date });
  if (count === 1) return t('Do {date}, został 1 dzień', { date });
  if (count <= COUNTED_DAYS) return t('Do {date}, zostały {count} dni', { date, count });
  return t('Do {date}', { date });
}

// How long a standing good is cheaper: „Tylko dziś” on a Friday, or to its
// discount's last day.
const loweredWords = (good) =>
  good.today ? t('Tylko dziś') : t('Taniej do {date}', { date: new Intl.DateTimeFormat(language() === 'en' ? 'en-GB' : 'pl-PL', { day: 'numeric', month: 'long', timeZone: ZONE }).format(new Date(good.endsAt - 1)) });

// The label with those words on the card of a limited item: gold, red in
// the last days, quiet on an owned one; on a standing one while it is
// cheaper, and none on it otherwise nor once it is the character's.
export function limitedLabel(item, owned) {
  const good = limitedGood(item.id);
  if (!good) {
    const sale = owned ? null : saleOf(item.id);
    return sale && h('span', { class: `chip shop-until${sale.today ? ' shop-until--soon' : ''}` }, icon('hourglass', { size: 14 }), h('span', { text: loweredWords(sale) }));
  }
  const soon = dayNumber(good.endsAt - 1) - dayNumber(serverNow()) <= COUNTED_DAYS;
  const look = owned ? ' shop-until--owned' : soon ? ' shop-until--soon' : '';
  return h('span', { class: `chip shop-until${look}` }, icon('hourglass', { size: 14 }), h('span', { text: limitedWords(good.endsAt, { owned }) }));
}

// The goods the player has seen in the tab, kept on this device by the id
// and the day they leave on, so those of next year are new again.
const SEEN_KEY = 'insight-limited-seen';
// A lowered price is news again.
const markOf = (good) => `${good.id}@${good.endsAt}${good.was ? `@${good.price}` : ''}`;
let seen = new Set();
try {
  seen = new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]'));
} catch {
  // Without storage the dot comes back with the next visit.
}

// Whether something of `goods` that the character does not have waits, not
// seen yet in a tab over the others; `shown`: what the shop has for it.
function anyNew(goods, shown) {
  const { character } = state;
  if (!character) return false;
  const owned = character.cosmetics?.owned ?? [];
  const fresh = new Set(goods.filter((good) => !owned.includes(good.id) && !seen.has(markOf(good))).map((good) => good.id));
  return fresh.size > 0 && shown(character).some((item) => fresh.has(item.id));
}

// Such a limited good, for the dot on the tab „Limitowane”; such a standing
// one, cheaper now, for the dot on „Przecenione”. The shop's stall has a dot
// for either.
export const limitedNews = () => anyNew(goodsNow(), limitedItems);
export const loweredNews = () => anyNew(loweredNow(), loweredItems);

// A tab over the others shows its goods: all of them are seen. Those another
// character of the player's saw (another class's outfit) stay marked while on
// sale.
export function goodsSeen(items) {
  const shown = new Set(items.map((item) => item.id));
  const next = [...goodsNow(), ...loweredNow()].filter((good) => shown.has(good.id) || seen.has(markOf(good))).map(markOf);
  if (next.length === seen.size && next.every((mark) => seen.has(mark))) return;
  seen = new Set(next);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(next));
  } catch {
    // Kept for this visit alone.
  }
}
